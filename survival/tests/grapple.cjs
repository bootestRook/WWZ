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

test('瞄空和射程外也出钩，射程端点 65 米能挂住，稍远则只收绳',()=>{
    assert.equal(HOOK.range,65);
    const {s,p}=setup(box(0,8,-70-HOOK.range-.5,20,16,1));
    for(const [yaw,pitch] of [[Math.PI,0],[0,.7],[.05,0]]){
        run(s,1,{...hook,yaw,pitch});
        assert.equal(p.hook,null);
        assert.equal(p.hookFlight,null);
        assert.equal(s.v.events.at(-1).miss,true);
        assert.equal(p.hookMiss.distance,65);
        assert(p.grounded&&p.z===-70&&p.vy===0);
    }
    run(s,18);
    assert.equal(p.hookMiss,null);
    run(s,1,{...hook,yaw:0,pitch:0});
    assert.equal(p.hook.z,-70-HOOK.range);
    assert.equal(s.v.events.at(-1).miss,false);
    assert.equal(s.v.events.at(-1).z,p.hook.z);
    assert(p.vz<0);
    run(s,1,hook);
    assert.equal(p.hook,null);
    run(s,1,{...hook,yaw:Math.PI});
    assert(p.hookMiss&&!p.grounded&&p.hookFlight);
    run(s,1,{...hook,yaw:0});
    assert(p.hook&&!p.hookMiss);
    const near=setup(box(0,4,-72,12,8,.2));
    run(near.s,1,hook);
    assert(!near.p.hook&&near.p.hookMiss.distance<2&&near.p.grounded);
});

test('地面钩锁贴地滑行，空中向下出钩可到达地面或平台',()=>{
    for(const [height,forward,top] of [[0,20,0],[0,64,0],[38,32,0],[60,7,0],[9,21,4],[0,21,1]]){
        const {s,p}=top?setup(box(0,top/2,-70-forward,12,top,8)):setup();
        Object.assign(p,{y:height+.00001,grounded:!height});
        run(s,1,{...hook,pitch:Math.atan2(top-p.y-1.66,forward)});
        assert(p.hook.floor&&p.hook.index===(top?1:0));
        for(let i=0;i<150&&p.hook;i++){
            if(!height&&!top)assert(p.grounded);
            run(s,1);
        }
        assert(!p.hook);
        run(s,30);
        assert(p.grounded&&!p.hookFlight&&Math.abs(p.y-top)<.01);
        assert(Math.abs(p.z+70+forward)<.6);
        assert.equal(p.hp,100);
    }
});

test('坡道可挂，地面牵引遇到挡脚矮栏时不会穿越或卡住',()=>{
    const ramp={shapes:[{tri:[-4,0,-75,4,0,-75,4,6,-95, -4,0,-75,4,6,-95,-4,6,-95]}]};
    const {s,p}=setup(ramp);
    run(s,1,{...hook,pitch:Math.atan2(4.5-p.y-1.66,20)});
    assert(p.hook.floor&&p.hook.index===1);
    run(s,100);
    assert(p.grounded&&!p.hook&&Math.hypot(p.y-4.5,p.z+90)<1);
    const bar=setup(box(0,.3,-78,4,.6,.2));
    run(bar.s,1,{...hook,pitch:Math.atan2(-1.66,24)});
    assert(bar.p.hook.floor&&bar.p.hook.index===0);
    run(bar.s,45);
    assert(!bar.p.hook&&!bar.p.hookFlight&&bar.p.z> -78&&bar.p.z< -77);
});

test('天花板可牵引，接近后松钩再钩地面，不触发蹬墙',()=>{
    const {s,p}=setup(box(0,16,-82,18,1,12));
    run(s,1,{...hook,pitch:Math.atan2(15.5-1.66,12)});
    assert.equal(p.hook.index,1);
    assert(!p.hook.wall&&!p.hook.floor);
    for(let i=0;i<90&&p.hook;i++)run(s,1);
    assert(!p.hook&&!p.grounded&&p.y>12&&p.vz<0);
    run(s,1,{...hook,pitch:Math.atan2(-p.y-1.66,18)});
    assert(p.hook.floor&&p.hook.index===0);
    const {z}=p.hook;
    run(s,125);
    assert(p.grounded&&!p.hook&&Math.abs(p.z-z)<1&&p.hp===100);
});

