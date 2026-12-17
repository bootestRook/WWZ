// node --test survival/tests/ultimates.cjs
'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync,readdirSync}=require('node:fs');
const {join}=require('node:path');
const scripts=readdirSync(join(__dirname,'../sim')).filter(f=>f.endsWith('.js'));
const code=['../../cpu/motion.js','../../cpu/rush.js','../../cpu/voxels.js',...scripts.map(f=>'../sim/'+f)]
    .map(f=>readFileSync(join(__dirname,f),'utf8')).join('\n');
const {createSession,encodeState,decodeState,ULT_COST,HEROES,ROLES}=new Function(code+
    '\nreturn {createSession,encodeState,decodeState,ULT_COST,HEROES,ROLES}')();

const box=(x,y,z,...size)=>({shapes:[{m:[1,0,0,0,1,0,0,0,1,x,y,z],size}]});
function range(hero,role=0,count=1,...obstacles) {
    const players=Array.from({length:count},(_,id)=>({id,hero,role,name:'P'+id}));
    const s=createSession({objects:[box(0,-1,-240,960,2,620),...obstacles]},{players,seed:42});
    const {v}=s, [p]=v.players;
    for(const q of v.players) Object.assign(q,{x:q.id*5,y:.01,z:0,yaw:0});
    s.horde.repopulate([]);
    // Use actual infected and let the normal tick rebuild their spatial index.
    // Hold them still while testing aim, cover and timing independently.
    function targets(...points) {
        s.horde.burst(points.length);
        const list=s.enemies.slice();
        points.forEach(([x,z,hp=2000],i)=>Object.assign(list[i],
            {x,y:0,z,hp,scale:1,stun:90,yaw:Math.PI}));
        s.step();
        return list;
    }
    function run(n) {for(let i=0;i<n;i++) s.step();}
    const cast=(pitch=0)=>s.step({0:{pitch,actions:['ult']}});
    const events=()=>v.events.filter(e=>e.type==='ult');
    const wire=()=>decodeState(encodeState(v,s.enemies)).v;
    return {s,v,p,targets,run,cast,events,wire};
}

test('实弹、破甲和过量击杀只按实扣生命给对应玩家充能，死亡目标与空枪不计',()=>{
    const {s,v,p,targets,wire}=range(0,0,2),q=v.players[1];
    const [e,shield]=targets([0,-6,90],[5,-8,245]);
    shield.kind=7;
    s.step({0:{aim:true,pitch:Math.atan2(-.66,6),actions:['fire']}});
    assert.equal(e.hp,58);
    assert.equal(p.charge,32);
    assert.equal(q.charge,0);
    assert(s.horde.damage(e,900,p));
    assert(!s.horde.damage(e,900,p));
    s.horde.damage(shield,100,q,false,true);
    assert.equal(shield.hp,207);
    s.step({1:{yaw:Math.PI,actions:['fire']}});
    assert.deepEqual(wire().players.map(a=>a.charge),[90,38]);
});

test('瞬时群伤限额 900，每秒恢复 120 计入额度，等待本身不充能，满值只允许释放一次',()=>{
    const {s,p,targets,run,cast,events,wire}=range(0);
    const [e]=targets([0,-10,40000]);
    assert.equal(p.charge,0);
    for(let i=0;i<10;i++)s.horde.damage(e,300,p);
    assert.equal(p.charge,900);
    run(60);
    assert.equal(p.charge,900);
    s.horde.damage(e,1000,p);
    assert(Math.abs(p.charge-1020)<1e-6);
    for(let i=0;i<36;i++){
        run(60);
        s.horde.damage(e,400,p);
    }
    assert(p.charge<ULT_COST);
    cast();
    assert.equal(events().length,0);
    run(30);
    s.horde.damage(e,400,p);
    assert.equal(wire().players[0].charge,ULT_COST);
    const before=e.hp;
    cast();cast();
    assert.equal(p.charge,0);
    assert.equal(e.hp,before-1200);
    assert.equal(events().length,1);
});

test('所有角色和职业可独立搭配，E 冷却期间可释放 Q，Q 不重置 E 或扣弹',()=>{
    assert.equal(new Set(HEROES.map(h=>h.ult)).size,4);
    for(const hero of HEROES.keys())for(const role of ROLES.keys()){
        const {p,targets,cast,events,wire}=range(hero,role);
        targets([0,-8]);
        const ammo=p.ammo;
        p.charge=ULT_COST;
        p.skill=5;
        cast(-.08);
        assert.equal(events().length,1,`${hero}/${role}`);
        assert.equal(events()[0].hero,hero);
        assert.equal(p.ammo,ammo);
        assert.equal(p.skill,5-1/60);
        const remote=wire();
        assert.equal(remote.players[0].charge,0);
        assert.deepEqual(remote.events.filter(e=>e.type==='ult'),events());
    }
});

test('射空、目标被挡和倒地时保留已满的 Q，仍可单独启动 E',()=>{
    for(const hero of [0,2,3]){
        const {s,p,targets,cast,events}=range(hero,0,2);
        targets([0,-10]);
        p.charge=ULT_COST;
        cast(.7);
        s.step({0:{actions:['skill']}});
        assert.equal(p.skill,ROLES[0].cool);
        assert.equal(p.charge,ULT_COST);
        s.hurt(p,120);
        cast(-.06);
        assert(p.down>0);
        assert.equal(p.charge,ULT_COST);
        assert.equal(events().length,0);
    }
    for(const hero of [0,3]){
        const {p,targets,cast,events}=range(hero,0,1,box(0,2,-6,5,4,.2));
        targets([0,-10]);
        p.charge=ULT_COST;
        cast();
        assert.equal(events().length,0);
        assert.equal(p.charge,ULT_COST);
    }
});

