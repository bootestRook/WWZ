'use strict';
// node survival/tests/lan.cjs [--real [html-path]] runs on ephemeral loopback sockets.
// --browser <playwright-core directory> also uses the host's LAN address and two headless browsers.
const testPage=require('../../tests/browser-page.cjs');
const {test} = require('node:test');
const assert = require('node:assert/strict');
const {once} = require('node:events');
const {gzipSync} = require('node:zlib');
const {readFileSync} = require('node:fs');
const {join} = require('node:path');
const {WebSocket} = require('../lan/node_modules/ws');
const {createLanServer} = require('../lan/server.cjs');
const read = name => readFileSync(join(__dirname,'..','sim',name+'.js'),'utf8');
const wire = read('wire');
const decode = new Function(wire+'\nreturn decodeState;')();
const protocol = new Function(wire+'\nreturn FRAME_MAGIC;')();
const real=process.argv.indexOf('--real'), browser=process.argv.indexOf('--browser');
const html=real>=0 && process.argv[real+1] && !process.argv[real+1].startsWith('--') ? process.argv[real+1] : null;

// Use the real LAN codec and team selection. A tiny deterministic round lets
// us test the full lifecycle, including game over, without tuning game balance.
function fixture(world,options) {
    const v={phase:'prep',players:options.players,time:0,seen:{},difficulty:options.difficulty,surge:options.surge,
        events:[{id:1,type:'threat',kind:4,x:1,y:2,z:3},{id:2,type:'crash',kind:3,x:7,y:4,z:5}],
        acid:[{sx:1,sy:2,sz:3,x:4,y:0,z:6,fired:0,land:.6,end:3,r:2.5}]};
    return {v,view:()=>v,enemies:[{id:101,x:1,y:2,z:3,yaw:0,kind:7,hp:50,scale:1,action:8.5}],
        step(inputs) {
            v.time+=1/60;
            for (const [id,input] of Object.entries(inputs)) {
                const p = v.players.find(q=>q.id===Number(id));
                p.x=(p.x||0)+(input.f||0);
                p.yaw=input.yaw;
                if (input.jump) v.seen.jump=(v.seen.jump||0)+1;
                for (const a of input.actions) {
                    v.seen[a]=(v.seen[a]||0)+1;
                    if (a==='ready') v.phase='wave';
                    if (a==='melee') v.phase='over';
                }
            }
        }
    };
}
function testBuild() {
    const pack = text=>gzipSync(text).toString('base64');
    const sim = [wire,read('catalog'),read('session'),'createSession='+fixture.toString()+';'].join('\n');
    return Buffer.from('<script id="sim" type="application/octet-stream">'+pack(sim)+'</script>'+
        '<script type="application/octet-stream" id="scene">'+pack('{}')+'</script>');
}

async function setup(t,release=false,host='127.0.0.1') {
    const server=createLanServer(release?(html?readFileSync(html):undefined):testBuild());
    server.listen(0,host);
    await once(server,'listening');
    const url='http://127.0.0.1:'+server.address().port;
    const sockets=[];
    t.after(async ()=>{
        for (const ws of sockets) ws.terminate();
        server.close();
        await once(server,'close');
    });
    async function connect(origin='http://localhost:19707') {
        const ws = new WebSocket('ws'+url.slice(4)+'/ws',{origin});
        sockets.push(ws);
        const queue = [];
        let waiting;
        ws.on('message',(data,binary)=>{
            const msg = binary ? {op:'state',...decode(data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength))} : JSON.parse(data);
            if (waiting?.accept(msg)) waiting.finish(msg);
            else queue.push(msg);
        });
        await once(ws,'open');
        function next(op,filter=()=>true) {
            const accept = m=>m.op===op && filter(m);
            const i = queue.findIndex(accept);
            if (i>=0) return Promise.resolve(queue.splice(i,1)[0]);
            return new Promise((resolve,reject)=>{
                const timer=setTimeout(()=>reject(new Error('Timeout waiting for '+op+' '+JSON.stringify(queue.slice(-2).map(m=>m.text||m.room?.phase||m.v?.phase)))),4000);
                waiting = {accept,finish(m){clearTimeout(timer);waiting=null;resolve(m);}};
            });
        }
        const send=(op,data={})=>ws.send(JSON.stringify({op,protocol,...data}));
        const room=f=>next('room',m=>f(m.room));
        const state=f=>next('state',m=>f(m.v));
        return {ws,next,send,room,state};
    }
    return {server,url,connect};
}

