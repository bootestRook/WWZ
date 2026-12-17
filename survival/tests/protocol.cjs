'use strict';
// node --test survival/tests/protocol.cjs
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const {createRooms}=require('../lan/rooms.cjs');
const source=['catalog','wire','session'].map(n=>readFileSync(join(__dirname,'../sim',n+'.js'),'utf8')).join('\n');
const api=new Function(source+'\nreturn {actorData,encodeState,decodeState,GUNS,deployTeam}')();
const {actorData,encodeState,decodeState}=api;

function actor(id) {
    return {id,x:-15.5,y:0,z:40.75,yaw:0,kind:0,hp:50,scale:1};
}
test('independent actor frames keep IDs across gaps, elevation, effects and all flag combinations',()=>{
    const enemies=Array.from({length:4096},(_,i)=>actor(i+1));
    const v={phase:'wave',time:10321,events:[{type:'note',id:15913,text:'测试'}]};
    const bytes=encodeState(v,enemies);
    assert.equal(bytes.byteLength,10+Buffer.byteLength(JSON.stringify(v))+7*enemies.length);
    for (let i=0;i<enemies.length;i++) {
        const e=enemies[i];
        if (i&8) e.id+=80000+i;
        if (i&16) e.y=-6.125;
        if (i&32) e.hp=115.1;
        if (i&64) e.hit=.18;
        if (i&128) e.attack=.5;
        e.kind=i&7;
        e.yaw=-Math.PI*.75;
        e.scale=1.25;
    }
    // The second packet must not reference the first packet or the receiver's history.
    const {actors:a,v:copy}=decodeState(encodeState(v,enemies));
    assert.deepEqual(copy,v);
    for (const [i,e] of enemies.entries()) {
        const j=i*10;
        assert.equal(a[j],e.id);
        assert.equal(a[j+1],e.x);
        assert.equal(a[j+2],e.y);
        assert.equal(a[j+3],e.z);
        assert.equal(a[j+4],Math.fround(e.yaw));
        assert.equal(a[j+5],e.kind);
        assert.equal(a[j+6],Math.ceil(e.hp));
        assert.equal(a[j+7],e.scale);
        assert.equal(a[j+8],Math.fround(Math.floor((e.hit||0)*255)/255));
        assert.equal(a[j+9],Math.fround(Math.floor((e.attack||0)*255)/255));
    }
    assert.equal(decodeState(bytes).actors.at(-10),4096);
    assert.equal(decodeState(encodeState(v,[])).actors.length,0);
});

test('actorData reuses transferred storage, rounds capacity up and exposes only active entries',()=>{
    const initial=actorData([actor(1)]);
    assert.equal(initial.buffer.byteLength,256*40);
    const larger=actorData(Array.from({length:257},(_,i)=>actor(i)),initial.buffer);
    assert.equal(larger.length,2570);
    assert.equal(larger.buffer.byteLength,512*40);
    const returned=structuredClone(larger.buffer,{transfer:[larger.buffer]});
    const smaller=actorData([actor(9001)],returned);
    assert.equal(smaller.buffer,returned);
    assert.equal(smaller.length,10);
    assert.equal(smaller[0],9001);
    assert.equal(actorData([],larger.buffer).length,0);
});

test('reject old and malformed packets before using them as game state',()=>{
    const legacy=new ArrayBuffer(6);
    new DataView(legacy).setUint32(0,2,true);
    new Uint8Array(legacy,4).set(Buffer.from('{}'));
    assert.throws(()=>decodeState(legacy),/版本/);
    const current=encodeState({},[actor(999)]);
    // The previous decoder rejects lengths above 2 MB.
    assert(new DataView(current).getUint32(0,true)>2000000);
    for (let i=0;i<current.byteLength;i++) assert.throws(()=>decodeState(current.slice(0,i)));
    const extra=new Uint8Array(current.byteLength+1);
    extra.set(new Uint8Array(current));
    assert.throws(()=>decodeState(extra.buffer));
    new DataView(current).setUint16(8,65535,true);
    assert.throws(()=>decodeState(current));
});

