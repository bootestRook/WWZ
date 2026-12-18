// Drive the release page at wall-clock speed. The control sampler and pointer
// lock are simulated. No injected health, currency, damage, warping or wave changes.
'use strict';
const {readFileSync,appendFileSync,mkdirSync}=require('node:fs');
const {join,resolve}=require('node:path');
const {once}=require('node:events');
const {pathToFileURL}=require('node:url');
const assert=require('node:assert/strict');
const testPage=require('../tests/browser-page.cjs');
const {chromium}=require(process.argv[2]||'playwright-core');
const {createPilot}=require('./tests/pilot.cjs');
const {createHash}=require('node:crypto');
const {createLanServer}=require(process.env.LAN_SERVER?resolve(process.env.LAN_SERVER):'./lan/server.cjs');
const lan=process.argv.includes('--lan'),surge=process.argv.includes('--surge');
const seats=lan?4:1,goal=Number(process.env.WAVES||20);
const folder=resolve(process.env.RUN||'.work/survival/campaign-'+Date.now());
const file=resolve(process.env.GAME_FILE||'dist/断潮.html');
const width=Number(process.env.WIDTH||(lan?960:1440));
const channel=process.env.CHANNEL||(lan?'chrome':'msedge');
mkdirSync(folder,{recursive:true});
const log=m=>{
    const line=JSON.stringify({at:new Date().toISOString(),...m});
    appendFileSync(join(folder,'progress.jsonl'),line+'\n');
    console.log(line);
};
function instrument(id,seats,createPilot){
    const control=HTMLCanvasElement.prototype.transferControlToOffscreen;
    const send=Worker.prototype.postMessage;
    const samples=[],elapsed=[],delays=[],acknowledged=[],summary=[];
    const gaps=[],packets=[];
    let s,replica,latest,driver,aim,world,v,p,peak=0,seen=0,phase='',shots=0,predicted=0,matched=0;
    let stamp=0,received=0,networkFrames=0,sequence=0,frames=0,actors,w,h;
    const pct=(a,t)=>a.length?+a.sort((x,y)=>x-y)[Math.floor((a.length-1)*t)].toFixed(2):0;
    const now=()=>performance.now();
    Worker.prototype.postMessage=function(m,...args){
        if(m.canvas){
            world=m.world;
            this.addEventListener('message',({data})=>{
                if(!v||data.type!=='done')return;
                const t=now();
                if(stamp){
                    samples.push(t-stamp);
                    if(v.phase==='wave')gaps.push(t-stamp);
                }
                stamp=t;elapsed.push(data.ms);seen=Math.max(seen,data.visible);frames++;w=data.w;h=data.h;
            });
        }
        return send.call(this,m,...args);
    };
    HTMLCanvasElement.prototype.transferControlToOffscreen=function(){
        const session=createSession,client=createReplica,controls=createControls,hud=createHUD;
        window.createSession=(...args)=>s=session(...args);
        window.createReplica=(...args)=>{
            const r=replica=client(...args),receive=r.receive,predict=r.predict,confirm=r.confirmed;
            r.receive=frame=>{
                latest=frame;networkFrames++;
                if(received){
                    delays.push(now()-received);
                    if(frame.v.phase==='wave')packets.push(delays.at(-1));
                }
                received=now();
                const who=frame.v.players.find(q=>q.id===id);
                acknowledged.push(sequence-who.seq);
                receive(frame);
            };
            r.predict=cmd=>{const e=predict(cmd);sequence=cmd.seq;if(e)predicted++;return e;};
            if(confirm)r.confirmed=e=>{const ok=confirm(e);if(ok)matched++;return ok;};
            return r;
        };
        window.createControls=(...args)=>{
            const c=controls(...args),angle=Object.getOwnPropertyDescriptor(c,'angle').get;
            Object.defineProperty(c,'angle',{get:()=>aim||angle.call(c)});
            c.sample=()=>{
                if(!v)return {yaw:0,pitch:0,actions:[]};
                driver??=createPilot(createLanes(),createTrace(defenceObjects(world.objects)),id,seats,{createWayfinder,GUNS,SHOP,AMMO,reserve});
                const list=latest?.actors||actorData(s.enemies,actors?.buffer);
                actors=list;
                const cmd=driver(v,p,list);
                aim={yaw:cmd.yaw,pitch:cmd.pitch};
                return cmd;
            };
            return c;
        };
        const data=()=>({id,phase,wave:v.wave,t:+v.time.toFixed(2),cleared:v.cleared,
            gate:+v.gate.toFixed(1),quota:v.quota,kills:v.kills,personal:p.kills,hp:p.hp,role:p.role,
            x:+p.x.toFixed(1),z:+p.z.toFixed(1),stock:reserve(p),ammo:p.ammo,gun:p.gun,cash:p.cash,
            peak,seen,frames,w,h,networkFrames,shots,predicted,matched,reason:v.reason,
            humans:v.players.filter(a=>!a.bot).length,bots:v.players.filter(a=>a.bot).length});
        window.createHUD=(...args)=>{
            const show=hud(...args);
            return (state,local,events,...rest)=>{
                const stage=state.wave+'-'+state.phase;
                if(stage!==phase){
                    if(v&&phase){
                        summary.push({...data(),fps:+(samples.length*1000/Math.max(1,samples.reduce((n,x)=>n+x,0))).toFixed(1),
                            gap95:pct(samples,.95),gap99:pct(samples,.99),gpu95:pct(elapsed,.95),
                            packet95:pct(delays,.95),pending95:pct(acknowledged,.95),
                            stalls:samples.filter(x=>x>=50).length});
                    }
                    phase=stage;
                    samples.length=elapsed.length=delays.length=acknowledged.length=0;
                    stamp=peak=seen=frames=shots=networkFrames=predicted=matched=0;
                }
                v={...state};p={...state.players.find(q=>q.id===id)};
                peak=Math.max(peak,state.alive);
                shots+=events.filter(e=>e.type==='shot'&&e.pid===id&&!e.drone).length;
                return show(state,local,events,...rest);
            };
        };
        window.progress=()=>({latest:v&&data(),finished:summary.splice(0)});
        window.totals=()=>({id,frames:gaps.length,
            fps:+(1000*gaps.length/gaps.reduce((x,y)=>x+y,0)).toFixed(2),
            gap95:pct(gaps,.95),gap99:pct(gaps,.99),packet95:pct(packets,.95),
            over50:gaps.filter(x=>x>=50).length,over100:gaps.filter(x=>x>=100).length});
        return control.call(this);
    };
}
async function run(){
    let server,entry=pathToFileURL(file).href;
    const pages=[],errors=[];
    const browser=await chromium.launch({channel,headless:true});
    try{
        if(lan){
            server=createLanServer(readFileSync(file));server.listen(0,'127.0.0.1');await once(server,'listening');
            entry='http://127.0.0.1:'+server.address().port+'/';
        }
        log({event:'start',file,sha256:createHash('sha256').update(readFileSync(file)).digest('hex'),seats,goal,surge,width,channel});
        const click=(p,op)=>p.locator('#menu [data-op="'+op+'"]').first().click();
        for(let id=0;id<seats;id++){
            const page=await testPage(browser,{offline:!lan,viewport:{width,height:Math.round(width*9/16)}});
            pages.push(page);
            page.setDefaultTimeout(20000);
            page.on('pageerror',e=>{errors.push(e.message);console.error(e.stack);});
            page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,280));});
            await page.addInitScript('('+instrument+')('+id+','+seats+','+createPilot+')');
            await page.goto(entry);
            await click(page,lan?'lan':'solo');
            if(lan){
                if(id){
                    await click(page,'tab:join');
                    await page.locator('[name=address]').fill(new URL(entry).host);
                    await page.locator('[name=code]').fill(await pages[0].locator('.m-line b').innerText());
                }
                await page.locator('[name=name]').fill('队员'+(id+1));
                await page.locator('button[type=submit]').click();
                await page.locator('.m-line b').waitFor();
            }
        }
        const host=pages[0];
        if(surge)await click(host,'surge');
        await click(host,'advance');
        for(const [i,page] of pages.entries()){
            await click(page,'hero:'+i);await click(page,'role:'+[0,1,2,0][i]);
            if(i)await click(page,'ready');
        }
        await click(host,'start');
        await Promise.all(pages.map(p=>p.waitForSelector('#combat:visible')));
        const start=Date.now();
        let next=0,last=-1,unchanged=0;
        const photos=new Set();
        while(Date.now()-start<goal*220000){
            await new Promise(r=>setTimeout(r,2000));
            assert.deepEqual(errors,[]);
            const batch=await Promise.all(pages.map(p=>p.evaluate(()=>progress())));
            const crew=batch.map(b=>b.latest),a=crew[0];
            if(!a)continue;
            for(const p of crew)if(p){
                assert.equal(p.humans,seats);
                assert.equal(p.bots,4-seats);
            }
            const finished=batch.flatMap(b=>b.finished);
            if(finished.length||Date.now()>next){
                next=Date.now()+30000;
                log({crew,finished,stats:server?.stats,wall:Math.round((Date.now()-start)/1000)});
            }
            unchanged=last===a.t?unchanged+1:0;last=a.t;
            assert.ok(unchanged<12,'stalled '+a.phase);
            if(a.wave%5===0&&a.phase.endsWith('wave')&&a.peak>Math.min(650,a.quota*.28)&&!photos.has(a.wave)){
                photos.add(a.wave);
                await host.screenshot({path:join(folder,'wave-'+a.wave+'.jpg'),quality:92});
            }
            if(crew.every(p=>p.cleared>=goal)){
                await host.screenshot({path:join(folder,'cleared.jpg'),quality:91});
                const totals=await Promise.all(pages.map(p=>p.evaluate(()=>totals())));
                log({event:'cleared',crew,totals,stats:server?.stats,wall:Math.round((Date.now()-start)/1000)});
                return;
            }
            assert.notEqual(a.phase.split('-')[1],'over',a.reason);
        }
        throw Error('Campaign timeout');
    }finally{await browser.close();server?.close();}
}
run().catch(e=>{log({event:'error',error:e.stack});process.exitCode=1;});