test('HTTP only serves the game and LAN info, unrelated origins cannot open a game socket',async t=>{
    const {url,connect}=await setup(t);
    const info=await (await fetch(url+'/api/info')).json();
    assert.match(info.address,/^\d+\.\d+\.\d+\.\d+:\d+$/);
    assert.deepEqual(Buffer.from(await (await fetch(url+'/')).arrayBuffer()),testBuild());
    assert.equal((await fetch(url+'/package.json')).status,404);
    assert.equal((await fetch(url+'/',{method:'POST'})).status,405);
    await assert.rejects(connect('https://example.org'),/403/);
    const a=await connect('null');
    a.send('ping',{t:42});
    assert.equal((await a.next('pong')).t,42);
    const done=once(a.ws,'close');
    a.ws.send('invalid JSON');
    assert.equal((await done)[0],1007);
});

test('mixed versions fail on entry without reserving a seat or starting a round',async t=>{
    const {connect}=await setup(t);
    const host=await connect();
    host.send('create',{name:'甲'});
    const m=await host.next('room');
    assert.equal(m.protocol,protocol);
    for(const [op,version] of [['create',undefined],['join',0x4253545C],['join',0x4253545B],['join',0x4253545A],['join',0x42535459],['join',0x42535457],['join',0x42535456],['join',0x42535455],['join',0x39535455],['join',0x38535455],['join',0x37535455],['join',0x36535455],['join',0x35535455],['join',0x34535455],['join',0x33535455],['resume',0x32535455]]){
        const old=await connect(),closed=once(old.ws,'close');
        old.send(op,{name:'乙',code:m.room.code,protocol:version});
        assert.match((await old.next('error')).text,/版本不一致/);
        assert.equal((await closed)[0],4002);
    }
    host.send('select',{hero:3});
    assert.equal((await host.next('room')).room.players.length,1);
});

test('surge is a boolean controlled by the map host and carried into the session',async t=>{
    const {connect}=await setup(t);
    const [host,guest]=await Promise.all([connect(),connect()]);
    host.send('create',{name:'甲',surge:true});
    const {room}=await host.next('room');
    assert.equal(room.surge,true);
    guest.send('join',{name:'乙',code:room.code,surge:false});
    assert.equal((await guest.next('room')).room.surge,true);
    guest.send('select',{surge:false});
    assert.equal((await guest.next('room')).room.surge,true);
    host.send('select',{surge:false});
    assert.equal((await guest.next('room')).room.surge,false);
    host.send('select',{surge:'true'});
    assert.equal((await guest.next('room')).room.surge,false);
    host.send('select',{surge:true});
    assert.equal((await guest.next('room')).room.surge,true);
    host.send('advance');
    await guest.room(r=>r.phase==='hero');
    host.send('select',{surge:false});
    assert.equal((await guest.next('room')).room.surge,true);
    guest.send('ready');
    await host.room(r=>r.players[1]?.ready);
    host.send('start');
    for (const member of [host,guest]) {
        assert.equal((await member.room(r=>r.phase==='game')).room.surge,true);
        assert.equal((await member.next('state')).v.surge,true);
    }
});

