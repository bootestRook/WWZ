// node --test survival/tests/session.cjs
// node survival/tests/session.cjs --balance   (slower, multi-seed observations)
// node survival/tests/session.cjs --stress    (simulation and snapshot codec only)
'use strict';
const assert = require('node:assert/strict');
const {test} = require('node:test');
const {readFileSync,readdirSync} = require('node:fs');
const {join} = require('node:path');
const {gunzipSync} = require('node:zlib');

const root=join(__dirname,'../..');
const read=path=>readFileSync(join(root,path),'utf8');
const scripts=readdirSync(join(root,'survival/sim')).filter(f=>f.endsWith('.js'));
const source=['cpu/motion.js','cpu/rush.js','cpu/voxels.js',...scripts.map(f=>'survival/sim/'+f)].map(read).join('\n');
const {createSession,deployTeam,encodeState,decodeState,SHOP,ROLES,GUNS}=new Function(
    source+'\nreturn {createSession,deployTeam,encodeState,decodeState,SHOP,ROLES,GUNS};')();
const packed=read('dist/断潮.html').match(/<script [^>]*id="scene"[^>]*>([^<]+)</)[1];
const world=JSON.parse(gunzipSync(Buffer.from(packed,'base64')));

function session(humans=1,fill=false,seed=883,difficulty=0,surge=false){
    const players=deployTeam(Array.from({length:humans},(_,id)=>({
        id,name:'队员'+id,hero:id,role:id,bot:false
    })),fill);
    return createSession(world,{players,seed,difficulty,surge});
}
function run(s,frames,inputs={}){
    for(let i=0;i<frames;i++) s.step(inputs);
}
function launch(s){
    s.step(Object.fromEntries(s.v.players.map(p=>[p.id,{actions:['ready']}])));
    for(let i=0;i<180 && s.v.phase==='prep';i++) s.step();
    assert.equal(s.v.phase,'wave');
    assert.equal(s.v.left,0);
    s.step();
    assert(s.v.sent>0 && s.enemies.length>0);
}
function relocate(p,{x,y,z}){
    Object.assign(p,{x,y:y+.035,z,vx:0,vy:0,vz:0,grounded:false});
}
function atStation(s){
    for(const p of s.v.players){
        relocate(p,{x:p.id-1.5,z:-75,y:0});
        p.yaw=0;
    }
    return s;
}
function checkWire(s){
    const encoded=encodeState(s.view(),s.enemies);
    const {v,actors}=decodeState(encoded);
    assert.deepEqual(v,JSON.parse(JSON.stringify(s.v)));
    assert.equal(actors.length,s.enemies.length*10);
    for(let i=0;i<s.enemies.length;i++){
        const e=s.enemies[i],a=i*10;
        assert.equal(actors[a],e.id);
        assert(Math.hypot(actors[a+1]-e.x,actors[a+2]-e.y,actors[a+3]-e.z)<.02);
        assert(Math.cos(actors[a+4]-e.yaw)>.999);
        assert.equal(actors[a+5],e.kind);
        assert.equal(actors[a+6]>0,e.hp>0);
        assert(Math.abs(actors[a+7]-e.scale)<.01);
    }
}

test('solo movement, shooting, reload, skill cooldown and inventory',()=>{
    const s=atStation(session()), [p]=s.v.players;
    assert.equal(s.v.players.length,1);
    run(s,15);
    assert(p.grounded && p.shop);
    const z=p.z, start=p.ammo, stock=p.stock;
    s.step({0:{aim:true,fire:true,seq:6,actions:['skill']}});
    assert.equal(p.seq,6);
    assert.equal(p.ammo,start-1);
    assert.equal(p.skill,ROLES[p.role].cool);
    assert(p.aim && p.buff>0 && s.v.events.some(e=>e.type==='shot'&&e.pid===0));
    s.step({0:{actions:['reload','skill']}});
    assert(p.reload>0 && p.skill<ROLES[p.role].cool);
    run(s,Math.ceil(60*GUNS[p.gun].reload));
    assert.equal(p.ammo,start);
    assert.equal(p.stock,stock-1);
    s.step({0:{actions:['swap']}});
    assert.notEqual(p.gun,p.primary);
    s.step({0:{actions:['primary']}});
    assert.equal(p.gun,p.primary);
    assert.equal(p.stock,stock-1);
    run(s,12,{0:{f:1,run:true}});
    assert(p.z<z-.5);
    s.step({0:{jump:true}});
    assert(p.vy>0);
    checkWire(s);
});

