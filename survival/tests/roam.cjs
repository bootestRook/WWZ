// node --test survival/tests/roam.cjs
'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync,readdirSync}=require('node:fs');
const {join}=require('node:path');
const {gunzipSync}=require('node:zlib');
const scripts=readdirSync(join(__dirname,'../sim')).filter(f=>f.endsWith('.js'));
const code=['../../cpu/motion.js','../../cpu/rush.js','../../cpu/voxels.js',...scripts.map(f=>'../sim/'+f)]
    .map(f=>readFileSync(join(__dirname,f),'utf8')).join('\n');
const {createSession,createHorde,createLanes,createMotion,createTrace,encodeState,decodeState}=new Function(code+
    '\nreturn {createSession,createHorde,createLanes,createMotion,createTrace,encodeState,decodeState};')();

function box(x,y,z,...size) {
    return {shapes:[{m:[1,0,0,0,1,0,0,0,1,x,y,z],size}]};
}
function match(...obstacles) {
    let seed=265;
    const objects=[box(0,-.5,0,500,1,500),...obstacles];
    const player={id:0,x:-185,y:0,z:195,yaw:0,hp:5000};
    const v={time:0,phase:'prep',players:[player],events:[],items:[],sent:0,gate:100,quota:1,wave:1,front:0,difficulty:0};
    const s={v,player,enemies:[],lanes:createLanes(),motion:createMotion(objects),trace:createTrace(objects),
        rand:()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296),
        clear(a,b) {
            const dx=b.x-a.x,dy=b.y-a.y,dz=b.z-a.z,d=Math.hypot(dx,dy,dz);
            return d<.1 || s.trace(a.x,a.y+1.05,a.z,dx/d,dy/d,dz/d,d)>=d-.06;
        },
        economy:{block:()=>1},kill(){},hurt(p,d){p.hp-=d;},emit(){}};
    s.horde=createHorde(s);
    s.run=n=>{
        for(let i=0;i<n;i++) {
            v.time+=1/60;
            if(v.phase==='prep')s.horde.tickRoam(1/60);
            else s.horde.tick(1/60);
        }
    };
    return s;
}

test('散群避开墙体、悬空点、物资和玩家，在原地附近走停',()=>{
    const s=match(box(1.5,2,0,.5,4,36));
    s.v.items.push({x:0,y:0,z:0});
    s.horde.repopulate([{x:0,z:0,count:7},{x:260,z:40,count:3},{x:-184,z:194,count:5}]);
    assert.equal(s.v.roaming,7);
    assert.equal(s.v.alive,0);
    const start=s.enemies.map(e=>[e.x,e.z]);
    for(const e of s.enemies) {
        assert(Math.hypot(e.x,e.z)>=1.5);
        assert.deepEqual(s.horde.near(e.x,e.z,1),[e]);
    }
    for(let t=0;t<120;t++) {
        s.run(10);
        for(const e of s.enemies) {
            assert(e.x<.91 && Math.abs(e.y)<.01 && Math.hypot(e.x,e.z)<=4.31);
            assert(!e.lane && !e.target && e.roamer);
        }
    }
    assert(s.enemies.some((e,i)=>Math.hypot(e.x-start[i][0],e.z-start[i][1])>.5));
    assert.equal(s.v.gate,100);
    assert.equal(s.v.sent,0);
});

test('隔墙不会首次发现，发现后绕过长墙继续追，玩家倒地才解除',()=>{
    const s=match(box(4,2,0,.5,4,40)),p=s.player;
    s.horde.repopulate([{x:0,z:0,count:4}]);
    Object.assign(p,{x:6,z:0,run:true});
    s.run(120);
    assert(s.enemies.every(e=>!e.target && e.x<3.41));
    Object.assign(p,{x:0,z:14});
    s.run(30);
    assert(s.enemies.every(e=>e.target===p));
    s.run(660);
    assert(p.hp<5000 && s.enemies.every(e=>e.target===p));
    const hp=p.hp;
    Object.assign(p,{x:6,z:13});
    s.run(90);
    assert.equal(p.hp,hp);
    assert(s.enemies.every(e=>e.target===p));
    s.run(330);
    assert(p.hp<hp && s.enemies.every(e=>e.target===p && e.x>4.59));
    p.hp=0;
    s.run(30);
    assert(s.enemies.every(e=>!e.target && !e.trail && e.x>4.59));
});

test('散群持续追出原街区，震退和眩晕只打断动作',()=>{
    const s=match(),p=s.player;
    s.horde.repopulate([{x:0,z:0,count:1}]);
    const [e]=s.enemies;
    Object.assign(p,{x:0,z:5,run:true});
    s.run(15);
    assert.equal(e.target,p);
    p.z=110;
    s.run(720);
    const z=e.z;
    assert(z>50 && e.target===p);
    e.repel=.55;e.stun=1.25;
    s.run(60);
    assert(e.z<z-2 && e.target===p);
    s.run(900);
    assert(e.z>108 && e.target===p && p.hp<5000);
});

