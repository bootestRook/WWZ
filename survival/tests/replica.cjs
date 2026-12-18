'use strict';
// node --test survival/tests/replica.cjs
// A tick is 1/60 s. TCP order is preserved even when later packets arrive early.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const {createRooms}=require('../lan/rooms.cjs');
const sim='catalog wire lanes trace surfaces breach combat navigation horde economy bots pursuit respawn session'.split(' ').map(p=>'survival/sim/'+p+'.js');
const source=['cpu/motion.js','cpu/rush.js','cpu/voxels.js',...sim,'survival/link.js']
    .map(p=>readFileSync(join(__dirname,'../..',p),'utf8')).join('\n');
const game=new Function(source+'\nreturn {createReplica,createSession,decodeState,encodeState,deployTeam,GUNS,SHOP,TRAINING,SKILL_POWER,ULT_POWER,FRAME_MAGIC}')();
const players=[0,1].map(id=>({id,name:'队友'+id,hero:id,role:id,bot:false}));
const box=(x,y,z,...size)=>({shapes:[{m:[1,0,0,0,1,0,0,0,1,x,y,z],size}]});
const cmd=(data={})=>({yaw:0,pitch:0,f:0,r:0,actions:[],...data});
const actor=(id,x,yaw=0)=>({id,x,y:0,z:0,yaw,hp:50,kind:0,scale:1});
const angle=x=>Math.atan2(Math.sin(x),Math.cos(x));
const stable=[2], mild=[1,1,2,3,2,2,1], heavy=[1,4,2,6,3,1,1];
let seed=431;
const varying=Array.from({length:600},()=>{
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    return seed%6+1;
});
function fixture(t){
    const world={objects:[box(0,-.5,-240,960,1,620)]};
    let now=1000;
    t.mock.method(performance,'now',()=>now);
    const tick=i=>now=1000+i*1000/60;
    function session(){
        const s=game.createSession(world,{players,difficulty:0,seed:321});
        // Give the ten-second prediction path the same runway for every start.
        for(const p of s.v.players)Object.assign(p,{x:p.id*3,y:.04,z:-75,yaw:0});
        for(let i=0;i<6;i++)s.step();
        assert(s.v.players.every(p=>p.grounded));
        return s;
    }
    const s=session(),copy=(enemies=[])=>game.decodeState(game.encodeState(s.v,enemies));
    const client=(id=0)=>game.createReplica(world,id);
    return {world,tick,session,s,copy,client,r:client()};
}

test('联机升级按席位扣费，重发、伪造等级和重连不会改变已购效果',t=>{
    const {world,tick,client}=fixture(t);
    const rooms=createRooms({...game,world,createSession(w,opts){
        const s=game.createSession(w,opts);
        for(const p of s.v.players)Object.assign(p,{x:-2-p.id,y:.04,z:-75,cash:8000});
        return s;
    }});
    function peer(id){
        const r=client(id);
        return {readyState:1,bufferedAmount:0,
            send(data){
                if(typeof data!=='string')return r.receive(game.decodeState(data));
                const msg=JSON.parse(data);
                assert.notEqual(msg.op,'error',msg.text);
            },
            act(op,data={}){rooms.receive(this,{op,...data},'127.0.0.1:1');},
            players:()=>r.visible().v.players};
    }
    const a=peer(0),b=peer(1);
    a.act('create',{name:'甲',bots:false});
    const {room:{code},token}=a.seat;
    b.act('join',{code,name:'乙'});
    a.act('advance');b.act('ready');a.act('start');
    const orders=['health','health','armor','reload','medicine'].map(key=>game.TRAINING[key].upgrades[0]);
    for(const [key,rows,branch] of [['skill',game.SKILL_POWER,1],['ult',game.ULT_POWER,0]]){
        const nodes=rows[0].paths[branch].nodes;
        orders.push(...game.TRAINING[key].upgrades);
        // Reject a different hero/role's entry while the branch is still open.
        orders.push(rows[1].paths[branch].nodes[0].offer,nodes[3].offer,
            ...nodes.map(n=>n.offer),nodes[0].offer,rows[0].paths[2].nodes[0].offer);
    }
    const pistol=game.GUNS[5],nodes=pistol.paths[2].nodes;
    const weapon=[...pistol.upgrades,...nodes.map(n=>n.offer)];
    const attempts=[...orders,...weapon,nodes[0].offer,pistol.paths[1].nodes[0].offer];
    for(const [i,id] of attempts.entries()){
        a.act('input',{seq:i+1,actions:['buy:'+id+(i>=orders.length?':1':'')],ranks:{health:3},
            tree:15,skillTree:15,ultTree:240,cash:9999});
        rooms.advance(tick(i+1));
    }
    for(let i=1;i<=6;i++)rooms.advance(tick(i+attempts.length));
    const [p,q]=a.players();
    assert.equal(p.hp,125);
    assert.equal(p.cash,8000-285-1035-1395-2*560-weapon.reduce((sum,i)=>sum+game.SHOP[i].cost,0));
    assert.deepEqual([p.tree,p.level,p.otherTree,p.otherLevel],[0,0,0xf00,9]);
    assert.deepEqual(p.ranks,{skill:9,ult:9,health:1,armor:1,reload:1,medicine:1});
    assert.deepEqual([q.cash,q.tree,q.otherTree,q.skillTree,q.ultTree],[8000,0,0,0,0]);
    for(const player of [p,b.players()[0]])assert.deepEqual([player.skillTree,player.ultTree],[0xf0,0xf]);
    assert.equal(b.players()[0].otherTree,p.otherTree);
    assert(Object.values(q.ranks).every(n=>n===0));
    assert.deepEqual(b.players()[0].ranks,p.ranks);
    rooms.detach(a);
    const resumed=peer(0);
    resumed.act('resume',{code,token});
    const [again]=resumed.players();
    assert.deepEqual([again.skillTree,again.ultTree],[0xf0,0xf]);
    assert.deepEqual([again.ranks,again.cash,again.hp,again.otherLevel,again.otherTree],[p.ranks,p.cash,125,9,0xf00]);
});

