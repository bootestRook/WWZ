// node --test survival/tests/density.cjs
// node survival/tests/density.cjs --blockers   (extra four-player crush tests)
// The timed region is the director plus crowd tick, excluding sampling and rendering.
'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync,readdirSync}=require('node:fs');
const {join}=require('node:path');
const {gunzipSync}=require('node:zlib');

const root=join(__dirname,'../..');
const read=f=>readFileSync(join(root,f),'utf8');
const sim=readdirSync(join(root,'survival/sim')).filter(f=>f.endsWith('.js'));
const source=['cpu/motion.js','cpu/rush.js','cpu/voxels.js',...sim.map(f=>'survival/sim/'+f)].map(read).join('\n');
const {createSession,CORE}=new Function(source+'\nreturn {createSession,CORE};')();
const scene=read('dist/断潮.html').split('id="scene"')[1].split('>')[1].split('<')[0];
const world=JSON.parse(gunzipSync(Buffer.from(scene,'base64')));
function match(){
    const s=createSession(world,{seed:932,players:[{id:0,hero:0,role:0,name:'队员',bot:false}]});
    s.horde.repopulate([]); // Isolate the attacking wave from street encounters.
    return s;
}

// Measure the whole wave up to a simulated last line of defence. Permanent
// melee attackers would otherwise accumulate at a single destroyed core.
function intercept(s){
    for(const e of s.enemies) if(e.siege && !e.trail && (e.x-CORE.x)**2+(e.z-CORE.z)**2<4**2)
        s.horde.damage(e,e.hp,null);
    // Once only committed chasers remain, down the stationary defenders.
    // Every diverted runner must still rejoin the lane and reach the ring.
    if(s.v.sent===s.v.quota && s.enemies.length && s.enemies.every(e=>e.target)){
        assert(s.enemies.length<=8*s.v.players.length);
        for(const p of s.v.players)p.hp=0;
    }
}

for(const [front,quota,x,y,z] of [[2,1200,67,0,-24],[3,4800,72,-.7,-32]]){
    test('大型潮汐 '+quota+' 人全程密度、穿插与抵达时间',t=>{
        const s=match();
        const v=s.v,p=v.players[0];
        Object.assign(v,{front,quota,wave:20,flank:{index:(front+1)%4},phase:'wave',difficulty:2,xl:true});
        Object.assign(p,{x,y,z,hp:1e5});
        s.horde.begin();
        let samples=0,overlaps=0,contacts=0,peak=0,sentAt=0,hit=false;
        const times=[];
        for(let i=0;i<120*60;i++){
            v.time+=1/60;
            const start=performance.now();
            s.horde.tick(1/60);
            if(p.hp>0 && p.hp<1e5)hit=true;
            times.push(performance.now()-start);
            peak=Math.max(peak,s.enemies.length);
            if(v.sent===quota && !sentAt) sentAt=v.time;
            if(sentAt && !s.enemies.length) break;
            // Check the live defender every tick. After intercept() downs the
            // defender, the return trail may cross this now vacant position.
            for(const e of s.enemies){
                if(p.hp>0 && Math.abs(e.y-y)<1.2 && (e.x-x)**2+(e.z-z)**2<.25) contacts++;
                if(i%30)continue;
                samples++;
                if(s.horde.near(e.x,e.z,.2).some(q=>q!==e && Math.abs(e.y-q.y)<.55)) overlaps++;
            }
            intercept(s);
        }
        times.sort((a,b)=>a-b);
        t.diagnostic(JSON.stringify({quota,peak,samples,contacts,overlaps,
            fraction:+(overlaps/samples).toFixed(5),p95ms:+times[times.length*.95|0].toFixed(3),
            sentAt:+sentAt.toFixed(2),clearedAt:+v.time.toFixed(2)}));
        assert.equal(v.sent,quota);
        assert.ok(sentAt<48 && peak>quota*.65);
        assert.equal(s.enemies.length,0);
        assert.ok(hit);
        assert.equal(v.kills,quota);
        assert.equal(v.gate,100);
        assert.ok(overlaps/samples < (quota===1200 ? .005 : .011));
        assert.equal(contacts,0);
    });
}