test('four humans, host checks, camera/input authority, reconnect, bot handoff, replay, teardown',async t=>{
    const {connect,server}=await setup(t);
    const [a,b,c,d,e]=await Promise.all(Array.from({length:5},()=>connect()));
    a.send('create',{name:'甲',hero:2,role:1,bots:false,difficulty:2});
    const first=await a.next('room');
    const {code}=first.room;
    assert.match(code,/^\d{6}$/);
    assert.equal(first.id,0);
    assert.equal(first.room.surge,false);
    for (const [index,user] of [b,c,d].entries()) {
        user.send('join',{code,name:'客'+index,role:index});
        const joined=await user.next('room');
        assert.equal(joined.id,index+1);
        assert.notEqual(first.token,joined.token);
        assert(!JSON.stringify(joined).includes(first.token));
    }
    e.send('join',{code,name:'超额'});
    assert.match((await e.next('error')).text,/已满/);
    b.send('advance');
    assert.match((await b.next('error')).text,/房主/);
    b.send('select',{difficulty:0,bots:true,role:7,hero:3});
    const choice=await a.room(r=>r.players[1]?.role===7);
    assert.equal(choice.room.difficulty,2);
    assert.equal(choice.room.bots,false);
    a.send('advance');
    await a.room(r=>r.phase==='hero');
    a.send('start');
    assert.match((await a.next('error')).text,/未准备/);
    for(const user of [b,c,d])user.send('ready');
    await a.room(r=>r.players.slice(1).every(p=>p.ready));
    a.send('start');
    const opened=await Promise.all([a,b,c,d].map(user=>user.state(v=>v.phase==='prep')));
    assert.equal(opened[0].v.surge,false);
    assert.equal(opened[0].v.players.length,4);
    assert.deepEqual(opened[0].v,opened[3].v);
    assert.deepEqual([...opened[1].actors],[101,1,2,3,0,7,50,1,0,8.5]);
    assert.deepEqual(opened[1].v.events.map(e=>e.type),['threat','crash']);
    assert.deepEqual(opened[1].v.acid,[{sx:1,sy:2,sz:3,x:4,y:0,z:6,fired:0,land:.6,end:3,r:2.5}]);
    b.send('input',{seq:1,id:0,x:1000,f:50,actions:['ready','buy:0','buy:0','fake'],jump:true});
    b.send('input',{seq:2,f:2,yaw:.5,actions:['reload']});
    b.send('input',{seq:1,f:-1,actions:['med']});
    const {v}=await a.state(v=>v.phase==='wave' && v.seen.reload===1 && v.time>.45);
    assert.deepEqual(v.seen,{jump:1,ready:1,'buy:0':1,reload:1});
    assert.equal(v.players[0].x,0);
    assert.equal(v.players[1].seq,2);
    assert.equal(v.players[1].yaw,.5);
    assert(v.players[1].x>0&&v.players[1].x<=24);
    const neutral=await a.state(w=>w.time>v.time+.1);
    assert.equal(neutral.v.players[1].x,v.players[1].x);
    a.ws.terminate();
    await b.room(r=>r.phase==='game' && r.host===1 && r.players[0].bot);
    await c.state(v=>v.players[0].bot);
    e.send('resume',{code,token:'wrong'});
    assert.match((await e.next('error')).text,/重连/);
    e.send('resume',{code,token:first.token});
    const resumed=await e.next('room');
    assert.equal(resumed.id,0);
    assert.equal(resumed.room.host,1);
    assert.equal((await e.state(v=>v.phase==='wave')).v.players[0].bot,false);
    const replacement=await connect();
    const closed=once(e.ws,'close');
    replacement.send('resume',{code,token:first.token});
    assert.equal((await closed)[0],4001);
    await replacement.state(v=>!v.players[0].bot);
    d.send('leave');
    await c.state(v=>v.players[3].bot);
    b.send('input',{seq:3,actions:['melee']});
    await c.room(r=>r.phase==='over');
    await c.state(v=>v.phase==='over');
    b.send('again');
    const restart=await c.room(r=>r.phase==='hero'&&r.players.length===3);
    assert(restart.room.players.every(p=>!p.ready));
    b.send('back');
    await c.room(r=>r.phase==='map'&&r.players.length===3);
    b.send('select',{bots:true,surge:true});
    b.send('advance');
    await c.room(r=>r.phase==='hero'&&r.bots);
    c.send('ready');
    replacement.send('ready');
    await b.room(r=>r.phase==='hero'&&r.bots&&r.players[0].ready&&r.players[2].ready);
    b.send('start');
    const replay=await replacement.state(v=>v.phase==='prep');
    assert.equal(replay.v.players.length,4);
    assert.equal(replay.v.surge,true);
    assert(replay.v.players.find(p=>p.id===3).bot);
    for (const player of [b,c,replacement]) {
        player.send('leave');
        player.send('ping',{t:1});
        await player.next('pong');
    }
    d.send('resume',{code,token:first.token});
    assert.match((await d.next('error')).text,/失效/);
    assert(server.stats.sent>0 && server.stats.bytes>0);
});