// In-memory peers expose the same queue lengths as ws. Explicit ticks let
// the tests reproduce delayed batches, congestion and reconnects exactly.
function setup() {
    const controls=[];
    function createSession(_,options) {
        const players=options.players.map(p=>({...p,seq:0,gun:3}));
        const v={players,phase:'wave',events:[],time:0};
        let serial=0;
        return {v,view:()=>v,enemies:[],step(inputs){
            v.time=++serial/60;
            v.events.push({id:serial,t:v.time});
            if (v.events.length>19) v.events.shift();
            if (inputs[0]) controls.push(structuredClone(inputs[0]));
        }};
    }
    const rooms=createRooms({...api,createSession});
    function client(){
        return {
            readyState:1,bufferedAmount:0,frames:0,lastEvent:0,
            terminate(){this.readyState=3;rooms.detach(this);},
            send(data){
                if(typeof data==='string') {this.info=JSON.parse(data);return;}
                const {v}=decodeState(data);
                if (this.frames++) for (const event of v.events) {
                    if(event.id>this.lastEvent) assert.equal(event.id,++this.lastEvent);
                }
                this.lastEvent=v.events.at(-1)?.id||0;
                this.v=v;
            },
            act(op,data={}){rooms.receive(this,{op,...data},'127.0.0.1:1');}
        };
    }
    const team=Array.from({length:4},client);
    const [a,b,c,d]=team;
    a.act('create',{name:'甲',bots:false});
    const {code}=a.info.room;
    for (const [id,p] of [b,c,d].entries()) p.act('join',{name:'队友'+id,code});
    a.act('advance');
    for (const p of [b,c,d]) p.act('ready');
    a.act('start');
    const tick=(age=0)=>rooms.advance(performance.now()+age);
    return {rooms,controls,team,client,tick};
}

test('delayed inputs keep sequence and each button edge, while stale and invalid inputs are ignored',()=>{
    const {team:[a],controls,tick}=setup();
    for(let seq=1;seq<=16;seq++) {
        const actions=seq===2||seq===3?['buy:1','buy:1','bad']:seq===8?['mark']:[];
        a.act('input',{seq,actions,jump:seq===5,f:seq===16?0:3});
    }
    a.act('input',{seq:3,actions:['med']});
    a.act('input',{seq:-1,actions:['med']});
    for(let i=0;i<6;i++)tick();
    assert.deepEqual(controls.flatMap(c=>c.actions),['buy:1','buy:1','mark']);
    assert.deepEqual(controls.filter(c=>c.jump).map(c=>c.seq),[5]);
    assert.deepEqual(controls.slice(0,5).map(c=>c.seq),[2,3,5,8,16]);
    assert.equal(controls[0].f,1);
    assert.equal(controls.at(-1).f,0);
    assert.equal(a.v.players[0].seq,16);
});

test('jitter holds continuous input briefly, then stops without synthesizing another press',()=>{
    const {team:[a],controls,tick}=setup();
    a.act('input',{seq:1,aim:true,fire:true,f:1,jump:true,actions:['fire']});
    tick();tick(45);tick(130);tick(400);
    assert.equal(controls[1].fire,true);
    assert.equal(controls[1].aim,true);
    assert.equal(controls[1].jump,false);
    assert.deepEqual(controls[1].actions,[]);
    assert.equal(controls[2].fire,false);
    assert.equal(controls[2].f,1);
    assert.equal(controls[3].f,0);
    a.act('input',{seq:2,fire:true});tick();
    assert.equal(controls[4].fire,false);
    a.act('input',{seq:3,fire:true,actions:['fire']});tick();
    assert.equal(controls[5].fire,true);
    assert.equal(a.v.players[0].seq,3);
});

test('four players, 10 simulated minutes, event continuity under congestion and reconnect reset',()=>{
    const {rooms,team:[a,b,c,d],client,tick,controls}=setup();
    const {room:{code},token}=a.info;
    c.bufferedAmount=165000;
    for(let seq=1;seq<=36000;seq++){
        for (const p of [a,b,c,d]) p.act('input',{seq,f:1});
        tick();
    }
    assert.equal(rooms.stats.ticks,36000);
    assert.equal(b.frames,12001);
    assert.equal(c.frames,3001);
    assert.equal(c.lastEvent,36000);
    assert.equal(rooms.stats.skipped,9000);
    assert.deepEqual(a.v.players.map(p=>p.seq),[36000,36000,36000,36000]);
    a.act('input',{seq:36001,actions:['med'],jump:true});
    a.terminate();
    assert.equal(b.info.room.host,1);
    assert(b.info.room.players[0].bot);
    const peer=client();
    peer.act('resume',{code,token});
    assert.equal(peer.v.players[0].seq,-1);
    assert.equal(peer.info.room.host,1);
    peer.act('input',{seq:1,actions:['mark']});
    tick();
    assert.deepEqual(controls.at(-1).actions,['mark']);
    assert.equal(controls.at(-1).jump,false);
    c.bufferedAmount=2**21;
    tick();tick();
    assert.equal(c.readyState,3);
    assert.equal(rooms.stats.stalls,1);
    assert.equal(peer.v.players[0].seq,1);
    assert.equal(b.frames,12002);
});