test('震退中断破坏核心的蓄力，感染者会重新接近并连续攻击，击杀后停止扣耐久',()=>{
    const s=match(),v=s.v;
    Object.assign(v,{front:2,quota:1,phase:'wave'});
    s.horde.begin();
    function tick(){
        v.time+=1/60;
        s.horde.tick(1/60);
    }
    tick();
    const e=s.enemies[0];
    for(let i=0;i<60*60 && !(e.siege && e.wind>0);i++) tick();
    assert.ok(e.siege && e.wind>0 && e.attack>0 && !e.target);
    assert.equal(v.gate,100);
    const distance=()=>Math.hypot(e.x-CORE.x,e.z-CORE.z);
    const start=distance();
    e.repel=.55; e.stun=1.25;
    for(let i=0;i<75;i++){
        const {x,z}=e;
        tick();
        assert.ok(Math.hypot(e.x-x,e.z-z)<.2);
        assert.ok(e.wind<=0);
    }
    assert.ok(distance()>start+1);
    assert.equal(v.gate,100);
    for(let i=0;i<360 && v.gate===100;i++) tick();
    assert.equal(v.coreHit,v.time);
    const first=v.gate;
    assert.equal(first,99.35);
    assert.ok(e.hp>0 && distance()<4);
    for(let i=0;i<360 && v.gate===first;i++) tick();
    assert.equal(v.coreHit,v.time);
    const second=v.gate;
    assert.ok(second<first && e.hp>0);
    s.horde.damage(e,e.hp,null);
    for(let i=0;i<180;i++) tick();
    assert.equal(s.enemies.length,0);
    assert.equal(v.gate,second);
});

// Remove the defensive ring and measure only those already assaulting the
// machine. Run to actual destruction; this is a partial wave, not throughput.
if(process.argv.includes('--blockers')) for(const front of [0,2]){
    test('无人拦截时围攻者不穿入核心 · '+front,t=>{
        const {v,horde,enemies}=createSession(world,{players:[],difficulty:1,surge:true,seed:522});
        horde.repopulate([]);
        Object.assign(v,{front,phase:'wave',wave:25,quota:4800,xl:true});
        horde.begin();
        let peak=0,samples=0,overlaps=0;
        for(let i=0;i<7200 && v.gate>0;i++){
            v.time+=1/60;
            horde.tick(1/60);
            let count=0;
            for(const e of enemies) if(e.siege){
                count++;
                const dx=Math.max(0,Math.abs(e.x-CORE.x)-CORE.half);
                const dz=Math.max(0,Math.abs(e.z-CORE.z)-CORE.half);
                assert.ok(dx*dx+dz*dz>=.34**2,'围攻者挤入核心');
                if(i%10) continue;
                samples++;
                if(horde.near(e.x,e.z,.2).some(q=>q!==e && Math.abs(e.y-q.y)<.55)) overlaps++;
            }
            peak=Math.max(peak,count);
        }
        assert.equal(v.gate,0);
        assert.equal(v.alive,v.sent);
        assert.ok(samples>0 && peak>1);
        t.diagnostic(JSON.stringify({front,peak,samples,overlaps,
            fraction:+(overlaps/samples).toFixed(5),lostAt:+v.time.toFixed(2)}));
    });
}

// Match the static obstruction cases in lanes.cjs. That suite tests the
// environment contacts. Here we measure body spacing and one-tick jumps.
if(process.argv.includes('--blockers')) for(const [seed,points] of [
    [38,[[6.5,0,-93],[-1.95,0,-12],[-4.23,0,-119.37],[-72,-3,-38.5]]],
    [39,[[0,0,-1],[3,0,-.5],[0,0,-7],[5,0,0]]]
]){
    test('四名队员持续堵路时的密度与位移 '+seed,t=>{
        const s=createSession(world,{players:[],difficulty:2,surge:true,seed});
        const {v,horde,enemies}=s;
        Object.assign(v,{phase:'wave',wave:25,players:points.map(([x,y,z],id)=>({id,x,y,z,hp:100}))});
        s.hurt=()=>{};
        horde.burst(4800);
        const last=new Float64Array(2*(enemies.at(-1).id+1));
        let samples=0,overlaps=0,contacts=0,deep=0,maxStep=0;
        for(let i=0;i<7200 && enemies.length;i++){
            for(const e of enemies){last[e.id*2]=e.x;last[e.id*2+1]=e.z;}
            v.time+=1/60;
            horde.tick(1/60);
            for(const e of enemies){
                maxStep=Math.max(maxStep,(e.x-last[e.id*2])**2+(e.z-last[e.id*2+1])**2);
                if(i%15) continue;
                samples++;
                if(horde.near(e.x,e.z,.2).some(q=>q!==e && Math.abs(e.y-q.y)<.55)) overlaps++;
                for(const p of v.players) if(p.hp>0 && Math.abs(e.y-p.y)<1.5){
                    const d2=(e.x-p.x)**2+(e.z-p.z)**2;
                    if(d2<.25) contacts++;
                    if(d2<.04) deep++;
                }
            }
            intercept(s);
        }
        t.diagnostic(JSON.stringify({seed,samples,overlaps,contacts,deep,maxStep:Math.sqrt(maxStep)}));
        assert.equal(enemies.length,0);
        assert.equal(v.kills,v.quota);
        assert.equal(deep,0);
        assert.ok(contacts/samples<.0002);
        assert.ok(overlaps/samples<.04);
        assert.ok(maxStep<.4**2);
    });
}
