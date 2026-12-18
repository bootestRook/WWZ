// node survival/tests/long-solo.cjs --waves 20 [--html dist/断潮.html] [--surge] [--log solo.jsonl] [--pilot-hz 60] [--seed 883]
// Run the released single-player simulation at 60 Hz with one scripted player
// and the three real crew AIs. No renderer, networking, state edits or time skips.
'use strict';
const assert=require('node:assert/strict');
const {createHash}=require('node:crypto');
const {readFileSync,appendFileSync}=require('node:fs');
const {resolve,join}=require('node:path');
const {parseArgs}=require('node:util');
const {gunzipSync}=require('node:zlib');
const {createPilot}=require('./pilot.cjs');
const hash=data=>createHash('sha256').update(data).digest('hex');
const round=n=>+n.toFixed(3);

function load(page){
    const html=readFileSync(page,'utf8');
    function unpack(id){
        const at=html.indexOf('id="'+id+'"'),start=html.indexOf('>',at)+1,end=html.indexOf('</script>',start);
        assert(at>=0&&end>start,'missing '+id+' in '+page);
        return gunzipSync(Buffer.from(html.slice(start,end),'base64')).toString('utf8');
    }
    const sim=unpack('sim'),scene=unpack('scene');
    return {...new Function(sim+'\nreturn {createSession,deployTeam,defenceObjects,createTrace,createLanes,createWayfinder,actorData,GUNS,AMMO,SHOP,reserve};')(),
        world:JSON.parse(scene),simHash:hash(sim),sceneHash:hash(scene)};
}

function timing(samples){
    samples.sort((a,b)=>a-b);
    const percentile=f=>round(samples[Math.floor(f*samples.length)]);
    return {ticks:samples.length,tickMsMean:round(samples.reduce((a,b)=>a+b,0)/samples.length),
        tickMsP50:percentile(.5),tickMsP95:percentile(.95),tickMsP99:percentile(.99),
        tickMsMax:round(samples.at(-1)),overBudget:samples.filter(x=>x>1000/60).length};
}