test('two players can buy independently but can only collect one shared crate once',()=>{
    const s=atStation(session(2)), [a,b]=s.v.players;
    run(s,15);
    assert(a.shop && b.shop);
    const funds=a.cash+b.cash;
    s.step({0:{actions:['buy:3']},1:{actions:['buy:4']}});
    assert.equal(a.cash+b.cash,funds-SHOP[3].cost-SHOP[4].cost);
    for(const type of ['grid','turret']) assert(s.v.items.some(i=>i.type===type&&i.hp>0));
    const box=s.v.items.filter(i=>i.type==='cache').sort((u,v)=>
        Math.hypot(u.x,u.z+75)-Math.hypot(v.x,v.z+75))[0];
    relocate(a,box);relocate(b,box);
    const amount=a.cash+b.cash;
    run(s,23,{0:{use:true}});
    assert(a.progress>0 && a.progress<1);
    s.step();
    assert.equal(a.progress,0);
    run(s,53,{0:{use:true},1:{use:true}});
    assert(!s.v.items.includes(box));
    assert.equal(a.cash+b.cash,amount+box.value);
    assert.equal(s.v.events.filter(e=>e.type==='loot').length,1);
    assert.equal(s.v.task.now,1);
    checkWire(s);
});

test('four seats vote to start, revive manually and with the medical skill, then wipe',()=>{
    const s=atStation(session(4)), [first,medic,target,helper]=s.v.players;
    s.step({0:{actions:['ready']}});
    run(s,100);
    assert(first.ready && !medic.ready && s.v.phase==='prep' && s.v.left>1);
    launch(s);
    s.hurt(target,120,null);
    assert.equal(target.hp,0);
    assert(target.down>0);
    run(s,125,{3:{use:true}});
    assert(target.hp>0 && !target.down);
    assert.equal(helper.saves,1);
    s.hurt(first,120,null);
    s.step({1:{actions:['skill']}});
    assert(first.hp>0 && !first.down);
    assert.equal(medic.saves,1);
    run(s,182);
    checkWire(s);
    for(const p of s.v.players)s.hurt(p,1000,null);
    s.step();
    assert.equal(s.v.phase,'over');
    assert(s.v.gate>0 && s.v.reason);
    const ended=JSON.stringify(s.view());
    s.step({0:{actions:['ready']}});
    assert.equal(JSON.stringify(s.view()),ended);
});

test('the timer starts a wave without votes and an undefended power core falls',()=>{
    const s=session();
    // Keep the human away from the lanes so the other defeat condition cannot mask gate loss.
    relocate(s.v.players[0],{x:0,y:0,z:40});
    run(s,Math.ceil(60*s.v.left)+3);
    assert.equal(s.v.phase,'wave');
    for(let i=0;i<60*180&&s.v.phase!=='over';i++)s.step();
    assert.equal(s.v.phase,'over');
    assert.equal(s.v.gate,0);
    assert.equal(s.v.reason,'供能核心被摧毁');
    assert(s.v.players[0].hp>0 && s.v.alive>0);
});

test('an active solo player can defeat a real moving enemy and take damage from the horde',()=>{
    const s=atStation(session()), [p]=s.v.players;
    launch(s);
    for(let i=0;i<60*25 && !p.kills;i++)s.step({0:aimAtNearest(s,p)});
    assert(p.kills && p.kills===s.v.kills);
    for(let i=0;i<60*100&&s.v.phase!=='over';i++)s.step();
    assert.equal(p.hp,0);
    assert.equal(s.v.phase,'over');
});

