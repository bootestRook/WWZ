// node --test survival/tests/lanes.cjs
// node survival/tests/lanes.cjs --stress
// node survival/tests/lanes.cjs --blockers
// To check against a different city build: node survival/tests/lanes.cjs dist/七号客运站.html
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync,readdirSync}=require('node:fs');
const {join}=require('node:path');
const {gunzipSync}=require('node:zlib');
const {runInThisContext}=require('node:vm');

const file=p=>join(__dirname,'../..',p);
const map=process.argv.slice(2).find(a=>a.endsWith('.html'))||file('dist/断潮.html');
const html=readFileSync(map,'utf8');
const scene=html.match(/<script[^>]*id="scene"[^>]*>([^<]+)<\/script>/)[1];
const world=JSON.parse(gunzipSync(Buffer.from(scene,'base64')));
const scripts=readdirSync(file('survival/sim')).filter(f=>f.endsWith('.js'));
const source=['cpu/motion.js','cpu/rush.js','cpu/voxels.js',...scripts.map(f=>'survival/sim/'+f)]
    .map(name=>readFileSync(file(name),'utf8')).join('\n');
const {createMotion,createTrace,createLanes,createSession,defenceObjects,CORE}=runInThisContext(
    '(()=>{'+source+'\nreturn {createMotion,createTrace,createLanes,createSession,defenceObjects,CORE}})()');
const objects=defenceObjects(world.objects);
const motion=createMotion(objects),trace=createTrace(objects),lanes=createLanes();

// Force horizontal velocity as in cpu/test_routes.cjs, but run the actual
// capsule response, gravity and floor snapping from beginning to end.
function walk(path,speed,label){
    const [sx,sy,sz]=path[0],p={x:sx,y:sy+.035,z:sz,yaw:0,grounded:false};
    for(const [x,y,z] of path.slice(1)){
        let ticks=Math.ceil(Math.hypot(x-p.x,z-p.z)*60/speed)+30;
        while(ticks-->0){
            const dx=x-p.x,dz=z-p.z,d=Math.hypot(dx,dz);
            if(d<.08) break;
            const rate=Math.min(speed/d,60);
            p.vx=dx*rate; p.vz=dz*rate;
            motion.step(p,1/60,-p.vz/9.75,p.vx/9.75,true,false);
        }
        assert(Math.hypot(x-p.x,y-p.y,z-p.z)<.35,
            label+' 受阻 '+[p.x,p.y,p.z].map(n=>n.toFixed(2))+' → '+[x,y,z]);
    }
}

test('四防区双向连续通行，地下两侧坡道均能到达闸厅',()=>{
    assert.deepEqual(lanes.map(group=>group.length),[8,8,8,8]);
    assert.equal(lanes[3].filter(path=>path[0][0]<0).length,4);
    for(const [front,group] of lanes.entries()){
        for(const [i,path] of group.entries()){
            const label=front+'/'+i;
            assert.equal(path[0][1],front===3?-6:0);
            assert.deepEqual(path.at(-1),[0,0,0]);
            for(const speed of [4.1,5.15,6.9,9.75]) walk(path,speed,label);
            walk(path.slice().reverse(),9.75,label+' 回程');
        }
    }
});

test('供能核心两侧均可绕行，正反面阻挡冲刺和射线',()=>{
    for(const side of [-1,1]){
        const x=side*2.45;
        const path=[[0,0,0],[x,0,2],[x,0,8],[0,0,10]];
        walk(path,9.75,'绕过核心');
        walk(path.reverse(),9.75,'绕过核心回程');
        const p={x:CORE.x,y:0,z:CORE.z-5*side,yaw:0,grounded:true};
        const hit=trace.pick(p.x,1.66,p.z,0,0,side,10,true);
        assert.equal(objects[hit.index].id,'PowerCore');
        assert.ok(Math.abs(hit.distance-(5-CORE.half))<.001);
        for(let i=0;i<45;i++) motion.step(p,1/60,-side,0,true,false);
        assert.ok(Math.abs((CORE.z-p.z)*side-CORE.half-.35)<.001);
    }
});

