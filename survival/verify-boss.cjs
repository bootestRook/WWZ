// Run against the offline page. Only this test tab advances the wave clock
// and lines up a mixed group in front of the camera for visual inspection.
'use strict';
const assert=require('node:assert/strict');
const {resolve}=require('node:path');
const {pathToFileURL}=require('node:url');
const testPage=require('../tests/browser-page.cjs');
const {chromium}=require(process.argv[2]||'playwright-core');
const channel=process.argv[3]||'msedge';
const file=process.env.GAME_FILE||resolve(__dirname,'../dist/断潮.html');

async function check(page) {
    const errors=[];
    page.on('pageerror',e=>{errors.push(e.stack);console.error(e.stack);});
    page.on('console',m=>{if(m.type()==='error'){errors.push(m.text());console.error(m.text());}});
    const field=name=>page.locator('#combat [data-h='+name+']');
    async function shot(name){
        if(process.env.SHOTS)await page.screenshot({path:resolve(process.env.SHOTS,name+'.jpg'),quality:94});
    }
    await page.addInitScript(()=>{
        const transfer=HTMLCanvasElement.prototype.transferControlToOffscreen;
        HTMLCanvasElement.prototype.transferControlToOffscreen=function(){
            const make=createControls;
            window.createControls=(...args)=>window.padTest=make(...args);
            return transfer.call(this);
        };
        const post=Worker.prototype.postMessage;
        window.drawn=0;
        Worker.prototype.postMessage=function(m,...args){
            if(m.canvas)this.addEventListener('message',({data})=>{
                if(data.type==='done')drawn++;
                if(data.type==='error')console.error(data.text);
            });
            post.call(this,m,...args);
        };
    });
    await page.goto(pathToFileURL(file).href);
    await page.waitForSelector('#menu:visible');
    await page.evaluate(()=>{
        const make=createSession;
        window.createSession=(...args)=>window.sim=make(...args);
    });
    for(const op of ['solo','advance','start'])await page.locator('#menu [data-op="'+op+'"]').first().click();
    await page.waitForFunction(()=>window.sim?.v.players[0].grounded&&drawn>3);
    assert(await field('boss').isHidden() && await field('coreAlert').isHidden());
    await page.evaluate(()=>{
        sim.horde.repopulate([]);
        sim.step=()=>{};
        const p=sim.v.players[0];
        Object.assign(p,{x:0,y:0,z:-78,pitch:-.04,yaw:0,vx:0,vy:0,vz:0});
        padTest.setLook(p);
        window.nextBoss=wave=>{
            const {v,enemies,horde}=sim;
            Object.assign(v,{phase:'wave',wave,front:0,xl:true,time:v.time+10,quota:120,events:[],task:null});
            horde.begin();
            horde.tick(1/60);
            const boss=enemies.find(e=>e.id===v.boss.id);
            const elite=enemies.find(e=>isElite(e.kind));
            const rest=enemies.filter(e=>!isSpecial(e.kind));
            for(const [i,e] of [boss,elite,...rest].entries()){
                const x=[-.3,-2.42,1.8,2.85,-3.95][i]??((i-9)*1.17);
                const d=[6.9,6.9,6.9,7.6,8.2][i]??(10.7+i%3*.92);
                Object.assign(e,{x,y:0,z:p.z-d,yaw:Math.atan2(x,-d)});
            }
            window.leader=boss;
            window.drawn=0;
            return {name:SPECIAL[boss.kind],maxHp:boss.maxHp,kind:boss.kind};
        };
    });
    await page.waitForFunction(()=>Number(document.querySelector('[data-h=fps]').textContent)>0);
    for(const wave of [5,10,15,20,25]){
        const boss=await page.evaluate(w=>nextBoss(w),wave);
        await page.waitForFunction(()=>drawn>=10);
        assert.equal(await field('bossTag').textContent(),'BOSS 来袭');
        assert.equal(await field('bossName').textContent(),boss.name);
        assert.equal(await field('bossReadout').textContent(),'北门广场');
        assert.equal(boss.kind,19+wave/5);
        await shot('wave-'+wave);
        console.log(channel,wave,boss);
    }
    // A second actor hits the actual core during the boss fight.
    const health=await page.evaluate(()=>{
        const {v,enemies,horde}=sim;
        v.time+=4.1;
        const attacker=enemies.at(-1);
        Object.assign(attacker,{siege:true,x:0,z:3,y:0,wind:.001,wing:0});
        horde.damage(leader,leader.hp*.35,null);
        const lineup=enemies.map(({x,y,z,yaw})=>({x,y,z,yaw}));
        horde.tick(1/60);
        enemies.forEach((e,i)=>Object.assign(e,lineup[i]));
        leader.hit=0;
        sim.emit({type:'note',text:'侧翼来袭 · 西侧货仓'});
        if(v.gate>=100 || !v.events.some(e=>e.type==='coreHit'))throw Error('missing core hit');
        return Math.ceil(leader.hp)+' / '+leader.maxHp;
    });
    await field('coreAlert').waitFor();
    assert.equal(await field('gate').textContent(),'99%');
    assert.equal(await field('bossReadout').textContent(),health);
    assert.equal(await field('bossHp').evaluate(el=>el.style.transform),'scaleX(0.65)');
    for(const [width,height] of [[1600,900],[1280,720],[800,600],[740,360],[390,844]]){
        await page.setViewportSize({width,height});
        await page.waitForTimeout(240);
        const boxes=[];
        for(const name of ['boss','coreAlert']){
            const b=await field(name).boundingBox();
            assert(b && b.x>=0 && b.y>=0 && b.x+b.width<=width && b.y+b.height<=height);
            boxes.push(b);
        }
        const [a,b]=boxes;
        assert(a.y>=b.y+b.height || b.y>=a.y+a.height);
        assert(await page.locator('.boss-title').evaluate(el=>el.scrollWidth<=el.clientWidth));
        await shot('alert-'+width);
    }
    await page.setViewportSize({width:1600,height:900});
    await page.keyboard.press('m');
    await page.waitForSelector('#tactical:visible');
    await shot('map');
    await page.keyboard.press('m');
    await page.evaluate(()=>{sim.horde.damage(leader,leader.hp,null);});
    await field('boss').waitFor({state:'hidden'});
    assert(await field('coreAlert').isVisible());
    await page.evaluate(()=>{sim.v.time+=5.1;});
    await field('coreAlert').waitFor({state:'hidden'});
    assert.deepEqual(errors,[]);
    console.log('Boss, damage, core warning, map and clearance OK');
}
(async()=>{
    const browser=await chromium.launch({channel,headless:true});
    try{await check(await testPage(browser,{viewport:{width:1600,height:900},offline:true}));}
    finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