test('host and prediction stop at the same core face and share a damage snapshot',t=>{
    const {tick,s,copy,r}=fixture(t);
    const core=s.v.items.find(item=>item.type==='core');
    const p=s.v.players[0];
    Object.assign(p,{x:core.x,y:.01,z:core.z-4,yaw:Math.PI});
    r.receive(copy());
    for(let i=1;i<=65;i++){
        tick(i);
        const input=cmd({f:1,run:true,yaw:Math.PI,fire:i===52});
        r.predict(input);
        s.step({0:input});
        assert(Math.abs(p.z-r.predictedPlayer.z)<.001);
        if(i%3===0)r.receive(copy());
    }
    assert(core.z-p.z>1.55 && core.z-p.z<1.65);
    assert.equal(s.v.gate,100);
    s.v.gate=76.5;
    s.v.coreHit=s.v.time;
    r.receive(copy());
    const {v}=r.visible();
    assert.equal(v.gate,s.v.gate);
    assert.equal(v.coreHit,s.v.coreHit);
});

for(const [name,delays] of [['steady',stable],['jittery',heavy]]) {
    test(name+' 20 Hz snapshots: local 60 Hz movement, jumps, reload and recoil confirmations',t=>{
        const {tick,s,session,copy,r}=fixture(t);
        const ref=session(),uplink=[],downlink=[];
        const predicted=[],server=[],accepted=[];
        let lastId=0,maxError=0;
        r.receive(copy());
        for(let i=1;i<=600;i++){
            tick(i);
            const input=cmd({f:i<330?1:0,r:i>335&&i<465?1:0,yaw:Math.sin(i*.02)*.3,pitch:Math.cos(i*.03)*.07,
                jump:i===76||i===300,aim:i>123&&i<222,fire:i<=500,actions:i===1?['fire']:i===67?['skill']:[]});
            const shot=r.predict(input);
            if(shot)predicted.push(shot.seq);
            assert.equal(input.seq,i);
            ref.step({0:input});
            uplink.push({at:i+2,input});
            const msg=uplink[0].at===i?uplink.shift().input:null;
            s.step(msg?{0:msg}:{});
            for(const e of s.v.events)if(e.type==='shot'&&e.t===s.v.time)server.push(e.seq);
            if(i%3===0)downlink.push({at:i+delays[(i/3)%delays.length],frame:copy()});
            while(downlink[0]?.at<=i)r.receive(downlink.shift().frame);
            const {v}=r.visible(),p=v.players[0],truth=ref.v.players[0];
            maxError=Math.max(maxError,Math.hypot(p.x-truth.x,p.y-truth.y,p.z-truth.z));
            assert.equal(p.ammo,truth.ammo);
            assert.equal(p.yaw,input.yaw);
            assert.equal(p.pitch,input.pitch);
            // The client filters repeated event IDs before calling confirmed.
            for(const e of v.events)if(e.id>lastId) {
                lastId=e.id;
                if(e.type!=='shot')continue;
                assert.equal(r.confirmed(e),true);
                accepted.push(e.seq);
            }
        }
        assert(server.length>60);
        assert.deepEqual(predicted,server);
        assert.deepEqual(accepted,server);
        assert(maxError<.001);
        t.diagnostic('confirmed '+accepted.length+' shots, max movement error '+maxError.toFixed(6)+' m');
    });
}

