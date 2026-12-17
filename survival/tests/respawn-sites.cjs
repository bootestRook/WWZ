// node --test survival/tests/respawn-sites.cjs
'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const {gunzipSync}=require('node:zlib');
const read=file=>readFileSync(join(__dirname,file),'utf8');
const src=['../../cpu/motion','../sim/catalog','../sim/trace','../sim/respawn'].map(f=>read(f+'.js')).join('\n');
const {respawnPoint,createTrace,createMotion,inStronghold,defenceObjects}=new Function(src+
    '\nreturn {respawnPoint,createTrace,createMotion,inStronghold,defenceObjects}')();
const box=(x,y,z,...size)=>({shapes:[{m:[1,0,0,0,1,0,0,0,1,x,y,z],size}]});
const state=objects=>({motion:createMotion(objects),trace:createTrace(objects),
    v:{players:[],acid:[]},horde:{near:()=>[]}});
const random=seed=>()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);

test('复活点使用独立随机源，避开同层队友、敌人和酸池',()=>{
    const s=state([box(0,-.5,0,400,1,400)]),p={x:105,y:0,z:0};
    const pick=()=>respawnPoint(s,p,random(923));
    const a=pick();
    assert.deepEqual(pick(),a);
    assert.notDeepEqual(respawnPoint(s,p,random(661)),a);
    s.horde.near=()=>[{...a,y:-6}];
    assert.deepEqual(pick(),a);
    s.horde.near=()=>[a];
    assert(distance(a,pick())>=8);
    s.horde.near=()=>[];
    s.v.players.push({...a,hp:100});
    assert(distance(a,pick())>=2);
    s.v.players.length=0;
    s.v.acid.push({...a,r:2.55});
    assert(distance(a,pick())>2.55);
    for(const x of [109.9,110.1])for(let seed=1;seed<=20;seed++){
        const origin={x,y:1.1,z:0},q=respawnPoint(s,origin,random(seed));
        assert.equal(inStronghold(q),inStronghold(origin));
        assert(distance(q,origin)>=6 && distance(q,origin)<=22 && Math.abs(q.y)<.01);
    }
});

test('小平台被隔墙和空隙截断时缩短复活距离，不能穿墙、跨楼或落到楼下',()=>{
    const s=state([box(0,-.5,0,100,1,100),box(0,5.5,0,7,1,7),
        box(0,5.5,16,20,1,18),box(1.4,7.5,0,.1,3,7)]);
    const p={x:0,y:6,z:0};
    for(let i=0;i<12;i++){
        const q=respawnPoint(s,p,random(i));
        assert(distance(q,p)>1 && q.x<=1.01 && Math.abs(q.x)<3.5 && Math.abs(q.z)<3.5);
        assert(Math.abs(q.y-6)<.01);
    }
});

test('实图地面、坡道、地下、环廊和屋顶复活后，玩家胶囊稳定落地且仍在原区',t=>{
    const body=read('../../dist/断潮.html').match(/<script [^>]*id="scene"[^>]*>([^<]+)</)[1];
    const world=JSON.parse(gunzipSync(Buffer.from(body,'base64')));
    const s=state(defenceObjects(world.objects));
    const points=[{x:273.25,y:2.625,z:-222.5},{x:0,y:0,z:-75},...world.outposts];
    let ordinary=0;
    const roll=random(883);
    for(const p of points){
        const q=respawnPoint(s,p,roll),d=distance(q,p);
        assert.equal(inStronghold(q),inStronghold(p));
        assert(d<=22 && Math.abs(q.y-p.y)<1.85);
        if(d>=6)ordinary++;
        const body={...q,yaw:0,grounded:true};
        for(let i=0;i<12;i++)s.motion.step(body,1/60,0,0,false,false);
        assert(body.grounded && distance(body,q)<.01 && Math.abs(body.y-q.y)<.02, JSON.stringify({p,q,body}));
    }
    assert(ordinary>.9*points.length);
    t.diagnostic(ordinary+' / '+points.length+' 处复活点距原位置 6～22 米');
});
