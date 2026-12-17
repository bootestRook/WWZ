// node --test survival/tests/economy.cjs
const {test} = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {join} = require('node:path');
const {runInThisContext} = require('node:vm');
const files = ['../../cpu/motion','../../cpu/rush','../../cpu/voxels',...[
    'catalog','lanes','trace','surfaces','breach','combat','navigation','horde','economy','bots','pursuit','respawn','session'
].map(name=>'../sim/'+name)];
const source=files.map(f=>readFileSync(join(__dirname,f+'.js'),'utf8')).join('\n');
const {createSession,SHOP,GUNS} = runInThisContext('(()=>{'+source+'\nreturn {createSession,SHOP,GUNS}})()');
function game(count=1,role=0) {
    const players=Array.from({length:count},(_,id)=>({id,role:id||role,hero:id,name:'P'+id}));
    const floor={shapes:[{m:[1,0,0,0,1,0,0,0,1,0,-1,-240],size:[960,2,620]}]};
    const salvage=['hall',0,1,2,3,'remote','relief'].flatMap((district,row)=>
        Array.from({length:district==='relief'?2:9},(_,i)=>({district,x:i*12,y:0,z:-30-row*20,yaw:0,lift:.02})));
    const s=createSession({objects:[floor],salvage},{players,difficulty:0,seed:44});
    s.horde.repopulate([]);
    const v=s.v, [p,q]=v.players;
    // These tests exercise purchases and rescue at a station after regrouping.
    const station=v.items.find(a=>a.type==='shop');
    for(const member of v.players)move(member,{...station,x:station.x+1+member.id});
    s.step();
    const buy=i=>s.step({0:{actions:['buy:'+i]}});
    const hold=n=>{for(let i=0;i<n;i++) s.step({0:{use:true},1:{use:true}});};
    const get=type=>v.items.find(a=>a.type===type);
    return {s,v,p,q,buy,hold,get};
}
function move(p,{x,y,z}) {
    Object.assign(p,{x,y:y+.02,z,vx:0,vy:0,vz:0});
}

test('四人在站点均可交易，远程、无效编号、余额不足、重复装备不收费',()=>{
    const {s,v,p,buy}=game(4);
    assert.ok(v.players.every(a=>a.shop));
    const initial=p.cash;
    buy(0); buy(2); buy(6+p.primary); buy(99); buy(-1);
    assert.equal(p.cash,initial);
    p.cash=SHOP[10].cost-1;
    buy(10);
    assert.equal(p.cash,SHOP[10].cost-1);
    move(p,{x:0,y:0,z:-57});
    buy(1);
    assert.equal(p.shop,false);
    assert.equal(p.med,1);
    move(p,v.items.find(a=>a.type==='shop'));
    s.clear=()=>false;
    p.x+=1;
    buy(1);
    assert.equal(p.med,1);
});

test('交战中弹药交易不跳过换弹，双槽备弹已满不收费',()=>{
    const {v,p,buy}=game();
    v.left=0;
    buy(99);
    assert.equal(v.phase,'wave');
    const {stock,otherStock,cash}=p;
    p.ammo=2; p.otherAmmo=4; p.reload=1;
    buy(0);
    assert.equal(p.cash,cash);
    p.stock-=20; p.otherStock-=5;
    buy(0);
    assert.deepEqual([p.stock,p.otherStock,p.cash],[stock,otherStock,cash-SHOP[0].cost]);
    assert.deepEqual([p.ammo,p.otherAmmo],[2,4]);
    assert.ok(p.reload>.9 && p.reload<1);
});

test('五把主武器各升两级，拒绝越级、过期购买和异枪交易，不替换弹匣或刷新开火冷却',()=>{
    const {s,p,q,buy}=game(2);
    p.cash=4000;
    for (let gun=0;gun<5;gun++) {
        if (gun!==p.primary) buy(6+gun);
        const [second,third]=GUNS[gun].upgrades;
        const cash=p.cash;
        const ammo=p.ammo=Math.min(3,GUNS[gun].mag);
        const stock=p.stock=Math.min(40,GUNS[gun].stock);
        p.fireDelay=.5;
        buy(third);
        buy(GUNS[(gun+1)%5].upgrades[0]);
        assert.equal(p.cash,cash);
        buy(second);buy(second);
        assert.equal(p.upgrades[gun],1);
        assert.equal(p.cash,cash-SHOP[second].cost);
        buy(third);buy(third);
        assert.equal(p.upgrades[gun],2);
        assert.equal(p.cash,cash-SHOP[second].cost-SHOP[third].cost);
        assert.deepEqual([p.ammo,p.stock],[ammo,stock]);
        assert.ok(p.fireDelay>.39);
    }
    s.step({0:{actions:['secondary']}});
    assert.equal(p.gun,5);
    buy(8);
    assert.equal(p.gun,2);
    assert.deepEqual(p.upgrades,[2,2,2,2,2,0,0,0]);
    assert.deepEqual(q.upgrades,Array(GUNS.length).fill(0));
    const fresh=game();
    fresh.p.cash=SHOP[GUNS[0].upgrades[0]].cost-1;
    fresh.buy(GUNS[0].upgrades[0]);
    assert.deepEqual(fresh.p.upgrades,Array(GUNS.length).fill(0));
});