test('wave rewards, sector changes, stored energy, XL interception and a fresh cycle',()=>{
    // Isolate the director from player accuracy: finish the issued enemies via
    // damage(). Separate tests below run real bots and combat without this aid.
    const s=atStation(session()),v=s.v,[p]=v.players;
    run(s,12);
    s.step({0:{actions:['buy:11']}});
    assert(v.bank>0);
    const fronts=new Set();
    for(let w=1;w<=6;w++){
        assert.equal(v.wave,w);
        assert.equal(v.phase,'prep');
        assert.equal(v.xl,w===5);
        fronts.add(v.front);
        const before=p.cash;
        launch(s);
        if(w===5){
            assert.equal(v.bank,0);
            const reserve=v.guard;
            assert(reserve>0);
            for(let i=0;i<60*65&&v.guard===reserve;i++)s.step();
            assert(v.guard<reserve&&v.gate===100);
            assert(v.events.some(e=>e.type==='kill' && e.pid===-1));
        } else if(w<5)assert(v.bank>0);
        for(let i=0;i<60*160 && v.phase==='wave';i++){
            for(const e of s.enemies)if(!e.roamer&&e.hp>0)s.horde.damage(e,10000,p);
            s.step();
        }
        assert.equal(v.cleared,w);
        assert.equal(v.alive,0);
        assert.equal(v.gate,100);
        assert(p.cash>before);
    }
    assert.equal(fronts.size,4);
});

test('four actual crew AIs move, score kills, and reach another wave without stalled timers',t=>{
    const s=session(0,true),v=s.v;
    assert.equal(v.players.length,4);
    assert(v.players.every(p=>p.bot));
    assert.equal(new Set(v.players.map(p=>p.role)).size,4);
    const quota=v.quota;
    for(let i=0;i<60*480&&v.cleared<4&&v.phase!=='over';i++){
        s.step();
        if(!(i%600))checkWire(s);
    }
    t.diagnostic(JSON.stringify({cleared:v.cleared,gate:v.gate,kills:v.players.map(p=>p.kills)}));
    assert(v.cleared>=1 && v.kills>quota/2);
    assert(v.phase==='over'||v.cleared>=4);
    assert(v.players.every(p=>Number.isFinite(p.x+p.y+p.z)));
});

// Synthetic input only. This does not approximate human aim, reaction time, or strategy.
function aimAtNearest(s,p){
    let enemy,best=40;
    for(const e of s.enemies){
        const x=e.x-p.x,y=e.y-p.y+1.48*e.scale-1.66,z=e.z-p.z;
        const d=Math.hypot(x,y,z);
        if(d<.01||d>=best||e.hp<=0)continue;
        if(s.trace.shot(p.x,p.y+1.66,p.z,x/d,y/d,z/d,d)<d-.12)continue;
        enemy=e;best=d;
    }
    if(!enemy)return {actions:[]};
    return {fire:true,aim:true,yaw:Math.atan2(p.x-enemy.x,p.z-enemy.z),
        pitch:Math.asin((enemy.y-p.y+1.48*enemy.scale-1.66)/best),actions:[]};
}

const seeds=[883,53,71,619,1741];
if(process.argv.includes('--balance'))test('balance observations: idle versus assisted stationary input',t=>{
    for(const seed of seeds)for(const active of [false,true]){
        const s=atStation(session(1,true,seed)),v=s.v,[p]=v.players,gateByWave=[];
        let peak=0;
        for(let i=0;i<60*540&&v.phase!=='over'&&v.wave<=5;i++){
            const w=v.wave;
            const input=v.phase==='prep'?{actions:['ready']}:active?aimAtNearest(s,p):{};
            s.step({0:input});
            peak=Math.max(peak,v.alive);
            if(v.phase==='over'||v.wave!==w) gateByWave.push(Math.round(v.gate));
        }
        t.diagnostic(JSON.stringify({seed,active,cleared:v.cleared,gateByWave,peak,
            crewKills:v.kills-p.kills,personalKills:p.kills}));
    }
});

