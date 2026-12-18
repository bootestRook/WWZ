// node --test survival/tests/horde.cjs
const {test} = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {join} = require('node:path');
const {runInThisContext} = require('node:vm');
const code = ['../../cpu/motion','../../cpu/rush','../sim/trace','../sim/catalog','../sim/lanes','../sim/pursuit','../sim/navigation','../sim/horde']
    .map(file=>readFileSync(join(__dirname,file+'.js'),'utf8')).join('\n');
const {createHorde,createLanes,createMotion,createTrace,INFECTED,coreUnderAttack}=runInThisContext('(()=>{'+code+
    '\nreturn {createHorde,createLanes,createMotion,createTrace,INFECTED,coreUnderAttack}})()');

function game(front=0,wave=1,quota=114) {
    let seed=233;
    const v={front,wave,quota,time:0,phase:'wave',xl:wave%5===0,gate:100,coreHit:-10,difficulty:0,players:[],sent:0};
    const world=[{shapes:[{m:[1,0,0,0,1,0,0,0,1,0,-.5,0],size:[500,1,500]}]}];
    const s={v,events:[],enemies:[],kills:[],lanes:createLanes(),clear:()=>true,
        motion:createMotion(world),trace:createTrace(world),
        rand:()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296),
        kill(p,e,head){s.kills.push([e.id,p?.id,head]);},
        hurt(p,damage){p.hp-=damage;},emit(e){s.events.push(e);},economy:{block(){return 1;}}};
    s.horde=createHorde(s);
    s.horde.begin();
    s.run=n=>{for(let j=0;j<n;j++){v.time+=1/60;s.horde.tick(1/60);}};
    return s;
}

test('主潮 30 波及长局按配额出齐 10 普通、10 精英、5 首领，三档体型不相交',()=>{
    const ranks=[new Set(),new Set(),new Set()],bosses=[];
    for(const wave of [...Array.from({length:30},(_,i)=>i+1),200,500]){
        const quota=wave===500?4800:wave===200?3200:650;
        const {v,horde,enemies,events}=game(wave%4,wave,quota);
        const counts=[0,0,0];
        for(let step=0;step<120 && v.sent<quota;step++){
            // Only the timetable is under test. Clear each packet on arrival.
            v.time++;
            horde.tick(1);
            for(const e of enemies){
                const {rank}=INFECTED[e.kind];
                counts[rank]++;
                ranks[rank].add(e.kind);
                const [lo,hi]=[[.86,1.08],[1.26,1.54],[1.95,2.25]][rank];
                assert(e.scale>=lo && e.scale<=hi);
                if(rank===2){
                    assert.equal(e.id,1);
                    assert.equal(e.lane.front,v.front);
                    if(v.front===2) assert(e.lane.offset>0,'东侧首领应避开低矮雨棚');
                    assert(e.hp>3500 && e.strike>=33);
                    assert.equal(v.boss.id,e.id);
                    assert.equal(v.boss.maxHp,e.hp);
                    assert.equal(v.boss.at,v.time);
                    bosses.push(e.kind);
                    horde.damage(e,1200,null);
                    assert.equal(v.boss.hp,e.maxHp-1200);
                }
                horde.damage(e,e.hp,null);
            }
        }
        assert.equal(v.sent,quota);
        assert.equal(counts[1],Math.min(quota/10,Math.max(0,wave-2)*2));
        assert.equal(counts[2],Number(wave%5===0));
        assert.equal(counts[0]+counts[1]+counts[2],quota);
        assert.equal(events.filter(e=>e.type==='boss').length,counts[2]);
        assert.equal(v.boss,null);
    }
    assert.deepEqual(bosses.slice(0,6),[20,21,22,23,24,20]);
    assert.deepEqual(ranks.map(k=>k.size),[10,10,5]);
    assert.equal(new Set(INFECTED.map(t=>t.name)).size,25);
});