test('近战主武器仅对应职业可换回和升级，手枪库存与等级各自保留',()=>{
    for(const [role,gun,offer] of [[6,6,12],[5,7,13]]){
        const {s,p,buy}=game(1,role);
        const other=offer===12?13:12;
        assert.equal(p.gun,gun);
        p.cash=800;
        buy(other);buy(offer);buy(0);
        assert.equal(p.cash,800);
        const [second,third]=GUNS[gun].upgrades;
        buy(third);buy(second);buy(second);
        assert.equal(p.upgrades[gun],1);
        s.step({0:{actions:['secondary']}});
        p.ammo=3;p.stock=17;
        buy(6);buy(third);buy(other);
        assert.equal(p.gun,0);
        assert.equal(p.cash,610);
        buy(offer);buy(third);
        assert.deepEqual([p.primary,p.gun,p.upgrades[gun],p.ammo,p.stock],[gun,gun,2,0,0]);
        assert.deepEqual([p.otherAmmo,p.otherStock],[3,17]);
        buy(0);
        assert.deepEqual([p.ammo,p.stock,p.otherAmmo,p.otherStock],[0,0,GUNS[5].mag,GUNS[5].stock]);
    }
    const {p,buy}=game();
    buy(12);buy(13);
    assert.deepEqual([p.primary,p.cash],[0,150]);
});

test('核心受击期间物资站无法远程连续修复，工程师应急抢修仍可用',()=>{
    const {v,p,buy,s}=game();
    const cash=p.cash;
    v.gate=40;
    v.coreHit=v.time;
    buy(2);
    assert.deepEqual([p.cash,v.gate],[cash,40]);
    p.role=3;
    s.step({0:{actions:['skill']}});
    assert.equal(v.gate,60);
    for(let i=0;i<300;i++)s.step();
    buy(2);
    assert.deepEqual([p.cash,v.gate],[cash-SHOP[2].cost,85]);
});

test('换装、补给、医疗、维修、积蓄应急能量按实际交易结算',()=>{
    const {v,p,buy}=game();
    p.cash=1200;
    buy(10);
    assert.equal(p.gun,4);
    p.ammo--;
    buy(0); buy(0);
    buy(1); buy(1); buy(1);
    v.gate=88;
    buy(2); buy(2);
    for(let i=0;i<5;i++) buy(11);
    assert.deepEqual([p.med,v.gate,v.bank],[3,100,100]);
    assert.equal(p.cash,1200-SHOP[10].cost-SHOP[0].cost-2*SHOP[1].cost-SHOP[2].cost-4*SHOP[11].cost);
});

test('中止搜索清空进度，两个玩家同时读条仅结算一次，新波次补箱',()=>{
    const {s,v,p,q,get,hold}=game(2), box=get('cache');
    move(p,box); move(q,box);
    const total=p.cash+q.cash;
    hold(31);
    assert.ok(p.progress>0 && q.progress>0);
    s.step();
    hold(24);
    assert.ok(v.items.includes(box));
    hold(24);
    assert.equal(p.cash+q.cash,total+box.value);
    assert.equal(v.events.filter(e=>e.type==='loot').length,1);
    assert.equal(v.task.now,1);
    assert.ok(!v.items.includes(box));
    const count=v.items.length;
    s.economy.refresh();
    assert.equal(v.items.length,count+1);
});

