// Exercise the packaged file with no network and no WebGL, with simulated pointer lock.
// Optional arguments: installed playwright-core directory, browser channel,
// path to a packaged build (use the same sequence to benchmark earlier builds).
const testPage=require('../tests/browser-page.cjs');
const {chromium}=require(process.argv[2]||'playwright-core');
const {pathToFileURL}=require('node:url');
const assert=require('node:assert/strict');
const file=pathToFileURL(process.argv[4]||'.work/七号客运站-原生2K.html').href;
const options={headless:true,channel:process.argv[3]||'msedge',
    args:['--disable-gpu','--disable-webgl','--disable-webgpu','--disable-features=Vulkan,WebGPU']};

async function test(browser){
    const page=await testPage(browser,{viewport:{width:1280,height:720},offline:true});
    const errors=[],external=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,300));});
    page.on('request',r=>{
        if(!r.url().startsWith('blob:')&&!r.url().startsWith('data:')&&r.url()!==file)external.push(r.url().slice(0,100));
    });
    await page.addInitScript(()=>{
        window.historyFrames=[];
        window.changes=[];
        const BrowserWorker=Worker;
        window.Worker=class extends BrowserWorker{
            // Test-only viewpoints in the packaged scene. The game and
            // measurement use the same renderer, sample count and controls.
            postMessage(m,transfer){
                if(m.world){
                    window.preview=this;
                    window.firstTreeStop=m.world.stops.length;
                    const stops=[...m.world.stops,
                        ['tree',415,.035,-244,22,38],
                        ['backlight',415.85,.035,-254,111,48],
                        ['under the crown',413.7,.035,-247.2,29,58]];
                    m={...m,world:{...m.world,stops}};
                }
                super.postMessage(m,transfer);
            }
            constructor(...args){
                super(...args);
                this.addEventListener('message',({data:m})=>{
                    if(m.type==='frame'){
                        window.latest=m;
                        window.historyFrames.push({...m,at:performance.now()});
                    }else if(m.type==='change')window.changes.push(m);
                });
            }
        };
    });
    page.setDefaultTimeout(9000);
    const wait=n=>page.waitForTimeout(n),key=k=>page.keyboard.press(k);
    const check=(cond,arg)=>page.waitForFunction(cond,arg);
    const state=()=>page.evaluate(()=>latest);
    const boot=Date.now();
    await page.goto(file);
    await check(()=>window.latest?.aim==='3层立柱');
    console.log('First frame',Date.now()-boot,'ms',browser.version());
    assert(await page.evaluate(()=>document.createElement('canvas').getContext('webgl2')===null));
    const count=()=>page.evaluate(()=>changes.length);
    async function hold(k,time){
        await page.keyboard.down(k);await wait(time);await page.keyboard.up(k);
    }
    async function profile(name,action){
        await page.evaluate(()=>{historyFrames.length=0;});
        await action();
        const stats=await page.evaluate(()=>{
            const a=historyFrames.filter(f=>!f.still);
            const render=a.map(f=>f.ms).sort((x,y)=>x-y);
            const gap=a.slice(1).map((f,i)=>f.at-a[i].at).sort((x,y)=>x-y);
            return {frames:a.length,fps:Math.round(10000*(a.length-1)/(a.at(-1).at-a[0].at))/10,
                p95ms:+gap[Math.floor(gap.length*.95)].toFixed(1),
                render95ms:+render[Math.floor(render.length*.95)].toFixed(1),resolutions:[...new Set(a.map(o=>o.w+'x'+o.h))]};
        });
        console.log(name,stats);
        assert(stats.frames>10);
        return stats;
    }
    await key('j');
    await check(()=>latest.aim==='药房橱窗'&&latest.still);
    await page.mouse.click(640,360);
    await check(()=>!!document.pointerLockElement);
    assert.equal(await count(),0);
    await page.mouse.click(640,360);
    await check(()=>changes.length===1);
    await check(()=>!latest.still&&!latest.aim);
    await page.evaluate(()=>document.exitPointerLock());
    await check(()=>!document.pointerLockElement);
    await hold('w',1760);
    const inside=await state();
    assert(inside.p.x>11.65,'pharmacy blocked after opening');
    await key('x');
    await check(()=>latest.aim==='药房橱窗'&&changes.at(-1).reset);
    await hold('w',1700);
    assert((await state()).p.x<11,'intact glass did not stop the player');
    await key('x');await wait(170);
    const names=['药房橱窗','展厅隔墙','候车亭','百货橱窗','装卸厅南墙','里弄隔墙','药品箱'];
    const start=await count();
    for(const [index,name] of names.entries()){
        if(index)await key('j');
        await check(n=>latest.aim===n,name);
        const hit=async()=>{
            await key('e');
            await check(n=>changes.length===n,start+index+1);
            await wait(index===2?2500:230);
        };
        if(index===2)await profile('Shelter collapse',hit);else await hit();
        const delta=await page.evaluate(()=>changes.at(-1));
        assert.equal(delta.hit.name,name);
        assert.equal(delta.hidden.length,index+1+(index>=2?3:0));
    }
    console.log('Tours and destruction',names.length);
    await key('j');await check(()=>latest.aim==='3层立柱');
    await key('j');await check(()=>latest.p.x===7);
    assert.notEqual((await state()).aim,names[0]);
    await key('m');await page.locator('#atlas').waitFor();
    await page.locator('.atlas-layers button').last().click();
    await check(()=>document.querySelector('#atlas').classList.contains('atlas-below'));
    await key('b');await check(()=>document.getElementById('atlas').hidden);
    await key('x');await check(()=>changes.at(-1).reset&&latest.aim==='药房橱窗');
    await key('m');await page.locator('.atlas-links button').nth(2).click();
    await check(()=>latest.aim==='候车亭');
    await key('9');await check(()=>latest.p.y>9&&!latest.aim);
    const before=await count();
    await key('e');await wait(160);assert.equal(await count(),before);
    await profile('High platform full turn',()=>hold('ArrowRight',3550));
    await key('f');await check(()=>latest.fly);
    await hold('e',320);assert((await state()).p.y>13);
    await key('f');await check(()=>!latest.fly);
    assert.equal(await count(),before);
    await key('r');await check(()=>latest.p.x===0&&latest.p.z===8);
    await key('Space');await check(()=>latest.p.y>.5);
    for(let i=0;i<7;i++){await key('t');await wait(100);}
    await check(()=>latest.p.y< -5);
    await key('/');await check(()=>document.querySelector('dialog').open);
    await key('Escape');await check(()=>!document.querySelector('dialog').open);
    await key('5');await check(()=>latest.p.z===-253);
    await profile('Plaza full turn',()=>hold('ArrowLeft',3550));
    await key('p');await check(()=>!document.getElementById('stats').hidden);
    await check(()=>latest.still);
    await page.setViewportSize({width:1920,height:1080});
    await key('g');
    await check(()=>latest.w===1920&&latest.h===1080&&latest.aim==='3层立柱'&&latest.still);
    await key('c');await check(()=>!latest.native);
    await key('c');await check(()=>latest.native&&latest.still);
    for(const [label,control,time] of [['walk','w',2250],['turn','ArrowRight',3400]]){
        const street=await profile('1080p avenue '+label,()=>hold(control,time));
        assert.deepEqual(street.resolutions,['1920x1080']);
        if(label==='walk')assert((await state()).p.z< -243);
        await key('x');await check(()=>latest.p.x===420&&latest.aim==='3层立柱'&&latest.still);
    }
    const local=await profile('1080p upper corner',async()=>{
        await key('e');await wait(2200);
    });
    assert.deepEqual(local.resolutions,['1920x1080']);
    await key('x');await check(()=>latest.aim==='3层立柱'&&changes.at(-1).reset);
    await key('g');await check(()=>latest.p.x===422.5&&latest.aim==='1层立柱');
    await key('e');await wait(1650);
    const left=await page.evaluate(()=>changes.at(-1).hidden.length);
    await key('g');await check(()=>latest.p.x===449.5&&latest.aim==='1层立柱');
    const full=await profile('1080p full collapse',async()=>{
        await key('e');await wait(3250);
    });
    assert.deepEqual(full.resolutions,['1920x1080']);
    assert(await page.evaluate(n=>changes.at(-1).hidden.length>n*2,left));
    await key('x');await check(()=>latest.aim==='1层立柱'&&changes.at(-1).reset);
    await key('g');await check(()=>latest.aim==='2层玻璃');
    await key('e');await check(()=>changes.at(-1).hit?.glass);
    await key('x');await check(()=>latest.aim==='2层玻璃'&&changes.at(-1).reset);
    await key('j');await check(()=>latest.aim==='药房橱窗'&&latest.still);
    const moving=await profile('1080p turn',()=>hold('ArrowRight',3000));
    assert.deepEqual(moving.resolutions,['1920x1080']);
    await page.setViewportSize({width:2560,height:1440});
    await check(()=>latest.w===2560&&latest.h===1440&&latest.still);
    await key('g');await check(()=>latest.aim==='3层立柱'&&latest.still);
    for(const [label,k,time] of [['walk','w',2250],['turn','ArrowRight',3400]]){
        const avenue=await profile('1440p avenue '+label,()=>hold(k,time));
        assert.deepEqual(avenue.resolutions,['2560x1440']);
        await key('x');await check(()=>latest.p.x===420&&latest.aim==='3层立柱'&&latest.still);
    }
    const high=await profile('1440p upper corner',async()=>{
        await key('e');await wait(2400);
    });
    assert.deepEqual(high.resolutions,['2560x1440']);
    await key('x');await check(()=>latest.aim==='3层立柱'&&changes.at(-1).reset);
    await key('g');await check(()=>latest.p.x===422.5&&latest.aim==='1层立柱');
    await key('e');await wait(1650);
    await key('g');await check(()=>latest.p.x===449.5&&latest.aim==='1层立柱');
    const highFall=await profile('1440p full collapse',async()=>{
        await key('e');await wait(3250);
    });
    assert.deepEqual(highFall.resolutions,['2560x1440']);
    assert(await page.evaluate(n=>changes.at(-1).hidden.length>n*2,left));
    await key('x');await check(()=>latest.aim==='1层立柱'&&changes.at(-1).reset);
    await key('j');await check(()=>latest.aim==='药房橱窗'&&latest.still);
    const highTurn=await profile('1440p turn',()=>hold('ArrowRight',2600));
    assert.deepEqual(highTurn.resolutions,['2560x1440']);
    for(const [index,x] of [415,415.85,413.7].entries()){
        await page.evaluate(i=>preview.postMessage({type:'go',to:'stop',index:firstTreeStop+i}),index);
        await check(pos=>latest.p.x===pos&&latest.native&&latest.still,x);
        const label=['side','backlight','close'][index];
        const leaves=await profile('1440p canopy '+label,async()=>{
            for(let j=0;j<8;j++){
                await hold('ArrowLeft',385);
                await hold('ArrowRight',385);
            }
        });
        assert.deepEqual(leaves.resolutions,['2560x1440']);
    }
    await key('c');await check(()=>!latest.native&&latest.still);
    await profile('1440p viewport, automatic canopy',async()=>{
        for(let j=0;j<4;j++){
            await hold('ArrowLeft',385);
            await hold('ArrowRight',385);
        }
    });
    await check(()=>latest.still&&latest.w===2560&&latest.h===1440);
    await key('c');await check(()=>latest.native&&latest.still);
    await page.setViewportSize({width:390,height:844});await check(()=>latest.w<latest.h);
    assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
    console.log('Offline verified, protected aim, reset, map, flight, jump, subway and resize passed.');
}
(async()=>{
    const browser=await chromium.launch(options);
    try{await test(browser);}finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