test('水平射程分别为 85 和 70 米，向上转动准星可命中高处目标',()=>{
    for(const [hero,reach] of [[0,85],[3,70]]){
        const {p,targets,cast,events}=range(hero);
        const [near,far,high]=targets([0,1-reach],[0,-reach-1],[0,-10]);
        high.y=16;
        p.charge=ULT_COST;
        cast();
        assert(near.hp<2000);
        assert.equal(far.hp,2000);
        assert.equal(high.hp,2000);
        p.charge=ULT_COST;
        cast(Math.atan2(16-.61,10));
        assert(high.hp<2000);
        assert.equal(events().length,2);
    }
});

test('破潮光矛沿准星贯穿，侧面掩体、光束边界、背后和终点后的目标不受伤',()=>{
    const {p,targets,cast,events}=range(0,5,1,box(-1,2,-5,.6,4,.2),box(0,2,-30,16,4,.2));
    const list=targets([0,-4,90],[2,-12],[0,-25],[-2,-10],[3,-18],[0,4],[0,-32]);
    p.charge=ULT_COST;
    cast();
    assert.equal(p.kills,1);
    assert.deepEqual(list.map(e=>e.hp),[0,800,800,2000,2000,2000,2000]);
    assert(Math.abs(events()[0].tz+29.9)<1e-6);
    assert.equal(p.charge,0);
});

test('击倒支撑者会使上层跌落，跌落不扣血、不给击杀或充能',()=>{
    for(const ult of [true,false]){
        const {p,s,targets,cast}=range(0);
        const [a,b,top]=targets([0,-8,90],[0,-9,90],[0,-10,50]);
        // The upper climber starts above the beam and falls in the actor
        // update, after the caster has already spent the full meter.
        const pile={side:1,epoch:0,losses:0,slots:7};
        for(const [slot,e] of [a,b,top].entries()){
            e.climbing={pile,epoch:0,slot,stage:1,x:e.x,ox:e.x,oz:e.z};
            e.stun=0;
        }
        top.y=3.3;
        if(ult){
            p.charge=ULT_COST;
            cast();
        }else{
            s.horde.damage(a,90,p);
            s.horde.damage(b,90,p);
            s.step();
        }
        assert.equal(pile.epoch,1);
        assert.equal(top.climbing.stage,-1);
        assert.equal(top.hp,50);
        assert.equal(p.kills,2);
        assert.equal(p.charge,ult?0:180);
    }
});

test('生命方舟全队救援和护盾区分倒地与已阵亡队员，护盾优先吸收后续伤害',()=>{
    const {s,v,p,cast,wire}=range(1,2,4);
    const [,q,r,dead]=v.players;
    s.hurt(q,150);s.hurt(r,75);s.hurt(dead,150);
    dead.down=1/60;
    s.step();
    assert(dead.respawn>0);
    p.charge=ULT_COST;
    cast();
    assert.equal(p.saves,1);
    assert.deepEqual(wire().players.map(a=>[a.hp,a.shield,a.down]),
        [[100,180,0],[100,180,0],[100,180,0],[0,0,0]]);
    s.hurt(p,190);
    assert.equal(p.shield,0);
    assert.equal(p.hp,90);
});

test('雷暴封锁每半秒判定遮挡和震慑，九秒共十八跳，施法者倒地后仍持续，伤害不回充',()=>{
    const {s,v,p,targets,run,cast,wire}=range(2,1,2,box(-3,2,-10,.3,4,10));
    const [e,hidden,far]=targets([2,-10,5000],[-5,-10],[12,-10]);
    e.stun=0;
    p.charge=ULT_COST;
    cast(Math.atan2(-1.66,10));
    assert.equal(v.fields.length,1);
    assert.deepEqual(wire().fields,v.fields);
    const field=v.fields[0];
    assert.equal(field.pid,p.id);
    assert.equal(field.radius,11);
    assert(Math.abs(field.z+10)<.2);
    assert(e.stun>0);
    run(29);
    assert.equal(e.hp,5000-170);
    run(1);
    assert.equal(e.hp,5000-340);
    assert.equal(p.charge,0);
    s.hurt(p,200);
    run(509);
    assert(p.down>0);
    assert.equal(v.fields.length,1);
    assert.deepEqual([e.hp,hidden.hp,far.hp],[5000-18*170,2000,2000]);
    run(1);
    assert.deepEqual(wire().fields,[]);
    assert.equal(e.hp,5000-18*170);
    assert.equal(p.charge,0);
});

test('群星齐射仅选锥内可见目标，由近及远限制 24 个，快照保留各命中点',()=>{
    const {p,targets,cast,wire}=range(3,6,1,box(-2,2,-6,.5,4,.4));
    const forward=Array.from({length:26},(_,i)=>[0,-(58-2*i)]);
    const list=targets(...forward,[-4,-12],[8,-6],[0,3]);
    p.charge=ULT_COST;
    cast();
    const {hits}=wire().events.find(e=>e.type==='ult');
    assert.equal(hits.length,24*3);
    assert.deepEqual(hits.filter((_,i)=>i%3===2),forward.slice(2).reverse().map(a=>a[1]));
    assert.equal(list.filter(e=>e.hp===1240).length,24);
    assert.equal(list.filter(e=>e.hp===2000).length,5);
    assert.equal(p.charge,0);
});
