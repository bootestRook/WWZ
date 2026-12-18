// Opt-in. node survival/tests/long-lan.cjs --waves 20 [--surge] [--log run.jsonl]
// Four local WebSockets, no renderer. Only the scheduling clock is accelerated.
// Feed the production room controller one 1/60 s tick at a time. Never reach
// into the host's private simulation, even for targeting or path planning.
'use strict';
const assert=require('node:assert/strict');
const {once}=require('node:events');
const {readFileSync,appendFileSync}=require('node:fs');
const {join,resolve}=require('node:path');
const {parseArgs}=require('node:util');
const {gunzipSync}=require('node:zlib');
const {createHash}=require('node:crypto');
const {WebSocketServer,WebSocket}=require('../lan/node_modules/ws');
const {createPilot}=require('./pilot.cjs');
const roles=[0,1,2,0];
const round=x=>+x.toFixed(3);
const hash=data=>createHash('sha256').update(data).digest('hex');

function load(html){
    function unpack(id){
        const at=html.indexOf('id="'+id+'"'), begin=html.indexOf('>',at)+1, end=html.indexOf('</script>',begin);
        assert(at>=0 && end>begin,'missing '+id);
        return gunzipSync(Buffer.from(html.slice(begin,end),'base64')).toString('utf8');
    }
    const sim=unpack('sim'),scene=unpack('scene');
    return {...new Function(sim+'\nreturn {createSession,deployTeam,defenceObjects,encodeState,decodeState,createTrace,createLanes,createWayfinder,GUNS,AMMO,SHOP,reserve,FRAME_MAGIC};')(),
        world:JSON.parse(scene),simHash:hash(sim),sceneHash:hash(scene)};
}