function run(opt){
    const waves=Number(opt.waves),seed=Number(opt.seed??883),surge=opt.surge;
    const pilotHz=Number(opt['pilot-hz']??20);
    assert(Number.isInteger(seed)&&seed>=1&&seed<=0xffffffff,'--seed must be a non-zero uint32');
    assert(Number.isInteger(pilotHz)&&pilotHz>0&&60%pilotHz===0,'--pilot-hz must divide 60');
    assert(Number.isSafeInteger(waves)&&waves>0,'--waves must be a positive integer');
    const page=resolve(opt.html||join(__dirname,'../../dist/断潮.html'));
    const game=load(page);
    const players=game.deployTeam([{id:0,name:'队员0',hero:0,role:0,bot:false}],true);
    const s=game.createSession(game.world,{players,seed,surge,difficulty:0}),v=s.view();
    assert(v.phase==='prep'&&v.wave===1&&v.surge===surge);
    assert.equal(v.players.length,4);
    assert(v.players.every((p,i)=>p.id===i&&p.bot===(i!==0)));
    const pilot=createPilot(game.createLanes(),game.createTrace(game.defenceObjects(game.world.objects)),0,1,game);
    const started=performance.now();
    const elapsed=()=>round((performance.now()-started)/1000);
    function log(record){
        const line=JSON.stringify(record);
        if(opt.log)appendFileSync(opt.log,line+'\n','utf8');
        console.log(line);
    }
    log({event:'start',page,simHash:game.simHash,sceneHash:game.sceneHash,
        pilotHash:hash(readFileSync(require.resolve('./pilot.cjs'))),
        waves,seed,surge,difficulty:v.difficulty,simulationHz:60,pilotHz,
        roles:v.players.map(p=>p.role),humans:1,bots:3});
    let ticks=0,seen=0,maxAlive=0,spawned=0,orders=0,gateLow=v.gate,command;
    const travel=v.players.map(()=>0),shots=v.players.map(()=>0);
    while(v.cleared<waves&&v.phase!=='over'){
        const {wave,front,quota,xl,time,kills,roamKills,pursuitKills,gate}=v;
        assert.equal(v.phase,'prep');
        const before=performance.now(),steps=[],combat=[];
        const crew=v.players.map(p=>({id:p.id,bot:p.bot,role:p.role,kills:p.kills,shots:0,
            saves:p.saves,hits:0,downs:0,hpDrop:0,hpMin:p.hp,hp:p.hp,gun:p.gun,ammo:p.ammo,
            stock:game.reserve(p),stockMin:game.reserve(p),x:p.x,z:p.z}));
        let peak=0,sent=0,low=gate,previousGate=gate,gateDrop=0,waveOrders=0;
        log({event:'prep',wave,front,flank:v.flank?.index??null,quota,xl,time:round(time),gate:round(gate)});
        while(v.wave===wave&&v.phase!=='over'){
            assert(v.time-time<300,'stalled wave '+wave);
            const fighting=v.phase==='wave';
            if(ticks%(60/pilotHz)===0)command=pilot(v,v.players[0],game.actorData(s.enemies));
            const input={0:command},at=performance.now();
            s.step(input);
            const duration=performance.now()-at;
            steps.push(duration);
            if(fighting)combat.push(duration);
            ticks++;
            // Hold continuous controls until the next sample, never repeat a tap.
            command={...command,actions:[],jump:false};
            for(const e of v.events)if(e.id>seen){
                seen=e.id;
                if(e.type==='shot'&&e.pid>=0&&!e.drone){crew[e.pid].shots++;shots[e.pid]++;}
                if(e.type==='hurt')crew[e.pid].hits++;
                if(e.type==='note'&&e.text.includes('−'))waveOrders++;
            }
            assert.equal(v.alive+v.roaming+v.pursuing,s.enemies.length);
            sent=Math.max(sent,v.sent);
            peak=Math.max(peak,v.alive);
            low=Math.min(low,v.gate);
            gateDrop+=Math.max(0,previousGate-v.gate);
            previousGate=v.gate;
            // reward() immediately heals and refills bots for the next prep.
            // Keep the last in-wave health and ammo, not the replenished state.
            if(v.wave!==wave)break;
            for(const p of v.players){
                const c=crew[p.id];
                travel[p.id]+=Math.hypot(p.x-c.x,p.z-c.z);
                assert(Number.isFinite(travel[p.id]+p.hp+p.cash+p.ammo));
                assert(p.hp>=0&&p.hp<=100&&p.ammo>=0);
                assert(p.reserves.length===game.AMMO.length&&p.reserves.every(n=>Number.isSafeInteger(n)&&n>=0));
                if(!p.hp&&c.hp)c.downs++;
                c.hpDrop+=Math.max(0,c.hp-p.hp);
                c.hpMin=Math.min(c.hpMin,p.hp);
                c.hp=p.hp;c.gun=p.gun;c.ammo=p.ammo;c.stock=game.reserve(p);
                c.stockMin=Math.min(c.stockMin,c.stock);
                c.x=p.x;c.z=p.z;
            }
        }
        assert(Math.abs(v.time-ticks/60)<1e-5,'fixed-step clock drift');
        if(v.cleared===wave)assert.equal(sent,quota);
        assert(combat.length&&peak>0&&sent<=quota);
        for(const c of crew){
            const p=v.players[c.id];
            c.kills=p.kills-c.kills;c.saves=p.saves-c.saves;
            c.x=round(c.x);c.z=round(c.z);
        }
        const total=v.kills-kills,playerKills=crew[0].kills;
        const botKills=crew.slice(1).reduce((sum,c)=>sum+c.kills,0);
        const systemKills=total-playerKills-botKills;
        const streetKills=v.roamKills-roamKills;
        const extraKills=v.pursuitKills-pursuitKills;
        const breaches=sent-(total-streetKills-extraKills)-v.alive;
        assert(systemKills>=0&&breaches>=0,'inconsistent kill counts');
        orders+=waveOrders;spawned+=sent;
        maxAlive=Math.max(maxAlive,peak);gateLow=Math.min(gateLow,low);
        log({event:'wave',wave,front,xl,quota,sent,peak,cleared:v.cleared,remaining:v.alive,
            kills:total,streetKills,extraKills,playerKills,botKills,systemKills,breaches,orders:waveOrders,
            gate:round(v.gate),low:round(low),gateDrop:round(gateDrop),crew,
            seconds:round(v.time-time),prepSeconds:round((steps.length-combat.length)/60),
            combatSeconds:round(combat.length/60),...timing(steps),combat:timing(combat),
            waveElapsed:round((performance.now()-before)/1000),elapsed:elapsed()});
    }
    log({event:'end',waves,surge,seed,cleared:v.cleared,reason:v.reason,kills:v.kills,
        crewKills:v.players.map(p=>p.kills),spawned,maxAlive,gate:round(v.gate),low:round(gateLow),
        seconds:round(v.time),elapsed:elapsed(),ticks,orders,shots,travel:travel.map(round)});
    assert.equal(v.cleared,waves,'squad lost before the target wave');
    assert(orders>0&&shots[0]>0&&(waves<3||travel[0]>50));
}
if(require.main===module&&!process.env.NODE_TEST_CONTEXT){
    const {values}=parseArgs({options:{waves:{type:'string'},surge:{type:'boolean',default:false},
        html:{type:'string'},log:{type:'string'},seed:{type:'string'},'pilot-hz':{type:'string'}}});
    if(values.waves!==undefined)run(values);
}
