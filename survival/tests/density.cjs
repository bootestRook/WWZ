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
const source=['cpu/motion.js','cpu/rush.js',...sim.map(f=>'survival/sim/'+f)].map(read).join('\n');
const createSession=new Function(source+'\nreturn createSession;')();
const scene=read('dist/断潮.html').split('id="scene"')[1].split('>')[1].split('<')[0];
const world=JSON.parse(gunzipSync(Buffer.from(scene,'base64')));
function match(){
    const s=createSession(world,{seed:932,players:[{id:0,hero:0,role:0,name:'队员',bot:false}]});
    s.horde.repopulate([]); // Isolate the attacking wave from street encounters.
    return s;
}

// Keep the defender and gate alive to exercise the entire peak, down to
// the last runner and the last returning attacker, even on a lost defence.
for(const [front,quota,x,y,z] of [[2,1200,67,0,-24],[3,4800,72,-.7,-32]]){
    test('大型潮汐 '+quota+' 人全程密度、穿插与抵达时间',t=>{
        const s=match();
        const v=s.v,p=v.players[0];
        Object.assign(v,{front,quota,wave:20,flank:{index:(front+1)%4},phase:'wave',difficulty:2,xl:true,gate:1e6});
        Object.assign(p,{x,y,z,hp:1e5});
        s.horde.begin();
        let samples=0,overlaps=0,contacts=0,peak=0,sentAt=0;
        const times=[];
        for(let i=0;i<120*60;i++){
            v.time+=1/60;
            const start=performance.now();
            s.horde.tick(1/60);
            times.push(performance.now()-start);
            peak=Math.max(peak,s.enemies.length);
            if(v.sent===quota && !sentAt) sentAt=v.time;
            if(sentAt && !s.enemies.length) break;
            if(i%30) continue;
            // Count affected actors once at each half-second sample, including
            // the spawn, both floors, climbers, chasers and gate interception.
            for(const e of s.enemies){
                samples++;
                if(Math.abs(e.y-y)<1.2 && (e.x-x)**2+(e.z-z)**2<.25) contacts++;
                if(s.horde.near(e.x,e.z,.2).some(q=>q!==e && Math.abs(e.y-q.y)<.55)) overlaps++;
            }
        }
        times.sort((a,b)=>a-b);
        t.diagnostic(JSON.stringify({quota,peak,samples,contacts,overlaps,
            fraction:+(overlaps/samples).toFixed(5),p95ms:+times[times.length*.95|0].toFixed(3),
            sentAt:+sentAt.toFixed(2),clearedAt:+v.time.toFixed(2)}));
        assert.equal(v.sent,quota);
        assert.ok(sentAt<48 && peak>quota*.65);
        assert.equal(s.enemies.length,0);
        assert.ok(p.hp<1e5 && v.gate<1e6-quota);
        assert.ok(overlaps/samples < (quota===1200 ? .005 : .011));
        assert.equal(contacts,0);
    });
}

test('穿闸中被近卫震退时保持连续位移，闸门只在穿闸完成时扣耐久',()=>{
    const s=match(),v=s.v;
    Object.assign(v,{front:2,quota:1,phase:'wave'});
    s.horde.begin();
    s.horde.tick(1/60);
    const e=s.enemies[0];
    for(let i=0;i<60*60 && (!e.gate || e.gate>.42);i++) s.horde.tick(1/60);
    assert.ok(e.gate>0 && e.gate<=.42);
    const start=e.z;
    e.repel=.55; e.stun=1.25;
    for(let i=0;i<75;i++){
        const {x,z}=e;
        s.horde.tick(1/60);
        assert.ok(Math.hypot(e.x-x,e.z-z)<.2);
    }
    assert.ok(e.z<start-1);
    assert.equal(v.gate,100);
    for(let i=0;i<180;i++) s.horde.tick(1/60);
    assert.equal(s.enemies.length,0);
    assert.equal(v.gate,99.1);
});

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
                for(const p of v.players) if(Math.abs(e.y-p.y)<1.5){
                    const d2=(e.x-p.x)**2+(e.z-p.z)**2;
                    if(d2<.25) contacts++;
                    if(d2<.04) deep++;
                }
            }
        }
        t.diagnostic(JSON.stringify({seed,samples,overlaps,contacts,deep,maxStep:Math.sqrt(maxStep)}));
        assert.equal(enemies.length,0);
        assert.equal(deep,0);
        assert.ok(contacts/samples<.0002);
        assert.ok(overlaps/samples<.04);
        assert.ok(maxStep<.4**2);
    });
}
