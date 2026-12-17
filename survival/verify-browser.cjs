// Exercise the shipped HTML in a fresh, offline profile. Instrument only the
// test page. No query-string cheats or extra test controls in the game.
'use strict';
const assert=require('node:assert/strict');
const {resolve}=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require(process.argv[2]||'playwright-core');
const channel=process.argv[3]||'msedge', stress=process.argv.includes('--stress');
const pageFile=process.env.GAME_FILE||resolve(__dirname,'../dist/断潮.html');
const width=Number(process.env.WIDTH)||1920;
const height=Math.round(width*9/16);
async function run(){
    const browser=await chromium.launch({channel,headless:true});
    try{
        const page=await browser.newPage({viewport:{width,height},offline:true});
        const errors=[];
        page.setDefaultTimeout(12000);
        page.on('pageerror',e=>{errors.push(e.message);console.error(e.stack);});
        page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,300));});
        const shot=async name=>{
            if(process.env.SHOTS)await page.screenshot({path:resolve(process.env.SHOTS,channel+'-'+name+'.jpg'),quality:92});
        };
        const button=(root,op)=>page.locator(root+' [data-op="'+op+'"]').first().click();
        const action=op=>button('#menu',op);
        const key=k=>page.keyboard.press(k);
        const wait=ms=>page.waitForTimeout(ms);
        const until=fn=>page.waitForFunction(fn);
        async function deployment(){
            await until(()=>window.sim?.v.phase==='prep'&&sim.v.players[0].grounded);
            const spawn=await page.evaluate(()=>{
                const {v, enemies}=sim;
                const p=v.players[0];
                return {x:p.x,z:p.z,shop:p.shop,roaming:v.roaming,actors:enemies.length,alive:v.alive};
            });
            assert(Math.abs(spawn.x)>300 && (spawn.z< -350 || spawn.z> -120));
            assert.equal(spawn.shop,false);
            assert.equal(spawn.alive,0);
            assert(spawn.roaming>0 && spawn.roaming===spawn.actors);
            console.log('deployment',channel,spawn);
        }
        const breach=()=>page.evaluate(()=>{
            // Force an unrecoverable breach, even with an engineer in the team.
            for(const p of sim.v.players)p.skill=30;
            sim.v.gate=0;
        });
        await page.addInitScript(()=>{
            window.draws=[];
            const transfer=HTMLCanvasElement.prototype.transferControlToOffscreen;
            HTMLCanvasElement.prototype.transferControlToOffscreen=function(){
                const make=createControls;
                window.createControls=(...args)=>window.testControls=make(...args);
                return transfer.call(this);
            };
            const send=Worker.prototype.postMessage;
            Worker.prototype.postMessage=function(m,...args){
                if(m.canvas)this.addEventListener('message',({data})=>{
                    if(data?.type==='done')window.draws.push({at:performance.now(),...data});
                });
                send.call(this,m,...args);
            };
        });
        await page.goto(pathToFileURL(pageFile).href);
        await page.waitForSelector('#menu:visible');
        await page.evaluate(()=>{
            const make=window.createSession;
            window.createSession=(...args)=>window.sim=make(...args);
        });
        await shot('intro');await action('solo');
        await until(()=>document.fullscreenElement===document.documentElement);
        await key('F8');
        await until(()=>!document.fullscreenElement);
        if(process.argv.includes('--surge'))await action('surge');
        await shot('map');
        await action('advance');await shot('hero');await action('start');
        await deployment();
        assert.equal(await page.evaluate(()=>!!document.fullscreenElement),false);
        await until(()=>Number(document.querySelector('[data-h=fps]').textContent)>0);
        assert(await page.locator('#combat .rate').isVisible());
        assert(await page.locator('#combat canvas.radar').isVisible());
        assert.equal(await page.locator('#combat .pin:visible').count(),0);
        assert.equal(await page.evaluate(()=>sim.v.items.filter(o=>o.type==='core').length),1);
        await key('p');await page.waitForSelector('.telemetry:visible');
        assert(await page.locator('#combat .rate').isVisible());
        await key('p');await page.waitForSelector('.telemetry',{state:'hidden'});
        if(process.argv.includes('--surge'))assert.equal(await page.evaluate(()=>sim.v.quota),1000);
        assert.equal(await page.evaluate(()=>!!document.pointerLockElement),true);
        await key('f');await until(()=>sim.v.players[0].mark);
        await wait(220);await shot('prep');
        await key('m');await page.waitForSelector('#tactical:visible');
        assert.equal(await page.locator('#tactical footer button').first().getAttribute('aria-pressed'),'true');
        await wait(160);await shot('rally');await key('m');
        await page.waitForSelector('#tactical',{state:'hidden'});
        // The full run to the terminal is exercised by verify-campaign.cjs.
        // Place only the shop/defence UI fixture beside the northern station.
        await page.evaluate(()=>{
            Object.assign(sim.v.players[0],{x:-1.8,y:.04,z:-75,vx:0,vy:0,vz:0,yaw:0,pitch:0});
            testControls.setLook(sim.v.players[0]);
        });
        await until(()=>sim.v.players[0].shop);
        await key('b');await page.locator('button[data-buy="3"]').click();
        await until(()=>sim.v.players[0].cash===80);await shot('shop');
        await key('b');await wait(140);await key('m');
        await page.waitForSelector('#tactical:visible');
        assert.equal(await page.evaluate(()=>getComputedStyle(document.getElementById('tactical')).display),'flex');
        await shot('tactical');await key('m');await wait(180);await key('Escape');
        await button('#overlay','settings');
        await page.locator('#overlay input[type=range]').first().focus();
        await key('Escape');
        await page.waitForSelector('#overlay[data-panel=pause]:visible');
        await button('#overlay','close');await wait(200);
        await key('t');await until(()=>sim.v.phase==='wave');
        await wait(520);await shot('wave');
        await page.mouse.down({button:'right'});
        await until(()=>sim.v.players[0].aim);
        await page.mouse.down();await wait(440);await page.mouse.up();
        const used=await page.evaluate(()=>sim.v.players[0].ammo);
        assert.ok(used<31);
        await wait(250);
        assert.deepEqual(await page.evaluate(()=>[sim.v.players[0].aim,sim.v.players[0].ammo]),[true,used]);
        await page.mouse.up({button:'right'});
        await until(()=>!sim.v.players[0].aim);
        await key('r');await until(()=>sim.v.players[0].ammo===32);
        if(stress){
            await wait(8000);await shot('watch');
            await wait(3900);await key('q');
            await page.evaluate(()=>document.dispatchEvent(new MouseEvent('mousemove',{movementY:13,buttons:1})));
            await page.mouse.down();
            await wait(650);await shot('fire');await page.mouse.up();await wait(2800);
            await shot('front');
        }
        console.log('game',channel,await page.evaluate(()=>[sim.v.time,sim.v.alive,sim.v.kills,sim.v.players[0].hp]));
        await page.evaluate(()=>{
            Object.assign(sim.v.players[0],{hp:0,down:0});
        });
        await page.waitForSelector('#watch:visible');
        const watching=await page.locator('#watch').innerText();
        await key('Space');
        await page.waitForFunction(name=>document.getElementById('watch').innerText!==name,watching);
        await shot('spectate');
        await breach();
        await page.waitForSelector('#overlay[data-panel=over]:visible');
        await shot('end');await button('#overlay','again');
        await deployment();
        // Exercise the same physical button through purchase, both upgrades
        // and the disabled state. Restore the starting weapon for stress runs.
        await page.evaluate(()=>{
            Object.assign(sim.v.players[0],{x:-1.8,y:.04,z:-75,vx:0,vy:0,vz:0,cash:470});
        });
        await until(()=>sim.v.players[0].shop);
        await key('b');
        const scatter=page.locator('button[data-buy="8"]');
        for(const [name,cash] of [['Ⅰ',385],['Ⅱ',270],['Ⅲ',75]]){
            await scatter.click();
            await page.waitForFunction(([name,cash])=>sim.v.players[0].cash===cash&&
                document.querySelector('[data-h=gun]').textContent==='碎浪 · 散射 '+name,[name,cash]);
            await shot('scatter'+name);
        }
        assert(await scatter.isDisabled());
        assert((await scatter.innerText()).includes('满级'));
        await page.locator('button[data-buy="6"]').click();
        await until(()=>sim.v.players[0].gun===0&&sim.v.players[0].cash===0);
        await key('b');
        if(stress){
            for(const n of [4000,8000]){
                await page.evaluate(({n,wide})=>{
                    const p=sim.v.players[0];
                    Object.assign(p,wide?{x:0,y:102,z:105}:{x:0,y:10,z:-101});
                    testControls.setLook({yaw:0,pitch:0});
                    sim.v.phase='wave';sim.v.front=0;sim.horde.burst(n);
                    document.dispatchEvent(new MouseEvent('mousemove',{movementY:wide?280:142,buttons:1}));
                    window.turn=setInterval(()=>{
                        if(wide){p.y=102;p.vy=0;}
                        document.dispatchEvent(new MouseEvent('mousemove',
                            {movementX:Math.round(Math.cos(performance.now()*.002)*(wide?2:6)),buttons:1}));
                    },16);
                },{n,wide:process.argv.includes('--wide')});
                await wait(720);await shot('crowd'+n);await key('p');
                await page.evaluate(()=>draws.length=0);
                await page.mouse.down();await wait(3600);await page.mouse.up();
                const metrics=await page.evaluate(()=>{
                    clearInterval(turn);
                    const percentile=(arr,t)=>arr.sort((a,b)=>a-b)[Math.floor((arr.length-1)*t)];
                    const gaps=draws.slice(1).map((d,i)=>d.at-draws[i].at);
                    return {phase:sim.v.phase,active:sim.v.alive,frames:draws.length,
                        width:draws[0].w,height:draws[0].h,
                        fps:(draws.length-1)*1000/(draws.at(-1).at-draws[0].at),
                        interval95:percentile(gaps,.95),interval99:percentile(gaps,.99),
                        draw95:percentile(draws.map(d=>d.ms),.95),
                        visibleMin:Math.min(...draws.map(d=>d.visible)),visibleMax:Math.max(...draws.map(d=>d.visible))};
                });
                console.log(n,JSON.stringify(metrics));
                assert.equal(metrics.phase,'wave');
                assert.ok(metrics.active>n*.8&&metrics.visibleMax>150&&metrics.frames>10);
                await shot('stats'+n);await key('p');
                if(n===4000){
                    await breach();
                    await page.waitForSelector('#overlay[data-panel=over]:visible');
                    await button('#overlay','again');await until(()=>sim.v.phase==='prep');
                }
            }
        }
        await key('Escape');await button('#overlay','quit');
        await page.waitForSelector('#menu:visible');
        assert.deepEqual(errors,[]);console.log(channel,'offline browser OK');
    }finally{await browser.close();}
}
run().catch(err=>{console.error(err);process.exitCode=1;});