async function run(opt){
    function log(data){
        const line=JSON.stringify(data);
        if(opt.log)appendFileSync(opt.log,line+'\n','utf8');
        console.log(line);
    }
    const page=opt.html||join(__dirname,'../../dist/断潮.html');
    const source=resolve(opt.rooms||join(__dirname,'../lan/rooms.cjs'));
    const {createRooms}=require(source);
    const game=load(readFileSync(page,'utf8')),rooms=createRooms(game),stats=rooms.stats;
    const waves=Number(opt.waves);
    assert(Number.isInteger(waves)&&waves>0);
    const lanes=game.createLanes();
    const peers=roles.map((role,id)=>({
        id,role,drive:createPilot(lanes,game.createTrace(game.defenceObjects(game.world.objects)),id,4,game),seq:0,queue:[],frames:0
    }));
    const online=()=>peers.filter(c=>c.ws);
    const wss=new WebSocketServer({host:'127.0.0.1',port:0,path:'/ws',perMessageDeflate:false,maxPayload:2048});
    await once(wss,'listening');
    const address='127.0.0.1:'+wss.address().port;
    const started=performance.now();
    let inputs=0,inputBytes=0,delayed=0,decoded=0,received=0,compared=0,resumed=0;
    let wake;
    // Wait on socket events, not timers. Each barrier finishes before
    // advancing the next game tick. A missing message must fail the run.
    async function until(ok,label){
        if(ok())return;
        await new Promise((resolve,reject)=>{
            const timer=setTimeout(()=>reject(Error('timeout at tick '+stats.ticks+': '+label)),10000);
            wake=()=>{if(ok()){clearTimeout(timer);wake=null;resolve();}};
        });
    }
    wss.on('connection',socket=>{
        socket.on('message',(data,binary)=>{
            assert(!binary);
            const msg=JSON.parse(data);
            rooms.receive(socket,msg,address);
            if(msg.op==='input'){inputs++;inputBytes+=data.byteLength;}
            wake?.();
        });
        socket.on('close',()=>rooms.detach(socket));
    });
    async function connect(c){
        const ws=c.ws=new WebSocket('ws://'+address+'/ws');
        ws.binaryType='arraybuffer';
        c.send=msg=>ws.send(JSON.stringify(msg));
        ws.on('message',(data,binary)=>{
            if(binary){
                c.frame=game.decodeState(data);
                c.packet=Buffer.from(data);
                const {v,actors}=c.frame;
                assert.equal(v.players.length,4);
                assert.equal((v.alive+v.roaming+v.pursuing)*10,actors.length);
                assert.equal(v.surge,opt.surge);
                c.frames++;decoded++;received+=data.byteLength;
            }else{
                const msg=JSON.parse(data);
                assert.equal(msg.op,'room',msg.text);
                assert.equal(msg.id,c.id);
                assert.equal(msg.protocol,game.FRAME_MAGIC);
                c.room=msg.room;c.token=msg.token;
            }
            wake?.();
        });
        await once(ws,'open');
    }
    async function snapshot(team){
        const target=stats.sent+resumed;
        await until(()=>decoded===target,'receive '+target+' packets');
        const first=team[0],v=first.frame.v;
        assert(Math.abs(v.time-stats.ticks/60)<1e-6);
        for(const c of team.slice(1)){
            assert(c.packet.equals(first.packet),'divergent packet at '+v.time);
            assert.equal(c.frame.v.time,v.time);
            assert(Buffer.from(c.frame.actors.buffer).equals(Buffer.from(first.frame.actors.buffer)));
        }
        compared++;
        return v;
    }
    try{
        log({event:'start',page,simHash:game.simHash,sceneHash:game.sceneHash,
            roomHash:hash(readFileSync(source)),pilotHash:hash(readFileSync(require.resolve('./pilot.cjs'))),
            waves,surge:opt.surge,roles,address,crewFields:['x','z','hp','cash','kills','gun','shop']});
        const host=peers[0];
        for(const c of peers){
            await connect(c);
            c.send({op:c.id?'join':'create',name:'队员'+c.id,code:host.room?.code});
            await until(()=>!!c.room,'join');
        }
        host.send({op:'select',surge:opt.surge,bots:false,difficulty:0});
        host.send({op:'advance'});
        await until(()=>peers.every(c=>c.room.phase==='hero'),'hero');
        for(const c of peers){
            c.send({op:'select',hero:c.id,role:c.role});
            if(c.id)c.send({op:'ready'});
        }
        await until(()=>host.room.players.every(p=>p.role===roles[p.id]&&(!p.id||p.ready)),'select');
        host.send({op:'start'});
        await until(()=>stats.sent===4,'start');
        let v=await snapshot(peers);
        assert(v.phase==='prep'&&v.players.every(p=>!p.bot&&p.role===roles[p.id]));
        const match=v.match;
        let next=0,seen=0,lossAt=0,resumeBytes=0;
        const travel=peers.map(()=>0),shots=peers.map(()=>0);
        // Payload only, summed across the whole squad. The rolling one-second
        // window includes the reconnect baseline and extra phase transitions.
        const totals=new Float64Array(60);
        totals[0]=received;
        let previous=v,orders=0,four=1,maxAlive=0,peakDown=0;
        while(v.cleared<waves&&v.phase!=='over'){
            const {wave,front,quota,xl,time,kills}=v;
            const steps=[],before=wave===1?0:decoded,startBytes=wave===1?0:received,startInput=inputBytes;
            let peak=0,packet=0,low=100,peakBps=0;
            log({event:'prep',wave,front,quota,xl,time:round(time)});
            while(v.wave===wave&&v.phase!=='over'){
                assert(v.time-time<300,'stalled wave '+wave);
                const tick=stats.ticks+1;
                if(!lossAt&&wave===waves&&v.phase==='wave'&&v.sent>quota*.3){
                    lossAt=tick;
                    host.ws.terminate();host.ws=null;host.room=null;host.queue.length=0;
                    await until(()=>peers[1].room.host===1&&peers[1].room.players[0].bot,'handoff');
                }
                if(lossAt&&tick===lossAt+90){
                    assert(v.players[0].bot);
                    host.seq=0; // A freshly opened game page starts its input stream at 1.
                    await connect(host);
                    host.send({op:'resume',code:peers[1].room.code,token:host.token});
                    resumed++;
                    await until(()=>decoded===stats.sent+resumed,'resume baseline');
                    resumeBytes+=host.packet.byteLength;
                    const restored=host.frame.v;
                    assert(restored.match===match&&!restored.players[0].bot&&restored.wave===wave);
                    assert.equal(restored.players[0].seq,-1);
                    assert(Math.abs(restored.time-stats.ticks/60)<1e-6);
                    assert.equal(host.room.host,1);
                    log({event:'resume',tick,wave,offlineTicks:tick-lossAt});
                }
                const team=online();
                for(const c of team){
                    if(c.last!==c.frame){
                        c.cmd=c.drive(c.frame.v,c.frame.v.players[c.id],c.frame.actors);c.last=c.frame;
                    }
                    // A deterministic burst on the uplink preserves WebSocket
                    // order. Commands spend 1–6 simulated ticks in the queue.
                    const phase=(tick+83*c.id)%377;
                    const delay=c.id&&v.phase==='wave'&&phase<6?6-phase:0;
                    if(delay)delayed++;
                    c.queue.push({due:tick+delay,msg:{op:'input',...c.cmd,seq:++c.seq}});
                    c.cmd={...c.cmd,actions:[],jump:false};
                    while(c.queue[0]?.due<=tick){c.send(c.queue.shift().msg);next++;}
                }
                await until(()=>inputs===next,'inputs');
                const old=stats.sent,at=performance.now();
                rooms.advance(at);
                steps.push(performance.now()-at);
                assert.equal(stats.ticks,tick);
                if(tick%3===0)assert.equal(stats.sent-old,team.length);
                const slot=tick%60;
                const base=totals[slot];
                totals[slot]=received;
                if(stats.sent===old)continue;
                assert.equal(stats.sent-old,team.length);
                v=await snapshot(team);
                totals[slot]=received;
                peakBps=Math.max(peakBps,received-base);
                assert.equal(v.match,match);
                if(team.length===4){
                    four++;
                    if(resumed)assert(!v.players[0].bot&&v.players[0].seq===host.seq,'input after resume');
                }
                for(const p of v.players){
                    const q=previous.players[p.id];
                    travel[p.id]+=Math.hypot(p.x-q.x,p.z-q.z);
                    assert(Number.isFinite(p.hp+travel[p.id]+p.cash));
                    assert(p.reserves.length===game.AMMO.length&&p.reserves.every(n=>Number.isSafeInteger(n)&&n>=0));
                }
                previous=v;
                for(const e of v.events)if(e.id>seen){
                    if(e.type==='shot'&&e.pid>=0&&!e.drone&&!v.players[e.pid].bot)shots[e.pid]++;
                    if(e.type==='note'&&e.text.includes('−'))orders++;
                    seen=e.id;
                }
                peak=Math.max(peak,v.alive);
                low=Math.min(low,v.gate);
                packet=Math.max(packet,team[0].packet.length);
            }
            maxAlive=Math.max(maxAlive,peak);
            peakDown=Math.max(peakDown,peakBps);
            steps.sort((a,b)=>a-b);
            log({event:'wave',wave,front,quota,xl,cleared:v.cleared,peak,kills:v.kills-kills,
                gate:round(v.gate),low:round(low),seconds:round(v.time-time),frames:decoded-before,
                bytes:received-startBytes,inputBytes:inputBytes-startInput,maxPacket:packet,peakMbps:round(peakBps*8e-6),
                tickMsP95:round(steps[Math.floor(steps.length*.95)]),
                tickMsP99:round(steps[Math.floor(steps.length*.99)]),elapsed:round((performance.now()-started)/1000),
                crew:v.players.map(p=>[round(p.x),round(p.z),p.hp,p.cash,p.kills,p.gun,p.shop])});
        }
        assert.equal(decoded,stats.sent+resumed);
        assert.equal(received,stats.bytes+resumeBytes);
        log({event:'end',match,waves,surge:opt.surge,cleared:v.cleared,reason:v.reason,kills:v.kills,maxAlive,
            seconds:round(v.time),elapsed:round((performance.now()-started)/1000),orders,shots,travel:travel.map(round),
            stats,inputs,inputBytes,delayed,decoded,compared,four,received,resumed,frames:peers.map(c=>c.frames),
            downMbps:round(received*8e-6/v.time),peakDownMbps:round(peakDown*8e-6),upMbps:round(inputBytes*8e-6/v.time)});
        assert.equal(v.cleared,waves,'squad lost before the target wave');
        assert(orders>0&&shots.every(x=>x>0)&&(waves<3||travel.every(x=>x>50)));
        assert(resumed===1&&delayed>0&&!stats.skipped&&!stats.stalls);
    }finally{
        for(const c of online())c.ws.terminate();
        for(const ws of wss.clients)ws.terminate();
        wss.close();await once(wss,'close');
    }
}
if(require.main===module&&!process.env.NODE_TEST_CONTEXT){
    const {values}=parseArgs({options:{surge:{type:'boolean',default:false},waves:{type:'string',default:'20'},
        html:{type:'string'},rooms:{type:'string'},log:{type:'string'}}});
    run(values).catch(err=>{console.error(err);process.exitCode=1;});
}