// Test from the centre and flanks of both long sightlines. Cover the first
// four metres of travel so defenders see a turn, even with lateral jitter.
test('东西防线看不到出生点和最初四米的移动',()=>{
    for(const [front,cx,cz] of [[1,-68,-8],[2,67,-24]]){
        for(const [i,[[x,,z],[bx,,bz]]] of lanes[front].entries()){
            const length=Math.hypot(bx-x,bz-z),ux=(bx-x)/length,uz=(bz-z)/length;
            assert(length>=4);
            for(const ax of [cx-5,cx,cx+5]) for(const az of [cz-4,cz,cz+4]){
                for(const offset of [-.35,0,.35]) for(const step of [0,2,4]){
                    const dx=x+ux*step+uz*offset-ax,dz=z+uz*step-ux*offset-az;
                    const d=Math.hypot(dx,dz);
                    for(const h of [1.05,1.66,2.1]){
                        assert(trace(ax,h,az,dx/d,0,dz/d,d)<d-.06,
                            front+'/'+i+' 在 '+[ax,h,az]+' 可见出生后 '+step+' 米');
                    }
                }
            }
        }
    }
});

// Probe each sample independently so that sliding around an obstacle cannot
// mask an overlap. The ramp lip can be 4.4 cm below a displaced foot.
function probe(x,y,z,airborne){
    if(!Number.isFinite(x+y+z)) assert.fail('路线坐标无效');
    const p={x,y,z,yaw:0,grounded:true};
    motion.step(p,1/60,0,0,false,false);
    const push=Math.hypot(p.x-x,p.z-z);
    if(push>.01 || p.y-y>.06)
        assert.fail('胶囊受阻 '+[x,y,z].map(v=>v.toFixed(3)));
    if(!airborne && Math.abs(trace(x,y+.4,z,0,-1,0,1)-.4)>.05)
        assert.fail('脚底错层 '+[x,y,z].map(v=>v.toFixed(3)));
    return push;
}

test('路线中心和横向偏移处均有地面支撑，胶囊无明显挤出',()=>{
    for(const [i,path] of lanes.flat().entries()){
        for(let j=1;j<path.length;j++){
            const [x,y,z]=path[j-1],[bx,by,bz]=path[j];
            const d=Math.hypot(bx-x,by-y,bz-z),n=Math.ceil(d/.1);
            const side=i<8 && z<-99 ? .045 : .2;
            for(const r of [-side,0,side]) for(let k=0;k<=n;k++){
                const px=x+(bx-x)*k/n+(bz-z)*r/d,pz=z+(bz-z)*k/n-(bx-x)*r/d;
                probe(px,y+(by-y)*k/n,pz,false);
            }
        }
    }
});

// A capsule may slide around a prop while the crowd follows a straight chord.
// Sweep all chords at both lane edges and the centre to catch these shortcuts.
test('进攻路径中心及两侧留出脚、躯干、头部的通行空间',()=>{
    for(const [i,path] of lanes.flat().entries()){
        for(let j=1;j<path.length;j++){
            const [x,y,z]=path[j-1],[bx,by,bz]=path[j];
            const d=Math.hypot(bx-x,by-y,bz-z);
            assert(d>0);
            const dx=(bx-x)/d,dy=(by-y)/d,dz=(bz-z)/d;
            for(const h of [.35,.92,1.52,2.55]) for(const offset of [-.22,0,.22]){
                const hit=trace.pick(x+dz*offset,y+h,z-dx*offset,dx,dy,dz,d);
                if(hit) assert.fail(i+'/'+j+' 路线穿过 '+objects[hit.index].id);
            }
        }
    }
});