for(const [name,delays] of [['steady',stable],['mild jitter',mild],['heavy jitter',heavy]]){
    test(name+': remote player and enemy move at 6 m/s, crossing the yaw seam',t=>{
        const {s,r,tick,copy}=fixture(t);
        const queue=[];
        let prev,peak=0,lag=0,previousClock=0,freeze=0,storage;
        for(let i=0;i<=600;i++){
            tick(i);
            const x=i/10,yaw=angle(3+i*.01);
            if(i%3===0){
                s.v.time=10+i/60;
                Object.assign(s.v.players[1],{x,yaw,pitch:i*.0004});
                queue.push({at:i+(i===0?0:delays[(i/3)%delays.length]),frame:copy([actor(1001,x,yaw)])});
            }
            while(queue[0]?.at<=i)r.receive(queue.shift().frame);
            const {v,actors}=r.visible(storage);
            storage=actors.buffer;
            const q=v.players[1];
            if(i>12){
                const dx=q.x-prev.x;
                peak=Math.max(peak,dx);
                lag=Math.max(lag,Math.abs(q.x-x));
                if(Math.abs(dx)<1e-8)freeze++;
                assert(dx>=-1e-6,'remote movement reversed');
                assert(Math.abs(angle(q.yaw-prev.yaw))<.06);
                assert(Math.abs(angle(q.yaw-actors[4]))<.03);
                assert(Math.abs(q.pitch-q.x*.004)<.001);
                assert(Math.abs(q.x-actors[1])<.025);
                assert(v.time>=previousClock);
            }
            previousClock=v.time;
            prev=q;
        }
        t.diagnostic('peak step '+peak.toFixed(4)+' m, max lag '+lag.toFixed(4)+' m, still frames '+freeze+'/588');
        assert(lag<1);
        assert(peak<.12);
        assert.equal(freeze,0);
    });
}

test('network poses interpolate within actions, wrap climb/support, and switch codes atomically',t=>{
    const {s,r,tick,copy}=fixture(t);
    const make=(...actions)=>copy(actions.map((action,i)=>({...actor(42+i,i),action})));
    s.v.time=10;
    r.receive(make(1.9375,8.9375,4.125,2.75,5.5));
    tick(3);
    s.v.time+=.05;
    r.receive(make(1.0625,8.0625,4.5,6.25,0));
    for(const i of [4,5,6,7]){
        tick(i);
        const a=r.visible().actors,u=Math.min(1,(i-3)/3);
        assert(Math.abs(a[9]-(1+(.9375+.125*u)%1))<1e-4);
        assert(Math.abs(a[19]-(8+(.9375+.125*u)%1))<1e-4);
        assert(Math.abs(a[29]-(4.125+.375*u))<1e-4);
        assert.equal(a[39],i<6?2.75:6.25);
        assert.equal(a[49],i<6?5.5:0);
    }
});

test('actor identity survives compaction and slot reuse, and worker handoff leaves snapshots readable',t=>{
    const {s,r,tick,copy}=fixture(t);
    const a=copy([actor(1,-10),actor(100,30),actor(9,90)]);
    r.receive(a);
    const first=r.visible().actors;
    const buffer=structuredClone(first.buffer,{transfer:[first.buffer]});
    assert.equal(first.byteLength,0);
    assert.equal(a.actors.length,30);
    tick(3);
    s.v.time+=.05;
    const b=copy([actor(9,90.3),actor(32769,-23)]); // Same low 15 bits as the vanished actor #1.
    r.receive(b);
    const second=r.visible(buffer).actors;
    assert.equal(second.buffer,buffer);
    assert.equal(second.length,20);
    assert.equal(second[0],9);
    assert(second[1]>=90&&second[1]<90.4);
    assert.equal(second[10],32769);
    assert.equal(second[11],-23);
    assert.equal(a.actors[1],-10);
    assert.equal(b.actors[11],-23);
    tick(6);
    s.v.time+=.05;
    r.receive(copy());
    assert.equal(r.visible(buffer).actors.length,0);
});

test('a predicted shot and a knockdown in the same snapshot produce exactly one confirmation',t=>{
    const {s,r,copy}=fixture(t);
    r.receive(copy());
    const input=cmd({fire:true,actions:['fire']});
    assert(r.predict(input));
    s.step({0:input});
    s.hurt(s.v.players[0],101);
    const frame=copy(),e=frame.v.events.find(e=>e.type==='shot');
    r.receive(frame);
    assert.equal(r.visible().v.players[0].hp,0);
    assert.equal(r.confirmed({...e,pid:1}),false);
    assert.equal(r.confirmed({...e,drone:true}),false);
    assert.equal(r.confirmed({...e,type:'hurt'}),false);
    assert.equal(r.confirmed(e),true);
    assert.equal(r.confirmed(e),false);
});