function checkDeployment(v){
    assert(v.players.every(p=>Math.abs(p.x)>300 && (p.z< -350 || p.z> -120) && !p.shop));
    assert.equal(new Set(v.players.map(p=>(p.x>0?1:0)+(p.z< -250?2:0))).size,v.players.length);
    assert(v.items.some(item=>item.type==='cache'));
    assert.equal(v.alive,0);
    assert(v.roaming>0);
}

if (real>=0 || browser>=0) test('release HTML: four distinct corners and identical street groups, supplies and horde on all clients',async t=>{
    const {connect,server}=await setup(t,true);
    const team=await Promise.all(Array.from({length:4},()=>connect()));
    const host=team[0];
    host.send('create',{name:'队长',bots:false,difficulty:0,hero:0,role:0});
    const {room:{code}}=await host.next('room');
    for (const [id,c] of team.entries()) {
        if (id) {
            c.send('join',{name:'队员'+id,hero:id,role:[0,6,5,4][id],code});
            await c.next('room');
        }
    }
    host.send('advance');
    await host.room(r=>r.phase==='hero');
    for (const c of team.slice(1)) c.send('ready');
    await host.room(r=>r.players.slice(1).every(p=>p.ready));
    host.send('start');
    const opening=await Promise.all(team.map(async player=>{
        await player.room(r=>r.phase==='game');
        return player.state(v=>v.phase==='prep');
    }));
    const {v,actors}=opening[0];
    assert.equal(v.players.length,4);
    checkDeployment(v);
    assert.equal(actors.length,v.roaming*10);
    for(let i=0;i<actors.length;i+=10)for(const p of v.players)
        assert(Math.abs(actors[i+2]-p.y)>=2 || Math.hypot(actors[i+1]-p.x,actors[i+3]-p.z)>19.98,'unsafe spawn on the wire');
    for(const peer of opening.slice(1))assert.deepEqual(peer,opening[0]);
    assert.deepEqual(v.players.map(p=>p.primary),[0,6,7,2]);
    console.log('4P deployment',v.players.map(p=>[p.id,Math.round(p.x),Math.round(p.z)]),'roaming',v.roaming);
    for(const player of team)player.send('input',{seq:1,actions:['ready','fire','buy:3'],pitch:-.04,yaw:0});
    for(const player of team){
        const {v:frame}=await player.state(v=>v.players.every(p=>p.seq===1));
        assert.deepEqual(frame.events.filter(e=>e.type==='melee').map(e=>[e.pid,e.gun]),[[1,6],[2,7]]);
        assert.deepEqual(frame.events.filter(e=>e.type==='shot').map(e=>e.gun),[0,2]);
        assert(frame.players[3].ammo===0 && frame.players[3].reload>0);
    }
    const wave=await Promise.all(team.map(c=>c.state(v=>v.phase==='wave'&&v.sent>0)));
    for (const snapshot of wave) {
        assert.equal(snapshot.v.players.length,4);
        assert(snapshot.v.players.every(p=>p.seq===1));
        assert(!snapshot.v.items.some(item=>item.type==='grid'),'remote purchases must be rejected');
        assert(snapshot.v.alive>0&&snapshot.v.roaming>0);
        assert(snapshot.v.players.every(p=>p.pressure>=12 && p.pressure<=20));
        assert(snapshot.v.pursuing>0);
        assert.equal(snapshot.actors.length,(snapshot.v.alive+snapshot.v.roaming+snapshot.v.pursuing)*10);
        assert.deepEqual(snapshot.actors,wave[0].actors);
        assert.deepEqual(snapshot.v,wave[0].v);
    }
    console.log('4P wave',wave[0].v.time,'sent',wave[0].v.sent,server.stats);
    host.send('input',{seq:2,actions:['drop']});
    const dropped=await Promise.all(team.map(c=>c.state(v=>v.players[0].seq===2)));
    const {v:ground}=dropped[0],p=ground.players[0];
    const gun=ground.items.find(item=>item.type==='weapon');
    assert.equal(gun.gun,0);
    assert.equal(gun.ammo,v.players[0].ammo-1);
    for(const {v:state} of dropped){
        assert.equal(state.players[0].primary,-1);
        assert.equal(state.players[0].gun,5);
        assert.deepEqual(state.items.find(a=>a.id===gun.id),gun);
    }
    const dx=p.x-gun.x,dz=p.z-gun.z;
    const aim={yaw:Math.atan2(dx,dz),pitch:Math.atan2(gun.y-p.y-1.53,Math.hypot(dx,dz))};
    host.send('input',{seq:3,...aim});
    await host.state(v=>v.players[0].pickup===gun.id);
    host.send('input',{seq:4,...aim,actions:['take:'+gun.id]});
    for(const c of team){
        const {v:state}=await c.state(v=>v.players[0].seq===4);
        assert(!state.items.some(a=>a.id===gun.id));
        assert.equal(state.players[0].gun,gun.gun);
        assert.equal(state.players[0].ammo,gun.ammo);
        assert.deepEqual(state.players[0].reserves,p.reserves);
    }
});

