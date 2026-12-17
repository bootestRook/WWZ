// node --test survival/tests/horde.cjs
const {test} = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {join} = require('node:path');
const {runInThisContext} = require('node:vm');
const code = ['../../cpu/motion','../../cpu/rush','../sim/catalog','../sim/lanes','../sim/horde']
    .map(file=>readFileSync(join(__dirname,file+'.js'),'utf8')).join('\n');
const {createHorde,createLanes,createMotion}=runInThisContext('(()=>{'+code+
    '\nreturn {createHorde,createLanes,createMotion}})()');

function game(front=0,wave=1,quota=114) {
    let seed=233;
    const v={front,wave,quota,phase:'wave',xl:wave%5===0,gate:100,difficulty:0,players:[],sent:0};
    const s={v,events:[],enemies:[],kills:[],lanes:createLanes(),clear:()=>true,
        motion:createMotion([{shapes:[{m:[1,0,0,0,1,0,0,0,1,0,-.5,0],size:[500,1,500]}]}]),
        rand:()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296),
        kill(p,e,head){s.kills.push([e.id,p?.id,head]);},
        hurt(p,damage){p.hp-=damage;},emit(e){s.events.push(e);},economy:{block(){return 1;}}};
    s.horde=createHorde(s);
    s.horde.begin();
    s.run=n=>{for(let j=0;j<n;j++) s.horde.tick(1/60);};
    return s;
}

test('四区按组推进，主路转移，清空后不再生成，整波漏怪时闸门失守',()=>{
    for(let front=0;front<4;front++){
        const s=game(front,front?5:1,front?280:114);
        s.run(1);
        assert.ok(s.v.sent>0 && s.v.sent<s.v.quota);
        assert.ok(s.enemies.every(e=>e.lane.front===front));
        s.run(60*130);
        assert.equal(s.v.sent,s.v.quota);
        assert.equal(s.v.gate,0);
        assert.equal(s.enemies.length,0);
        assert.equal(s.kills.length,0);
        assert.equal(s.events.some(e=>e.text.includes('侧翼')),front!==0);
    }
});
test('四千只跨路线移动时空间索引与逐只检查一致，死亡仅结算一次',()=>{
    const s=game(), ids=rows=>rows.map(e=>e.id).sort((a,b)=>a-b);
    s.horde.burst(4000);
    assert.equal(new Set(s.enemies.map(e=>e.id)).size,4000);
    assert.equal(new Set(s.enemies.map(e=>e.kind)).size,6);
    const record=new Map(s.enemies.map(e=>[e.id,e.lane]));
    for(let i=0;i<8;i++){
        const [x,z,r]=[[-72,-35,15],[0,-76,8],[65,-24,40],[0,0,30]][i%4];
        s.run(15);
        const actual=s.horde.near(x,z,r);
        const linear=s.enemies.filter(e=>e.hp>0 && (e.x-x)**2+(e.z-z)**2<=r*r);
        assert.deepEqual(ids(actual),ids(linear));
        const e=actual[0];
        assert.ok(s.horde.damage(e,e.hp,{id:2},true));
        assert.ok(!s.horde.damage(e,100,{id:0}));
        assert.deepEqual(s.kills.at(-1),[e.id,2,true]);
        assert.ok(!s.horde.near(x,z,r).includes(e));
        assert.ok(s.enemies.every(e=>Number.isFinite(e.x+e.y+e.z+e.yaw)));
    }
    assert.ok(s.enemies.some(e=>record.get(e.id)!==e.lane));
    assert.equal(s.kills.length,8);
    s.horde.begin();
    assert.equal(s.enemies.length,0);
    assert.equal(s.v.sent,0);
    assert.deepEqual(s.horde.near(0,0,10),[]);
});
test('北门隔离网会堆叠和翻越，失去支撑时尸墙坍塌',()=>{
    const s=game(0,5,820);
    let collapsed=false, summit=0;
    for(let i=0;i<40*60;i++){
        s.run(1);
        const left=s.enemies.filter(e=>e.climbing?.pile.side<0 && e.climbing.slot>=0);
        if (!collapsed && left.length===6 && left[5].y>1) {
            const top=left[5];
            s.horde.damage(left[0],500,null);
            s.horde.damage(left[1],500,null);
            s.run(32);
            assert.equal(top.y,0);
            collapsed=true;
        }
        for(const e of s.enemies) summit=Math.max(summit,e.y);
    }
    assert.ok(collapsed);
    assert.ok(summit>=3);
});
test('追击者有名额上限，隔墙不伤人，失联后能回归原路',()=>{
    const s=game(2), p={id:0,x:66,y:0,z:-24,hp:10000};
    s.v.players.push(p);
    s.horde.burst(1600);
    let peak=0;
    for(let i=0;i<240;i++){
        s.run(1);
        peak=Math.max(peak,s.enemies.filter(e=>e.target===p).length);
    }
    assert.ok(peak>=3 && peak<=8);
    assert.ok(p.hp<10000);
    const before=p.hp;
    s.clear=()=>false;
    s.run(900);
    assert.equal(p.hp,before);
    assert.ok(s.enemies.every(e=>!e.target&&!e.trail));
});
test('搜刮者靠近入口时先遣队避开玩家，攀行者跨栏后可以被震退',()=>{
    const s=game(2);
    const [x,y,z]=s.lanes[2][0][0];
    s.v.players.push({id:0,x,y,z,hp:100});
    s.run(1);
    assert.ok(s.enemies.every(e=>Math.hypot(e.x-x,e.z-z)>14.8));
    s.v.players.length=0;
    s.horde.burst(1600);
    const climber=s.enemies.find(e=>e.kind===5 && e.lane.front===2);
    climber.vault=.55;
    s.run(16);
    assert.ok(climber.y>1.4);
    s.run(19);
    assert.equal(climber.y,0);
    const start=climber.d;
    climber.stun=.5; climber.repel=.22;
    s.run(15);
    assert.ok(climber.d<start-1);
    const stop=climber.d;
    s.run(10);
    assert.equal(climber.d,stop);
    s.run(12);
    assert.ok(climber.d>stop);
});
test('呼号、伏击扑跃、蛮冲和疫蚀范围攻击都能在真实移动中触发',()=>{
    for(const kind of [1,2,3,4]){
        const s=game();
        s.horde.burst(320);
        const e=s.enemies.find(e=>e.kind===kind);
        for(const other of s.enemies) if(other!==e) s.horde.damage(other,1000,null);
        const p={id:0,x:e.x+4,y:e.y,z:e.z,hp:100};
        s.v.players.push(p);
        if(kind===4) s.v.players.push({...p,id:1,x:e.x+2});
        let height=0, peak=0;
        for(let j=0;j<240;j++){
            s.run(1);
            height=Math.max(height,e.y);
            peak=Math.max(peak,Math.hypot(e.vx,e.vz));
        }
        assert.ok(s.v.players.every(q=>q.hp<100));
        if(kind===1) assert.ok(s.events.some(a=>a.type==='note'&&a.text.includes('呼号者')));
        if(kind===2) assert.ok(height>1 && e.grounded);
        if(kind===3) assert.ok(peak>8);
        if(kind===4) assert.ok(s.events.some(a=>a.type==='blast'));
    }
});
