// Exercise the shipped HTML in a fresh, offline profile. Instrument only the
// test page. Pass --weapons for the three role-specific loadout checks.
'use strict';
const assert=require('node:assert/strict');
const {resolve}=require('node:path');
const {pathToFileURL}=require('node:url');
const testPage=require('../tests/browser-page.cjs');
const {chromium}=require(process.argv[2]||'playwright-core');
const channel=process.argv[3]||'msedge', stress=process.argv.includes('--stress');
const pageFile=process.env.GAME_FILE||resolve(__dirname,'../dist/断潮.html');
const width=Number(process.env.WIDTH)||1920;
const height=Math.round(width*9/16);
async function run(){
    const browser=await chromium.launch({channel,headless:true});
    try{
        const page=await testPage(browser,{viewport:{width,height},offline:true});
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
        const tab=key=>page.locator('#overlay nav [data-page="'+key+'"]').click();
        const upgrade=page.locator('#overlay .s-up');
        const wait=ms=>page.waitForTimeout(ms);
        const until=fn=>page.waitForFunction(fn);
        async function weapons(){
            // Read the preview while its WebGL drawing buffer is still valid.
            // A visible canvas alone can mask a missing model or invalid pose.
            await page.evaluate(()=>{
                const gl=WebGL2RenderingContext.prototype,draw=gl.drawArrays;
                gl.drawArrays=function(...args){
                    draw.apply(this,args);
                    if(!this.canvas.closest('#menu'))return;
                    const w=this.drawingBufferWidth,h=this.drawingBufferHeight;
                    const rgba=new Uint8Array(w*h*4);
                    this.readPixels(0,0,w,h,this.RGBA,this.UNSIGNED_BYTE,rgba);
                    let pixels=0;
                    for(let i=3;i<rgba.length;i+=4)if(rgba[i])pixels++;
                    this.canvas.dataset.coverage=pixels/(w*h);
                };
            });
            for(const [role,gun,offer] of [[6,6,12],[5,7,13],[4,2,null]]){
                await action('advance');await action('role:'+role);
                const preview=page.locator('#menu .m-model canvas');
                await preview.waitFor();
                const name=await page.evaluate(i=>GUNS[i].name,gun);
                assert((await page.locator('#menu .m-weapon').innerText()).includes(name));
                const before=Number(await preview.getAttribute('data-coverage'));
                assert(before>.005&&before<.95,name+' preview is empty or fills the canvas');
                await shot('preview-'+gun);
                const box=await preview.boundingBox();
                await preview.hover();await page.mouse.down();
                await page.mouse.move(box.x+box.width*.65,box.y+box.height*.5);
                await page.mouse.up();
                assert.notEqual(Number(await preview.getAttribute('data-coverage')),before,name+' rotation');
                await action('start');await deployment();
                await until(()=>!!document.pointerLockElement);
                assert.deepEqual(await page.evaluate(()=>{
                    const p=sim.v.players[0],emit=sim.emit;
                    window.attacks=[];
                    sim.emit=e=>{
                        if(e.pid===p.id&&!e.drone&&['melee','shot'].includes(e.type))
                            attacks.push({type:e.type,gun:e.gun,weapon:e.weapon,t:sim.v.time});
                        emit(e);
                    };
                    return [p.role,p.primary,p.gun];
                }),[role,gun,gun]);
                await until(()=>sim.v.time>.45);
                await shot('equipped-'+gun);
                await page.mouse.down();
                await until(()=>attacks.length>0);
                if(offer){
                    assert(!await page.locator('#combat [data-h=ammo]').isVisible());
                    assert(!await page.locator('#combat [data-h=reload]').isVisible());
                    await shot('attack-'+gun);
                    // Hold beyond a second possible swing. Only the saw repeats.
                    await until(()=>sim.v.time-attacks[0].t>.65);
                    await page.mouse.up();
                    const events=await page.evaluate(()=>attacks);
                    assert(events.every(e=>e.type==='melee'&&e.gun===gun&&e.weapon===gun-5));
                    if(gun===6)assert.equal(events.length,1);
                    else assert(events.length>=5);
                    await until(()=>!sim.v.players[0].fireHeld);
                    const count=await page.evaluate(()=>attacks.length);
                    await until(()=>sim.v.time-attacks.at(-1).t>.25);
                    assert.equal(await page.evaluate(()=>attacks.length),count);
                    await key('2');await until(()=>sim.v.players[0].gun===SIDEARM&&!sim.v.players[0].drawing);
                    assert(await page.locator('#combat [data-h=ammo]').isVisible());
                    await key('1');await page.waitForFunction(i=>sim.v.players[0].gun===i,gun);
                    await page.evaluate(()=>{
                        Object.assign(sim.v.players[0],{x:-1.8,y:.04,z:-75,vx:0,vy:0,vz:0,cash:500});
                    });
                    await until(()=>sim.v.players[0].shop);
                    await key('f');
                    const item=i=>page.locator('button[data-buy="'+i+'"]');
                    await tab('arms');await item(offer).waitFor();
                    assert(!await item(offer===12?13:12).isVisible());
                    await shot('shop-'+gun);await tab('upgrade');
                    for(const level of [1,2]){
                        await upgrade.click();
                        await page.waitForFunction(l=>sim.v.players[0].level===l,level);
                    }
                    assert((await upgrade.innerText()).includes('4级'));await tab('arms');
                    await item(6).click();await until(()=>sim.v.players[0].gun===0);
                    await item(offer).click();
                    await page.waitForFunction(i=>sim.v.players[0].gun===i&&sim.v.players[0].level===0&&
                        sim.v.items.some(a=>a.type==='weapon'&&a.gun===i&&a.level===2),gun);
                    await key('f');await until(()=>!!document.pointerLockElement);
                }else{
                    await until(()=>sim.v.players[0].reload>0&&sim.v.players[0].ammo===0);
                    await shot('reload-'+gun);
                    await until(()=>sim.v.time-attacks[0].t>GUNS[2].reload+.25);
                    await page.mouse.up();
                    assert(await page.evaluate(()=>{
                        const p=sim.v.players[0];
                        return attacks.length===1&&attacks[0].type==='shot'&&attacks[0].gun===2&&
                            p.ammo===1&&!p.reload&&reserve(p)===GUNS[2].stock-1;
                    }));
                }
                console.log(name,await page.evaluate(()=>attacks));
                await key('Escape');await button('#overlay','quit');
                if(gun!==2)await action('solo');
            }
            assert.deepEqual(errors,[]);console.log(channel,'weapon loadouts OK');
        }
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
            const kb=navigator.keyboard;
            if(kb?.lock){
                const {lock,unlock}=kb;
                kb.lock=async keys=>{await lock.call(kb,keys);window.lockedKeys=keys;};
                kb.unlock=()=>{unlock.call(kb);window.lockedKeys=[];};
            }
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
        await until(()=>!navigator.keyboard?.lock||window.lockedKeys?.join()==='Escape');
        await action('advance');
        // A held Escape must only leave character selection, even in fullscreen.
        await page.keyboard.down('Escape');await page.keyboard.down('Escape');await page.keyboard.up('Escape');
        await page.waitForSelector('#menu[data-page=map]:visible');
        assert(await page.evaluate(()=>!!document.fullscreenElement));
        await key('F8');
        await until(()=>!document.fullscreenElement&&!window.lockedKeys?.length);
        if(process.argv.includes('--weapons')){
            await weapons();
            return;
        }
        await key('Escape');await page.waitForSelector('#menu[data-page=home]:visible');
        await action('settings');await page.locator('#overlay input[name=fov]').focus();
        await key('Escape');await page.waitForSelector('#overlay',{state:'hidden'});
        assert(await page.locator('#menu[data-page=home]').isVisible());
        await action('lan');await action('tab:join');
        await page.locator('#menu input[name=code]').focus();
        await key('Escape');await page.waitForSelector('#menu[data-page=home]:visible');
        await action('solo');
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
        await key('z');await until(()=>sim.v.players[0].mark);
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
        await key('f');await page.locator('button[data-buy="3"]').click();
        await until(()=>sim.v.players[0].cash===150-SHOP[3].cost);
        await page.locator('button[data-buy="0"]').click({clickCount:1});
        await until(()=>reserve(sim.v.players[0])===GUNS[0].stock+AMMO[0].rounds);
        await page.locator('button[data-buy="0"]').click();
        await until(()=>reserve(sim.v.players[0])===GUNS[0].stock+2*AMMO[0].rounds);
        await wait(180);await shot('shop');
        await key('Escape');await until(()=>!!document.pointerLockElement);
        assert(await page.locator('#overlay').isHidden());
        await key('m');
        await page.waitForSelector('#tactical:visible');
        assert.equal(await page.evaluate(()=>getComputedStyle(document.getElementById('tactical')).display),'flex');
        await shot('tactical');await key('Escape');
        await until(()=>!!document.pointerLockElement);
        assert(await page.locator('#tactical').isHidden()&&await page.locator('#overlay').isHidden());
        await key('Escape');
        await button('#overlay','settings');
        const radar=page.locator('#combat canvas.radar');
        const size=page.locator('#overlay input[name=radarScale]');
        const transparency=page.locator('#overlay input[name=radarTransparency]');
        const diameter=(await radar.boundingBox()).width;
        assert.equal(await size.inputValue(),'1');
        assert.equal(await transparency.inputValue(),'0.06');
        await size.press('End');
        await transparency.press('ArrowRight');
        assert(Math.abs((await radar.boundingBox()).width-diameter*1.5)<1);
        assert.equal(await radar.evaluate(el=>getComputedStyle(el).opacity),'0.93');
        const prefs=await page.evaluate(()=>JSON.parse(localStorage.getItem('undertow.preferences')));
        assert.equal(prefs.radarScale,1.5);
        assert.equal(prefs.radarTransparency,.07);
        if(process.env.SHOTS){await wait(180);await shot('settings');}
        // A quarter turn puts east below the player. Only live contacts on this level are red.
        assert.deepEqual(await page.evaluate(()=>{
            const canvas=document.createElement('canvas');
            canvas.width=canvas.height=360;
            const draw=createRadar(canvas,sim.world);
            const enemies=[[20,0,0,0,90],[0,0,-20,2,180],[-20,-6,0,0,90],[0,0,20,0,0]];
            draw({players:[],items:[]},{x:0,y:0,z:0,yaw:Math.PI/2},
                actorData(enemies.map(([x,y,z,kind,hp])=>({x,y,z,kind,hp}))));
            const ctx=canvas.getContext('2d');
            return [[180,240],[240,180],[180,120],[120,180]].map(([x,y])=>{
                const [r,g,b]=ctx.getImageData(x,y,1,1).data;
                return r>220&&g<100&&b<100;
            });
        }),[true,true,false,false]);
        await size.fill('1');await transparency.fill('0.06');
        await key('Escape');
        await page.waitForSelector('#overlay[data-panel=pause]:visible');
        await key('Escape');await until(()=>!!document.pointerLockElement);
        assert(await page.locator('#overlay').isHidden());
        await key('t');await until(()=>sim.v.phase==='wave');
        await wait(520);await shot('wave');
        await page.mouse.down({button:'right'});
        await until(()=>sim.v.players[0].aim);
        await page.mouse.down();await wait(440);await page.mouse.up();
        const [used,capacity]=await page.evaluate(()=>[sim.v.players[0].ammo,GUNS[0].mag]);
        assert.ok(used<capacity-1);
        await wait(250);
        assert.deepEqual(await page.evaluate(()=>[sim.v.players[0].aim,sim.v.players[0].ammo]),[true,used]);
        await page.mouse.up({button:'right'});
        await until(()=>!sim.v.players[0].aim);
        await key('r');await until(()=>sim.v.players[0].ammo===GUNS[0].mag);
        if(stress){
            await wait(8000);await shot('watch');
            await wait(3900);await key('e');
            await page.evaluate(()=>document.dispatchEvent(new MouseEvent('mousemove',{movementY:13,buttons:1})));
            await page.mouse.down();
            await wait(650);await shot('fire');await page.mouse.up();await wait(2800);
            await shot('front');
        }
        console.log('game',channel,await page.evaluate(()=>[sim.v.time,sim.v.alive,sim.v.kills,sim.v.players[0].hp]));
        await page.evaluate(()=>{
            const p=sim.v.players[0];
            sim.hurt(p,1000);
            p.down=1/60;
        });
        await page.waitForSelector('#watch:visible');
        assert.match(await page.locator('#watch').innerText(),/秒后在附近复活/);
        const watching=await page.locator('#watch').getAttribute('data-id');
        await key('Space');
        await page.waitForFunction(id=>document.getElementById('watch').dataset.id!==id,watching);
        await shot('spectate');
        await page.evaluate(()=>{sim.v.players[0].respawn=1/60;});
        await until(()=>sim.v.players[0].hp>0 && document.getElementById('watch').hidden);
        await breach();
        await page.waitForSelector('#overlay[data-panel=over]:visible');
        await shot('end');await button('#overlay','again');
        await deployment();
        // Use the actual store and floor selection with simulated pointer lock.
        await page.evaluate(()=>{
            const p=sim.v.players[0];
            Object.assign(p,{x:-1.8,y:.04,z:-75,vx:0,vy:0,vz:0,cash:2500,yaw:0,pitch:0});
            testControls.setLook(p);
        });
        await until(()=>sim.v.players[0].shop);
        await key('2');await until(()=>sim.v.players[0].slot===1);
        await key('f');await tab('upgrade');
        assert.match(await page.locator('.s-goods h3').innerText(),/副武器.*微光/);
        await upgrade.click();await until(()=>sim.v.players[0].level===1);
        await page.locator('[data-select="0"]').click();
        await upgrade.click();await until(()=>sim.v.players[0].otherLevel===1);
        await tab('arms');await shot('armory');
        await page.locator('button[data-buy="8"]').click();
        await until(()=>sim.v.players[0].secondary===2);
        await tab('upgrade');
        const node=i=>page.locator('.s-tree [data-node="'+i+'"]');
        const branch=i=>page.locator('.s-routes [data-branch="'+i+'"]');
        await page.locator('[data-view=tree]').click();
        assert.equal(await page.locator('.s-node:enabled').count(),0);
        await branch(2).click();
        assert.equal(await page.evaluate(()=>sim.v.players[0].tree),0);
        await page.locator('[data-view=model]').click();
        for(let level=1;level<10;level++){
            await upgrade.click();
            await page.waitForFunction(n=>sim.v.players[0].level===n,level);
            if(level===7){await wait(180);await shot('upgrade');}
        }
        assert.equal(await page.locator('.s-routes button').count(),3);
        assert.equal(await page.locator('.s-node:enabled').count(),1);
        await branch(1).click();
        await wait(160);await shot('branches');
        assert.equal(await page.evaluate(()=>sim.v.players[0].tree),0);
        await node(0).click();await until(()=>sim.v.players[0].tree===16);
        assert(await branch(2).isDisabled());
        assert(await node(3).isDisabled());
        await node(2).click();await until(()=>sim.v.players[0].tree===80);
        assert(await node(3).isDisabled());
        await page.locator('[data-select="0"]').click();
        assert((await upgrade.innerText()).includes('3级'));
        await page.locator('[data-select="1"]').click();
        await wait(160);await shot('talents');
        await node(1).click();await until(()=>sim.v.players[0].tree===112);
        await node(3).click();await until(()=>sim.v.players[0].tree===240);
        assert.equal(await page.locator('.s-node.lit:disabled').count(),4);
        assert.equal(await page.evaluate(()=>sim.v.players[0].cash),735);
        await wait(160);await shot('mastered');
        await page.locator('[data-view=model]').click();
        assert.match(await page.locator('.s-stats').innerText(),/24 × 15/);
        assert.deepEqual(await page.locator('#overlay nav button').allTextContents(),
            ['补给与布防','武器购买','武器升级','职业技能','角色大招','个人属性']);
        await page.evaluate(()=>{
            const p=sim.v.players[0];
            Object.assign(p,{cash:6000,hp:74,charge:2160});
        });
        for(const kind of ['skill','ult']){
            await tab(kind);
            const title=await page.evaluate(k=>{
                const p=sim.v.players[0];
                return k==='skill'?ROLES[p.role].skill:HEROES[p.hero].ult;
            },kind);
            assert((await page.locator('.s-goods h3').innerText()).includes(title));
            assert.equal(await page.locator('.s-tiers b').count(),10);
            await page.locator('[data-view=tree]').click();
            await branch(2).click();
            assert.equal(await page.locator('.s-node:enabled').count(),0);
            await page.locator('[data-view=model]').click();
            for(let rank=1;rank<10;rank++){
                await upgrade.click();
                await page.waitForFunction(([k,n])=>sim.v.players[0].ranks[k]===n,[kind,rank]);
                if(rank===7){await wait(160);await shot(kind);}
            }
            assert.equal(await page.locator('.s-routes button').count(),3);
            const route=kind==='skill'?0:2,mask=1<<(route*4);
            await branch(route).click();
            assert.equal(await page.evaluate(k=>sim.v.players[0][k+'Tree'],kind),0);
            const name=await page.locator('.s-tree').getAttribute('aria-label');
            for(const [i,bits] of [[0,1],[1,3],[2,7],[3,15]]){
                assert.equal(await node(3).isEnabled(),i===3);
                await node(i).click();
                await page.waitForFunction(([k,n])=>sim.v.players[0][k+'Tree']===n,[kind,mask*bits]);
                assert(await branch(1).isDisabled());
                if(i===(kind==='skill'?1:2)){
                    await wait(160);await shot(kind+'tree');
                }
            }
            assert.equal(await page.locator('.s-node.lit:disabled').count(),4);
            await page.locator('[data-view=model]').click();
            assert((await page.locator('.s-goods h3').innerText()).includes(name.replace('天赋树','')));
            assert.equal(await page.locator('.s-effects em').count(),0);
            assert.equal(await page.locator('.s-effects b').first().innerText(),await page.evaluate(k=>{
                const p=sim.v.players[0];
                return (k==='skill'?skillPower(p):ultPower(p))+abilityTrack(p,k).unit;
            },kind));
        }
        await tab('stats');
        for(const stat of ['health','armor','reload','medicine']){
            await page.locator('[data-stat="'+stat+'"]').click();
            await page.waitForFunction(k=>sim.v.players[0].ranks[k]===1,stat);
        }
        await wait(150);await shot('stats');
        assert.deepEqual(await page.evaluate(()=>{
            const p=sim.v.players[0];
            return [p.hp,p.charge,p.level,p.otherLevel,p.cash,p.skillTree,p.ultTree];
        }),[99,2160,9,1,6000-1035-1395-1120-285,15,3840]);
        for(const rank of [2,3]){
            await page.locator('[data-stat=health]').click();
            await page.waitForFunction(n=>sim.v.players[0].ranks.health===n,rank);
        }
        assert(await page.locator('[data-stat=health]').isDisabled());
        await page.locator('aside [data-page=skill]').click();
        assert.equal(await page.locator('.s-node.lit:disabled').count(),4);
        assert.equal(await branch(0).getAttribute('aria-pressed'),'true');
        await tab('supplies');
        assert.equal(await page.locator('.s-slot').count(),2);
        await key('f');await until(()=>!!document.pointerLockElement);
        await key('g');await until(()=>sim.v.players[0].hp===175);
        await wait(120);await shot('trained');
        await key('x');await until(()=>sim.v.players[0].secondary===-1);
        await key('x');await until(()=>sim.v.players[0].gun===-1);
        await shot('unarmed');
        for(const gun of [0,2,5]){
            await page.evaluate(gun=>{
                const p=sim.v.players[0],a=sim.v.items.find(o=>o.type==='weapon'&&o.gun===gun);
                const dx=p.x-a.x,dz=p.z-a.z;
                testControls.setLook({yaw:Math.atan2(dx,dz),pitch:Math.atan2(a.y-p.y-1.55,Math.hypot(dx,dz))});
            },gun);
            await page.waitForFunction(i=>sim.v.items.some(o=>o.id===sim.v.players[0].pickup&&o.gun===i),gun);
            await wait(260);
            if(gun===2)await shot('pickup');
            await key('f');await page.waitForFunction(i=>sim.v.players[0].gun===i,gun);
            assert.deepEqual(await page.evaluate(()=>[sim.v.players[0].level,sim.v.players[0].tree]),gun===2?[9,240]:[1,0]);
        }
        assert.deepEqual(await page.evaluate(()=>sim.v.items.filter(o=>o.type==='weapon').map(o=>[o.gun,o.level,o.tree])),[[2,9,240]]);
        await key('1');await until(()=>sim.v.players[0].gun===0);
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
        if(!stress){
            await key('t');await until(()=>sim.v.phase==='wave');
            await breach();await page.waitForSelector('#overlay[data-panel=over]:visible');
            await key('Escape');
        }else{
            await key('Escape');await button('#overlay','quit');
        }
        await page.waitForSelector('#menu[data-page=home]:visible');
        assert(await page.locator('#overlay').isHidden());
        assert.deepEqual(errors,[]);console.log(channel,'offline browser OK');
    }finally{await browser.close();}
}
run().catch(err=>{console.error(err);process.exitCode=1;});
