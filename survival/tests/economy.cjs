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
const {createSession,SHOP,GUNS,AMMO,TRAINING,SKILL_POWER,ULT_POWER,initialRanks,skillCooldown} = runInThisContext('(()=>{'+source+
    '\nreturn {createSession,SHOP,GUNS,AMMO,TRAINING,SKILL_POWER,ULT_POWER,initialRanks,skillCooldown}})()');
function game(count=1,role=0,hero=0) {
    const players=Array.from({length:count},(_,id)=>({id,role:id||role,hero:id||hero,name:'P'+id}));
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
    const act=action=>s.step({0:{actions:[action]}});
    const buy=(i,slot)=>act('buy:'+i+(slot===undefined?'':':'+slot));
    const hold=n=>{for(let i=0;i<n;i++) s.step({0:{use:true},1:{use:true}});};
    const get=type=>v.items.find(a=>a.type===type);
    const drops=()=>v.items.filter(a=>a.type==='weapon');
    return {s,v,p,q,act,buy,hold,get,drops};
}
function move(p,{x,y,z}) {
    Object.assign(p,{x,y:y+.02,z,vx:0,vy:0,vz:0});
}
function aimAt(p,weapon) {
    const x=p.x-weapon.x,z=p.z-weapon.z;
    return {yaw:Math.atan2(x,z),pitch:Math.atan2(weapon.y-p.y-1.55,Math.hypot(x,z))};
}

