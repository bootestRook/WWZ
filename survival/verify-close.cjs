// Profile the offline renderer with poses deliberately placed close to
// the camera. This isolates the crowd pass from simulation and network load.
'use strict';
const assert=require('node:assert/strict');
const {resolve}=require('node:path');
const {pathToFileURL}=require('node:url');
const testPage=require('../tests/browser-page.cjs');
const {chromium}=require(process.argv[2]||'playwright-core');
const channel=process.argv[3]||'msedge';
const file=process.env.GAME_FILE||resolve(__dirname,'../dist/断潮.html');
const width=Number(process.env.WIDTH)||2560,height=Math.round(width*9/16);

async function profile(page){
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,300));});
    await page.addInitScript(()=>{
        window.framesSeen=[];
        window.Worker=class extends Worker{
            constructor(...args){
                super(...args);
                this.addEventListener('message',({data})=>{
                    if(data.type==='error')console.error(data.text);
                    if(data.type==='done')framesSeen.push({at:performance.now(),ms:data.ms,
                        visible:data.visible,tris:data.tris,h:data.h});
                });
            }
            postMessage(packet,transfer){
                if(packet.cam&&window.review){
                    const {cam,actors}=review,time=performance.now()*.001;
                    cam.yaw=.12*Math.sin(time*1.84);
                    for(let i=0;i<actors.length;i+=10){
                        const k=i/10,col=k%10,row=Math.floor(k/10);
                        actors[i+3]=-254.85-row*.76+.3*Math.sin(6.5*time+.6*col);
                        actors[i+9]=Math.max(0,.26*Math.sin(3.2*time-k));
                    }
                    const battle={v:{items:[],players:[],events:[],fields:[],time,broken:[]},actors,self:1000};
                    packet={...packet,cam,auto:false,h:innerHeight,time,battle};
                }
                super.postMessage(packet,transfer);
            }
        };
    });
    await page.goto(pathToFileURL(file).href);
    await page.addStyleTag({content:'body>*:not(#city){display:none!important} #city{filter:none!important;opacity:1!important;transform:none!important}'});
    await page.waitForFunction(()=>framesSeen.length>4);
    for(const count of [24,120]){
        await page.evaluate(n=>{
            const people=Array.from({length:n},(_,k)=>{
                const row=Math.floor(k/10),slot=k%10;
                return [k+24,(slot-4.5)*(.52+.044*row),0,-255,Math.PI-(slot-4.5)*.093,0,1,.94+(k%6)*.019,0,0];
            });
            const cam={x:0,y:1.55,z:-253,yaw:0,pitch:-.142,fov:1.42};
            window.review={cam,actors:new Float32Array(people.flat())};
        },count);
        await page.waitForTimeout(950);
        if(process.env.SHOTS)await page.screenshot({path:resolve(process.env.SHOTS,channel+'-close-'+count+'.jpg')});
        await page.evaluate(()=>framesSeen.length=0);
        await page.waitForTimeout(4900);
        const frames=await page.evaluate(()=>framesSeen);
        assert.ok(frames.length>10);
        assert.ok(frames.every(f=>f.h===height&&f.visible===count));
        const p95=values=>values.sort((a,b)=>a-b)[Math.floor(values.length*.95)];
        const fps=1000*(frames.length-1)/(frames.at(-1).at-frames[0].at);
        console.log(channel,{width,height,count,fps,draw95:p95(frames.map(f=>f.ms)),
            interval95:p95(frames.slice(1).map((f,i)=>f.at-frames[i].at))});
    }
    assert.deepEqual(errors,[]);
}
(async()=>{
    const browser=await chromium.launch({channel,headless:true});
    try{await profile(await testPage(browser,{viewport:{width,height},offline:true}));}
    finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
