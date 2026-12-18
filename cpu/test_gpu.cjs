// Run the shipped single HTML file without a server, network or browser flags.
// Frame intervals measure arrival on the main thread, not monitor presentation.
const testPage=require('../tests/browser-page.cjs');
const {chromium}=require(process.argv[2]||'playwright-core');
const {pathToFileURL}=require('node:url');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const channel=process.argv[3]||'msedge';
const cpu=process.argv[4]==='--cpu';
const file=pathToFileURL(cpu?'.work/七号客运站-原生2K.html':process.argv[4]||'dist/七号客运站.html').href;
const output='.work/'+(cpu?'cpu14-':'evac-')+channel;
const viewport={width:2560,height:1440};
const round=n=>+n.toFixed(2);

async function test(browser){
    const stats=await browser.newBrowserCDPSession();
    async function cpuTime(){
        const {processInfo}=await stats.send('SystemInfo.getProcessInfo');
        return processInfo.filter(p=>p.type==='renderer').reduce((sum,p)=>sum+p.cpuTime,0);
    }
    const page=await testPage(browser,{viewport,offline:true});
    page.setDefaultTimeout(12000);
    const errors=[],external=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.on('console',m=>{
        if(m.type()==='error'||(m.type()==='warning'&&/validation error|invalid |device lost|uncaptured/i.test(m.text()))){
            errors.push(m.text().slice(0,600));
        }
    });
    page.on('request',r=>{
        if(r.url()!==file&&!/^(blob|data):/.test(r.url()))external.push(r.url().slice(0,150));
    });
    page.on('websocket',s=>external.push(s.url()));
    await page.addInitScript(()=>{
        window.samples=[];
        window.changes=[];
        window.Worker=class extends Worker{
            postMessage(m,transfer){
                // Same close-up viewpoint as the CPU test. Only the list of stops changes.
                if(m.world){
                    window.engine=this;
                    const stops=m.world.stops;
                    window.tree=stops.length;
                    m={...m,world:{...m.world,stops:[...stops,['canopy',413.7,.035,-247.2,29,58]]}};
                }
                super.postMessage(m,transfer);
                if(m.world&&!m.wasm.length){
                    // Resize and clear can arrive before the async device request completes.
                    super.postMessage({type:'clear'});
                    super.postMessage({type:'resize',aspect:m.aspect,pixelHeight:m.pixelHeight});
                }
            }
            constructor(...args){
                super(...args);
                this.addEventListener('message',({data:m})=>{
                    if(m.type==='adapter')window.adapter=m;
                    if(m.type==='change')changes.push({hit:m.hit,reset:m.reset,hidden:m.hidden.length,frame:samples.length});
                    if(m.type==='frame'){
                        window.latest=m;
                        samples.push({at:performance.now(),...m});
                    }
                });
            }
        };
    });
    const wait=ms=>page.waitForTimeout(ms),key=k=>page.keyboard.press(k);
    const check=(condition,arg)=>page.waitForFunction(condition,arg);
    const hold=async(k,ms)=>{await page.keyboard.down(k);await wait(ms);await page.keyboard.up(k);};
    const frame=()=>page.evaluate(()=>latest);
    const change=()=>page.evaluate(()=>changes.at(-1));
    const results={browser:browser.version(),channel,scenes:{}};
    async function profile(name,action){
        const cpuBefore=await cpuTime(),begin=performance.now();
        await page.evaluate(()=>samples.length=0);
        await action();
        const coreSeconds=await cpuTime()-cpuBefore;
        const rendererCores=round(1000*coreSeconds/(performance.now()-begin));
        const frames=await page.evaluate(includeIdle=>samples.filter(f=>includeIdle||!f.still),
            name==='gate'||name==='crowd');
        assert(frames.length>10,name+' did not advance');
        assert(frames.every(f=>!!f.gpu===!cpu&&f.native&&f.w===2560&&f.h===1440&&f.tris>0&&Number.isFinite(f.ms)),
            name+' lost native rendering');
        if(name==='turn'||name==='collapse-turn'||name==='canopy'){
            const headings=frames.map(f=>f.p.yaw);
            assert(Math.max(...headings)-Math.min(...headings)>.2,name+' camera did not turn');
        }
        const gaps=frames.slice(1).map((f,i)=>f.at-frames[i].at);
        const sorted=gaps.toSorted((a,b)=>a-b);
        const elapsed=frames.at(-1).at-frames[0].at;
        const summary={frames:frames.length,elapsed:round(elapsed),fps:round(1000*gaps.length/elapsed),
            p95ms:round(sorted[Math.ceil(gaps.length*.95)-1]),maxGapMs:round(sorted.at(-1)),
            rendererCores,maxTriangles:Math.max(...frames.map(f=>f.tris))};
        results.scenes[name]={...summary,samples:frames};
        console.log(name,summary);
    }
    async function shot(name){
        const png=await page.screenshot({path:output+'/'+name+'.png'});
        // Sample only the middle of the actual screenshot, away from the HUD.
        // A running simulation with a blank canvas must fail the smoke test.
        return page.evaluate(async ({data,name})=>{
            const bytes=Uint8Array.from(atob(data),c=>c.charCodeAt(0));
            const image=await createImageBitmap(new Blob([bytes],{type:'image/png'}));
            const ctx=new OffscreenCanvas(160,90).getContext('2d');
            ctx.drawImage(image,0,0,160,90);
            image.close();
            // Compare the annex facade, excluding the animated fire on its left.
            const facade=['street','upper-floor','restored'].includes(name);
            return Array.from(ctx.getImageData(facade?80:32,18,facade?43:96,54).data);
        },{data:png.toString('base64'),name});
    }
    const diff=(a,b)=>a.reduce((sum,c,i)=>sum+Math.abs(c-b[i]),0)/a.length;
    async function reset(aim){
        const before=await page.evaluate(()=>changes.length);
        await key('x');
        // The reset message arrives before its first rendered frame. The old
        // view can have the same aim and still flag. Wait for five new samples.
        await check(({aim,before})=>{
            const change=changes.at(-1);
            return changes.length>before&&change?.reset&&latest.aim===aim&&
                samples.length>=change.frame+5&&samples.slice(-5).every(f=>f.still);
        },{aim,before});
        assert.equal((await change()).hidden,0);
    }
    async function collapse(turn){
        // Stand on the southwest side, remove a pillar, then trigger the
        // full fall from the southeast side. Avoid screenshots while timing.
        await key('g');await check(()=>latest.p.x===422.5&&latest.aim==='1层立柱');
        await key('e');await wait(1650);
        const first=await change();
        assert.equal(first.hit.name,'1层立柱');
        await key('g');await check(()=>latest.p.x===449.5&&latest.aim==='1层立柱');
        await profile(turn?'collapse-turn':'collapse',async()=>{
            await key('e');
            if(turn){
                for(let i=0;i<7;i++){await hold('ArrowLeft',230);await hold('ArrowRight',230);}
            }else await wait(3250);
        });
        assert((await change()).hidden>first.hidden*2,'second pillar failed to release the building');
        if(!turn)await shot('rubble');
        await reset('1层立柱');
    }

    try{
        const start=Date.now();
        await page.goto(file);
        await check(legacy=>legacy?window.latest?.aim==='3层立柱':window.latest?.p.z===-253,cpu);
        results.startupMs=Date.now()-start;
        results.adapter=await page.evaluate(()=>window.adapter);
        console.log(channel,results.browser,results.adapter,'First frame',results.startupMs,'ms');
        if(!cpu){
            assert(results.adapter?.name&&!results.adapter.fallback&&!/swiftshader|llvmpipe|software/i.test(results.adapter.name));
            assert(await page.evaluate(()=>isSecureContext&&location.protocol==='file:'&&!!navigator.gpu&&latest.gpu));
            await check(()=>latest.still);
            await shot('bridge');
            await key('9');await check(()=>latest.p.y>9&&latest.still);
            const high=await shot('gate');
            await profile('gate',()=>wait(2550));
            assert(diff(high,await shot('rush'))>1,'north gate stood still');
            await key('n');await check(()=>latest.p.z===-126&&latest.still);
            const near=await shot('checkpoint');
            await profile('crowd',()=>wait(2550));
            assert(diff(near,await shot('checkpoint-moving'))>2,'street rush stood still');
            await key('g');await check(()=>latest.aim==='3层立柱');
        }
        await check(()=>latest.still);
        await wait(250);
        const original=await shot('street');
        assert(new Set(original).size>32,'blank street image');
        await profile('walk',()=>hold('w',2250));
        assert((await frame()).p.z< -243);
        await reset('3层立柱');
        await profile('turn',()=>hold('ArrowRight',3400));
        await reset('3层立柱');
        await profile('local',async()=>{await key('e');await wait(2400);});
        assert.equal((await change()).hit.name,'3层立柱');
        const broken=await shot('upper-floor');
        await reset('3层立柱');
        await wait(950);
        const restored=await shot('restored');
        results.localChange=round(diff(original,broken));
        results.resetChange=round(diff(original,restored));
        assert(results.localChange>results.resetChange+.1,'visible geometry did not change and recover');
        assert(results.resetChange<.2,'restored image differs from the original');
        await collapse(false);
        await key('g');await check(()=>latest.aim==='2层玻璃');
        await key('e');await check(()=>changes.at(-1)?.hit?.glass);
        await reset('2层玻璃');
        if(!cpu){
            await key('g');await check(()=>latest.aim==='1层立柱'&&latest.p.x===425.76&&latest.still);
            await wait(220);
            const post=await shot('post');
            await key('v');await check(()=>changes.at(-1)?.hit?.name==='1层立柱'&&!latest.still);
            await check(()=>latest.still&&latest.aim==='1层立柱');
            await wait(220);
            assert.equal((await change()).hidden,1);
            const cut=await shot('carved');
            assert(diff(post,cut)>.6,'the close-up cut is missing');
            await key('v');await check(()=>!latest.still);
            await check(()=>latest.still);
            await wait(220);
            assert(diff(cut,await shot('deeper'))>.08,'the second strike did not penetrate deeper');
            await reset('1层立柱');
            await wait(220);
            results.postReset=round(diff(post,await shot('post-reset')));
            assert(results.postReset<.2,'cut surfaces survived reset');
            await key('g');await check(()=>latest.aim==='1层橱窗'&&latest.p.x===428.29&&latest.still);
            await key('v');await check(()=>changes.at(-1)?.hit?.glass&&!latest.still);
            await check(()=>latest.still);
            await wait(220);
            await shot('glass');
            await reset('1层橱窗');
        }
        await key('g');await check(()=>latest.aim==='3层立柱'&&latest.still);
        await collapse(true);

        await key('j');await check(()=>latest.aim==='药房橱窗'&&latest.still);
        await page.mouse.click(1280,720);await check(()=>!!document.pointerLockElement);
        await page.mouse.click(1280,720);await check(()=>changes.at(-1)?.hit?.name==='药房橱窗');
        await page.evaluate(()=>document.exitPointerLock());
        await check(()=>!document.pointerLockElement);
        await hold('w',1760);assert((await frame()).p.x>11.65,'open pharmacy still blocked');
        await reset('药房橱窗');
        await hold('w',1700);assert((await frame()).p.x<11,'restored pharmacy lost collision');
        for(const name of ['展厅隔墙','候车亭','百货橱窗','装卸厅南墙','里弄隔墙','药品箱']){
            await key('j');await check(n=>latest.aim===n,name);
            // Keep successive tour hits outside the game's 130 ms input debounce.
            await wait(190);
            await key('e');await check(n=>changes.at(-1)?.hit?.name===n,name);
        }
        await key('x');await check(()=>latest.aim==='药品箱'&&changes.at(-1).hidden===0);
        await key('m');await page.locator('#atlas').waitFor();
        await page.locator('.atlas-layers button').last().click();
        await check(()=>document.querySelector('#atlas').classList.contains('atlas-below'));
        await key('b');await check(()=>document.querySelector('#atlas').hidden);
        await key('m');await page.locator('.atlas-stop[data-code="9"]').click();
        await check(()=>latest.p.y>9);
        await key('m');await key('n');await check(()=>latest.p.z===-126&&!document.querySelector('#atlas').offsetWidth);
        await key('m');await page.locator('.atlas-links button').nth(2).click();
        await check(()=>latest.aim==='候车亭');
        await key('9');await check(()=>latest.p.y>9&&!latest.aim);
        await key('f');await check(()=>latest.fly);
        await hold('e',320);assert((await frame()).p.y>13);
        await key('f');await check(()=>!latest.fly);
        await key('r');await check(()=>latest.p.x===0&&latest.p.z===8);
        await key('Space');await check(()=>latest.p.y>.5);
        for(let i=0;i<7;i++){await key('t');await wait(90);}
        await check(()=>latest.p.y< -5);
        await key('/');await check(()=>document.querySelector('dialog').open);
        await key('Escape');
        await check(()=>!document.querySelector('dialog').open&&!document.getElementById('hud').hidden);
        await key('p');await check(()=>!document.getElementById('stats').hidden);
        await key('p');
        await page.evaluate(()=>engine.postMessage({type:'go',to:'stop',index:tree}));
        await check(()=>latest.p.x===413.7&&latest.still);
        await shot('canopy');
        await profile('canopy',async()=>{
            for(let i=0;i<8;i++){await hold('ArrowLeft',385);await hold('ArrowRight',385);}
        });
        await key('c');await check(()=>!latest.native);
        await hold('ArrowRight',750);
        await key('c');await check(()=>latest.native&&latest.still&&latest.w===2560&&latest.h===1440);
        await page.setViewportSize({width:1920,height:1080});
        await check(()=>latest.w===1920&&latest.h===1080&&latest.still);
        await page.setViewportSize({width:390,height:844});
        await check(()=>latest.w<latest.h&&latest.still);
        await page.setViewportSize(viewport);
        await key('g');await check(()=>latest.w===2560&&latest.h===1440&&latest.aim==='3层立柱'&&latest.still);
        assert.deepEqual(errors,[]);
        assert.deepEqual(external,[]);
        console.log('Offline, destruction, reset, collision, map, flight and resize passed.',output);
    }finally{
        if(errors.length||external.length)console.error({errors,external});
        fs.writeFileSync(output+'/frames.json',JSON.stringify({...results,errors,external},null,2),'utf8');
    }
}
(async()=>{
    fs.mkdirSync(output,{recursive:true});
    const browser=await chromium.launch({channel,headless:true});
    try{await test(browser);}finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
