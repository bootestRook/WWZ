// Page-local input with simulated pointer lock and ordered latency on both WebSocket directions.
// All instrumentation lives in the test page. No game-time or world changes.
'use strict';
const assert=require('node:assert/strict');
const {once}=require('node:events');
const {readFileSync}=require('node:fs');
const {resolve}=require('node:path');
const testPage=require('../tests/browser-page.cjs');
const {chromium}=require(process.argv[2]||'playwright-core');
const {createLanServer}=require('./lan/server.cjs');

function observe(){
    const down=[],kicks=[],shots=[],pings=[],inputs=[];
    const listen=HTMLCanvasElement.prototype.transferControlToOffscreen;
    const Native=WebSocket;
    const lag=[17,67,33,100,50,17,17];
    function transport(){
        let busy=false,index=0;
        const queue=[];
        function flush(){
            while(queue.length&&queue[0].t<=performance.now())queue.shift().go();
            busy=!!queue.length;
            if(busy)setTimeout(flush,Math.max(1,queue[0].t-performance.now()));
        }
        return go=>{
            queue.push({t:performance.now()+lag[index++%lag.length],go});
            if(!busy)flush();
        };
    }
    window.WebSocket=class extends Native{
        up=transport();
        back=transport();
        send(text){this.up(()=>{if(this.readyState===1)super.send(text);});}
        set onmessage(f){this.addEventListener('message',e=>this.back(()=>f(e)));}
    };
    addEventListener('mousedown',e=>{
        if(!e.button&&document.pointerLockElement)down.push(performance.now());
    },true);
    HTMLCanvasElement.prototype.transferControlToOffscreen=function(){
        const controls=createControls,hud=createHUD;
        window.createControls=(...args)=>{
            const c=controls(...args),recoil=c.recoil,sample=c.sample;
            c.recoil=e=>{if(!e.drone)kicks.push({t:performance.now(),seq:e.seq,gun:e.gun});recoil(e);};
            c.sample=()=>{
                const m=sample();
                if(m.actions.includes('fire'))inputs.push(performance.now());
                return m;
            };
            return c;
        };
        window.createHUD=(...args)=>{
            const draw=hud(...args);
            return (v,p,events,...rest)=>{
                const stats=rest.at(-1);
                if(stats.ping!==pings.at(-1)&&stats.ping)pings.push(stats.ping);
                for(const e of events)if(e.type==='shot'&&!e.drone&&e.pid===p.id)
                    shots.push({t:performance.now(),seq:e.seq,gun:e.gun});
                window.state={ammo:p.ammo,gun:p.gun,aim:p.aim,hp:p.hp,reload:p.reload,phase:v.phase};
                draw(v,p,events,...rest);
            };
        };
        return listen.call(this);
    };
    window.measure=()=>({down,kicks,shots,inputs,pings});
}

async function run(){
    const path=resolve(process.env.GAME_FILE||'dist/断潮.html');
    const server=createLanServer(readFileSync(path));
    server.listen(0,'127.0.0.1');await once(server,'listening');
    const browser=await chromium.launch({channel:process.argv[3]||'chrome',headless:true});
    try{
        const page=await testPage(browser,{viewport:{width:1280,height:720}}),errors=[];
        const action=op=>page.locator('#menu [data-op="'+op+'"]').first().click();
        const until=f=>page.waitForFunction(f);
        const wait=ms=>page.waitForTimeout(ms);
        page.setDefaultTimeout(12000);
        page.on('pageerror',e=>errors.push(e.message));
        page.on('console',e=>{if(e.type()==='error')errors.push(e.text().slice(0,240));});
        await page.addInitScript(observe);
        await page.goto('http://127.0.0.1:'+server.address().port+'/');
        await action('lan');
        await page.locator('input[name=name]').fill('时延检查');
        await page.locator('button[type=submit]').click();
        await page.locator('.m-line b').waitFor();
        await action('advance');await action('role:0');await action('start');
        await until(()=>window.state?.ammo===GUNS[0].mag);
        if(!await page.evaluate(()=>!!document.pointerLockElement))await page.mouse.click(625,350);
        await until(()=>!!document.pointerLockElement);
        await wait(900);
        await page.mouse.down({button:'right'});
        await until(()=>state.aim);
        for(let i=0;i<14;i++){
            await page.mouse.down();await wait(15);await page.mouse.up();await wait(310);
        }
        await wait(400);
        const taps=await page.evaluate(()=>measure());
        assert.equal(taps.down.length,14);
        assert.equal(taps.inputs.length,14);
        assert.equal(taps.shots.length,14);
        assert.equal(taps.kicks.length,14);
        const differences=list=>list.map((k,i)=>+(k.t-taps.down[i]).toFixed(2));
        const visual=differences(taps.kicks),ack=differences(taps.shots);
        const p95=xs=>[...xs].sort((a,b)=>a-b)[Math.ceil(xs.length*.95)-1];
        const sampling=taps.inputs.map((t,i)=>+(t-taps.down[i]).toFixed(2));
        console.log(JSON.stringify({taps:14,sampling,visual,ack,feedbackP95:p95(visual),authorityP95:p95(ack)}));
        assert.ok(visual.every((x,i)=>x>=0&&x<ack[i]));
        await page.keyboard.press('r');
        await until(()=>state.reload>0);
        await until(()=>state.ammo===GUNS[0].mag);
        await page.mouse.down();await wait(2900);await page.mouse.up();
        await page.mouse.up({button:'right'});await wait(560);
        const {shots,kicks,pings}=await page.evaluate(()=>measure());
        console.log(JSON.stringify({burst:shots.length-14,feedback:kicks.length-14,pings,server:server.stats,errors}));
        assert.ok(shots.length>35);
        assert.ok(Math.abs(kicks.length-shots.length)<=1);
        await page.keyboard.press('2');await until(()=>state.gun===5);
        await wait(300);
        await page.mouse.down();await wait(1200);await page.mouse.up();await wait(500);
        const last=await page.evaluate(()=>measure());
        assert.equal(last.shots.filter(a=>a.gun===5).length,1);
        assert.equal(last.kicks.filter(a=>a.gun===5).length,1);
        assert.deepEqual(errors,[]);
        console.log('feedback OK');
    }finally{await browser.close();server.close();}
}
run().catch(e=>{console.error(e.stack);process.exitCode=1;});
