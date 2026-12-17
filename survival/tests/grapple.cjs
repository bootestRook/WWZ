// node --test survival/tests/grapple.cjs
'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync,readdirSync}=require('node:fs');
const {join}=require('node:path');
const {gunzipSync}=require('node:zlib');
const root=join(__dirname,'../..');
const scripts=readdirSync(join(root,'survival/sim')).filter(f=>f.endsWith('.js'));
const source=['cpu/motion.js','cpu/rush.js','cpu/voxels.js',...scripts.map(f=>'survival/sim/'+f),'survival/link.js']
    .map(f=>readFileSync(join(root,f),'utf8')).join('\n');
const {createSession,createReplica,encodeState,decodeState,HOOK}=new Function(source+
    '\nreturn {createSession,createReplica,encodeState,decodeState,HOOK}')();
const players=[{id:0,hero:0,role:0,name:'A'},{id:1,hero:1,role:1,name:'B'}];
const hook={actions:['hook']};
function box(x,y,z,...size){
    const m=[1,0,0,0,1,0,0,0,1,x,y,z];
    return {m,size,shapes:[{m,size}]};
}
function setup(...walls){
    const world={objects:[box(0,-1,-240,960,2,620),...walls]};
    const s=createSession(world,{players,seed:44}),p=s.v.players[0];
    Object.assign(p,{x:0,y:.00001,z:-70,yaw:0,pitch:0,grounded:true});
    return {s,p};
}
function run(s,n,cmd={}){
    for(let i=0;i<n;i++)s.step({0:cmd});
}

test('only a reachable vertical surface takes the hook and starts the three-second recharge',()=>{
    const {s,p}=setup(box(0,8,-70-HOOK.range-.5,20,16,1),box(0,5,-75,20,.1,6));
    for(const [yaw,pitch] of [[Math.PI,0],[0,-.65],[0,.7],[.05,0]]){
        run(s,1,{...hook,yaw,pitch});
        assert.equal(p.hook,null);
        assert.equal(p.hookCd,0);
    }
    run(s,1,{...hook,yaw:0,pitch:0});
    assert.equal(p.hook.z,-70-HOOK.range);
    assert.equal(p.hookCd,3);
    const events=s.v.events.filter(e=>e.type==='hook');
    assert.equal(events.length,1);
    assert.equal(events[0].z,p.hook.z);
    run(s,1,hook);
    assert.equal(p.hook,null);
    run(s,177);
    run(s,1,hook);
    assert.equal(p.hook,null);
    assert(p.hookCd>0);
    run(s,1,hook);
    assert(p.hook);
});

test('manual release keeps sideways and forward speed, and does not lock aim or firing',()=>{
    for(const release of [hook,{jump:true}]){
        const {s,p}=setup(box(0,10,-115,40,20,10));
        run(s,1,{...hook,pitch:.34});
        run(s,23,{r:1});
        assert(p.hook&&p.x>1&&p.vx>6&&p.vz< -20);
        const {vx,vy,vz,ammo}=p;
        run(s,1,{...release,yaw:1,pitch:-.4,fire:true});
        assert.equal(p.hook,null);
        assert.equal(p.yaw,1);
        assert.equal(p.ammo,ammo-1);
        assert.equal(p.vx,vx);
        assert.equal(p.vz,vz);
        assert(Math.abs(p.vy-(vy-19.5/60))<1e-6);
        run(s,8,{yaw:0,r:-1});
        assert(p.vx<vx-2&&p.vz< -20);
    }
});

test('a thin facade blocks the capsule, a fatal drop and a knockdown both end the swing',()=>{
    const wall=box(0,24,-100,60,48,.02);
    const {s,p}=setup(wall);
    run(s,1,{...hook,pitch:.52});
    let peak=0;
    for(let i=0;i<240&&p.hp;i++){
        run(s,1,{f:1});
        peak=Math.max(peak,p.y);
        assert(p.z>=-99.65);
    }
    assert(peak>13&&p.grounded&&p.down>0);
    assert.equal(p.hook,null);
    assert.equal(p.hookFlight,null);
    const other=setup(wall);
    run(other.s,1,hook);
    assert(other.p.hook);
    other.s.hurt(other.p,101);
    assert.equal(other.p.hook,null);
    assert.equal(other.p.hookFlight,null);
});

test('a midair knockdown drops the body to the street for a teammate to revive',()=>{
    const {s,p}=setup(box(0,25,-108,40,50,.5));
    run(s,1,{...hook,pitch:.7});
    run(s,45);
    assert(p.hook && p.y>8);
    s.hurt(p,120);
    assert(!p.hook && p.down>0);
    run(s,120);
    assert(p.grounded && p.y<.01 && p.down>0);
});

test('the replica replays cable motion after a breach, then drops a shattered anchor',()=>{
    const wall={...box(0,2,-78,6,4,.2),target:{kind:'wall'}};
    const glass={...box(0,4,-92,10,8,.04),fragile:'glass'};
    const {s,p}=setup(wall,glass),r=createReplica(s.world,p.id);
    const snapshot=()=>decodeState(encodeState(s.v,s.enemies));
    const point=[0,1.66,-77.9];
    s.breach.hit(1,point,{gun:2,blast:[...point,3.2]});
    assert.equal(s.v.cuts.length,5);
    r.receive(snapshot());
    const queue=[];
    for(let i=0;i<30;i++){
        const input={yaw:0,pitch:0,actions:i?[]:['hook']};
        r.predict(input);
        s.step({0:input});
        if(i%3===0)queue.push(snapshot());
        if(i%3===2)r.receive(queue.shift());
        assert.equal(p.hook.index,2);
        assert.deepEqual(r.predictedPlayer.hook,p.hook);
        assert.equal(r.predictedPlayer.y,p.y);
        assert.equal(r.predictedPlayer.z,p.z);
    }
    s.surfaces.shot({x:0,y:1.66,z:-83,gun:3},[0,0,-1,9],1);
    assert.deepEqual(s.v.broken,[2]);
    r.receive(snapshot());
    r.predict({actions:[]});
    run(s,1);
    assert.equal(p.hook,null);
    assert.equal(r.predictedPlayer.hook,null);
    assert.equal(r.predictedPlayer.z,p.z);
});

test('the city construction site can be climbed from street level to its 45 m roof',()=>{
    const page=readFileSync(process.env.GAME_FILE||join(root,'dist/断潮.html'),'utf8');
    const scene=page.split('id="scene"')[1].split('>')[1].split('<')[0];
    const world=JSON.parse(gunzipSync(Buffer.from(scene,'base64')));
    const s=createSession(world,{players,seed:44}),p=s.v.players[0];
    Object.assign(p,{x:362,y:.01,z:-388,yaw:0,pitch:Math.atan2(44.5-1.66,40),grounded:true});
    run(s,1,hook);
    assert.equal(p.hook.z,-428);
    run(s,90);
    assert(p.hook&&!p.grounded&&p.y>30);
    run(s,110);
    assert(p.grounded&&p.z< -428&&Math.abs(p.y-45)<.01);
    assert.equal(p.hp,100);
    assert.equal(p.hook,null);
    assert.equal(p.hookFlight,null);
});