test('贴墙到达后下一帧就能转身连钩，主机和预测在延迟快照下保持一致',()=>{
    const {s,p}=setup(box(0,15,-86,6,30,1),box(0,15,-63,6,30,1));
    const r=createReplica(s.world,p.id);
    const snapshot=()=>decodeState(encodeState(s.v,s.enemies));
    r.receive(snapshot());
    let pending;
    function step(input){
        r.predict(input);
        s.step({0:input});
        if(input.seq%3===1)pending=snapshot();
        if(input.seq%3===0)r.receive(pending);
        const q=r.predictedPlayer;
        assert.deepEqual([q.hook,q.hookMiss,q.hookAge,q.x,q.y,q.z],[p.hook,p.hookMiss,p.hookAge,p.x,p.y,p.z]);
    }
    step({...hook,pitch:1.42});
    assert(p.hookMiss);
    step({...hook,pitch:.6});
    assert.equal(p.hook.index,1);
    for(let i=0;i<90&&p.hook;i++)step({});
    assert(!p.hook&&!p.grounded&&p.y>7&&p.vy>0&&p.vz>0);
    step({...hook,yaw:Math.PI,pitch:.45});
    assert.equal(p.hook.index,2);
    for(let i=0;i<90&&p.hook;i++)step({});
    assert(!p.hook&&!p.grounded&&p.y>14&&p.vz<0);
    step({...hook,yaw:0,pitch:0});
    assert.equal(p.hook.index,1);
    assert.equal(p.hp,100);
});

test('斜向贴墙保留沿墙速度，低挂点在脚边自动松开',()=>{
    const {s,p}=setup(box(0,20,-90.5,50,40,1));
    run(s,1,{...hook,yaw:.6,pitch:.35});
    assert(p.hook);
    for(let i=0;i<90&&p.hook;i++)run(s,1);
    assert(!p.hook&&p.vx< -4&&p.vz>0&&p.vy>0);
    const low=setup(box(0,4,-90.5,10,8,1));
    run(low.s,1,{...hook,pitch:Math.atan2(.1-1.66,20)});
    assert(low.p.hook);
    run(low.s,70);
    assert(low.p.z< -88.75&&low.p.grounded&&!low.p.hook&&!low.p.hookFlight);
});

test('撞上障碍物后绳索断开，可直接重新出钩',()=>{
    const {s,p}=setup(box(0,10,-95,20,20,1),box(1.5,6,-77,1,12,.5));
    run(s,1,hook);
    assert(p.hook);
    for(let i=0;i<30&&p.hook;i++)run(s,1,{r:1});
    assert(!p.hook&&p.z>-77);
    run(s,1,{...hook,yaw:0});
    assert(p.hook||p.hookMiss);
});

test('manual release keeps sideways and forward speed, and does not lock aim or firing',()=>{
    for(const release of [hook,{jump:true}]){
        const {s,p}=setup(box(0,10,-102,40,20,10));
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

test('薄墙挡住角色，高空脱钩着地无伤，遭击倒则立即松钩',()=>{
    const wall=box(0,24,-92,60,48,.02);
    const {s,p}=setup(wall);
    p.y=22;p.grounded=false;
    run(s,1,{...hook,pitch:.65});
    assert(p.hook);
    let peak=0;
    for(let i=0;i<240&&p.hp;i++){
        run(s,1,{f:1});
        peak=Math.max(peak,p.y);
        assert(p.z>=-91.65);
    }
    assert(peak>32&&p.grounded&&p.hp===100);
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
    const {s,p}=setup(box(0,25,-92,40,50,.5));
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

test('实图工地从街道三次连续出钩登上 45 米屋顶，中途不落地',()=>{
    const page=readFileSync(process.env.GAME_FILE||join(root,'dist/断潮.html'),'utf8');
    const scene=page.split('id="scene"')[1].split('>')[1].split('<')[0];
    const world=JSON.parse(gunzipSync(Buffer.from(scene,'base64')));
    const s=createSession(world,{players,seed:44}),p=s.v.players[0];
    Object.assign(p,{x:362,y:.01,z:-388,yaw:0,pitch:Math.atan2(44.5-1.66,40),grounded:true});
    run(s,1,{...hook,pitch:1.4});
    assert(p.hookMiss&&p.grounded);
    for(const [y,z] of [[11.7,-400],[29.7,-424],[44.5,-428]]){
        run(s,1,{...hook,pitch:Math.atan2(y-p.y-1.66,p.z-z)});
        assert(p.hook&&!p.hookMiss&&p.hook.distance<=HOOK.range);
        assert.equal(p.hook.z,z);
        for(let i=0;i<100&&p.hook;i++){
            assert(!p.grounded);
            run(s,1);
        }
        assert(!p.hook&&p.vy>0&&p.y>y-3);
        for(let i=0;i<22;i++){
            run(s,1);
            assert(!p.grounded);
        }
    }
    run(s,60);
    assert(p.grounded&&p.z< -428&&Math.abs(p.y-45)<.01);
    assert.equal(p.hp,100);
    assert.equal(p.hook,null);
    assert.equal(p.hookFlight,null);
    Object.assign(p,{x:362,y:.01,z:-388,yaw:0,pitch:Math.atan2(44.5-1.66,40),grounded:true,vx:0,vy:0,vz:0});
    run(s,1,hook);
    assert(p.hook.distance>58&&p.hook.z===-428);
    run(s,200);
    assert(p.grounded&&p.z< -428&&Math.abs(p.y-45)<.01&&p.hp===100);
});
