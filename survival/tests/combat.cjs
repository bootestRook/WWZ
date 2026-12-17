// node --test survival/tests/combat.cjs
const {test} = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {join} = require('node:path');
const {runInThisContext} = require('node:vm');
const scripts = ['catalog.js','trace.js','combat.js'].map(f => readFileSync(join(__dirname,'../sim',f),'utf8'));
const {createCombat,createTrace,predictTrigger,GUNS,ROLES} = runInThisContext('(()=>{' + scripts.join('\n') + '\nreturn {createCombat,createTrace,predictTrigger,GUNS,ROLES}})()');

function actor(role=0,id=0) {
    const gun = ROLES[role].weapon;
    return {id,role,gun,primary:gun,ammo:GUNS[gun].mag,stock:GUNS[gun].stock,
        x:0,y:0,z:0,yaw:0,pitch:0,vx:0,vz:0,grounded:true,hp:100,down:0,
        med:1,saves:0,shield:0,reload:0,buff:0,skill:0};
}
const foe = (z,x=0) => ({x,y:0,z,scale:1,hp:100,hit:0,stun:0,yaw:Math.PI});
function game(role) {
    const p = actor(role);
    const v = {players:[p],events:[],items:[],gate:100};
    const s = {
        v, enemies:[], emit:e=>v.events.push(e), rand:()=>0,
        trace:createTrace([]),
        clear:()=>true,
        revive(a,hp){a.hp=hp;a.down=0;},
        horde:{
            damage(e,amount){e.hp-=amount; return e.hp<=0;},
            near(x,z,r){return s.enemies.filter(e=>e.hp>0 && Math.hypot(e.x-x,e.z-z)<=r);}
        }
    };
    const combat = createCombat(s);
    const tick = (actions=[],fire=false) => combat.tick(p,{actions,fire},1/60);
    function advance(n,fire=false) {for (let i=0;i<n;i++) tick([],fire);}
    const shots = ()=>v.events.filter(e=>e.type==='shot');
    return {p,v,s,combat,tick,advance,shots};
}
test('射线穿过隔离网，由近及远处理穿透，墙后与背后目标不命中', () => {
    const {p,s,tick,shots,advance} = game();
    const behind=foe(1), first=foe(-3), second=foe(-9), third=foe(-20);
    s.enemies.push(behind,third,second,first);
    p.pitch=-.043;
    const panel = z=>({shapes:[{m:[1,0,0,0,1,0,0,0,1,0,1,z],size:[5,3,.1]}]});
    s.trace=createTrace([{mesh:'EvacNet',...panel(-1)},panel(-7)]);
    tick(['fire']);
    assert.ok(first.hp<100);
    assert.deepEqual([behind.hp,second.hp,third.hp],[100,100,100]);
    assert.equal(shots()[0].head,true);
    advance(12);
    first.hp=100;
    s.trace.remove(1);
    tick(['fire']);
    assert.ok(first.hp<100 && second.hp<100);
    assert.equal(third.hp,100);
    assert.equal(behind.hp,100);
    advance(12);
    s.trace=createTrace([panel(-1)]);
    tick(['fire']);
    assert.equal(shots().at(-1).hit,false);
    assert.equal(p.ammo,GUNS[0].mag-3);
});
test('上方俯视和水平转向按相机角度命中，倒地目标不会重复命中', () => {
    const {p,s,tick,shots,advance} = game();
    const a=foe(0,-5), b=foe(0);
    s.enemies.push(a,b);
    b.hp = 0;
    p.yaw=Math.PI/2;
    p.pitch=-.08;
    tick(['fire']);
    assert.ok(a.hp<100 && shots()[0].tx < -4);
    advance(20);
    p.y=8;
    p.pitch=-Math.PI/2;
    b.hp=100;
    tick(['fire']);
    assert.ok(b.hp<100 && shots()[1].ty>0);
    b.hp=0;
    advance(20);
    tick(['fire']);
    assert.equal(shots()[2].hit,false);
});
test('连发频率与时间一致，半自动按住只发一次，短按可缓存', () => {
    const {p,combat,tick,advance,shots} = game();
    advance(120,true);
    assert.equal(shots().length,Math.ceil(2/GUNS[0].interval));
    combat.equip(p,3);
    advance(30);
    advance(90,true);
    const count=shots().length;
    assert.equal(p.ammo,GUNS[3].mag-1);
    tick(['fire']);
    advance(11);
    tick(['fire']);
    advance(10);
    assert.equal(shots().length,count+2);
});
test('快速点按只排队一发，按实际开火帧确认，连点不绕过原射速', () => {
    const {p,combat,shots} = game(2);
    const g=GUNS[p.gun];
    const step=(seq,click)=>combat.tick(p,{seq,actions:click?['fire']:[]},1/60);
    assert.equal(p.fireDelay,0);
    const next=Math.ceil(g.interval*60);
    for(let i=0;i<=next+20;i++) {
        step(i,i<2);
        assert.ok(p.fireDelay>=0);
    }
    assert.deepEqual(shots().map(e=>e.seq),[0,next]);
    assert.equal(p.ammo,g.mag-2);
    assert.equal(p.fireDelay,0);
    for(let i=0;i<120;i++)step(i+100,true);
    const seq=shots().slice(2).map(e=>e.seq);
    assert.deepEqual(seq,Array.from({length:Math.ceil(2/g.interval)},(_,i)=>100+Math.ceil(i*g.interval*60-1e-7)));
});
test('切枪首帧点击在拔出后开火一次，再次切枪或交互会取消旧输入', () => {
    const {p,combat,tick,advance,shots}=game();
    tick(['secondary','fire']);
    assert.equal(p.fireDelay,.21);
    advance(12);
    assert.equal(shots().length,0);
    combat.tick(p,{seq:53,aim:true},1/60);
    assert.deepEqual(shots().map(e=>[e.gun,e.seq]),[[5,53]]);
    assert.equal(p.ammo,GUNS[5].mag-1);
    assert.ok(p.aim);
    tick(['primary','fire']);
    tick(['secondary']);
    advance(25);
    tick(['primary','fire']);
    p.progress=.25;
    combat.tick(p,{use:true},1/60);
    advance(25);
    assert.equal(shots().length,1);
    assert.equal(p.ammo,GUNS[0].mag);
});
test('换弹打断当帧恢复瞄准，保留备弹，按住连射也能主动装填', () => {
    const {p,combat,tick,advance,shots}=game();
    p.ammo=5;
    tick(['reload']);
    advance(16);
    combat.tick(p,{seq:17,actions:['fire'],aim:true,fire:true},1/60);
    assert.deepEqual([p.reload,p.aim,p.ammo,p.stock],[0,true,4,GUNS[0].stock]);
    assert.equal(shots()[0].seq,17);
    advance(6,true);
    tick(['reload'],true);
    assert.ok(p.reload>0);
    assert.equal(shots().length,1);
    tick(['melee']);
    assert.deepEqual([p.reload,p.ammo,p.stock],[0,4,GUNS[0].stock]);
    tick(['fire']);
    advance(35);
    assert.equal(shots().length,1);
});
test('换弹末段点按将请求保留到装填完成，不退回旧弹匣',()=>{
    for(const ammo of [0,18]){
        const {p,tick,advance,shots}=game();
        p.ammo=ammo;
        tick(['reload']);
        advance(100);
        tick(['fire']);
        assert.ok(p.reload>0);
        assert.equal(shots().length,0);
        advance(12);
        assert.equal(shots().length,1);
        assert.deepEqual([p.ammo,p.stock],[31,GUNS[0].stock-(32-ammo)]);
    }
});
test('慢速枪的剩余间隔不能靠换枪或装填打断缩短，首发输入不丢失', () => {
    for(const action of ['reload','secondary']) {
        const {p,tick,advance,shots}=game(4);
        const next=Math.ceil(GUNS[p.gun].interval*60);
        tick(['fire']);
        tick([action]);
        tick(['fire']);
        advance(next-3);
        assert.equal(shots().length,1);
        tick();
        assert.deepEqual(shots().map(e=>e.gun),[2,action==='reload'?2:5]);
        advance(45);
        assert.equal(shots().length,2);
    }
});
test('空弹匣装填期间点按不能刷弹，仅尾段输入能在完成当帧开火', () => {
    const {p,tick,advance,shots}=game();
    p.ammo=0;
    p.stock=3;
    tick();
    tick(['fire']);
    advance(100);
    assert.deepEqual([p.ammo,p.stock,shots().length],[0,3,0]);
    tick(['fire']);
    advance(5);
    assert.deepEqual([p.ammo,p.stock,shots().length],[0,3,0]);
    tick();
    assert.deepEqual([p.ammo,p.stock,p.reload,shots().length],[2,0,0,1]);
    advance(40);
    assert.equal(shots().length,1);
});
test('重放快照与主机逐帧一致，包含技能加速、切枪、近战和换弹', () => {
    const {p,combat,shots}=game();
    let replica={...p};
    const events={0:['skill','fire'],35:['reload'],40:['fire'],62:['swap','fire'],
        97:['reload'],115:['fire'],149:['melee'],165:['primary'],268:['swap']};
    for(let seq=0;seq<500;seq++) {
        if(seq%17===0)replica=JSON.parse(JSON.stringify(p));
        const input={seq,aim:seq%7!==2,fire:seq<35||seq>180,actions:events[seq]||[]};
        const fired=predictTrigger(replica,input,1/60);
        combat.tick(p,input,1/60);
        assert.equal(fired,shots().at(-1)?.seq===seq);
        assert.deepEqual(replica,p);
    }
});
test('换弹完成才扣备弹，切换和换购保留另一把的库存，补给仅消耗一次', () => {
    const {p,combat,tick,advance} = game();
    p.ammo=4;
    p.stock=6;
    tick(['reload']);
    advance(20);
    assert.ok(p.reload>0);
    tick(['secondary']);
    assert.equal(p.reload,0);
    assert.equal(p.gun,5);
    p.ammo=1;
    p.stock=2;
    tick(['primary']);
    assert.deepEqual([p.ammo,p.stock],[4,6]);
    tick(['reload']);
    advance(150);
    assert.deepEqual([p.ammo,p.stock],[10,0]);
    tick(['swap']);
    combat.equip(p,2);
    assert.equal(p.gun,2);
    tick(['swap']);
    assert.deepEqual([p.gun,p.ammo,p.stock],[5,1,2]);
    tick(['swap']);
    assert.equal(combat.refill(p),true);
    assert.equal(combat.refill(p),false);
    tick(['swap']);
    assert.deepEqual([p.ammo,p.stock],[GUNS[5].mag,GUNS[5].stock]);
});
test('空弹匣自动装填，散射每次只消耗一发并发出一次反馈', () => {
    const {p,s,tick,shots,advance} = game(4);
    s.enemies.push(foe(-4),foe(-4,.42));
    p.pitch=-.115;
    p.ammo=1;
    tick(['fire']);
    assert.equal(p.ammo,0);
    assert.equal(shots().length,1);
    assert.ok(s.enemies[0].hp<100 && s.enemies[1].hp<100);
    advance(36);
    assert.ok(p.reload>0);
    advance(145);
    assert.equal(p.stock,GUNS[2].stock-p.ammo);
    assert.equal(p.ammo,GUNS[2].mag);
});
test('大群空间分段与全扫描一致，跨边界无重复，墙角保留边缘散射', () => {
    function run(indexed,role) {
        const {p,s,tick,shots}=game(role);
        const targets=[foe(-15),foe(-31),foe(-47),foe(-63),foe(-15,-.25)];
        for(const e of targets)e.hp=1000;
        s.enemies.push(...targets);
        if(indexed)for(let i=0;i<800;i++)s.enemies.push(foe(-i,60));
        // A tiny occluder blocks the central ray but not the rest of the cone.
        if(role===4)s.trace.shot=(x,y,z,dx,dy)=>Math.hypot(dx,dy)<.001 ? 3 : 180;
        p.pitch=0;
        tick(['fire']);
        assert.ok(shots()[0].hit);
        return targets.map(e=>1000-e.hp);
    }
    for(const role of [0,2,4])assert.deepEqual(run(true,role),run(false,role));
});
test('目标精确重叠时空间索引倒序不改变命中对象或顺序', () => {
    const {s,tick}=game();
    for(let i=1;i<=600;i++)s.enemies.push({...foe(-3),id:i});
    const near=s.horde.near, hits=[];
    s.horde.near=(...a)=>near(...a).reverse();
    s.horde.damage=e=>hits.push(e.id);
    tick(['fire']);
    assert.deepEqual(hits,[1,2]);
});
test('双线千人潮中电脑队友每 1.5 秒至多连锁八人，真人维持十二人', () => {
    const {s,p,v,tick,advance}=game();
    p.bot=true;
    for(let i=0;i<18;i++)s.enemies.push({...foe(-3-i*.1),hp:1000});
    const pulses=()=>v.events.filter(e=>e.type==='pulse');
    const fire=time=>{v.time=time;advance(10);tick(['fire']);};
    v.flank={index:2};
    fire(0);
    v.surge=true;
    v.flank=null;
    fire(1);
    assert.equal(pulses().length,0);
    v.flank={index:2};
    fire(2);
    fire(3.49);
    assert.deepEqual(pulses().map(e=>e.hits.length/3),[8]);
    fire(3.5);
    p.bot=false;
    v.flank=null;
    fire(5);
    fire(5.38);
    assert.deepEqual(pulses().map(e=>e.hits.length/3),[8,8,12,12]);
});
test('医疗兵救起倒地队友，不能复活已出局队员或重复消耗冷却与物资', () => {
    const {p,v,tick} = game(1);
    const down=actor(2,1), dead=actor(3,2);
    v.players.push(down,dead);
    tick(['skill','med']);
    assert.equal(p.med,1);
    assert.equal(p.skill,0);
    p.hp=10;
    down.hp=dead.hp=0;
    down.down=9;
    tick(['skill','skill']);
    assert.deepEqual([p.hp,down.hp,down.down,dead.hp],[65,45,0,0]);
    assert.equal(p.saves,1);
    assert.equal(p.skill,ROLES[1].cool);
    tick(['skill']);
    assert.equal(p.hp,65);
    tick(['med']);
    assert.equal(p.med,0);
    assert.equal(p.hp,100);
});
test('突击、补给、工程和护盾技能效果与失败时冷却', () => {
    const a=game(0);
    a.tick(['skill']);
    a.advance(60,true);
    assert.ok(a.shots().length>12);
    a.tick(['reload']);
    a.advance(72);
    assert.equal(a.p.ammo,GUNS[0].mag);
    const b=game(2), ally=actor(1,1);
    b.v.players.push(ally);
    b.tick(['skill']);
    assert.equal(b.p.skill,0);
    ally.stock=0;
    b.tick(['skill']);
    assert.equal(ally.stock,GUNS[ally.gun].stock);
    const c=game(3);
    c.v.gate=70;
    c.v.items.push({hp:12,maxHp:100},{hp:0,maxHp:100});
    c.tick(['skill']);
    c.tick(['skill']);
    assert.deepEqual([c.v.gate,...c.v.items.map(o=>o.hp)],[90,62,0]);
    const d=game(5);
    d.tick(['skill']);
    assert.equal(d.p.shield,100);
});
test('区域伤害、近战与无人机均受遮挡限制', () => {
    for (const role of [4,6,7]) {
        const {p,s,tick,advance,shots}=game(role);
        const a=foe(-2),b=foe(-2,1.8);
        s.enemies.push(a,b);
        s.clear=(_,e)=>e===a;
        tick(['skill']);
        assert.ok(a.hp<100 && b.hp===100);
        if (role===6) {
            assert.ok(a.stun>0 && a.repel>0);
            tick(['melee']);
            assert.ok(a.hp<=0 && b.hp===100);
        }
        if (role===7) {
            advance(60);
            assert.equal(shots().length,2);
            assert.equal(shots()[0].drone,true);
            assert.equal(p.ammo,GUNS[p.gun].mag);
        }
    }
});