// Keep all four players in place for the whole run, including the bottleneck
// at the old centre line of the wrecks. Check every actor every tick here.
const cases=[];
if(process.argv.includes('--blockers')){
    cases.push(
        {name:'四人守线',front:-1,seed:37,points:[[0,0,-78],[-68,0,-8],[67,0,-24],[-72,0,-28]]},
        {name:'堵住北路转角和坡道',front:-1,seed:38,points:[[6.5,0,-93],[-1.95,0,-12],[-4.23,0,-119.37],[-72,-3,-38.5]]},
        {name:'堵住闸口',front:-1,seed:39,points:[[0,0,-1],[3,0,-.5],[0,0,-7],[5,0,0]]}
    );
}
if(process.argv.includes('--stress')){
    for(const front of [-1,0,1,2,3]){
        const name=front<0?'四区同时在场':'主攻区 '+front+' 与侧翼 '+((front+1)%4);
        cases.push({front,name,seed:front<0?37:507+front});
    }
}

// Simulate a defensive ring at the core. Attackers survive contact now, so
// finish each arrival via normal damage only after it traverses the hall.
for(const {name,front,seed,points} of cases){
    test('4800 只完整通行 · '+name,t=>{
        const s=createSession(world,{players:[],difficulty:2,surge:true,seed});
        const {v,horde,enemies}=s,flank=(front+1)%4;
        horde.repopulate([]); // Only lane attackers are expected to reach the core.
        Object.assign(v,{phase:'wave',front:Math.max(front,0),flank:{index:flank},wave:25,xl:true,quota:4800});
        if(points){
            v.players=points.map(([x,y,z],id)=>({id,x,y,z,hp:100}));
            s.hurt=()=>{};
        }
        if(front<0) horde.burst(v.quota);
        else horde.begin();
        const routes=new Set(),arrivals=new Set(),over=new Set(),falls=new Set();
        let frame=0,probes=0,maxPush=0;
        for(;frame<120*60 && (v.sent<v.quota || enemies.length);frame++){
            v.time=frame/60;
            horde.tick(1/60);
            // Release the final locked runners by downing their targets.
            // They must physically return and traverse the rest of the lane.
            if(points && v.sent===v.quota && enemies.length && enemies.every(e=>e.target)){
                assert(enemies.length<=8*v.players.length);
                for(const p of v.players)p.hp=0;
            }
            for(const e of enemies){
                routes.add(e.lane);
                const arrived=e.siege && !e.trail && (e.x-CORE.x)**2+(e.z-CORE.z)**2<4**2;
                if(e.climbing){
                    if(e.climbing.stage===3) over.add(e.id);
                    if(e.climbing.stage===-1) falls.add(e.id);
                }else if(!arrived && !points && (e.id+frame)%6) continue;
                maxPush=Math.max(maxPush,probe(e.x,e.y,e.z,e.climbing||e.trail));
                probes++;
                if(arrived){
                    arrivals.add(e.id);
                    horde.damage(e,e.hp,null);
                }
            }
        }
        assert.equal(v.sent,4800);
        assert.equal(enemies.length,0,'120 秒后仍有单位未抵达核心防线');
        // A bloat can detonate on a blocker before reaching the ring. Count
        // only its own death paired with its blast, never a generic explosion.
        const blasts=new Set(v.events.filter(a=>a.type==='blast' && a.pid===-1 && a.eid!=null).map(a=>a.eid));
        const deaths=new Set(v.events.filter(a=>a.type==='kill' && a.pid===-1 && a.kind===6).map(a=>a.eid));
        for(const id of blasts) assert(deaths.has(id) && !arrivals.has(id));
        assert.equal(arrivals.size+blasts.size,4800);
        assert.equal(v.kills,4800);
        assert.equal(routes.size,front<0?32:16);
        if(front<=0 || flank===0) assert(over.size && falls.size);
        t.diagnostic(JSON.stringify({frame,probes,maxPushMm:maxPush*1000,vaulted:over.size,fallen:falls.size,
            arrivals:arrivals.size,detonated:blasts.size}));
    });
}
