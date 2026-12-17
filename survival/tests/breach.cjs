// Package first, then node --test survival/tests/breach.cjs
'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const {gunzipSync}=require('node:zlib');
const page=readFileSync(process.env.GAME_FILE||join(__dirname,'../../dist/断潮.html'),'utf8');
const unpack=id=>gunzipSync(Buffer.from(page.split('id="'+id+'"')[1].split('>')[1].split('<')[0],'base64')).toString();
const world=JSON.parse(unpack('scene'));
const {createSession,createReplica,createTrace,createBreachReplay,encodeState,decodeState}=new Function(
    unpack('sim')+'\n'+readFileSync(join(__dirname,'../link.js'),'utf8')+
    '\nreturn {createSession,createReplica,createTrace,createBreachReplay,encodeState,decodeState}')();
const make=()=>createSession(world,{seed:53,players:[{id:0,name:'甲',hero:0,role:4}]});

test('only designated upright partitions are cut, with no shared mutation between rooms',()=>{
    const s=make();
    const before=structuredClone(world.objects.filter(o=>o.target?.kind==='wall'));
    let n=0;
    for (const [id,o] of world.objects.entries()){
        if (o.target?.kind!=='wall'||o.mat==='glass') {
            s.breach.hit(id,[0,1,0],{gun:0});
            continue;
        }
        assert(!o.mesh&&o.shapes.length===1&&o.size[1]>=3&&Math.min(o.size[0],o.size[2])<=1);
        const xyz=o.m.slice(9),a=o.size[0]<o.size[2]?0:2;
        xyz[a]+=o.size[a]/2;
        const first={gun:0};
        s.breach.hit(id,xyz,first);
        assert(first.cut,o.id);
        const origin=xyz.slice(),dir=[0,0,0];
        origin[a]+=.02;
        dir[a]=-1;
        const hit=s.trace.contact(...origin,...dir,1.02);
        assert(hit?.index===id&&hit.distance>.055&&hit.distance<.25,o.id);
        n++;
    }
    assert.equal(n,20);
    assert.equal(s.v.cuts.length,n*5);
    assert.deepEqual(world.objects.filter(o=>o.target?.kind==='wall'),before);
    const pristine=createTrace(world.objects);
    assert.equal(pristine.shot(-54,2.7,-61,0,0,-1,4),1);
});

test('all twenty partitions pass a shot through a small breach and a standing player through a full upgrade',()=>{
    for (const tier of [0,2]) {
        const s=make(), p=s.v.players[0];
        p.upgrades[2]=tier;
        for (const [id,o] of world.objects.entries()) {
            if (o.target?.kind!=='wall'||o.mat==='glass') continue;
            const [x,y,z]=o.m.slice(9), across=o.size[0]<o.size[2];
            Object.assign(p,{x:x+(across?2.3:0),y:y-o.size[1]/2+.01,z:z+(across?0:2.3),
                yaw:across?Math.PI/2:0,pitch:0,grounded:true,vx:0,vy:0,vz:0,ammo:1,
                fireHeld:false,fireDelay:0,reload:0,swing:0,bloom:0});
            const ray=[p.x,p.y+1.66,p.z,across?-1:0,0,across?0:-1,3.1];
            assert.equal(s.trace.pick(...ray,true)?.index,id,o.id);
            s.step({0:{fire:true,actions:['fire'],yaw:p.yaw,pitch:0}});
            assert.equal(s.trace.shot(...ray),3.1,o.id);
            for (let j=0;j<55;j++) s.motion.step(p,1/60,1,0,false,false);
            assert.equal((across?p.x-x:p.z-z)<-.8,tier===2,o.id);
        }
    }
});

test('one shell opens the ticket office and replays for a late client, worker reset restores the wall',()=>{
    const s=make(), p=s.v.players[0];
    Object.assign(p,{x:-53.61,y:.02,z:-57.5,yaw:0,pitch:-.134,grounded:true});
    p.upgrades[2]=2;
    const id=world.objects.findIndex(o=>o.id==='Terminal/Wall_0022');
    const ray=[p.x,1.05,p.z,0,0,-1,9];
    assert.equal(s.trace.shot(...ray),4.5);
    s.step({0:{fire:true,actions:['fire'],yaw:0,pitch:p.pitch}});
    const shot=s.v.events.find(e=>e.type==='shot');
    assert(shot.cut&&shot.surface[7]===id);
    assert.equal(s.v.cuts.length,5);
    assert.equal(s.trace.shot(...ray),9);
    for (let i=0;i<24;i++) s.step();
    const frame=decodeState(encodeState(s.v,s.enemies));
    assert(!frame.v.events.some(e=>e.type==='shot'));
    const r=createReplica(world,0);
    r.receive(frame);
    for (let i=0;i<90;i++){
        const cmd={yaw:0,pitch:0,f:1,actions:[]};
        r.predict(cmd);
        s.step({0:cmd});
        assert(Math.abs(p.z-r.predictedPlayer.z)<.001);
    }
    assert(p.z<-65);

    // Exercise the slot allocation of a city larger than the original
    // inspection build, including repeated updates and restarting the match.
    const objects=world.objects.slice();
    objects.length=Math.max(objects.length,37000);
    const visible=new Map([[id,objects[id]]]);
    let strikes=0;
    const replay=createBreachReplay(objects,{
        strike(){strikes++;},hide(key){visible.delete(key);},
        parent(key,root){assert(key>=objects.length&&key<64000);assert.equal(root,id);},
        put(key,o){visible.set(key,o);}
    });
    replay(frame.v.cuts);
    replay(frame.v.cuts.slice());
    assert.equal(strikes,1);
    assert(!visible.has(id)&&visible.size>10);
    const meshRay=createTrace(Array.from(visible.values(),({m,size})=>({shapes:[{m,size}]})));
    assert.equal(meshRay.shot(...ray),9);
    replay([]);
    assert.deepEqual([...visible],[[id,objects[id]]]);
});
