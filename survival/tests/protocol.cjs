'use strict';
// node --test survival/tests/protocol.cjs
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const {createRooms}=require('../lan/rooms.cjs');
const source=['catalog','wire','session'].map(n=>readFileSync(join(__dirname,'../sim',n+'.js'),'utf8')).join('\n');
const api=new Function(source+'\nreturn {actorData,encodeState,decodeState,GUNS,deployTeam,INFECTED,SHOP}')();
const {actorData,encodeState,decodeState}=api;

function actor(id) {
    return {id,x:-15.5,y:0,z:40.75,yaw:0,kind:0,hp:50,scale:1};
}
test('independent actor frames keep IDs across gaps, elevation, effects and all flag combinations',()=>{
    const enemies=Array.from({length:4096},(_,i)=>actor(i+1));
    const v={phase:'wave',time:10321,infectedHp:Array(25).fill(50),events:[{type:'note',id:15913,text:'测试'}]};
    const bytes=encodeState(v,enemies);
    assert.equal(bytes.byteLength,10+Buffer.byteLength(JSON.stringify(v))+7*enemies.length);
    for (let i=0;i<enemies.length;i++) {
        const e=enemies[i];
        if (i&8) e.id+=80000+i;
        if (i&16) e.y=-6.125;
        if (i&32) e.hp=115.1;
        if (i&64) e.hit=.18;
        if (i&128) e.attack=.5;
        e.kind=i%25;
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

test('25 种体型共用七字节基础记录，BOSS 高血量、入场和核心告警随快照独立还原',()=>{
    const enemies=api.INFECTED.map(({kind,hp,scale})=>({...actor(kind+1),kind,hp,scale}));
    assert.equal(enemies.length,25);
    Object.assign(enemies.at(-1),{hp:65534,scale:2.4});
    const infectedHp=enemies.map(e=>e.hp);
    const v={infectedHp,coreHit:55.12,boss:{id:25,kind:24,hp:65534,maxHp:65534,at:53,front:2},
        events:[{type:'boss',kind:24,eid:25,front:2},{type:'coreHit'}]};
    const packet=encodeState(v,enemies);
    assert.equal(packet.byteLength,10+Buffer.byteLength(JSON.stringify(v))+7*enemies.length);
    const full=decodeState(packet);
    assert.deepEqual(full.v,v);
    for(const [i,e] of enemies.entries()){
        assert.equal(full.actors[10*i+5],e.kind);
        assert.equal(full.actors[10*i+6],e.hp);
        assert.equal(full.actors[10*i+7],Math.fround(Math.round(e.scale*96)/96));
    }
    const wounded={...enemies.at(-1),hp:52342.4,y:-6.125,hit:.18,action:6.75};
    v.boss.hp=wounded.hp;
    const damaged=encodeState(v,[wounded]);
    assert.equal(damaged.byteLength,10+Buffer.byteLength(JSON.stringify(v))+18);
    const {actors,v:copy}=decodeState(damaged);
    assert.deepEqual(copy.boss,v.boss);
    assert.deepEqual([actors[0],actors[2],actors[5],actors[6],actors[9]],[25,-6.125,24,52343,6.75]);
    assert.equal(decodeState(packet).actors.at(-4),65534);
});

test('eight action codes share one optional byte with a normal attack, including their endpoints',()=>{
    const v={infectedHp:[50,100,90,240,130,95,110,150]};
    const enemies=[];
    for(let kind=0;kind<8;kind++){
        for(let phase=0;phase<16;phase++){
            const action=kind+1+(phase===15?.999:phase/16);
            enemies.push({...actor(enemies.length+1),kind,hp:v.infectedHp[kind],attack:.5,action});
        }
    }
    const local=actorData(enemies),packet=encodeState(v,enemies),{actors}=decodeState(packet);
    assert.equal(packet.byteLength,10+Buffer.byteLength(JSON.stringify(v))+8*enemies.length);
    for(const [i,e] of enemies.entries()){
        assert.equal(local[10*i+9],Math.fround(e.action));
        assert.equal(actors[10*i+5],e.kind);
        assert.equal(actors[10*i+6],e.hp);
        assert.equal(actors[10*i+9],1+i/16);
    }
});

test('绝境后期满血按类别省略，受伤蛮冲者和旧散群的实际血量可独立解码',()=>{
    const v={infectedHp:[167,278,251,668,362,269,241,455]};
    const enemies=v.infectedHp.map((hp,kind)=>({...actor(kind+1),kind,hp}));
    const full=encodeState(v,enemies);
    assert.equal(full.byteLength,10+Buffer.byteLength(JSON.stringify(v))+7*enemies.length);
    enemies[0].hp=144;
    Object.assign(enemies[3],{hp:620.2,y:2,hit:.1,attack:.25,id:99});
    const {actors}=decodeState(encodeState(v,enemies));
    for(const [i,hp] of [144,278,251,621,362,269,241,455].entries())assert.equal(actors[10*i+6],hp);
    assert.equal(decodeState(full).actors[36],668);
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
    for(const version of [0x41535455,0x42535459,0x4253545A,0x4253545B,0x4253545C]){
        const previous=current.slice(0);
        new DataView(previous).setUint32(0,version,true);
        assert.throws(()=>decodeState(previous),/版本/);
    }
    // The previous decoder rejects lengths above 2 MB.
    assert(new DataView(current).getUint32(0,true)>2000000);
    for (let i=0;i<current.byteLength;i++) assert.throws(()=>decodeState(current.slice(0,i)));
    const extra=new Uint8Array(current.byteLength+1);
    extra.set(new Uint8Array(current));
    assert.throws(()=>decodeState(extra.buffer));
    new DataView(current).setUint16(8,65535,true);
    assert.throws(()=>decodeState(current));
});

test('无效敌人类型、体型、生命和扩展标志被拒绝',()=>{
    for(const kind of [-1,25,31,32,1.5,NaN,undefined,'1'])
        assert.throws(()=>encodeState({},[{...actor(1),kind}]),/类型/);
    for(const patch of [{hp:65536},{hp:NaN},{scale:0},{scale:3}])
        assert.throws(()=>encodeState({},[{...actor(1),...patch}]),/生命|体型/);
    const base=encodeState({infectedHp:[50]},[actor(1)]);
    for(const [offset,value,error] of [[-7,25,/类型/],[-7,1,/生命/],[-1,0,/体型/]]){
        const broken=new Uint8Array(base.slice(0));
        broken[broken.length+offset]=value;
        assert.throws(()=>decodeState(broken.buffer),error);
    }
    for(const extra of [0,8,255]){
        const broken=new Uint8Array(encodeState({},[actor(1)]));
        broken[broken.length-3]=extra;
        assert.throws(()=>decodeState(broken.buffer),/标志/);
    }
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

test('LAN passes each cast edge once, never a client-supplied charge or anchor',()=>{
    const {team:[a],controls,tick}=setup();
    a.act('input',{seq:1,actions:['ult','ult','skill','hook','hook','charge:5400'],charge:5400,hook:{x:200}});
    tick();tick();
    assert.deepEqual(controls.flatMap(c=>c.actions),['ult','skill','hook']);
    assert(!('charge' in controls[0]) && !('hook' in controls[0]));
});

test('LAN forwards slot upgrades, drops and pickups once and rejects invalid indices',()=>{
    const {team:[a],controls,tick}=setup();
    const orders=api.SHOP.map((offer,id)=>'buy:'+id+(offer.gun===undefined?'':':'+(id%2)));
    for(const [i,action] of [...orders,'buy:'+api.SHOP.length,'buy:'+api.SHOP.length+':0',
        'buy:12:1','buy:002','buy:28:2','buy:28','drop','take:42','take:-1'].entries()){
        a.act('input',{seq:i+1,actions:[action,action]});
        tick();
    }
    assert.deepEqual(controls.flatMap(c=>c.actions),[...orders,'drop','take:42']);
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