test('四人在站点均可交易，远程、无效编号、余额不足、重复装备不收费',()=>{
    const {s,v,p,buy}=game(4);
    assert.ok(v.players.every(a=>a.shop));
    const initial=p.cash;
    buy(0,1); buy(2); buy(6+p.primary); buy(14); buy(SHOP.length); buy(-1);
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

test('职业、大招、个人属性均按玩家逐级购买，越级、带槽、余额不足和延迟重复的订单不收费',()=>{
    const {p,q,buy,act}=game(2);
    const ranks=initialRanks();
    assert.deepEqual(p.ranks,ranks);
    assert.notEqual(p.ranks,q.ranks);
    p.hp=73;
    p.charge=2356;
    for(const [key,{upgrades,costs}] of Object.entries(TRAINING)){
        p.cash=costs[0]-1;
        buy(upgrades[0]);
        assert.equal(p.cash,costs[0]-1);
        const budget=costs.reduce((sum,cost)=>sum+cost,0);
        p.cash=budget;
        buy(upgrades[1]);
        buy(upgrades[0],0);
        assert.equal(p.cash,budget);
        for(const [i,id] of upgrades.entries()){
            const cash=p.cash;
            buy(id);buy(id);
            ranks[key]++;
            assert.equal(p.cash,cash-costs[i]);
            assert.deepEqual(p.ranks,ranks);
        }
        assert.equal(p.cash,0);
    }
    assert.equal(p.hp,148);
    assert.equal(p.charge,2356);
    assert.deepEqual(q.ranks,initialRanks());
    act('drop');act('drop');
    assert.equal(p.gun,-1);
    assert.deepEqual(p.ranks,ranks);
    assert.deepEqual(game().p.ranks,initialRanks());
});

test('技能和大招各升九次，保留剩余冷却比例、正在生效的疾风和已有大招充能',()=>{
    const {p,act,buy}=game();
    p.cash=5000;
    act('skill');
    p.skill/=2;
    p.charge=5400;
    const active=p.buff,original=skillCooldown(p);
    assert.ok(active>0);
    for(let i=0;i<9;i++){
        const fraction=p.skill/skillCooldown(p),cash=p.cash;
        buy(TRAINING.skill.upgrades[i]);
        assert.ok(Math.abs(p.skill-(skillCooldown(p)*fraction-1/60))<1e-6);
        assert.equal(p.cash,cash-(55+15*i));
        buy(TRAINING.ult.upgrades[i]);
        assert.equal(p.cash,cash-(55+15*i)-(75+20*i));
        assert.equal(p.charge,5400);
        assert.ok(Math.abs(p.buff-(active-2*(i+1)/60))<1e-6);
    }
    assert.ok(skillCooldown(p)<original);
    assert.deepEqual([p.ranks.skill,p.ranks.ult,p.skillTree,p.ultTree],[9,9,0,0]);
});

for(const [key,powers] of Object.entries({skill:SKILL_POWER,ult:ULT_POWER})){
    const skill=key==='skill',tree=key+'Tree',other=skill?'ult':'skill';
    test((skill?'八种职业技能':'四种角色大招')+' 10 级解锁三选一，天赋订单校验归属、前置、价格和重复购买',()=>{
        const {upgrades}=TRAINING[key];
        assert.equal(upgrades.length,9);
        assert.equal(powers.length,skill?8:4);
        for(const [index,power] of powers.entries()){
            assert.equal(power.paths.length,3);
            const foreign=powers[(index+1)%powers.length];
            for(const [path,{nodes}] of power.paths.entries()){
                assert.equal(nodes.length,4);
                // Different role and hero indices expose orders checked against the wrong owner.
                const {p,buy}=skill?game(1,index,(index+1)%4):game(1,index+1,index);
                p.cash=4000;
                p.charge=2187;
                for(const id of upgrades.slice(0,-1))buy(id);
                const root=nodes[0].offer,finish=nodes[3].offer;
                const before=p.cash;
                buy(root);
                assert.deepEqual([p.ranks[key],p[tree],p.cash],[8,0,before]);
                buy(upgrades.at(-1));
                let cash=before-SHOP[upgrades.at(-1)].cost;
                buy(root,0);buy(root,1);
                for(const node of nodes.slice(1))buy(node.offer);
                assert.deepEqual([p.ranks[key],p[tree],p.cash],[9,0,cash]);
                const rightFirst=(index+path)%2;
                const order=rightFirst?[0,2,1,3]:[0,1,2,3];
                const masks=[0,1,rightFirst?5:3,7,15].map(mask=>mask<<(4*path));
                for(const [step,i] of order.entries()){
                    const id=nodes[i].offer,cost=[150,100,100,210][i];
                    buy(foreign.paths[path].nodes[i].offer);
                    if(step<3)buy(finish);
                    buy(id,0);
                    assert.deepEqual([p.cash,p[tree]],[cash,masks[step]]);
                    p.cash=cost-1;
                    buy(id);
                    assert.deepEqual([p.cash,p[tree]],[cost-1,masks[step]]);
                    p.cash=cash;
                    p.skill=skillCooldown(p)/2;
                    buy(id);
                    assert.ok(Math.abs(p.skill-(skillCooldown(p)/2-1/60))<1e-6);
                    buy(id);
                    for(const branch of power.paths)if(branch.nodes!==nodes){
                        buy(branch.nodes[0].offer);
                        buy(branch.nodes[i].offer);
                    }
                    cash-=cost;
                    assert.deepEqual([p.cash,p[tree],p.ranks[key],p.charge],[cash,masks[step+1],9,2187]);
                    assert.deepEqual([p.ranks[other],p[other+'Tree'],p.tree,p.otherTree],[0,0,0,0]);
                }
            }
        }
    });
}

test('技能和大招进阶归属本人，丢枪、阵亡与复活都保留，复活后可继续点亮',()=>{
    const {s,p,q,buy,act,get}=game(2,3,2);
    p.cash=5000;
    p.charge=2678;
    const e=SKILL_POWER[p.role].paths[2].nodes,u=ULT_POWER[p.hero].paths[1].nodes;
    for(const track of [TRAINING.skill,TRAINING.ult])for(const id of track.upgrades)buy(id);
    buy(e[0].offer);buy(e[2].offer);buy(u[0].offer);buy(u[1].offer);
    const progress=()=>[p.ranks.skill,p.ranks.ult,p.skillTree,p.ultTree,p.charge,p.cash];
    const saved=[9,9,0x500,0x30,2678,p.cash];
    assert.deepEqual(progress(),saved);
    assert.deepEqual([q.ranks.skill,q.ranks.ult,q.skillTree,q.ultTree],[0,0,0,0]);
    act('drop');act('drop');
    s.hurt(p,100,null);
    buy(e[1].offer);
    assert.ok(p.down>0);
    assert.deepEqual(progress(),saved);
    s.hurt(q,100,null);
    assert.equal(p.respawn,30);
    for(let i=0;i<1800;i++)s.step();
    assert.ok(p.hp>0&&!p.respawn);
    assert.deepEqual(progress(),saved);
    move(p,get('shop'));
    buy(e[1].offer);buy(u[2].offer);
    assert.deepEqual([p.skillTree,p.ultTree],[0x700,0x70]);
});

test('在装填碎浪时进阶快装会保留当前进度，完成时只扣一发',()=>{
    const {p,buy,act}=game(1,4);
    const g=GUNS[2];
    p.cash=2500;
    for(const id of g.upgrades)buy(id,0);
    const stock=p.reserves[g.ammoType];
    p.ammo=0;
    p.reload=g.reload/2;
    buy(g.paths[2].nodes[0].offer,0);
    assert(Math.abs(p.reload-(g.reload/1.25/2-1/60))<1e-6);
    assert.deepEqual([p.ammo,p.reserves[g.ammoType]],[0,stock]);
    for(let i=0;i<60;i++)act('idle');
    assert.deepEqual([p.ammo,p.reserves[g.ammoType]],[1,stock-1]);
});

test('四类弹药均可独立累加，交战时购买不改变弹匣或跳过换弹',()=>{
    const {s,v,p,buy}=game();
    v.left=0;
    s.step();
    assert.equal(v.phase,'wave');
    p.cash=4000;
    const totals=[...p.reserves];
    let cash=p.cash;
    p.ammo=2; p.otherAmmo=4; p.reload=1;
    assert.equal(AMMO.length,4);
    for(const [type,{offer,rounds,cost}] of AMMO.entries()){
        for(let i=0;i<10;i++)buy(offer);
        totals[type]+=10*rounds;
        cash-=10*cost;
        assert.deepEqual(p.reserves,totals);
        assert.equal(p.cash,cash);
        assert.deepEqual([p.ammo,p.otherAmmo],[2,4]);
    }
    assert.ok(Math.abs(p.reload-(1-40/60))<1e-6);
});

test('同类枪共用备弹，弹药箱和补给员不会扣减超额备弹或清除其它弹种',()=>{
    const {p,buy,get,hold,s,v}=game(1,1);
    const light=GUNS[1].ammoType;
    assert.equal(GUNS[5].ammoType,light);
    buy(AMMO[light].offer);
    buy(AMMO[GUNS[2].ammoType].offer);
    const saved=[...p.reserves];
    assert.ok(saved[light]>GUNS[1].stock+GUNS[5].stock);
    p.ammo=4; p.otherAmmo=3;
    const box=get('ammo');
    move(p,box);
    hold(50);
    assert.ok(!v.items.includes(box));
    assert.deepEqual([p.ammo,p.otherAmmo],[GUNS[1].mag,GUNS[5].mag]);
    assert.deepEqual(p.reserves,saved);
    p.role=2;
    p.ammo--;
    s.step({0:{actions:['skill']}});
    assert.equal(p.ammo,GUNS[1].mag);
    assert.deepEqual(p.reserves,saved);
});

test('主武器拒绝越级、过期购买和异枪交易，不替换弹匣或刷新开火冷却',()=>{
    const {p,q,buy,drops}=game(2);
    p.cash=4000;
    for (let gun=0;gun<5;gun++) {
        if (gun!==p.primary) buy(6+gun);
        const [second,third]=GUNS[gun].upgrades;
        const cash=p.cash;
        const ammo=p.ammo=Math.min(3,GUNS[gun].mag);
        const saved=[...p.reserves];
        p.fireDelay=.5;
        buy(third,0);
        buy(second);
        buy(second,1);
        buy(GUNS[(gun+1)%5].upgrades[0],0);
        assert.equal(p.cash,cash);
        buy(second,0);buy(second,0);
        assert.equal(p.level,1);
        assert.equal(p.cash,cash-SHOP[second].cost);
        buy(third,0);buy(third,0);
        assert.equal(p.level,2);
        assert.equal(p.cash,cash-SHOP[second].cost-SHOP[third].cost);
        assert.equal(p.ammo,ammo);
        assert.deepEqual(p.reserves,saved);
        assert.ok(p.fireDelay>.36);
    }
    buy(8);
    assert.deepEqual([p.gun,p.level],[2,0]);
    assert.deepEqual(drops().map(a=>[a.gun,a.level]),[[0,2],[1,2],[2,2],[3,2],[4,2]]);
    for(const [i,a] of drops().entries()){
        assert.ok(Math.abs(a.y)<.05);
        for(const b of drops().slice(i+1))assert.ok(Math.hypot(a.x-b.x,a.z-b.z)>1);
    }
    assert.deepEqual([q.level,q.otherLevel],[0,0]);
    const fresh=game();
    fresh.p.cash=SHOP[GUNS[0].upgrades[0]].cost-1;
    fresh.buy(GUNS[0].upgrades[0],0);
    assert.equal(fresh.p.level,0);
});

for(const [gun,g] of GUNS.entries())test(g.name+' 升至 10 级后才能三选一，分支可交换顺序，终点需全部前置',()=>{
    assert.equal(g.upgrades.length,9);
    assert.equal(g.paths.length,3);
    for(const [path,{nodes}] of g.paths.entries()){
        const {p,buy,act}=game(1,gun===6?6:gun===7?5:0);
        p.cash=100000;
        if(gun===5)act('secondary');
        else if(p.gun!==gun)buy(6+gun);
        assert.deepEqual([p.gun,p.level,p.tree],[gun,0,0]);
        assert.equal(nodes.length,4);
        const slot=p.slot,root=nodes[0].offer,finish=nodes[3].offer;
        const ammo=p.ammo,saved=[...p.reserves];
        let cash=p.cash;
        for(const [level,id] of g.upgrades.entries()){
            buy(root,slot);
            assert.deepEqual([p.cash,p.level,p.tree],[cash,level,0]);
            const {cost}=SHOP[id];
            assert.ok(cost>0);
            buy(id,slot);buy(id,slot);
            cash-=cost;
            assert.deepEqual([p.cash,p.level,p.tree],[cash,level+1,0]);
        }
        buy(root);
        buy(root,1-slot);
        buy(GUNS[(gun+1)%GUNS.length].paths[path].nodes[0].offer,slot);
        for(const node of nodes.slice(1))buy(node.offer,slot);
        assert.deepEqual([p.cash,p.tree,p.otherTree],[cash,0,0]);
        const rightFirst=(path+gun)%2;
        const order=rightFirst?[0,2,1,3]:[0,1,2,3];
        const masks=[0,1,rightFirst?5:3,7,15].map(mask=>mask<<(path*4));
        for(const [step,index] of order.entries()){
            if(step>0&&step<3)buy(finish,slot);
            const id=nodes[index].offer,{cost}=SHOP[id];
            assert.ok(cost>0);
            assert.deepEqual([p.cash,p.tree],[cash,masks[step]]);
            p.cash=cost-1;
            buy(id,slot);
            assert.deepEqual([p.cash,p.tree],[cost-1,masks[step]]);
            p.cash=cash;
            buy(id,slot);buy(id,slot);
            cash-=cost;
            for(const other of g.paths)if(other.nodes!==nodes){
                buy(other.nodes[0].offer,slot);
                buy(other.nodes[index].offer,slot);
            }
            assert.deepEqual([p.cash,p.level,p.tree,p.otherTree],[cash,9,masks[step+1],0]);
        }
        assert.equal(p.ammo,ammo);
        assert.deepEqual(p.reserves,saved);
    }
});

test('近战武器限对应职业购买，队友可以捡起并继续升级',()=>{
    for(const [role,gun,offer] of [[6,6,12],[5,7,13]]){
        const {s,p,q,buy,drops}=game(2,role);
        const other=offer===12?13:12;
        assert.equal(p.gun,gun);
        p.cash=800;
        buy(other);buy(offer);
        assert.equal(p.cash,800);
        const [second,third]=GUNS[gun].upgrades;
        buy(third,0);buy(second,0);buy(second,0);
        assert.equal(p.level,1);
        buy(6);buy(third,0);buy(other);
        assert.equal(p.gun,0);
        assert.equal(p.cash,800-SHOP[second].cost-SHOP[6].cost);
        const [weapon]=drops();
        move(q,p);
        q.cash=SHOP[third].cost;
        s.step({1:{...aimAt(q,weapon),actions:['take:'+weapon.id]}});
        assert.deepEqual([q.gun,q.level],[gun,1]);
        s.step({1:{actions:['buy:'+third+':0']}});
        assert.deepEqual([q.level,q.cash],[2,0]);
        buy(offer);
        assert.deepEqual([p.primary,p.gun,p.level,p.ammo],[gun,gun,0,0]);
    }
    const {p,buy}=game();
    buy(12);buy(13);
    assert.deepEqual([p.primary,p.cash],[0,150]);
});

test('手枪在副槽进阶，购买替换和拾取保留原枪天赋，回购的是初始手枪',()=>{
    const {s,p,buy,act,drops}=game();
    p.cash=10000;
    p.ammo=8; p.otherAmmo=4;
    buy(GUNS[0].upgrades[0],0);
    for(const i of GUNS[5].upgrades)buy(i,1);
    const {nodes}=GUNS[5].paths[1];
    buy(nodes[0].offer,1);
    assert.deepEqual([p.gun,p.ammo,p.level,p.tree,p.otherAmmo,p.otherLevel,p.otherTree],[0,8,1,0,4,9,0x10]);
    act('secondary');
    assert.deepEqual([p.gun,p.ammo,p.level,p.tree,p.otherAmmo,p.otherLevel,p.otherTree],[5,4,9,0x10,8,1,0]);
    buy(9);
    const [pistol]=drops();
    assert.deepEqual([pistol.gun,pistol.ammo,pistol.level,pistol.tree],[5,4,9,0x10]);
    const cash=p.cash;
    buy(nodes[1].offer,1);
    assert.equal(p.cash,cash);
    assert.deepEqual([p.primary,p.secondary,p.slot,p.level,p.tree,p.otherLevel],[0,3,1,0,0,1]);
    const saved=[...p.reserves];
    s.step({0:aimAt(p,pistol)});
    assert.equal(p.pickup,pistol.id);
    assert.match(p.interact,/替换副武器/);
    act('take:'+pistol.id);
    assert.deepEqual([p.primary,p.secondary,p.ammo,p.level,p.tree,p.otherAmmo,p.otherLevel],[0,5,4,9,0x10,8,1]);
    assert.deepEqual(drops().map(a=>a.gun),[3]);
    assert.deepEqual(p.reserves,saved);
    buy(nodes[1].offer,1);
    assert.equal(p.tree,0x30);
    act('drop');
    assert.deepEqual([p.gun,p.primary,p.secondary,p.tree,p.otherTree],[0,0,-1,0,0]);
    buy(14);
    assert.deepEqual([p.primary,p.secondary,p.level,p.tree,p.ammo,p.otherLevel],[0,5,0,0,GUNS[5].mag,1]);
    assert.deepEqual(drops().map(a=>[a.gun,a.tree]),[[3,0],[5,0x30]]);
});

test('连续丢枪至空手后可先囤备弹，瞄准并按 F 捡回两把枪，空位优先且不复制备弹',()=>{
    const {s,p,act,buy,drops}=game();
    p.ammo=7; p.otherAmmo=2;
    buy(GUNS[0].upgrades[0],0);
    act('drop');
    assert.deepEqual([p.primary,p.secondary,p.gun,p.ammo],[-1,5,5,2]);
    act('drop');act('drop');act('fire');act('reload');act('swap');
    assert.deepEqual([p.primary,p.secondary,p.gun,p.ammo,p.shotNumber],[-1,-1,-1,0,0]);
    const saved=[...p.reserves],type=GUNS[0].ammoType;
    buy(AMMO[type].offer);
    saved[type]+=AMMO[type].rounds;
    assert.deepEqual(p.reserves,saved);
    s.economy.refresh();
    const [first,second]=drops();
    assert.equal(drops().length,2);
    act('take:'+first.id);
    assert.equal(p.gun,-1,'平视不能拾取');
    s.step({0:{...aimAt(p,first),actions:['take:'+second.id]}});
    assert.equal(p.pickup,first.id);
    assert.equal(p.gun,-1,'不能用错误的物品编号拾取');
    for(const weapon of [first,second]){
        s.step({0:aimAt(p,weapon)});
        assert.equal(p.pickup,weapon.id);
        assert.match(p.interact,/拾取/);
        act('take:'+weapon.id);
        assert.equal(p.gun,weapon.gun);
        assert.deepEqual(p.reserves,saved);
    }
    assert.deepEqual([p.primary,p.secondary,p.ammo,p.level,p.otherAmmo,p.otherLevel],[0,5,2,0,7,1]);
    assert.deepEqual(drops(),[]);
});

test('同帧争抢同一掉落物只转移一次，过期请求不能交换新掉落物',()=>{
    const {s,p,q,drops}=game(2);
    q.ammo=9;
    s.step({1:{actions:['drop']}});
    const [target]=drops();
    move(p,q);
    const cash=[p.cash,q.cash],stock=[[...p.reserves],[...q.reserves]];
    const request=player=>({...aimAt(player,target),actions:['take:'+target.id]});
    const input={0:request(p),1:request(q)};
    s.step(input);
    s.step(input);
    assert.equal([p,q].filter(a=>a.gun===1&&a.ammo===9).length,1);
    assert.ok(!drops().includes(target));
    assert.deepEqual([p.primary,q.primary,...drops().map(a=>a.gun)].filter(g=>g>=0).sort(),[0,1]);
    assert.deepEqual([p.cash,q.cash],cash);
    assert.deepEqual([p.reserves,q.reserves],stock);
});

test('同型号双持可分别选择路线，转交时弹匣、等级和天赋随枪，个人备弹不转移',()=>{
    const {s,p,q,act,buy,drops}=game(2,1);
    p.cash=10000;
    p.ammo=9; q.ammo=4;
    const saved=[[...p.reserves],[...q.reserves]];
    act('secondary');
    act('drop');
    move(q,p);
    s.step({1:{actions:['drop']}});
    const weapon=drops().find(a=>a.gun===1);
    s.step({0:{...aimAt(p,weapon),actions:['take:'+weapon.id]}});
    assert.deepEqual([p.primary,p.secondary,p.slot],[1,1,1]);
    const {upgrades,paths}=GUNS[1];
    for(const index of upgrades)buy(index,0);
    buy(paths[0].nodes[0].offer,0);
    buy(upgrades[0],1);
    assert.deepEqual([p.ammo,p.level,p.tree,p.otherAmmo,p.otherLevel,p.otherTree],[4,1,0,9,9,1]);
    for(const index of upgrades.slice(1))buy(index,1);
    buy(paths[2].nodes[0].offer,1);
    buy(paths[2].nodes[2].offer,1);
    buy(paths[0].nodes[1].offer,0);
    act('primary');
    assert.deepEqual([p.ammo,p.level,p.tree,p.otherAmmo,p.otherLevel,p.otherTree],[9,9,3,4,9,0x500]);
    act('drop');
    const rifle=drops().find(a=>a.gun===1);
    assert.deepEqual([p.ammo,p.tree,p.otherTree],[4,0x500,0]);
    assert.deepEqual([rifle.ammo,rifle.level,rifle.tree],[9,9,3]);
    s.step({1:{...aimAt(q,rifle),actions:['take:'+rifle.id]}});
    assert.deepEqual([q.gun,q.ammo,q.level,q.tree],[1,9,9,3]);
    const next=paths[0].nodes[2].offer;
    q.cash=SHOP[next].cost;
    s.step({1:{actions:['buy:'+next+':0']}});
    assert.deepEqual([q.cash,q.tree,p.tree],[0,7,0x500]);
    assert.deepEqual([p.reserves,q.reserves],saved);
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
    assert.equal(p.cash,1200-SHOP[10].cost-2*SHOP[0].cost-2*SHOP[1].cost-SHOP[2].cost-4*SHOP[11].cost);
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
    const {cash}=p;
    s.hurt(q,100,null);
    p.reserves[GUNS[p.gun].ammoType]=0;
    buy(0);
    assert.equal(p.reserves[GUNS[p.gun].ammoType],SHOP[0].rounds);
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