// The first five waves visit all four sectors. Follow the ground-level tracks
// through the concourse with movement inputs, keeping map collision enabled.
function route(s,p,previous){
    if(s.v.wave===1)return s.route(p,{x:0,y:0,z:-75},null,true).map(q=>[q.x,q.y,q.z]);
    if(previous===s.v.front&&Math.hypot(p.x-s.v.focus.x,p.z-s.v.focus.z)<9)return [];
    const distance=([x,,z],q)=>Math.hypot(x-q.x,z-q.z);
    const nearest=(list,q)=>list.reduce((best,a,i)=>distance(a,q)<distance(list[best],q)?i:best,0);
    const from=s.lanes[previous][0],to=s.lanes[s.v.front][0].filter(a=>!a[1]).reverse();
    return [...from.slice(nearest(from,p)+1),...to.slice(0,nearest(to,s.v.focus)+1)];
}
function follow(p,path,yaw){
    while(path.length){
        const [x,,z]=path[0],d=Math.hypot(p.x-x,p.z-z);
        if(d<.4){path.shift();continue;}
        const speed=Math.min(.47,1/d),c=Math.cos(yaw),sn=Math.sin(yaw);
        const dx=x-p.x,dz=z-p.z;
        return {yaw,f:(-dx*sn-dz*c)*speed,r:(dx*c-dz*sn)*speed,run:d>2.5,aim:false};
    }
}
function prepare(v,p,path,frame,upgrade){
    const movement=follow(p,path,0);
    if(movement)return movement;
    const actions=['ready'];
    if(p.shop&&frame%12===0){
        const room=type=>v.items.filter(a=>a.front===v.front&&a.type===type).length<2;
        const next=GUNS[p.primary].upgrades[p.upgrades[p.primary]];
        if(p.stock<GUNS[p.gun].stock*.5)actions.push('buy:0');
        else if(upgrade && next!==undefined && p.cash>=SHOP[next].cost)actions.push('buy:'+next);
        else if(v.bank<100&&!v.xl&&p.cash>=SHOP[11].cost)actions.push('buy:11');
        else if(p.cash>=SHOP[4].cost&&room('turret'))actions.push('buy:4');
        else if(p.cash>=SHOP[3].cost&&room('grid'))actions.push('buy:3');
        else if(v.gate<80&&p.cash>=SHOP[2].cost)actions.push('buy:2');
    }
    return {actions};
}
function campaign(seed,humans,fill,surge=false,upgrade=false){
    const s=session(humans,fill,seed,0,surge),v=s.v,crew=v.players.filter(p=>!p.bot);
    const gateByWave=[];
    let previous=v.front,peak=0;
    while(v.wave<=5&&v.phase!=='over'){
        const paths=crew.map(p=>route(s,p,previous));
        if(surge&&v.flank&&humans===4){
            // A human squad can split. Two people cover the announced flank.
            const cover={...s,v:{...v,front:v.flank.index,focus:v.flank}};
            for(const p of crew.slice(2))paths[p.id]=route(cover,p,p.previousFront??previous);
            for(const p of crew.slice(2))p.previousFront=v.flank.index;
        }
        previous=v.front;
        const countdown=Math.ceil(v.left*60)+2;
        for(let i=0;i<countdown&&v.phase==='prep';i++){
            const inputs={};
            for(const p of crew)inputs[p.id]=prepare(v,p,paths[p.id],i,upgrade);
            s.step(inputs);
        }
        assert.equal(v.phase,'wave');
        assert(paths.every(path=>!path.length),'crew could not reach sector '+v.front);
        let retreat;
        for(let i=0;i<60*180&&v.phase==='wave';i++){
            const inputs={};
            for(const p of crew){
                if(!p.hp)continue;
                const input=aimAtNearest(s,p);
                // A wounded flanker can keep attacking the core for minutes
                // while the lead player waits out of range at a remote shop.
                if(p.id===0 && !retreat && v.time-v.coreHit<5){
                    const core=v.items.find(a=>a.type==='core');
                    retreat=s.route(p,{x:core.x,y:core.y,z:core.z-5},null,true)?.map(q=>[q.x,q.y,q.z]);
                }
                if(p.id===0 && retreat?.length)Object.assign(input,follow(p,retreat,input.yaw??0));
                if(input.fire&&!GUNS[p.gun].auto&&i%12===0)input.actions.push('fire');
                if(!input.fire&&p.ammo<10&&!p.reload)input.actions.push('reload');
                if(p.hp<40&&p.med)input.actions.push('med');
                if(v.alive>30&&!p.skill)input.actions.push('skill');
                if(!p.ammo&&!p.stock)input.actions.push('secondary');
                inputs[p.id]=input;
            }
            s.step(inputs);
            peak=Math.max(peak,v.alive);
        }
        assert.notEqual(v.phase,'wave','no resolution within three minutes');
        gateByWave.push(Math.round(v.gate));
    }
    return {seed,humans,fill,surge,tiers:crew.map(p=>1+p.upgrades[p.primary]),
        cleared:v.cleared,gateByWave,peak,kills:v.kills};
}