test('散群追击途中不会隔墙或隔层换人，可见的近处队员可以接走追兵',()=>{
    const s=match(box(3,2,25,.5,4,80)),p=s.player;
    s.horde.repopulate([{x:0,z:0,count:1}]);
    const [e]=s.enemies;
    Object.assign(p,{x:0,z:6,run:true});
    s.run(15);
    assert.equal(e.target,p);
    p.z=120;
    s.run(240);
    const hidden={...p,id:1,x:4,z:e.z},above={...p,id:2,y:5,z:e.z};
    s.v.players.push(hidden,above);
    s.run(36);
    assert.equal(e.target,p);
    const nearby={...p,id:3,x:-7,z:e.z};
    s.v.players.push(nearby);
    s.run(12);
    assert.equal(e.target,nearby);
    s.run(150);
    assert(nearby.hp<5000);
});

test('一击倒地也会惊动附近同伴，隔街的另一群不联动',()=>{
    const s=match(),p=s.player;
    s.horde.repopulate([{x:0,z:0,count:4},{x:40,z:0,count:4}]);
    Object.assign(p,{x:20,z:0});
    s.run(60);
    assert(s.enemies.every(e=>!e.target));
    const victim=s.enemies[0];
    assert(s.horde.damage(victim,victim.maxHp,p));
    assert(!s.horde.damage(victim,victim.maxHp,p));
    s.run(18);
    assert.equal(s.v.roamKills,1);
    assert.equal(s.v.roaming,7);
    assert.equal(s.enemies.filter(e=>e.target===p && e.roamer===victim.roamer).length,3);
    assert(s.enemies.filter(e=>e.roamer!==victim.roamer).every(e=>!e.target));
});

test('近处打空也会惊动可见散群，隔墙和远处不响应',()=>{
    const s=match(box(10,2,0,.5,4,40)),p=s.player;
    s.horde.repopulate([{x:0,z:0,count:3},{x:20,z:20,count:3},{x:50,z:0,count:3}]);
    Object.assign(p,{x:20,z:0});
    s.run(24);
    assert(s.enemies.every(e=>!e.target));
    s.v.events.push({type:'shot',pid:p.id,hit:false});
    s.run(15);
    assert.equal(s.enemies.filter(e=>e.target===p).length,3);
    assert(s.enemies.every(e=>(e.target===p)===(e.roamer.z===20)));
});

test('整群都可追击，开波保留散群和快照，只有主潮计入核心防守结算',()=>{
    const s=match(),p=s.player,{v,horde,enemies}=s;
    horde.repopulate([{x:100,z:100,count:7},{x:-100,z:-100,count:4}]);
    Object.assign(p,{x:100,z:105});
    s.run(30);
    const pursuing=enemies.filter(e=>e.target===p);
    assert.equal(pursuing.length,7);
    v.phase='wave';
    horde.begin();
    s.run(1);
    assert(pursuing.every(e=>enemies.includes(e) && e.target===p));
    assert.equal(v.roaming,11);
    assert.equal(v.sent,1);
    assert.equal(v.alive,1);
    const snap=decodeState(encodeState(v,enemies));
    assert.equal((snap.v.alive+snap.v.roaming)*10,snap.actors.length);
    for(let i=0;i<enemies.length;i++) assert.equal(snap.actors[10*i],enemies[i].id);
    for(let i=0;i<3600 && v.gate===100;i++)s.run(1);
    assert(v.gate<100 && v.alive===1);
    const attacker=enemies.find(e=>!e.roamer);
    assert(attacker.siege);
    horde.damage(attacker,attacker.hp,p);
    s.run(1);
    assert.equal(v.alive,0);
    assert.equal(v.roaming,11);
    v.phase='prep';
    v.wave++;
    p.yaw=Math.PI;
    const near=enemies.filter(e=>e.x>0),far=enemies.filter(e=>e.x<0);
    horde.repopulate([{x:90,z:98,count:7},{x:-100,z:100,count:3}]);
    assert(near.every(e=>enemies.includes(e)));
    assert(far.every(e=>!enemies.includes(e)));
    assert.equal(v.roaming,near.length+3);
    assert.equal(horde.near(-100,100,6).length,3);
    horde.repopulate([]);
    assert.equal(enemies.length,0);
    assert.equal(v.roaming,0);
});

