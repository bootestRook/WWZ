// node --test survival/tests/corners.cjs
'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync,readdirSync}=require('node:fs');
const {join}=require('node:path');
const {gunzipSync}=require('node:zlib');

const root=join(__dirname,'../..');
const read=file=>readFileSync(join(root,file),'utf8');
const sim=readdirSync(join(root,'survival/sim')).filter(f=>f.endsWith('.js'));
const source=['cpu/motion.js','cpu/rush.js','cpu/voxels.js',...sim.map(f=>'survival/sim/'+f)].map(read).join('\n');
const {createSession,deployTeam,deployCorners}=new Function(source+'\nreturn {createSession,deployTeam,deployCorners};')();
const packed=read('dist/断潮.html').match(/<script [^>]*id="scene"[^>]*>([^<]+)</)[1];
const world=JSON.parse(gunzipSync(Buffer.from(packed,'base64')));
const corner=p=>(p.x>0?1:0)+(p.z> -200?2:0);
const crew=[3,1,0,2].map(id=>({id,hero:id,role:id,name:'P'+id}));
const start=(n,fill,seed)=>createSession(world,{seed,players:deployTeam(crew.slice(0,n),fill)});

test('开局按区域无放回分配，包括不连续座位和电脑补位，首位不被固定到某角',()=>{
    for(const n of [1,2,3,4])for(const fill of [false,true]){
        const {v}=start(n,fill,883);
        assert.equal(new Set(v.players.map(corner)).size,fill?4:n);
        assert.equal(v.left,n===1?165:150);
        const solo=start(1,false,883).v.players[0], p=v.players[0];
        assert.deepEqual([p.x,p.z,p.yaw],[solo.x,solo.z,solo.yaw]);
    }
    const s=start(4,false,1);
    const first=new Set(), starts=Array.from({length:4},()=>new Set());
    const loose=world.objects.filter(q=>!q.shapes.length && q.m[10]>=-.2 && q.m[10]<2);
    for(let seed=0;seed<128;seed++){
        s.v.players=crew.map(q=>({...q}));
        deployCorners(s,seed);
        first.add(corner(s.v.players[0]));
        assert.equal(new Set(s.v.players.map(corner)).size,4);
        for(const p of s.v.players){
            assert(Math.abs(p.x)>=325 && Math.abs(p.x)<=457);
            assert((p.z>=-531 && p.z<=-420) || (p.z>=-55 && p.z<=40));
            assert(p.x*Math.sin(p.yaw)+(p.z+75)*Math.cos(p.yaw)>=0);
            assert(world.salvage.every(q=>Math.hypot(p.x-q.x,p.z-q.z)>=3.5));
            assert(loose.every(q=>Math.hypot(p.x-q.m[9],p.z-q.m[11])>=2.4));
            starts[corner(p)].add(Math.round(p.x/5)+','+Math.round(p.z/5));
            const {x,z}=p;
            for(let i=0;i<24;i++)s.motion.step(p,1/60,1,0,true,false);
            assert(p.grounded && Math.abs(p.y)<.05 && Math.hypot(p.x-x,p.z-z)>2.7);
        }
    }
    assert.equal(first.size,4);
    assert(starts.every(s=>s.size>=24));
});

test('实图四角均可经街面抵达北门，含高架、路障与坍塌路面',t=>{
    const s=start(4,false,1), target={x:0,y:0,z:-75};
    const longest=[0,0,0,0];
    for(let seed=1;seed<=32;seed++){
        s.v.players=crew.map(q=>({...q}));
        deployCorners(s,seed);
        for(const p of s.v.players){
            const region=corner(p), path=s.route(p,target,null,true);
            assert(path);
            p.yaw=0;
            let frames=0;
            for(const q of path){
                while(Math.hypot(q.x-p.x,q.z-p.z)>.58){
                    const dx=q.x-p.x,dz=q.z-p.z,d=Math.hypot(dx,dz);
                    const speed=Math.min(.38,1/d);
                    for(let i=0;i<3;i++)s.motion.step(p,1/60,-dz*speed,dx*speed,d>2.6,false);
                    frames+=3;
                    assert(frames<s.v.left*60 && p.y>-.5,
                        'seed '+seed+' corner '+region+' stopped at '+p.x+','+p.z);
                }
            }
            longest[region]=Math.max(longest[region],frames/60);
        }
    }
    t.diagnostic('无交战最长跑图秒数（西北、东北、西南、东南） '+longest.join(' / '));
});

test('所有随机位置都受阻时，四个预留路口仍须通过整套出生检查',()=>{
    const s=start(4,false,53), {trace}=s;
    const streets=[[-394,-452],[416,-468],[-414,-20],[430,-36]];
    s.v.players=crew.map(q=>({...q}));
    // Withhold ground clearance away from the reserved entrances. Keep the
    // real street graph, visibility tests and collision response in place.
    s.trace=(x,y,z,...ray)=>{
        if(y===2 && !streets.some(([u,w])=>Math.hypot(x-u,z-w)<.81))return 3;
        return trace(x,y,z,...ray);
    };
    deployCorners(s,53);
    for(const p of s.v.players){
        assert.deepEqual([p.x,p.z],streets[corner(p)]);
        const {x,z}=p;
        for(let i=0;i<30;i++)s.motion.step(p,1/60,1,0,true,false);
        assert(p.grounded && Math.hypot(p.x-x,p.z-z)>3.5);
    }
});
