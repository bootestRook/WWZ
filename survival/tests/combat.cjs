// node --test survival/tests/combat.cjs
const {test} = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {join} = require('node:path');
const {runInThisContext} = require('node:vm');
const scripts = ['catalog.js','trace.js','combat.js'].map(f => readFileSync(join(__dirname,'../sim',f),'utf8'));
const {createCombat,createTrace,predictTrigger,GUNS,ROLES,reserve,weaponSlot,initTrigger,weaponConfig,
    skillPower,skillCooldown,SKILL_POWER} = runInThisContext('(()=>{' + scripts.join('\n') +
    '\nreturn {createCombat,createTrace,predictTrigger,GUNS,ROLES,reserve,weaponSlot,initTrigger,weaponConfig,'+
    'skillPower,skillCooldown,SKILL_POWER}})()');

function actor(role=0,id=0) {
    const gun = ROLES[role].weapon;
    return {id,role,gun,primary:gun,ammo:GUNS[gun].mag,
        x:0,y:0,z:0,yaw:0,pitch:0,vx:0,vz:0,grounded:true,hp:100,down:0,
        med:1,saves:0,shield:0,reload:0,buff:0,skill:0};
}
const foe = (z,x=0) => ({x,y:0,z,kind:0,scale:1,hp:100,hit:0,stun:0,yaw:Math.PI});
const weapon = (gun,level=0,tree=0) => ({gun,ammo:GUNS[gun].mag,level,tree});
function game(role) {
    const p = actor(role);
    const v = {players:[p],events:[],items:[],gate:100,phase:'wave'};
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
// Horizontal shots from the front or side, measured in actor-local units.
function poseShot(enemy,x,y,side=false) {
    const {p,s,tick,shots}=game();
    const e={...foe(-8),id:3,...enemy};
    s.v.infectedHp=[];
    s.v.infectedHp[e.kind]=100;
    s.enemies.push(e);
    p.y=e.y+y*e.scale-1.66;
    if (side) {
        p.x=8; p.yaw=Math.PI/2; p.z=e.z+x*e.scale;
    } else p.x=-x*e.scale;
    tick(['fire']);
    return shots()[0];
}
test('爬墙、翻越、扑跃、冲刺和吐息跟随头位，伏低时站姿头位让空',()=>{
    for (const [kind,action,reach,height] of [
        [5,1.4,.21,1.52],[0,2.88,.48,1.15],[1,3.65,-.13,1.55],
        [2,4.28,.54,1],[2,4.6,.61,1.20],[3,5.20,.50,1.20],[3,5.75,.49,1.37],
        [4,6.9,.50,1.30],[0,7.5,.03,1.45],[0,8.5,.54,1.05]
    ]) {
        const e={kind,action,scale:kind===2?.92:kind===3?1.34:1,y:2.8};
        assert.ok(poseShot(e,reach,height,true).head,'侧面 '+action);
        if (height<1.25) assert.equal(poseShot(e,0,1.55).hit,false,'站姿 '+action);
    }
});
test('撼地者和沉锚举臂后俯身砸地，头部命中跟随身高和动作降低',()=>{
    for (const [kind,scale] of [[17,1.47],[24,2.18]]) {
        const e={kind,scale,action:3.76};
        assert.ok(poseShot(e,-.13,1.55,true).head);
        e.action=3.999;
        assert.ok(poseShot(e,.644,.76,true).head);
        assert.equal(poseShot(e,0,1.55).hit,false);
    }
});
test('爬出低洞的普通感染者贴地可爆头，起身前命中区不挡高处子弹',()=>{
    for (const scale of [.94,1.06]) {
        const e={kind:0,action:4.5,scale};
        assert.ok(poseShot(e,.72,.5,true).head);
        assert.ok(poseShot(e,.30,.43,true).hit);
        assert.ok(poseShot(e,-.21,.32,true).hit);
        assert.equal(poseShot(e,0,.91).hit,false);
        assert.equal(poseShot(e,0,1.5).hit,false);
        for (const [action,z,y] of [[4.74,.696,.67],[4.83,.63,.865],[4.91,.48,1.154],[4.999,.345,1.49]])
            assert.ok(poseShot({...e,action},z,y,true).head,'起身 '+action);
    }
});
test('出口上方的实墙挡弹，只有探出下沿的头部能被射中',()=>{
    const {p,s,tick,shots,advance}=game();
    const e={...foe(-9.02),id:1,action:4.0};
    s.enemies.push(e);
    // The wall ends at -8 m. A shutter in front covers everything above .9 m.
    const block=(y,z,h,d)=>({shapes:[{m:[1,0,0,0,1,0,0,0,1,0,y,z],size:[3,h,d]}]});
    s.trace=createTrace([block(1.5,-9,3,2),block(1.9,-7.9,2,.2)]);
    p.pitch=Math.atan2(.5-1.66,7.77);
    tick(['fire']);
    assert.equal(shots().at(-1).hit,false);
    advance(12);
    // A steep angle at the door puts the shutter between the player and the face.
    Object.assign(e,{z:-8.70,action:4.15});
    p.z=-7.52;
    p.pitch=Math.atan2(.5-1.66,.48);
    tick(['fire']);
    assert.equal(shots().at(-1).hit,false);
    assert.ok(Math.abs(shots().at(-1).tz+7.8)<.001);
    advance(12);
    Object.assign(e,{z:-8.47,action:4.25});
    p.z=0;
    p.pitch=Math.atan2(.5-1.66,7.77);
    tick(['fire']);
    assert.ok(shots().at(-1).head);
    assert.ok(shots().at(-1).tz>-8);
});
test('肩甲与裂囊能命中，腿部保持正常宽度，单侧骨盾破损后不再挡枪',()=>{
    const charger={kind:3,scale:1.34}, sac={kind:6,scale:1.13}, shield={kind:7,scale:1.18};
    assert.ok(poseShot(charger,.40,1.28).hit);
    assert.equal(poseShot(charger,.40,.4).hit,false);
    assert.ok(poseShot(sac,.46,1,true).hit);
    assert.equal(poseShot(sac,.46,.4,true).hit,false);
    const strike=poseShot(shield,.4,1.11);
    assert.ok(strike.hit && !strike.head);
    assert.equal(strike.impacts.length,5);
    assert.equal(poseShot(shield,-.4,1.11).hit,false);
    assert.equal(poseShot({...shield,hp:55},.4,1.11).hit,false);
    assert.ok(poseShot(shield,0,1.54).head);
});
test('连发频率与时间一致，半自动按住只发一次，短按可缓存', () => {
    const {p,combat,tick,advance,shots} = game();
    advance(120,true);
    assert.equal(shots().length,Math.ceil(2/GUNS[0].interval));
    combat.equip(p,0,weapon(3));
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
    for(let i=0;i<=next*2;i++) {
        step(i,i===0 || i===next-4 || i===next-3);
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
    assert.deepEqual([p.reload,p.aim,p.ammo,reserve(p)],[0,true,4,GUNS[0].stock]);
    assert.equal(shots()[0].seq,17);
    advance(5,true);
    tick(['reload'],true);
    assert.ok(p.reload>0);
    assert.equal(shots().length,1);
    tick(['melee']);
    assert.deepEqual([p.reload,p.ammo,reserve(p)],[0,4,GUNS[0].stock]);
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
        assert.deepEqual([p.ammo,reserve(p)],[GUNS[0].mag-1,GUNS[0].stock-(GUNS[0].mag-ammo)]);
    }
});
test('慢速枪的剩余间隔不能靠换枪或装填打断缩短，首发输入不丢失', () => {
    for(const action of ['reload','secondary']) {
        const {p,tick,advance,shots}=game(2);
        const next=Math.ceil(GUNS[p.gun].interval*60);
        tick(['fire']);
        tick([action]);
        tick(['fire']);
        advance(next-3);
        assert.equal(shots().length,1);
        tick();
        assert.deepEqual(shots().map(e=>e.gun),[3,action==='reload'?3:5]);
        advance(45);
        assert.equal(shots().length,2);
    }
});
test('空弹匣装填期间点按不能刷弹，仅尾段输入能在完成当帧开火', () => {
    const {p,tick,advance,shots}=game();
    p.ammo=0;
    p.reserves[GUNS[p.gun].ammoType]=3;
    tick();
    tick(['fire']);
    advance(100);
    assert.deepEqual([p.ammo,reserve(p),shots().length],[0,3,0]);
    tick(['fire']);
    advance(5);
    assert.deepEqual([p.ammo,reserve(p),shots().length],[0,3,0]);
    tick();
    assert.deepEqual([p.ammo,reserve(p),p.reload,shots().length],[2,0,0,1]);
    advance(40);
    assert.equal(shots().length,1);
});
test('重放快照与主机逐帧一致，包含技能加速、切枪、近战和换弹', () => {
    const {p,combat,shots}=game();
    let replica=structuredClone(p);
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
    p.reserves[GUNS[p.gun].ammoType]=6;
    tick(['reload']);
    advance(20);
    assert.ok(p.reload>0);
    tick(['secondary']);
    assert.equal(p.reload,0);
    assert.equal(p.gun,5);
    p.ammo=1;
    p.reserves[GUNS[p.gun].ammoType]=2;
    tick(['primary']);
    assert.deepEqual([p.ammo,reserve(p)],[4,6]);
    tick(['reload']);
    advance(150);
    assert.deepEqual([p.ammo,reserve(p)],[10,0]);
    tick(['swap']);
    combat.equip(p,0,weapon(2));
    assert.equal(p.gun,2);
    tick(['swap']);
    assert.deepEqual([p.gun,p.ammo,reserve(p)],[5,1,2]);
    tick(['swap']);
    assert.equal(combat.refill(p),true);
    assert.equal(combat.refill(p),false);
    tick(['swap']);
    assert.deepEqual([p.ammo,reserve(p)],[GUNS[5].mag,GUNS[5].stock]);
});
test('飞鱼和微光共用轻型弹，分别装填，队伍补给保留超额储备',()=>{
    const {p,combat,tick,advance}=game(1);
    const total=GUNS[1].stock+GUNS[5].stock;
    assert.equal(reserve(p),total);
    p.ammo-=3;
    p.otherAmmo-=2;
    tick(['reload']);
    advance(100);
    tick(['secondary']);
    assert.deepEqual([p.ammo,reserve(p)],[10,total-3]);
    tick(['reload']);
    advance(100);
    assert.equal(reserve(p,1),total-5);
    assert(combat.refill(p));
    assert.equal(reserve(p),total);
    p.reserves[GUNS[5].ammoType]+=500;
    p.ammo=1;
    assert(combat.refill(p));
    assert.deepEqual([p.ammo,reserve(p)],[12,total+500]);
    assert(!combat.refill(p));
});
test('同款枪分别保留弹匣、等级和天赋，空槽跳过切换，空手仅可近战或施放技能',()=>{
    const {p,combat,tick,advance,shots,v}=game();
    p.ammo=3;
    const spare={gun:0,ammo:7,level:9,tree:15};
    combat.equip(p,1,spare);
    const stock=p.reserves.slice();
    tick(['primary']);
    assert.deepEqual(weaponSlot(p,0),{gun:0,ammo:3,level:0,tree:0});
    assert.deepEqual(weaponSlot(p,1),spare);
    tick(['reload']);
    assert(p.reload>0);
    combat.equip(p,0,null);
    tick(['swap','primary']);
    assert.deepEqual([p.slot,p.gun,p.ammo,p.level,p.tree,p.reload],[1,0,7,9,15,0]);
    combat.equip(p,1,null);
    combat.tick(p,{aim:true,fire:true,actions:['reload','swap','skill','melee']},1/60);
    advance(100,true);
    assert.deepEqual([p.slot,p.gun,p.ammo,p.level,p.tree,p.otherTree,p.aim,p.reload],[0,-1,0,0,0,0,false,0]);
    assert(p.skill>0 && v.events.some(e=>e.type==='melee' && e.quick));
    assert.equal(shots().length,0);
    assert.deepEqual(p.reserves,stock);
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
    assert.equal(reserve(p),GUNS[2].stock-p.ammo);
    assert.equal(p.ammo,GUNS[2].mag);
});
test('碎浪每发同帧开始单发装填，按住不会连发，连续点按也只能在装填后开火',()=>{
    for(const spam of [false,true]) {
        const {p,v,combat,shots}=game(4);
        assert.equal(p.ammo,1);
        p.reserves[GUNS[p.gun].ammoType]=2;
        const frames=Math.round(GUNS[2].reload*60);
        assert.equal(frames,144);
        for(let seq=0;seq<=frames*3;seq++){
            combat.tick(p,{seq,fire:true,actions:spam?['fire','reload']:[]},1/60);
            if(seq===0)assert.deepEqual([p.ammo,reserve(p),p.reload],[0,2,2.4]);
            if(seq<frames)assert.equal(reserve(p),2);
        }
        assert.deepEqual(shots().map(e=>e.seq),spam?[0,144,288]:[0]);
        assert.equal(v.events.filter(e=>e.type==='reload').length,spam?2:1);
        assert.deepEqual([p.ammo,reserve(p),p.reload],spam?[0,0,0]:[1,1,0]);
    }
});
test('碎浪中途切手枪可立即拔枪反击，补给和快速近战不能绕过重新装填',()=>{
    const {p,combat,tick,shots,advance}=game(4);
    p.reserves[GUNS[p.gun].ammoType]=1;
    tick(['fire']);
    advance(40);
    const left=p.reload;
    assert(combat.refill(p));
    assert.deepEqual([p.reload,p.ammo,reserve(p)],[left,0,GUNS[2].stock]);
    tick(['secondary','fire']);
    advance(13);
    assert.deepEqual(shots().map(e=>e.gun),[2,5]);
    assert(combat.refill(p));
    assert.equal(p.otherAmmo,0);
    tick(['primary','fire']);
    advance(50);
    assert(p.reload>0 && !p.ammo);
    tick(['melee']);
    assert(!p.reload && !p.ammo);
    advance(50);
    assert(p.reload>0 && !p.ammo);
    advance(144);
    assert.deepEqual([p.ammo,reserve(p),shots().length],[1,GUNS[2].stock-1,2]);
});
test('疾风只加速碎浪的实际装填，末段点按保留一次，不叠加射速冷却',()=>{
    const {p,combat,tick,shots,advance}=game();
    combat.equip(p,0,weapon(2));
    combat.refill(p);
    advance(15);
    tick(['skill','fire']);
    advance(80);
    tick(['fire']);
    advance(3);
    assert.equal(shots().length,1);
    tick();
    assert.equal(shots().length,2);
    assert.deepEqual([p.ammo,reserve(p),p.reload],[0,23,2.4]);
});
test('近卫横扫只打前方、同层、无遮挡的最近七人，按住不重复挥击',()=>{
    const {p,s,v,tick,advance,shots}=game(6);
    assert.equal(p.gun,6);
    const line=Array.from({length:8},(_,i)=>({...foe(-1-i*.18,i%2?.55:-.55),id:i+1,hp:130}));
    const hidden=foe(-1), side=foe(-.7,1.65);
    const miss=[foe(1),foe(-2.71),{...foe(-1),y:2},hidden,line[7],line[6]];
    s.clear=(_,e)=>e!==hidden;
    s.enemies=[hidden,side,...line.slice().reverse(),...miss.slice(0,3)];
    tick(['fire','melee','reload'],true);
    advance(50,true);
    const hits=v.events.filter(e=>e.type==='melee');
    assert.equal(hits.length,1);
    assert.equal(hits[0].impacts.length,35);
    assert(hits[0].kill && hits[0].hit && !hits[0].quick && side.hp<=0);
    assert(miss.every(e=>e.hp>=100 && !e.stun));
    assert(line.slice(0,6).every(e=>e.hp===14 && e.stun>0));
    assert.deepEqual([p.ammo,reserve(p),p.reload,shots().length],[0,0,0,0]);
    tick(['fire']);
    assert(line.slice(0,6).every(e=>e.hp<=0));
});
test('先锋电锯窄弧持续接触，贴身两人受伤，松开即停，交互与倒地期间不切割',()=>{
    const {p,v,s,combat,tick,advance,shots}=game(5);
    assert.equal(p.gun,7);
    p.level=1;
    const a={...foe(-1),id:1,hp:900},b={...foe(-1.3,.1),id:2,hp:900};
    const ignored=[foe(-1.8),foe(-1,1),foe(-2),foe(1),foe(-.8)];
    s.clear=(_,e)=>e!==ignored[4];
    s.enemies=[...ignored,b,a];
    advance(60,true);
    const hits=()=>v.events.filter(e=>e.type==='melee');
    assert.equal(hits().length,9);
    assert(hits().every(e=>e.weapon===2 && e.impacts[0]===1 && e.impacts[5]===2));
    assert.deepEqual([a.hp,b.hp],[360,360]);
    assert(ignored.every(e=>e.hp===100));
    tick(['reload']);advance(20);
    p.progress=.5;
    combat.tick(p,{aim:true,use:true,fire:true,actions:['melee']},1/60);
    p.hp=0;advance(20,true);
    assert.deepEqual([hits().length,shots().length,p.reload,p.aim],[9,0,0,false]);
});
test('近战与副手切换仅交换两个槽，换武器不继承挥击动作，主机与客户端逐帧一致',()=>{
    for(const role of [5,6]){
        const {p,combat,shots}=game(role);
        const gun=p.primary, replica=structuredClone(p);
        const actions={0:['secondary','fire'],35:['melee'],36:['primary'],77:['fire'],120:['secondary']};
        for(let seq=0;seq<145;seq++){
            const input={seq,fire:seq>=77&&seq<110,aim:true,actions:actions[seq]||[]};
            predictTrigger(replica,input,1/60);
            combat.tick(p,input,1/60);
            assert.deepEqual(replica,p);
            if(seq===36)assert.deepEqual([p.gun,p.swing,p.ammo,p.otherAmmo],[gun,0,0,11]);
            if(p.gun===gun)assert(!p.aim && !p.reload);
        }
        assert.deepEqual([p.gun,p.ammo,reserve(p),shots().length],[5,11,96,1]);
    }
});
test('普通和千人潮的满血首目标按实际开火次数击倒，连锁不重复伤害首目标',()=>{
    function count(gun,hp,tier,surge) {
        const {p,v,s,combat,tick,advance,shots}=game();
        v.surge=surge;
        combat.equip(p,gun===5 ? 1 : 0,weapon(gun,tier));
        advance(20);
        p.pitch=Math.atan2(1-1.66,5);
        const target={...foe(-5),hp,id:1};
        s.enemies.push(target,{...foe(-5,3),hp:1000,id:2});
        for(let i=0;target.hp>0 && i<6;i++){
            v.time=i;
            tick(['fire']);
            advance(40);
        }
        assert(target.hp<=0);
        assert.equal(v.events.some(e=>e.type==='pulse'),surge);
        return shots().length;
    }
    for(const surge of [false,true]) {
        const counts=(hp,tier)=>GUNS.slice(0,6).map((_,gun)=>count(gun,hp,tier,surge));
        assert.deepEqual(counts(90,0),[3,4,1,2,3,4]);
        assert.deepEqual(counts(104,0),[4,5,1,2,3,4]);
        assert.deepEqual(counts(90,2),[2,3,1,1,2,3]);
    }
});
test('非散射武器爆头能击倒满级普通感染者，对特殊感染者沿用独立倍率',()=>{
    for(const gun of [0,1,3,4,5]) for(const kind of [0,3]){
        const {p,s,combat,tick,advance,shots}=game();
        if(gun===5) tick(['secondary']);
        else combat.equip(p,0,weapon(gun));
        advance(20);
        p.pitch=Math.atan2(1.49-1.66,5-.345);
        const target={...foe(-5),hp:kind?360:104,kind,id:1};
        s.enemies.push(target);
        tick(['fire']);
        assert(shots()[0].head);
        if(kind) assert.equal(target.hp,360-GUNS[gun].damage[0]*2.6);
        else assert(target.hp<=0);
    }
});
test('六米密集队列，碎浪初始近爆伤而不清场，强化后逐级扩大杀伤',()=>{
    function shoot(tier,distance,turn,surge=false) {
        const {p,v,s,tick,shots}=game(4);
        v.time=2;
        v.surge=surge;
        s.rand=()=>turn/64;
        p.level=tier;
        p.pitch=Math.atan2(1-1.66,distance);
        for(let row=0;row<5;row++) for(let col=-3;col<=3;col++) {
            s.enemies.push({...foe(-distance-.72*row,.64*col),hp:90,id:s.enemies.length+1});
        }
        tick(['fire']);
        assert.equal(shots().length,1);
        const [shot]=shots();
        assert.deepEqual(shot.blast,[shot.tx,shot.ty,shot.tz,[1.8,2.5,3.2][tier]]);
        assert(shot.hit && shot.splash);
        if(distance===6) {
            assert(s.enemies[3].hp<=0);
            assert(s.enemies[10].hp<90);
            // Pellets can't travel through the first body after killing it.
            const direct=shot.impacts.filter((_,i)=>i%5===0);
            assert(!direct.includes(s.enemies[10].id));
        }
        return s.enemies.filter(e=>e.hp<=0).length;
    }
    for(let turn=0;turn<64;turn++){
        const kills=[0,1,2].map(tier=>shoot(tier,6,turn));
        assert.deepEqual(kills,[3,8,15]);
        assert.equal(shoot(0,6,turn,true),8);
        assert.equal(shoot(2,25,turn),0);
    }
});
test('非散射武器穿透按顺序衰减，初始重型不秒杀，精确与重型升级后可贯穿队列',()=>{
    const line=(gun,tier)=>{
        const {p,s,combat,tick}=game();
        combat.equip(p,0,weapon(gun,tier));
        p.fireDelay=0;
        p.pitch=-.105;
        for(const d of [5,7,9,11,13])s.enemies.push({...foe(-d),id:d,hp:90});
        tick(['fire']);
        return s.enemies.map(e=>90-e.hp);
    };
    for(const gun of [0,1,3,4]){
        const base=line(gun,0),middle=line(gun,1),max=line(gun,2);
        assert(base[0]<middle[0] && middle[0]<max[0]);
        for(const hits of [base,middle,max]){
            assert.equal(hits.filter(x=>x>0).length,1+GUNS[gun].pierce);
            assert(hits.every((x,i)=>!x||!i||x<hits[i-1]));
        }
        if(gun===4)assert(base[0]*2<90 && max[0]*2>=90);
        if(gun===3)assert.equal(max.filter(d=>d>=90).length,4);
    }
});
test('八种武器升至十级后仍按自身等级造成伤害，散射每级均有有效爆点',()=>{
    for (const [gun,g] of GUNS.entries()) {
        let last=0;
        for (let level=0;level<10;level++) {
            const {p,s,tick,shots,combat,advance}=game();
            combat.equip(p,0,weapon(gun,level));
            advance(14);
            const target={...foe(g.melee ? -1.2 : -4),id:1,hp:10000};
            s.enemies.push(target);
            p.pitch=-.18;
            tick(['fire']);
            const damage=10000-target.hp;
            assert(Number.isFinite(damage) && damage>last,g.name+' '+(level+1));
            last=damage;
            if(g.blast) {
                const [shot]=shots();
                assert(shot.splash && shot.blast[3]>0);
                assert.equal(shot.blast[3],g.blast[level].radius);
            } else assert.equal(damage,g.damage[level]);
        }
    }
});
test('十级穿透维持三档衰减，千人潮脉冲按最高档结算',()=>{
    const {p,s,v,tick}=game(2);
    p.level=9;
    p.pitch=-.09;
    v.surge=true;v.time=1;
    const front={...foe(-6),hp:1000},rear={...foe(-8),hp:1000},side={...foe(-6,4),hp:1000};
    s.enemies.push(front,rear,side);
    tick(['fire']);
    const damage=GUNS[p.gun].damage[9];
    assert.equal(front.hp,1000-damage);
    assert(Math.abs(rear.hp-(1000-damage*.94-112))<1e-6);
    assert.equal(side.hp,888);
});

test('各武器三条满天赋路线对普通、精英和首领结算实伤，快速近战不借用枪械加成',()=>{
    for(const gun of GUNS.keys())for(const tree of [15,15<<4,15<<8]){
        const item=weapon(gun,9,tree),g=weaponConfig(item);
        function hit(kind,head=false,quick=false){
            const {p,s,tick,combat,advance}=game();
            combat.equip(p,0,item);
            advance(14);
            p.pitch=head ? -.045 : -.18;
            // The side target receives only splash, never a pellet.
            const at=(z,x)=>({...foe(z,x),kind,hp:10000,id:x?2:1});
            const front=at(g.melee||quick ? -1.2 : -4,0),side=at(-4,1.6);
            s.enemies.push(front,side);
            tick([quick ? 'melee' : 'fire']);
            assert(front.hp<10000 && Number.isFinite(front.hp));
            return [10000-front.hp,10000-side.hp];
        }
        const [normal,blast]=hit(0);
        if(g.blast)assert(blast>0);
        else assert(Math.abs(normal-g.damage[9])<1e-6);
        for(const kind of [1,22]){
            const [direct,splash]=hit(kind);
            assert(Math.abs(direct-normal*g.specialDamage)<1e-6,g.name+' '+tree);
            assert(Math.abs(splash-blast*g.specialDamage)<1e-6);
            if(!g.melee && !g.blast) {
                const [head]=hit(kind,true);
                assert(Math.abs(head-direct*2.6*g.headDamage)<1e-6);
            }
        }
        if(!g.melee)assert.deepEqual(hit(22,false,true),[58,0]);
    }
});

test('突袭天赋与换弹训练、疾风叠加，连射与切枪逐帧重放一致',()=>{
    const {p,combat,advance,shots}=game();
    p.ranks.reload=3;
    combat.equip(p,1,weapon(5,9,15));
    combat.equip(p,0,weapon(0,9,15<<4));
    advance(14);
    p.ammo=1;
    const replica=structuredClone(p);
    function step(actions=[],fire=false){
        const input={actions,fire};
        predictTrigger(replica,input,1/60);
        combat.tick(p,input,1/60);
        assert.deepEqual(replica,p);
    }
    step(['skill','reload']);
    // Reload takes 1.5 seconds before personal training and the active buff.
    assert.equal(p.reload,1.5);
    for(let i=0;i<36;i++)step();
    assert.equal(p.ammo,1);
    step();
    assert.equal(p.ammo,30);
    for(let i=0;i<30;i++)step([],true);
    assert.equal(shots().length,11);
    step(['swap']);
    assert.deepEqual([p.gun,p.tree,p.otherTree],[5,15,15<<4]);
});

test('贯通增穿透，集束增弹丸，横扫扩展命中范围与目标上限',()=>{
    const rifle=game(2);
    rifle.p.level=9;
    rifle.p.tree=15<<4;
    rifle.p.pitch=-.09;
    for(let i=0;i<10;i++)rifle.s.enemies.push({...foe(-5-i),id:i});
    rifle.tick(['fire']);
    assert.equal(rifle.s.enemies.filter(e=>e.hp<100).length,9);
    const shotgun=game(4);
    shotgun.p.level=9;
    shotgun.p.tree=15<<4;
    shotgun.p.pitch=-.18;
    shotgun.s.enemies.push({...foe(-4),hp:10000,id:1});
    shotgun.tick(['fire']);
    assert.equal(shotgun.shots()[0].impacts[4]>>2,15);
    const club=game(6);
    club.p.level=9;
    club.p.tree=15;
    for(let i=0;i<16;i++)club.s.enemies.push({...foe(-2.8-i*.01),id:i});
    club.tick(['fire']);
    assert.equal(club.s.enemies.filter(e=>e.hp<100).length,15);
});

test('碎浪打墙产生单一爆点，近侧受伤，墙后和半径外无伤，空射不引爆',()=>{
    const {p,s,tick,shots,advance}=game(4);
    tick(['fire']);
    assert.equal(shots()[0].blast,undefined);
    advance(Math.ceil(GUNS[2].reload*60));
    s.trace=createTrace([{shapes:[{m:[1,0,0,0,1,0,0,0,1,0,1,-4],size:[10,3,.2]}]}]);
    s.clear=(a,b)=>s.trace(a.x,a.y+1.05,a.z,b.x-a.x,b.y-a.y,b.z-a.z,1)>=1;
    const near=foe(-3.6,.72),far=foe(-3.6,1.44),outside=foe(-3.6,2),covered=foe(-4.3,.72);
    s.enemies.push(near,far,outside,covered);
    p.pitch=Math.atan2(-.61,3.9);
    tick(['fire']);
    const shot=shots()[1];
    assert(!shot.hit && shot.splash && !shot.impacts);
    assert(Math.abs(shot.blast[2]+3.9)<.001);
    assert(near.hp>0 && near.hp<far.hp && far.hp<100);
    assert.deepEqual([outside.hp,covered.hp],[100,100]);
});

test('震荡投射可命中场景，破围和空中投射没有目标时不消耗技能',()=>{
    const wall={shapes:[{m:[1,0,0,0,1,0,0,0,1,0,1,-2],size:[10,3,.2]}]};
    for (const role of [4,6]) {
        const {s,v,p,tick}=game(role);
        tick(['skill']);
        assert.equal(p.skill,0);
        s.trace=createTrace([wall]);
        tick(['skill']);
        const blasts=v.events.filter(e=>e.type==='blast');
        assert.equal(blasts.length,role===4?1:0);
        assert.equal(p.skill,role===4?ROLES[4].cool:0);
    }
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
    initTrigger(down);initTrigger(dead);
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
    initTrigger(ally);
    b.v.players.push(ally);
    b.tick(['skill']);
    assert.equal(b.p.skill,0);
    const supply=reserve(ally);
    ally.reserves[GUNS[ally.gun].ammoType]=0;
    b.tick(['skill']);
    assert.equal(reserve(ally),supply);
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

test('疾风逐级叠加个人换弹训练，主机与重放在相同帧完成装填',()=>{
    for (let rank=0;rank<10;rank++) {
        const {p,combat}=game(0);
        p.ranks.skill=rank;
        p.ranks.reload=3;
        p.ammo=1;
        const replica=structuredClone(p);
        const step=actions=>{
            const input={actions};
            predictTrigger(replica,input,1/60);
            combat.tick(p,input,1/60);
            assert.deepEqual(replica,p);
        };
        step(['skill','reload']);
        assert.equal(p.buff,10+rank);
        assert(Math.abs(p.skill-28*(1-.02*rank))<1e-6);
        // 1.8 seconds / (1.45 × 1.7) takes 44 simulation ticks.
        for(let i=0;i<43;i++)step([]);
        assert(p.reload>0 && p.ammo===1);
        step([]);
        assert.deepEqual([p.ammo,reserve(p),p.reload],[30,211,0]);
    }
});

test('医疗包与群疗各按受益人生命上限结算，满血不消耗物品或冷却',()=>{
    for (const [rank,amount] of [75,95,115,135].entries()) {
        const {p,tick}=game(0);
        p.ranks.health=3;
        p.ranks.medicine=rank;
        p.med=3;
        p.hp=10;
        tick(['med']);
        assert.equal(p.hp,10+amount);
        p.hp=140;
        tick(['med']);tick(['med']);
        assert.deepEqual([p.hp,p.med],[175,1]);
    }
    for (const rank of [1,9]) {
        const {p,v,tick}=game(1);
        const mate=actor(0,1);
        initTrigger(mate);
        v.players.push(mate);
        p.ranks.skill=rank;
        mate.ranks.health=3;
        p.hp=80;
        mate.hp=10;
        tick(['skill']);
        assert.deepEqual([p.hp,mate.hp],[100,rank===1 ? 75 : 155]);
        p.skill=0;
        mate.hp=150;
        tick(['skill']);
        assert.equal(mate.hp,175);
        p.skill=0;
        tick(['skill']);
        assert.equal(p.skill,0);
    }
});

test('升级补给合计共用弹种的基础储备，保留额外购买的弹药',()=>{
    for (const rank of [1,9]) {
        const {p,v,tick}=game(2);
        const mate=actor(1,1);
        initTrigger(mate);
        v.players.push(mate);
        p.ranks.skill=rank;
        p.reserves[GUNS[p.gun].ammoType]=900;
        tick(['skill']);
        assert.deepEqual([reserve(p),reserve(p,5),reserve(mate)],
            rank===1 ? [900,106,423] : [900,183,730]);
        assert(p.skill>0);
        p.skill=0;
        tick(['skill']);
        assert.equal(p.skill,0);
    }
});

test('抢修、震荡、护甲、破围和无人机分别使用当前职业强化值',()=>{
    for(const rank of [1,9]) {
        for(const role of [3,4,5,6,7]) {
            const {p,s,v,tick,shots}=game(role);
            p.ranks.skill=rank;
            const target={...foe(-3),hp:1000};
            s.enemies.push(target);
            v.gate=35;
            tick(['skill']);
            assert(p.skill>0,ROLES[role].name);
            if(role===3)assert.equal(v.gate,rank===1 ? 60 : 100);
            if(role===4) {
                const {x,y,z}=v.events.find(e=>e.type==='blast');
                const distance=Math.hypot(x,1-y,target.z-z);
                assert(Math.abs(1000-target.hp+15*distance-(rank===1 ? 280 : 640))<1e-6);
            }
            if(role===5) {
                assert.equal(p.shield,rank===1 ? 120 : 280);
                assert.equal(p.shieldMax,p.shield);
                p.skill=0;p.shield=330;p.shieldMax=360;
                tick(['skill']);
                assert.deepEqual([p.shield,p.shieldMax,p.skill],[330,360,0]);
            }
            if(role===6)assert.deepEqual([target.hp,target.stun],[rank===1 ? 862 : 686,1.25]);
            if(role===7)assert.deepEqual([p.buff,shots()[0].drone],[rank===1 ? 21 : 29,true]);
        }
    }
});

function trained(role,tree) {
    const g=game(role),p=g.p;
    p.ranks.skill=9;
    p.skillTree=tree;
    // Check the simulation against the actual nodes shown to the player.
    const path=SKILL_POWER[role].paths.find(path=>path.mask===tree),bonus={};
    for(const n of path.nodes)bonus[n.stat]=(bonus[n.stat]??0)+n.value;
    const power=[19,145,190,65,640,280,314,29][role]+(bonus.boost??0);
    assert.equal(skillPower(p),power);
    assert.equal(skillCooldown(p),ROLES[role].cool*(82-(bonus.cooldown??0))/100);
    return {...g,power,bonus};
}
const fullPaths=[15,15<<4,15<<8];
test('疾风进阶的射速与换弹加成叠加武器天赋，逐帧预测与主机一致',()=>{
    for(const path of fullPaths) {
        const {p,combat,power,bonus,shots}=trained(0,path);
        p.tree=15<<4;p.level=9;p.ammo=3;p.ranks.reload=3;
        const replica=structuredClone(p);
        function step(actions=[],fire=false) {
            const input={actions,fire};
            predictTrigger(replica,input,1/60);
            combat.tick(p,input,1/60);
            assert.deepEqual(replica,p);
        }
        step(['skill','reload']);
        assert.deepEqual([p.buff,p.skill],[power,skillCooldown(p)]);
        const frames=Math.ceil(90/(1.45*1.7*(1+(bonus.reload??0)/100)));
        for(let i=1;i<frames;i++)step();
        assert.equal(p.ammo,3);
        step();
        assert.equal(p.ammo,30);
        for(let i=0;i<30;i++)step([],true);
        // The first shot is immediate, the last input arrives 29 ticks later.
        assert.equal(shots().length,1+Math.floor(29/60*1.3*(1+(bonus.rate??0)/100)/(.1*.62)));
    }
});

test('医疗、补给、抢修、护甲天赋按每位队员结算，队友受益也会触发冷却',()=>{
    for(const role of [1,2,3,5])for(const path of fullPaths){
        const {p,v,tick,power,bonus:b}=trained(role,path);
        const ally=actor(0,1),down=actor(2,2),dead=actor(1,3);
        for(const q of [ally,down,dead])initTrigger(q);
        v.players.push(ally,down,dead);
        ally.ranks.health=down.ranks.health=3;
        ally.hp=5;down.hp=dead.hp=0;down.down=10;
        p.hp=20;
        p.med=3;
        v.gate=1;
        v.items.push({hp:5,maxHp:100});
        tick(['skill']);
        assert.equal(p.skill,skillCooldown(p));
        assert.deepEqual([dead.hp,dead.shield,dead.med],[0,0,1]);
        assert.equal(ally.shield,b.shield??b.share??0);
        if(role===1){
            assert.equal(ally.hp,Math.min(175,5+power));
            assert.deepEqual([down.hp,down.shield,down.down],[Math.min(175,45+(b.revive??0)),b.shield??0,0]);
        }else if(role===2){
            assert.equal(reserve(ally),Math.ceil(240*power/100));
            assert.deepEqual([ally.med,p.med],[Math.min(3,1+(b.med??0)),3]);
        }else if(role===3){
            assert.equal(v.gate,Math.min(100,1+power));
            assert.equal(v.items[0].hp,Math.min(100,55+(b.repair??0)));
        }else {
            assert.equal(p.shield,power);
            assert.equal(p.hp,Math.min(100,20+(b.heal??0)));
        }
        if(b.shield || b.share){
            // Leave only the teammate's shield depleted.
            for(const q of [p,ally,down]){
                q.hp=q===p ? 100 : 175;
                q.med=3;
                q.shield=600;
            }
            v.gate=v.items[0].hp=100;
            ally.shield=0;p.skill=0;
            tick(['skill']);
            assert.equal(p.shield,600);
            assert.equal(ally.shield,b.shield??b.share);
            assert(p.skill>0);
            p.skill=0;
            tick(['skill']);
            assert.equal(p.skill,0);
        }
    }
});

test('只有医疗包或自疗能生效时也能施放，全部满额后不消耗冷却',()=>{
    const supply=trained(2,15);
    supply.p.reserves.fill(9999);
    supply.p.med=2;
    supply.tick(['skill']);
    assert.equal(supply.p.med,3);
    assert(supply.p.reserves.every(n=>n===9999));
    const armor=trained(5,15<<8);
    armor.p.shield=armor.p.shieldMax=500;
    armor.p.ranks.health=3;
    armor.p.hp=60;
    armor.tick(['skill']);
    assert.deepEqual([armor.p.hp,armor.p.shield],[175,500]);
    for(const {p,tick} of [supply,armor]){
        assert.equal(p.skill,skillCooldown(p));
        p.skill=0;
        tick(['skill']);
        assert.equal(p.skill,0);
    }
});

test('震荡与破围天赋按范围命中，不延长首领震慑，事件携带真实半径和职业',()=>{
    for(const role of [4,6])for(const path of fullPaths){
        const {p,s,v,tick,power,bonus:b}=trained(role,path);
        const radius=(role===6 ? 6 : 8)+(b.radius??0);
        const center=role===6 ? 0 : -4;
        if(role===4)s.trace.shot=()=>4.18;
        const target={...foe(center,radius-.15),hp:3000};
        const boss={...foe(center,-2),hp:3000,kind:20};
        const outside={...foe(center,radius+.2),hp:3000};
        s.enemies.push(target,boss,outside);
        tick(['skill']);
        const ev=v.events.find(e=>e.type==='blast');
        assert.deepEqual([ev.role,ev.radius,p.skill],[role,radius,skillCooldown(p)]);
        const falloff=role===6 ? 0 : 15*Math.hypot(target.x,1-ev.y,center-ev.z);
        assert(Math.abs(3000-target.hp-power+falloff)<1e-6);
        const base=role===6 ? 1.25 : 0;
        assert.deepEqual([target.stun,boss.stun,outside.hp],[base+(b.stun??0),base,3000]);
    }
});

test('无人机进阶在扩展射程内按新间隔开火并造成单次强化伤害',()=>{
    for(const path of fullPaths) {
        const {s,p,tick,shots,advance,power,bonus:b}=trained(7,path);
        const target={...foe(-25.9-(b.range??0)),hp:10000};
        s.enemies.push(target);
        tick(['skill']);
        assert.deepEqual([p.skill,p.buff,target.hp],[skillCooldown(p),power,10000-96-(b.damage??0)]);
        const frames=Math.ceil(14.4/(1+(b.rate??0)/100));
        advance(frames-1);
        assert.equal(shots().length,1);
        tick();
        assert.equal(shots().length,2);
    }
});