test('squad pings use the world ray, survive snapshots and expire',()=>{
    const s=session(2),p=s.v.players[0];
    s.step({0:{yaw:0,pitch:-.7,actions:['mark']}});
    const first=p.mark;
    assert.ok(first.z<p.z&&first.z>p.z-3);
    checkWire(s);
    s.step({0:{yaw:1,pitch:-.7,actions:['mark']}});
    assert.equal(p.mark,first);
    run(s,490);
    assert.equal(p.mark,null);
});

test('optional thousand-strong wave starts through the director and discharges on impact',()=>{
    const s=atStation(session(1,true,53,0,true)),[p]=s.v.players;
    assert.equal(s.v.quota,1000);
    launch(s);
    for(let i=0;i<60*35&&!s.v.events.some(e=>e.type==='pulse');i++)s.step({0:aimAtNearest(s,p)});
    const impact=s.v.events.find(e=>e.type==='pulse');
    assert.equal(impact.pid,0);
    assert.ok(impact.hits.length>0&&impact.hits.length<=36);
    checkWire(s);
});

if(process.argv.includes('--surge'))test('mass-wave balance observations',t=>{
    for(const seed of seeds.slice(0,3)) for(const [count,fill] of [[1,true],[4,false],[1,false]]){
        t.diagnostic(JSON.stringify(campaign(seed,count,fill,true)));
    }
});

if(process.argv.includes('--balance'))test('movement, shopping and active defence through the first XL wave',t=>{
    for(const seed of seeds)for(const [humans,fill] of [[4,false],[1,true],[1,false]]){
        t.diagnostic(JSON.stringify(campaign(seed,humans,fill)));
    }
});

if(process.argv.includes('--upgrade'))test('same active defence with weapon upgrades before deployables',t=>{
    for(const surge of [false,true])for(const [humans,fill] of [[1,true],[4,false],[1,false]]){
        t.diagnostic(JSON.stringify(campaign(seeds[0],humans,fill,surge,true)));
    }
});

if(process.argv.includes('--stress'))test('4,000 simultaneous actors in the full city with a 20 Hz snapshot',t=>{
    for(const humans of [0,4]){
        const s=atStation(session(humans,true,791)),inputs={};
        for(const p of s.v.players)inputs[p.id]={aim:true,fire:true,actions:[]};
        launch(s);
        const tick=[],encode=[],decode=[],bytes=[];
        for(let pass=0;pass<3;pass++){
            s.horde.burst(4000);
            assert.equal(s.enemies.length,4000);
            for(let i=0;i<150;i++){
                const a=performance.now();
                s.step(inputs);
                const b=performance.now();
                if(pass)tick.push(b-a); // The first pass warms up the runtime.
                if(i%3)continue;
                const data=encodeState(s.view(),s.enemies),c=performance.now();
                const {actors}=decodeState(data),d=performance.now();
                assert.equal(actors.length,10*s.enemies.length);
                if(pass){encode.push(c-b);decode.push(d-c);bytes.push(data.byteLength);}
            }
            assert.equal(s.v.phase,'wave');
            checkWire(s);
        }
        const stats=samples=>{
            samples.sort((a,b)=>a-b);
            const mean=samples.reduce((a,b)=>a+b,0)/samples.length;
            return {mean:+mean.toFixed(3),p95:+samples[Math.floor(.95*samples.length)].toFixed(3)};
        };
        t.diagnostic(JSON.stringify({humans,tickMs:stats(tick),encodeMs:stats(encode),
            decodeMs:stats(decode),snapshotBytes:stats(bytes)}));
    }
});