test('首领突破应急拦截，实际命中核心才告警，连续受击延长提示但不刷音效',()=>{
    const s=game(3,5,1),{v}=s;
    v.guard=9;
    const alerts=()=>s.events.filter(e=>e.type==='coreHit').length;
    for(let i=0;i<60*80 && v.gate===100;i++){
        assert(!coreUnderAttack(v) && !alerts());
        s.run(1);
    }
    assert.equal(v.guard,9);
    assert.equal(v.gate,93.5);
    assert.equal(v.coreHit,v.time);
    const e=s.enemies[0];
    assert.equal(e.id,v.boss.id);
    s.run(200);
    assert(v.gate<93.5 && coreUnderAttack(v));
    assert.equal(alerts(),1);
    e.stun=5.2;
    s.run(301);
    assert(!coreUnderAttack(v));
    s.run(120);
    assert.equal(alerts(),2);
    s.horde.damage(e,e.hp,null);
    s.run(301);
    assert.equal(v.boss,null);
    assert.equal(v.alive,0);
    assert(!coreUnderAttack(v));
});

test('同一种子下，已守波次和每满五分钟分别强化普通怪和精英，长局封顶',()=>{
    function spawn(wave,seconds){
        const s=game(0,wave);
        s.v.time=seconds;
        s.horde.burst(600);
        return Array.from({length:20},(_,kind)=>s.enemies.find(e=>e.kind===kind));
    }
    const first=spawn(1,0), waveOnly=spawn(17,0), timeOnly=spawn(1,16*300);
    const late=spawn(25,8*300), capped=spawn(100,60000);
    assert.deepEqual(first.slice(0,8).map(e=>e.hp),[90,150,135,360,195,145,130,245]);
    assert.deepEqual(first.slice(0,8).map(e=>e.strike),[6,5,8,15,6,8,17,11]);
    assert.deepEqual(late.slice(0,8).map(e=>e.hp),[104,174,157,418,226,168,151,284]);
    for(const [i,e] of first.entries()){
        const mid=waveOnly[i], end=late[i];
        for(const key of ['hp','pace','strike']){
            assert(mid[key]>e[key] && end[key]>mid[key]);
            assert.equal(timeOnly[i][key],mid[key]);
            assert.equal(capped[i][key],end[key]);
        }
        assert.equal(end.hp,end.maxHp);
        assert(Math.abs(end.pace/e.pace-1.2)<1e-9);
    }
});

test('25 类感染者的生命叠加难度与成长，生成值与联机默认值一致',()=>{
    for(const [difficulty,initial,late] of [
        [1,[117,195,176,468,254,189,169,319],[136,226,204,543,294,219,196,369]],
        [2,[144,240,216,576,312,232,208,392],[167,278,251,668,362,269,241,455]]
    ]){
        const {v,horde,enemies}=game();
        v.difficulty=difficulty;
        for(const [wave,seconds,hp] of [[1,0,initial],[25,2400,late]]){
            Object.assign(v,{wave,time:seconds});
            horde.burst(600);
            assert.deepEqual(v.infectedHp.slice(0,8),hp);
            assert.deepEqual(v.infectedHp,INFECTED.map(t=>Math.round(t.hp*((1+.3*difficulty)*(wave===1?1:1.16)))));
            assert.equal(new Set(enemies.map(e=>e.kind)).size,20);
            assert(enemies.every(e=>e.hp===v.infectedHp[e.kind] && e.maxHp===e.hp));
        }
    }
});

test('同一波跨过五分钟后只强化新批次，已有伤势保持不变',()=>{
    const s=game(0,2);
    s.v.time=299.9;
    s.run(1);
    const first=s.enemies[0],pace=first.pace;
    s.horde.damage(first,20,null);
    s.rand=()=>0; // Select the same ordinary kind after the clock ticks over.
    s.run(30);
    assert.deepEqual([first.hp,first.maxHp,first.pace],[70,90,pace]);
    assert(s.enemies.some(e=>e.kind===0 && e.maxHp===91));
});

test('强化后的抓击和疫蚀范围攻击叠加所选难度，伤害按出生时数值结算',()=>{
    for(const kind of [0,3,4])for(const difficulty of [0,1,2]){
        const s=game(0,33);
        s.v.difficulty=difficulty;
        s.horde.burst(420);
        const e=s.enemies.find(a=>a.kind===kind);
        for(const other of s.enemies)if(other!==e)s.horde.damage(other,1000,null);
        e.y=0;
        const p={id:0,x:e.x+.6,y:e.y,z:e.z,hp:100};
        s.v.players.push(p);
        if(kind===4)s.v.players.push({...p,id:1,x:e.x+2});
        Object.assign(e,{target:p,trail:[e.x,e.y,e.z],wind:kind===4?0:.01});
        s.run(kind===4?65:1);
        const damage=Math.round((kind===3?20:8)*[.75,1,1.23][difficulty]*1.5);
        assert(s.v.players.every(q=>q.hp===100-damage));
    }
});