test('有空位时轮换补给点，避开上波位置和驻足的玩家，保留医疗与弹药',()=>{
    const {s,v,p}=game();
    const spots=s.world.salvage.filter(a=>a.district==='hall');
    const at=(spot,box)=>spot.x===box.x && spot.y===box.y && spot.z===box.z;
    const stock=()=>v.items.filter(box=>spots.some(a=>at(a,box)));
    const before=stock();
    assert.equal(before.length,4);
    move(p,spots.find(a=>!before.some(box=>at(a,box))));
    s.economy.refresh();
    const after=stock();
    assert.deepEqual(after.map(a=>a.type).sort(),['ammo','cache','cache','med']);
    assert.equal(new Set(after.map(a=>a.x)).size,4);
    for(const a of after){
        assert(!before.some(b=>at(a,b)));
        assert(Math.hypot(p.x-a.x,p.z-a.z)>=3.5);
    }
});

test('满额保留箱子，救援优先；倒地玩家不能交易',()=>{
    const {s,v,p,q,hold,get}=game(2);
    const box=get('med');
    move(p,box); p.med=3;
    hold(60);
    assert.ok(v.items.includes(box));
    p.med=1;
    move(q,box);
    s.hurt(q,100,null);
    s.step();
    hold(57);
    assert.ok(v.items.includes(box));
    assert.ok(p.interact.includes(q.name));
    move(q,get('shop'));
    s.step({1:{actions:['buy:1']}});
    assert.equal(q.med,1);
    hold(48);
    assert.equal(p.med,2);
});

test('队友在已打开的商店旁倒地时仍可补给，按住 F 优先救援且不同时交易',()=>{
    const {s,p,q,hold,buy}=game(2);
    const {cash,stock}=p;
    s.hurt(q,100,null);
    p.stock=0;
    buy(0);
    assert.equal(p.stock,stock);
    assert.equal(p.shop,true);
    assert.ok(p.interact.includes(q.name));
    s.step({0:{use:true,actions:['buy:1']}});
    assert.equal(p.cash,cash-SHOP[0].cost);
    hold(122);
    assert.equal(q.hp,45);
    assert.equal(p.saves,1);
});

test('长休整才出现分诊楼救援箱，搜取一次后消失',()=>{
    const {s,v,p,hold}=game();
    const relief=()=>v.items.find(a=>a.name==='分诊楼救援箱');
    assert.equal(relief(),undefined);
    v.wave=6; v.left=115;
    s.economy.refresh();
    const box=relief(), initial=p.cash;
    move(p,box);
    hold(60);
    assert.equal(p.cash,initial+150);
    assert.equal(p.med,2);
    assert.equal(relief(),undefined);
    s.economy.refresh();
    assert.ok(relief());
    assert.notEqual(relief().x,box.x);
    v.left=62;
    s.economy.refresh();
    assert.equal(relief(),undefined);
});

test('防线限额、重建、攀越、受击间隔和自动机台归属',()=>{
    const {s,v,p,buy,get}=game();
    p.cash=1000;
    buy(5); buy(5); buy(5);
    assert.equal(p.cash,1000-2*SHOP[5].cost);
    const wall=get('wall');
    const climber={x:wall.x,y:0,z:wall.z,kind:5,hp:100};
    assert.equal(s.economy.block(climber,1/60),.8);
    assert.equal(climber.vault,.55);
    climber.vault=.4;
    s.economy.block(climber,1/60);
    assert.equal(climber.vault,.4);
    wall.hp=.01;
    s.economy.block(climber,1/60);
    buy(5);
    assert.ok(!v.items.includes(wall));
    assert.equal(v.items.filter(a=>a.type==='wall').length,2);
    buy(3);
    const grid=get('grid');
    const e={id:7,hp:90,x:grid.x,y:0,z:grid.z,kind:0,scale:1};
    assert.ok(s.economy.block(e,1/60)<1);
    const hp=e.hp;
    assert.equal(hp,58);
    s.economy.block(e,1/60);
    assert.equal(e.hp,hp);
    buy(4);
    const turret=get('turret');
    v.phase='wave';
    s.enemies.push(e);
    s.economy.tick(1/60,{});
    assert.equal(turret.hp,turret.maxHp-1);
    assert.ok(v.events.some(ev=>ev.type==='shot' && ev.turretId===turret.id));
    assert.equal(e.hp,4);
    assert.equal(p.kills,0);
    v.time+=.19;
    s.economy.tick(1/60,{});
    assert.equal(p.kills,1);
    grid.hp=.5;
    s.economy.block({...e,hp:90,nextShock:0},1/60);
    assert.equal(grid.hp,0);
    s.economy.tick(1/60,{});
    assert.ok(!v.items.includes(grid));
    assert.equal(s.economy.block({...e,hp:90},1/60),1);
});