test('独行者不会截断后续大群，散群和主潮按相同难度和时间成长',()=>{
    for(const [difficulty,initial,late] of [[0,90,104],[1,117,136],[2,144,167]]){
        const {v,horde,enemies}=match();
        v.difficulty=difficulty;
        horde.repopulate([{x:0,z:0,count:1},{x:40,z:0,count:12}]);
        assert.equal(v.roaming,13);
        assert.equal(horde.near(0,0,5).length,1);
        assert(enemies.every(e=>e.maxHp===initial && e.hp===initial));
        horde.damage(enemies[0],24,v.players[0]);
        const {actors}=decodeState(encodeState(v,enemies));
        assert.equal(actors[6],initial-24);
        assert.equal(actors[16],initial);
        horde.repopulate([]);
        v.wave=25;
        v.time=2400;
        horde.repopulate([{x:0,z:210,count:1}]);
        assert.equal(enemies[0].hp,late);
        horde.burst(1);
        assert.equal(enemies[0].hp,late);
    }
});

test('新散群与同一时刻的主潮同步成长，保留的追击者不回血也不加速',()=>{
    const s=match(),p=s.player,{v,horde,enemies}=s;
    horde.repopulate([{x:0,z:0,count:3}]);
    const old=enemies[0],pace=old.pace;
    Object.assign(p,{x:0,z:5,yaw:Math.PI,run:true});
    s.run(24);
    assert.equal(old.target,p);
    horde.damage(old,17,p);
    Object.assign(v,{wave:13,time:1200});
    horde.repopulate([{x:0,z:-60,count:6}]);
    const fresh=enemies.find(e=>e.z< -50);
    assert(fresh?.roamer);
    assert.deepEqual([fresh.hp,fresh.maxHp,fresh.strike],[97,97,8]);
    v.phase='wave';
    horde.begin();
    s.run(1);
    const runner=enemies.find(e=>!e.roamer);
    assert.deepEqual([runner.hp,runner.strike],[fresh.hp,fresh.strike]);
    assert(enemies.includes(old) && old.target===p);
    assert.deepEqual([old.hp,old.maxHp,old.strike,old.pace],[73,90,6,pace]);
    const {actors}=decodeState(encodeState(v,enemies));
    for(const [i,e] of enemies.entries())assert.equal(actors[i*10+6],e.hp);
});

test('波间保留近身散群，不看玩家朝向，多波不累积',()=>{
    const s=match(),p=s.player;
    s.horde.repopulate([{x:0,z:-22,count:4},{x:0,z:210,count:5}]);
    const nearby=s.enemies.filter(e=>e.z<0);
    assert.equal(nearby.length,4);
    Object.assign(p,{x:0,z:0});
    for(s.v.wave=2;s.v.wave<=10;s.v.wave++) {
        p.yaw+=Math.PI;
        s.horde.repopulate([{x:0,z:-22,count:4},{x:0,z:100,count:5}]);
        assert.equal(s.v.roaming,9);
        assert.deepEqual(s.enemies.filter(e=>e.z<0),nearby);
        assert.equal(s.horde.near(0,100,6).length,5);
    }
});

test('实景整备期会受袭，最后一名主潮敌人倒下后结算换点，近身散群继续追击',()=>{
    const page=readFileSync(join(__dirname,'../../dist/断潮.html'),'utf8');
    const scene=page.match(/<script[^>]*id="scene"[^>]*>([^<]+)<\/script>/)[1];
    const world=JSON.parse(gunzipSync(Buffer.from(scene,'base64')));
    const s=createSession(world,{seed:3918,players:[{id:0,name:'甲',hero:0,role:0}]});
    const {v,horde,enemies}=s,p=v.players[0],guard=enemies[0];
    assert.equal(v.phase,'prep');
    assert(guard?.roamer && v.roaming===enemies.length);
    Object.assign(p,{x:guard.x,y:guard.y,z:guard.z,grounded:true});
    for(let i=0;i<90 && p.hp===100;i++) s.step();
    assert(p.hp<100 && guard.target===p);
    assert.equal(v.sent,0);
    const before=new Set(enemies);
    // Shorten only the preparation clock and quota. Go through the actual
    // phase transition, settlement delay and next preparation.
    v.left=1/60;
    v.quota=1;
    s.step();
    s.step();
    assert.equal(v.phase,'wave');
    assert.equal(v.alive,1);
    assert(enemies.includes(guard));
    horde.damage(enemies.find(e=>e.lane),1000,p);
    for(let i=0;i<65 && v.phase==='wave';i++) s.step();
    assert.equal(v.phase,'prep');
    assert.equal(v.cleared,1);
    assert.equal(v.wave,2);
    assert.equal(v.gate,100);
    assert.equal(v.alive,0);
    assert.equal(v.roaming+v.pursuing,enemies.length);
    assert(enemies.includes(guard) && guard.target===p);
    assert(enemies.some(e=>!before.has(e)));
    assert([...before].some(e=>!enemies.includes(e)));
});