test('四区按组推进，侧翼增援。无人防守时核心被摧毁，攻击者不会凭空消失',()=>{
    for(let front=0;front<4;front++){
        const s=game(front,front?5:1,front?280:114);
        s.run(1);
        assert.ok(s.v.sent>0 && s.v.sent<s.v.quota);
        assert.ok(s.enemies.every(e=>e.lane.front===front));
        for(let i=0;i<60*130 && s.v.gate>0;i++)s.run(1);
        assert.equal(s.v.gate,0);
        assert(s.enemies.filter(e=>e.siege).length>=3);
        assert.equal(s.enemies.length,s.v.sent);
        assert.equal(s.kills.length,0);
        for(let i=0;i<60*100 && s.v.sent<s.v.quota;i++){
            for(const e of s.enemies)s.horde.damage(e,e.hp,null);
            s.run(1);
        }
        assert.equal(s.v.sent,s.v.quota);
        for(const e of s.enemies)s.horde.damage(e,e.hp,null);
        s.run(60);
        assert.equal(s.enemies.length,0);
        assert.equal(s.kills.length,s.v.quota);
        assert.equal(s.events.some(e=>e.text?.includes('侧翼')),front!==0);
    }
});
test('守卫退走后已锁定的攻击者继续追，守卫倒地后再回防线',()=>{
    const s=game(0,1,24);
    for(let i=0;i<60*90 && s.enemies.filter(e=>e.siege).length<15;i++)s.run(1);
    const p={id:0,x:0,y:0,z:1.8,hp:1000};
    s.v.players.push(p);
    const start=s.v.gate;
    s.run(150);
    assert(p.hp<1000);
    const chasing=s.enemies.filter(e=>e.target===p);
    assert(chasing.length>0 && chasing.length<=5);
    assert(s.v.gate<start);
    p.z=-100;
    s.run(60*16);
    assert(chasing.every(e=>e.target===p && e.z< -60));
    p.hp=0;
    s.run(60*24);
    assert(chasing.every(e=>e.siege&&!e.trail&&Math.hypot(e.x,e.z-5)<4));
});
test('中枪幸存者可中断砸击扑向射手，遮挡、远距和自动设施不会泄露玩家位置',()=>{
    const s=game(1,1,1);
    s.run(1);
    const e=s.enemies[0];
    for(let i=0;i<60*65 && !(e.siege&&e.wind>0);i++)s.run(1);
    assert(e.wind>0);
    const p={id:0,x:0,y:0,z:-35,hp:100};
    s.v.players.push(p);
    const shot=()=>s.horde.damage(e,1,p,false,true);
    shot();assert(!e.target);
    p.z=-12;
    s.clear=()=>false;s.trace=()=>0;shot();assert(!e.target);
    s.clear=()=>true;s.horde.damage(e,1,p);assert(!e.target);
    shot();assert.equal(e.target,p);assert.equal(e.wind,0);
    s.run(75);
    assert.equal(s.v.gate,100);assert(e.z<0);
});
test('四千只跨路线移动时空间索引与逐只检查一致，死亡仅结算一次',()=>{
    const s=game(), ids=rows=>rows.map(e=>e.id).sort((a,b)=>a-b);
    s.horde.burst(4000);
    assert.equal(new Set(s.enemies.map(e=>e.id)).size,4000);
    assert.equal(new Set(s.enemies.map(e=>e.kind)).size,20);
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
test('主潮分流有名额上限，隔墙保留目标但不能伤人，倒地后回归原路',()=>{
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
    s.clear=()=>false;s.trace=()=>0;
    s.run(900);
    assert.equal(p.hp,before);
    assert.ok(s.enemies.some(e=>e.target===p));
    p.hp=0;
    s.run(900);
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
    const climber=s.enemies.find(e=>e.kind===5 && e.y===0 && e.d>8);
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
        s.horde.burst(420);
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

// Keep one actual spawn on level ground and let acquisition, not a forced
// special state, start the fight.
function duel(kind,distance) {
    const s=kind>=20?game(0,(kind-19)*5,1):game();
    if(kind>=20)s.run(1);
    else s.horde.burst(600);
    const e=s.enemies.find(a=>a.kind===kind);
    for (const a of s.enemies) if (a!==e) s.horde.damage(a,a.hp,null);
    Object.assign(e,{x:0,y:0,z:0,yaw:0});
    const p={id:0,x:0,y:0,z:-distance,hp:100};
    s.v.players.push(p);
    s.horde.damage(e,1,p,false,true);
    s.run(1);
    return {s,e,p};
}
test('五种首领各有前摇与范围攻击，爆头不能打断，释放后存活',()=>{
    for(const [kind,d,clip,r] of [[20,6,5,3.1],[21,9,6,0],[22,4,3,7],[23,5,4,3.8],[24,4,3,5.8]]){
        const {s,e,p}=duel(kind,d);
        const q={...p,id:1,x:1.5},covered={...p,id:2};
        s.v.players.push(q,covered);
        s.clear=(a,b)=>b!==covered;
        s.run(4);
        assert.equal(Math.floor(e.action),clip);
        assert(s.events.some(a=>a.type==='threat' && a.kind===kind));
        s.horde.damage(e,20,p,true,true);
        assert(e.special && !e.stun);
        for(let i=0;i<120 && p.hp===100;i++)s.run(1);
        assert.equal(p.hp,100-e.strike,'命中 '+kind);
        assert.equal(q.hp,p.hp);
        assert.equal(covered.hp,100);
        assert.equal(s.v.boss.hp,e.maxHp-21);
        if(kind===21)assert.equal(s.v.acid.length,3);
        else assert(s.events.some(a=>a.type==='blast' && a.radius===r));
        if(kind===22){
            p.hp=1000;
            s.run(600);
            assert(s.events.filter(a=>a.type==='threat' && a.kind===22).length>=2);
        }
    }
});
test('新增精英分别可持续砸地、快速扑跃、留下大范围长效酸池',()=>{
    const heavy=duel(17,3);
    heavy.s.run(65);
    assert(heavy.e.hp>0 && heavy.p.hp<100 && heavy.s.events.some(a=>a.radius===3.65));
    const fast=duel(18,4);
    fast.s.run(18);
    assert(fast.e.y>0 && fast.e.readyAt<150);
    const swamp=duel(19,9);
    swamp.s.run(48);
    const [pool]=swamp.s.v.acid;
    assert.equal(pool.r,3.45);
    assert.equal(pool.end-pool.land,4.5);
});
test('长途追击只转向十米内最近的活人，换人冷却三秒，倒地仍沿原路回撤',()=>{
    const {s,e,p}=duel(0,18);
    p.z=-150;
    const b={...p,id:1,x:11,z:-26},c={...b,id:2,x:13},down={...b,id:3,x:1,hp:0,down:15};
    s.v.players.push(b,c,down);
    s.run(330);
    assert(e.target===p && e.z< -20);
    const trail=e.trail,nav=e.nav;
    Object.assign(b,{x:8,z:e.z});
    Object.assign(c,{x:5,z:e.z});
    s.run(12);
    assert.equal(e.target,c);
    assert.equal(e.trail,trail);
    assert.notEqual(e.nav,nav);
    c.x=130;
    b.x=18;
    s.run(167);
    assert.equal(e.target,c);
    assert(e.x>10 && Math.abs(e.x-b.x)<10);
    s.run(13);
    assert.equal(e.target,b);
    b.hp=0;
    s.run(1);
    assert.equal(e.target,null);
    for(let i=0;i<900 && e.trail;i++)s.run(1);
    assert.equal(e.trail,null);
    assert(Math.hypot(e.x,e.y,e.z)<.05);
});

test('初次锁定期间不转头，冷却后距离相近不抢仇恨，拉开三米才切换',()=>{
    const {s,e,p}=duel(0,20);
    const b={...p,id:1,z:-7};
    s.v.players.push(b);
    s.run(120);
    assert.equal(e.target,p);
    p.z=e.z-12;
    b.z=e.z-10;
    s.run(84);
    assert.equal(e.target,p);
    p.z-=2;
    s.run(12);
    assert.equal(e.target,b);
});

test('主潮换人遵守新目标的名额上限，并把旧目标的名额还回去',()=>{
    const s=game();
    s.horde.burst(7);
    const a={id:0,x:0,y:0,z:-18,hp:500},b={...a,id:1},c={...a,id:2};
    s.v.players.push(a,b,c);
    for(const [i,e] of s.enemies.entries()){
        Object.assign(e,{x:i-3,y:0,z:0,pace:4});
        s.horde.damage(e,1,i<5?a:i===5?b:c,false,true);
    }
    a.z=c.z=-150;
    s.run(204);
    assert.equal(s.enemies.filter(e=>e.target===b).length,5);
    b.z=-150;
    a.z=-22;
    s.run(192);
    assert.equal(s.enemies.filter(e=>e.target===a).length,5);
});

test('预警后锁定方向，玩家侧闪能躲开扑击和蛮冲，扑空留出反击期',()=>{
    for (const kind of [2,3]) {
        const {s,e,p}=duel(kind,5);
        s.run(3);
        assert.equal(Math.floor(e.action),kind+2);
        assert.equal(e.z,0);
        p.x=4;
        s.run(74);
        assert.equal(p.hp,100);
        assert(Math.abs(e.x)<.02 && e.z< -4 && e.grounded);
        assert.equal(Math.floor(e.action),7);
    }
});
test('预警期射击打断呼号，爆头打断扑击、冲撞、喷吐与裂囊',()=>{
    for(const kind of [1,2,3,4,6]) {
        const {s,e,p}=duel(kind,kind===6?2:4);
        s.run(5);
        assert(s.events.some(q=>q.type==='threat' && q.kind===kind));
        s.horde.damage(e,4,p,kind!==1,true);
        assert(!e.special && e.stun>0);
        s.run(72);
        assert(!s.events.some(a=>a.text?.includes('呼号者') || a.type==='blast'));
        assert.equal(p.hp,100);
    }
});
test('裂囊自爆留有撤离窗口，近身承伤，遮挡与范围外安全，死亡只结算一次',()=>{
    const {s,e,p}=duel(6,2);
    const q={...p,id:1},covered={...p,id:2};
    s.v.players.push(q,covered);
    s.clear=(a,b)=>b!==covered;
    s.run(35);
    assert.equal(p.hp,100);
    p.z=-5;
    s.run(32);
    assert.equal(q.hp,100-e.strike);
    assert.equal(covered.hp,100);
    assert.equal(p.hp,100);
    assert.equal(s.kills.filter(a=>a[0]===e.id).length,1);
});
test('盾臂只能挡正面躯干射击，侧后方和爆头绕过，破裂后不再减伤',()=>{
    const {s,e,p}=duel(7,4);
    const hit=(head=false)=>{const hp=e.hp;s.horde.damage(e,20,p,head,true);return hp-e.hp;};
    assert.equal(hit(),8);
    assert.equal(hit(true),20);
    p.z=4;
    while(e.hp>e.maxHp*.55)assert.equal(hit(),20);
    p.z=-4;
    assert.equal(hit(),20);
    assert.equal(s.events.filter(a=>a.type==='crash' && a.kind===7).length,1);
});
test('吐酸落点锁定，射手阵亡后仍会着地并消散，躲开落点无伤',()=>{
    const {s,e,p}=duel(4,8);
    s.run(24);
    p.x=4;
    s.run(22);
    assert.equal(s.v.acid.length,1);
    assert.equal(s.v.acid[0].x,0);
    s.horde.damage(e,500,p);
    s.run(50);
    assert.equal(p.hp,100);
    p.x=0;
    s.run(50);
    assert(p.hp<100);
    s.run(140);
    const hp=p.hp;
    assert.equal(s.v.acid.length,0);
    s.run(100);
    assert.equal(p.hp,hp);
});
test('蛮冲撞墙会停下失衡，酸弹不能越过封闭掩体',()=>{
    for(const kind of [3,4]){
        const {s,e,p}=duel(kind,6);
        const world=[{shapes:[{m:[1,0,0,0,1,0,0,0,1,0,-.5,0],size:[55,1,55]},
            {m:[1,0,0,0,1,0,0,0,1,0,1.8,-3],size:[10,4,.4]}]}];
        s.trace=createTrace(world);
        s.motion=createMotion(world);
        s.run(60);
        assert.equal(p.hp,100);
        assert(e.z> -3);
        assert(!s.v.acid.length);
        if(kind===3)assert(s.events.some(a=>a.type==='crash' && a.kind===3) && e.stun>0);
    }
});
