// node --test survival/tests/fall.cjs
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
const {createSession,createReplica,encodeState,decodeState}=new Function(source+
    '\nreturn {createSession,createReplica,encodeState,decodeState}')();

function box(x,y,z,...size){
    return {m:[1,0,0,0,1,0,0,0,1,x,y,z],size};
}
function game(...shapes){
    const players=[0,1].map(id=>({id,role:id,hero:id,name:'P'+id}));
    const floor=box(0,-1,-240,960,2,620);
    return createSession({objects:[{shapes:[floor,...shapes]}]},{players,seed:44});
}
function drop(p,y,x=12,z=-40){
    Object.assign(p,{x,y,z,yaw:0,vx:0,vy:0,vz:0,grounded:false});
}
function run(s,frames,input={}){
    for(let i=0;i<frames;i++)s.step({0:input});
}

test('不同高度连续落地不扣血或护盾，不触发受伤事件',()=>{
    const s=game(),[p,q]=s.v.players;
    p.hp=1;q.shield=40;
    for(const height of [3,6,13,45,65,120]){
        drop(p,height);
        drop(q,height,18);
        for(let i=0;i<240 && !p.grounded;i++)s.step();
        assert(p.grounded&&q.grounded&&Math.abs(p.y)<.01);
        assert.deepEqual([p.hp,q.hp,q.shield],[1,100,40]);
        assert(!s.v.events.some(e=>e.type==='hurt'||e.text?.includes('坠落')));
    }
});

test('高空松钩、打空和普通着地均不受伤',()=>{
    for(const catchWall of [true,false]){
        const s=game(box(12,15,-46,6,30,1)),[p]=s.v.players;
        drop(p,34);
        while(p.y>9)s.step();
        run(s,1,{actions:['hook'],pitch:.45,yaw:catchWall?0:Math.PI});
        assert.equal(!!p.hook,catchWall);
        run(s,16);
        if(catchWall){
            assert(p.vy>0&&p.hook);
            run(s,1,{jump:true});
        }
        run(s,180);
        assert(p.grounded);
        assert.equal(p.hp,100);
    }
});

test('着地前受攻击只扣攻击伤害',()=>{
    const s=game(),[p]=s.v.players;
    drop(p,10);
    for(let i=0;i<60 && p.y>1;i++)s.step();
    assert(!p.grounded && p.y<=1);
    s.hurt(p,5);
    run(s,10);
    assert(p.grounded);
    assert.equal(p.hp,95);
});

test('普通跳跃、连续下台阶、跳下六米平台均安全',()=>{
    const stairs=Array.from({length:20},(_,i)=>box(12,2-.1*i,-40-i,4,4-.2*i,1));
    const s=game(...stairs),[p]=s.v.players;
    drop(p,4.01);
    run(s,5);
    run(s,240,{f:1});
    assert(p.grounded && p.y<.01 && p.z< -60);
    s.step({0:{jump:true}});
    assert(!p.grounded);
    run(s,60);
    assert(p.grounded && p.hp===100);

    const ledge=game(box(12,3,-38,5,6,5)),[q]=ledge.v.players;
    drop(q,6.01);
    run(ledge,5);
    assert(q.grounded && q.y>=6);
    ledge.step({0:{jump:true,f:1}});
    run(ledge,90,{f:1});
    assert(q.grounded && q.y<.01);
    assert.equal(q.hp,100);
});

test('实图冲出码头后联机预测不回核心，满盾落水直接阵亡，30 秒后在原岸边复活',()=>{
    const html=readFileSync(join(root,'dist/断潮.html'),'utf8');
    const body=html.match(/<script [^>]*id="scene"[^>]*>([^<]+)</)[1];
    const world=JSON.parse(gunzipSync(Buffer.from(body,'base64')));
    const players=[0,1].map(id=>({id,role:id,hero:id,name:'P'+id}));
    const s=createSession(world,{players,seed:883,difficulty:2}),[p,mate]=s.v.players;
    const client=createReplica(world,p.id);
    const sync=()=>client.receive(decodeState(encodeState(s.v,s.enemies)));
    drop(p,0,140,40);
    p.shield=100;
    sync();
    for(let i=1;i<=360 && p.hp;i++){
        const cmd={f:1,run:true,yaw:Math.PI};
        client.predict(cmd);
        s.step({0:cmd});
        assert(client.predictedPlayer.x>110 && p.x>110);
        if(i%3===0 && p.hp)sync();
    }
    assert(mate.hp>0 && !p.down && !p.hp && !p.shield);
    assert.equal(p.respawn,30);
    assert(s.v.events.some(e=>e.text?.includes('落水阵亡')));
    const {x,z}=p;
    assert(Math.abs(x-140)<1 && z>40 && p.grounded);
    sync();
    assert.equal(client.predictedPlayer.respawn,30);
    run(s,30*60-1);
    assert(!p.hp && p.respawn>0);
    s.step();
    sync();
    const d=Math.hypot(p.x-x,p.z-z);
    assert(d>=6 && d<=22 && p.grounded && p.hp===100 && p.respawn===0);
    assert.equal(client.predictedPlayer.x,p.x);
    run(s,120);
    assert(p.hp===100 && p.grounded && Math.abs(p.y)<.01);
});

test('空中遭击和松钩后越界都能返回陆地，普通运动控制器保留原有重置',()=>{
    const s=game(),[p,q]=s.v.players;
    drop(p,0,150,65);
    drop(q,0,-150,65);
    run(s,3);
    drop(p,1,150,74);
    s.hurt(p,120);
    assert(p.respawn===30 && p.z===65 && !p.down);
    drop(q,-9.9,-150,85);
    q.hookFlight={x:0,z:0};
    q.vy=-15;
    s.step();
    assert(q.respawn===30 && q.z===65 && !q.hookFlight);
    run(s,30*60);
    assert([p,q].every(a=>a.hp===100 && a.grounded && a.z<70 && Math.abs(a.x)>110));
    const probe={};
    drop(probe,-11,140,85);
    s.motion.step(probe,1/60,0,0,false,false);
    assert.deepEqual([probe.x,probe.z],[0,8]);
});