test('corrections decay, teleport snaps, disconnected clocks stop and resumed sessions clear prediction',t=>{
    const {s,r,tick,copy,client}=fixture(t);
    const p=s.v.players[0];
    r.receive(copy());
    r.visible();
    p.x+=.4;
    s.v.time+=.05;tick(3);
    r.receive(copy());
    const x=r.visible().v.players[0].x;
    assert(x<p.x&&x>p.x-.4);
    for(let i=4;i<=18;i++){tick(i);r.visible();}
    assert(Math.abs(r.visible().v.players[0].x-p.x)<.005);
    p.x+=8;
    s.v.time+=.05;tick(19);
    r.receive(copy());
    assert.equal(r.visible().v.players[0].x,p.x);
    const old=r.predict(cmd({f:1,fire:true,actions:['fire']}));
    assert(old);
    for(let i=2;i<=48;i++){
        tick(18+i);
        const shot=r.predict(cmd({fire:true}));
        if(i>15)assert.equal(shot,undefined,'stale input must not keep producing predicted cues');
    }
    tick(320);
    assert(r.visible().v.time<=s.v.time+.12);
    // onRoom creates a fresh replica after a reconnect, with server seq reset.
    const resumed=client();
    Object.assign(p,{x:21,seq:-1,ammo:11});
    s.v.time+=5;
    resumed.receive(copy());
    const local=resumed.visible().v.players[0];
    assert.equal(local.x,21);
    assert.equal(local.ammo,11);
    assert.equal(resumed.confirmed(old),false);
    const input=cmd();
    resumed.predict(input);
    assert.equal(input.seq,1);
});

// Same code paths as the LAN host and the browser. Only the clock and
// WebSocket transport are replaced. A burst can reuse a held input for
// multiple ticks, so shot sequence numbers need not match one for one.
for (const [name,jitter,stall] of [
    ['steady',stable,false],['mild',mild,false],['heavy',heavy,false],['varying',varying,false],
    ['blackout',heavy,true],['varying blackout',varying,true]
]){
    test('bidirectional '+name+' delay: feedback count under held inputs and ordered TCP bursts',t=>{
        const {world,tick,r}=fixture(t);
        let host,i=0,j=0,lastId=0,held=0,predicted=0,confirmed=0;
        const up=[],down=[],sent=[],received=[];
        const rooms=createRooms({...game,world,createSession(w,options){
            return host=game.createSession(w,options);
        }});
        const peer={readyState:1,bufferedAmount:0,send(data){
            if(typeof data==='string'){
                const msg=JSON.parse(data);
                assert.notEqual(msg.op,'error',msg.text);
                return;
            }
            const frame=game.decodeState(data);
            if(i===0)return r.receive(frame);
            down.push({at:i+jitter[++j%jitter.length],frame});
        }};
        const act=(op,data={})=>rooms.receive(peer,{op,protocol:game.FRAME_MAGIC,...data},'127.0.0.1:1');
        act('create',{name:'测试',bots:false});
        act('advance');
        act('start');
        for(i=1;i<=600;i++){
            const now=tick(i);
            const input=cmd({fire:i<=500,actions:i===1?['fire']:i===67?['skill']:[]});
            if(r.predict(input))predicted++;
            up.push({at:i+jitter[i%jitter.length],input});
            // Stop upstream for 300 ms and downstream for 250 ms, then
            // release each ordered batch together as the transport recovers.
            if(!stall||i<230||i>=248){
                while(up[0]?.at<=i)act('input',up.shift().input);
            }
            const p=host.v.players[0],prev=p.seq;
            rooms.advance(now);
            if(stall&&i>=237&&i<248)assert.equal(p.fireHeld,false);
            if(p.seq>0&&p.seq===prev&&p.fireHeld)held++;
            for(const e of host.v.events)if(e.type==='shot'&&e.t===host.v.time)sent.push(e.id);
            if(!stall||i<300||i>=315){
                while(down[0]?.at<=i)r.receive(down.shift().frame);
            }
            const {v}=r.visible();
            for(const e of v.events)if(e.id>lastId){
                lastId=e.id;
                if(e.type!=='shot')continue;
                received.push(e.id);
                if(r.confirmed(e))confirmed++;
            }
            if(i===600)assert.equal(v.players[0].ammo,p.ammo);
        }
        const feedback=predicted+sent.length-confirmed;
        t.diagnostic(JSON.stringify({held,predicted,authoritative:sent.length,confirmed,feedback}));
        assert.equal(rooms.stats.ticks,600);
        assert.equal(rooms.stats.sent,201);
        assert(sent.length>60);
        assert.deepEqual(received,sent);
        if(jitter!==stable)assert(held>0);
        assert(predicted>=sent.length*.8);
        // While the server releases a timed-out button, the local player
        // still has immediate feedback until the first correction arrives.
        if(stall&&jitter===heavy)assert(feedback-sent.length<=1);
        else assert.equal(feedback,sent.length);
    });
}