if (browser>=0) test('Chrome hosts, Edge joins via LAN, reload transfers leadership and restores player control',async t=>{
    const {chromium}=require(process.argv[browser+1]);
    const {url}=await setup(t,true,'0.0.0.0');
    const guest=await setup(t,true);
    const instances=[],errors=[];
    const tap=(page,op)=>page.locator('[data-op="'+op+'"]').click();
    async function until(predicate,label,timeout=15000) {
        const deadline=Date.now()+timeout;
        while (!predicate()) {
            assert(Date.now()<deadline,'Timed out: '+label+' '+errors.join(', '));
            await new Promise(resolve=>setTimeout(resolve,25));
        }
    }
    async function visitor(channel,origin,name) {
        const instance=await chromium.launch({channel,headless:true});
        instances.push(instance);
        const page=await testPage(instance,{viewport:{width:1152,height:648}});
        page.setDefaultTimeout(15000);
        page.on('pageerror',e=>errors.push(e.message));
        page.on('console',m=>{if (m.type()==='error') errors.push(m.text().slice(0,280));});
        const c={page};
        // Observe the same frames the unmodified game receives.
        page.on('websocket',ws=>ws.on('framereceived',({payload})=>{
            if (typeof payload==='string') {
                const msg=JSON.parse(payload);
                if (msg.op==='room') c.room=msg.room;
                if (msg.op==='error') errors.push(msg.text);
            } else {
                c.v=decode(payload.buffer.slice(payload.byteOffset,payload.byteOffset+payload.byteLength)).v;
                if(c.v.phase==='prep') c.deployment??=c.v;
                if (c.v.players[0].bot) c.sawBot=true;
            }
        }));
        await page.goto(origin+'/');
        await tap(page,'lan');
        if (channel==='msedge') await tap(page,'tab:join');
        await page.locator('input[name=name]').fill(name);
        return c;
    }
    try {
        const a=await visitor('chrome',url,'甲');
        const b=await visitor('msedge',guest.url,'乙');
        await a.page.locator('button[type=submit]').click();
        await until(()=>a.room?.phase==='map','create');
        await a.page.locator('#menu .m-line').waitFor();
        await a.page.keyboard.press('Escape');
        await a.page.locator('#menu .m-connect').waitFor();
        assert.equal(await a.page.evaluate(()=>sessionStorage.getItem('undertow.room')),null);
        await a.page.keyboard.press('Escape');
        await a.page.locator('#menu[data-page=home]').waitFor();
        await tap(a.page,'lan');
        a.room=null;
        await a.page.locator('button[type=submit]').click();
        await until(()=>a.room?.phase==='map','create after Escape');
        await tap(a.page,'bots');
        async function joinRoom(){
            await b.page.locator('input[name=address]').fill(a.room.address);
            await b.page.locator('input[name=code]').fill(a.room.code);
            await b.page.locator('button[type=submit]').click();
            await until(()=>a.room.players.length===2 && !a.room.bots,'join');
        }
        await joinRoom();
        const code=a.room.code;
        await tap(a.page,'advance');
        await Promise.all([a,b].map(c=>c.page.locator('#menu[data-page=hero]').waitFor()));
        await a.page.keyboard.press('Escape');
        await Promise.all([a,b].map(c=>c.page.locator('#menu[data-page=map] .m-line').waitFor()));
        for(const c of [a,b]){
            assert.equal(c.room.code,code);
            assert.equal(c.room.players.length,2);
        }
        await tap(a.page,'advance');
        await b.page.locator('#menu[data-page=hero]').waitFor();
        await b.page.keyboard.press('Escape');
        await b.page.locator('#menu .m-connect').waitFor();
        await until(()=>a.room.players.length===1 && a.room.phase==='hero','guest leaves selection');
        await a.page.keyboard.press('Escape');
        await a.page.locator('#menu[data-page=map] .m-line').waitFor();
        assert.equal(await b.page.locator('#menu input[name=code]').inputValue(),code);
        await joinRoom();
        await tap(a.page,'surge');
        await until(()=>a.room.surge && b.room?.surge,'enable surge for both players');
        await b.page.locator('[data-op="surge"][aria-pressed="true"]:disabled').waitFor({state:'visible'});
        await tap(a.page,'advance');
        await tap(b.page,'hero:1');
        await tap(b.page,'role:1');
        await tap(b.page,'ready');
        await until(()=>a.room.players[1].ready,'guest ready');
        await tap(a.page,'start');
        await until(()=>a.v?.phase==='prep' && b.v?.phase==='prep','prep');
        assert.equal(a.v.surge,true);
        assert.equal(b.v.surge,true);
        assert(a.v.quota>=1000);
        assert.equal(b.v.quota,a.v.quota);
        await Promise.all([a,b].map(c=>c.page.locator('#combat').waitFor({state:'visible'})));
        assert.deepEqual(a.v.players.map(p=>[p.id,p.role,p.hero]),[[0,0,0],[1,1,1]]);
        checkDeployment(a.deployment);
        assert.deepEqual(a.deployment,b.deployment);
        await b.page.keyboard.press('z');
        await until(()=>!!a.v.players[1].mark,'remote squad ping');
        const cash=a.v.players[1].cash, beforeInteract=a.v.players[1].seq;
        await b.page.keyboard.press('f');
        await until(()=>a.v.players[1].seq>beforeInteract,'interaction input');
        assert.equal(await b.page.locator('#overlay[data-panel=shop]').isVisible(),false);
        assert.equal(a.v.players[1].cash,cash);
        await Promise.all([a,b].map(c=>c.page.keyboard.press('t')));
        await until(()=>a.v.alive>0 && b.v.alive>0,'first horde');
        const before=b.v.players[1].seq;
        a.v=null;
        await a.page.reload();
        await until(()=>a.v?.phase==='wave' && a.room.host===1 && b.sawBot && !b.v.players[0].bot,'resume');
        assert.equal(a.v.surge,true);
        assert.equal(b.room.surge,true);
        await a.page.locator('#combat').waitFor({state:'visible'});
        await until(()=>a.v.players[0].seq>4,'input after resume');
        assert(b.v.players[1].seq>before);
        if(process.argv.includes('--round')){
            await until(()=>a.v.phase==='over'&&b.v.phase==='over','finish natural wave',125000);
            assert.equal(a.v.reason,b.v.reason);
            assert.equal(a.v.kills,b.v.kills);
            await Promise.all([a,b].map(c=>c.page.locator('#overlay[data-panel=over]').waitFor({state:'visible'})));
            await a.page.reload();
            await a.page.locator('#overlay[data-panel=over]').waitFor({state:'visible'});
            assert.equal(await a.page.evaluate(()=>JSON.parse(localStorage.getItem('undertow.profile')).games),1);
            await tap(b.page,'again');
            await until(()=>a.room.phase==='hero'&&b.room.phase==='hero','return to selection');
            await tap(a.page,'ready');
            await until(()=>b.room.players[0].ready,'ready in second match');
            await tap(b.page,'start');
            await until(()=>a.v.phase==='prep'&&b.v.phase==='prep'&&a.v.kills===0&&b.v.gate===100,'fresh match');
        }
        // Hold the resume handshake open so Escape can cancel it deterministically.
        await a.page.routeWebSocket('**/ws',()=>{});
        await a.page.reload();
        await a.page.locator('#overlay[data-panel=disconnect]').waitFor({state:'visible'});
        await a.page.keyboard.press('Escape');
        await a.page.locator('#menu[data-page=home]').waitFor();
        assert.equal(await a.page.evaluate(()=>sessionStorage.getItem('undertow.room')),null);
        assert(await a.page.locator('#overlay').isHidden());
        assert.deepEqual(errors,[]);
    } finally {
        await Promise.all(instances.map(instance=>instance.close()));
    }
});
