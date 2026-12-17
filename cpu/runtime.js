// Worker. Movement, picking, rendering and collision edits share one scene.
// Exercise Rapier's first collision and event dispatch during loading, in a
// separate world. No warm-up ticks or objects enter the level simulation.
async function preparePhysics(){
    await RAPIER.init();
    const sim=new RAPIER.World({x:0,y:-13,z:0});
    const events=new RAPIER.EventQueue(true);
    const body=sim.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(0,.99,0));
    sim.createCollider(RAPIER.ColliderDesc.cuboid(.5,.5,.5));
    sim.createCollider(RAPIER.ColliderDesc.cuboid(.5,.5,.5)
        .setActiveEvents(RAPIER.ActiveEvents.COLLISION_EVENTS),body);
    sim.step(events);
    events.drainCollisionEvents(()=>{});
    events.free();sim.free();
}
async function start({world,canvas,wasm,materials,aspect,pixelHeight}) {
    // The main thread can resize or lose focus while the device and Rapier
    // initialise. Only the latest size matters until controls are active.
    onmessage=({data:m})=>{
        if(m.type==='resize'){aspect=m.aspect;pixelHeight=m.pixelHeight;}
    };
    world.materials=new Uint8Array(materials);
    const [renderer]=await Promise.all([createGameRenderer(canvas,world,wasm.length?wasm:undefined),preparePhysics()]);
    renderer.resize(aspect,pixelHeight);
    const motion=createMotion(world.objects);
    const dust=createDust();
    const damage=createBreakage(world,renderer,motion,RAPIER,dust);
    const rad=Math.PI/180;
    const player={};
    let keys=new Set(),stick=[0,0],jumpFrames=0,fly=null,paused=false;
    let tour=-1,junction=-1,pose,lastHit,previous,acc=0,hitRequested=false;
    let frames=0,startTime=performance.now(),fps=0,lastStrike=-1000;
    let mouseX=0,mouseY=0;
    let lastView,quietSince=0,sample=0,busy=false,native=true,time=0;
    const east=world.tours.length-1;
    const views=[world.tours[east],
        ['东楼 · 西南角',422.5,.035,-226.5,-6.22,2.5],
        ['东楼 · 东南角',449.5,.035,-226.5,6.22,2.5],
        ['东楼 · 窗面',420,.035,-235,-22,10]];
    if(renderer.gpu)views.push(['东楼 · 柱面',425.76,.065,-251.76,10,14],
        ['东楼 · 临窗',428.29,.065,-253,4,0]);
    let view=0;
    function go(type,index){
        if(renderer.gpu)renderer.relocate();
        if(type==='tour'){tour=index;view=0;}
        if(type==='tower'){tour=east;view=index;}
        if(type==='junction')junction=index;
        const stops=type==='stop'?world.stops:type==='tower'?views:type==='tour'?world.tours:world.junctions;
        const [label,x,y,z,yaw,pitch]=stops[index];
        Object.assign(player,{x,y,z,yaw:yaw*rad,pitch:pitch*rad,vx:0,vy:0,vz:0,grounded:false});
        pose=[type,index];
        fly=null;jumpFrames=0;lastHit=null;lastView=null;hitRequested=false;
        mouseX=mouseY=0;
        postMessage({type:'visit',label});
    }
    function unpress(){
        keys.clear();stick=[0,0];jumpFrames=0;hitRequested=false;mouseX=mouseY=0;
    }
    onmessage=({data:m})=>{
        switch(m.type){
            case 'go':go(m.to,m.index);break;
            case 'tour':go('tour',(tour+1)%world.tours.length);break;
            case 'tower':go('tower',tour===east&&(pose[0]==='tour'||pose[0]==='tower')?(view+1)%views.length:0);break;
            case 'quality':
                native=!native;renderer.quality(native);lastView=null;
                postMessage({type:'visit',label:native?'原生分辨率 · 最高 1440p':'自动分辨率 · 流畅优先'});
                break;
            case 'junction':go('junction',(junction+1)%world.junctions.length);break;
            case 'resize':renderer.resize(m.aspect,m.pixelHeight);lastView=null;break;
            case 'restore':
                go(...pose);damage.restore();
                postMessage({type:'change',...damage.changes(),reset:true});
                break;
            case 'pause':
                paused=m.value;unpress();previous=undefined;acc=0;lastView=null;break;
            case 'clear':unpress();break;
            case 'keys':keys=new Set(m.keys);break;
            case 'stick':stick=m.stick;break;
            case 'jump':jumpFrames=8;break;
            case 'break':if(!fly&&!paused)hitRequested=m.fine?'fine':'full';break;
            case 'fly':
                fly=fly?null:{...player,y:player.y+1.66};lastHit=null;lastView=null;jumpFrames=0;hitRequested=false;break;
            case 'look':if(!paused){mouseX+=m.x;mouseY+=m.y;}break;
        }
    };
    const key=k=>Number(keys.has(k));
    const axis=(p,n)=>key(p)-key(n);
    // Keep at most one pending refresh. If rendering runs past a display
    // tick, start the next frame as soon as the strips are back.
    let pending=false;
    function refresh(){
        requestAnimationFrame(refresh);
        if(busy)pending=true;
        else frame(performance.now());
    }
    async function frame(now){
        if(paused)return;
        const began=performance.now();
        const dt=Math.max(0,Math.min(.1,(now-(previous??now))/1000));
        previous=now;
        time+=dt;
        const p=fly||player;
        p.yaw+=axis('ArrowLeft','ArrowRight')*dt*1.85-mouseX;
        p.pitch=Math.max(-1.47,Math.min(1.47,p.pitch+axis('ArrowUp','ArrowDown')*dt*1.85-mouseY));
        mouseX=mouseY=0;
        const a=axis('KeyW','KeyS')+stick[1],b=axis('KeyD','KeyA')+stick[0];
        const fast=key('ShiftLeft')||key('ShiftRight');
        acc+=dt;
        while(acc>=1/60){
            if(fly){
                const d=(fast?100:32)/60/Math.max(1,Math.hypot(a,b));
                const sa=Math.sin(p.yaw),ca=Math.cos(p.yaw),f=a*Math.cos(p.pitch);
                p.x+=d*(ca*b-sa*f);p.z-=d*(sa*b+ca*f);
                p.y+=d*(a*Math.sin(p.pitch)+axis('KeyE','KeyQ'));
            }else{
                // The spawn point is just above the floor. Accept a press
                // during those few landing ticks as well as after touchdown.
                const jump=jumpFrames>0&&p.grounded;
                motion.step(p,1/60,a,b,fast,jump);
                jumpFrames=jump?0:Math.max(0,jumpFrames-1);
            }
            acc-=1/60;damage.step(1/60);
        }
        const cam=fly?{...fly}:{...p,y:p.y+1.66};
        if(damage.settled)postMessage({type:'change',...damage.changes()});
        if(damage.impact)postMessage({type:'impact'});
        // Consume the visible surface at the reticle, never search behind a wall.
        if(hitRequested||(!fly&&renderer.gpu&&keys.has('KeyV')&&now-lastStrike>210)){
            const fine=hitRequested!=='full';
            hitRequested=false;
            if(!fly&&lastHit&&now-lastStrike>130){
                const hit=damage.strike(lastHit,fine);
                if(hit){lastStrike=now;postMessage({type:'change',...damage.changes(),hit});}
            }
        }
        // Average a rotated grid of samples only at rest. Any input or
        // movement discards them before drawing the next frame.
        const old=lastView;
        const moved=!lastHit||!old||Math.abs(old.x-cam.x)+Math.abs(old.y-cam.y)+
            Math.abs(old.z-cam.z)>1e-5||old.yaw!==cam.yaw||old.pitch!==cam.pitch;
        if(moved||damage.moving)quietSince=now;
        const still=now-quietSince>380;
        if(still&&!renderer.gpu&&sample===5)return;
        if(!still&&sample){frames=0;startTime=now;fps=0;}
        sample=still?Math.min(6,sample+1):0;
        lastView=cam;
        busy=true;
        try {
            const hit=await renderer.draw(cam,sample,dust,time);
            if(lastView!==cam||paused)return;
            if(!sample||sample===5)lastHit=hit;
            else if(renderer.gpu)lastHit.tris=hit.tris;
        }catch(err){
            paused=true;postMessage({type:'error',text:String(err.stack||err)});return;
        }finally{
            busy=false;
            if(pending){
                pending=false;
                queueMicrotask(()=>frame(performance.now()));
            }
        }
        const target=!fly&&damage.aim(lastHit);
        const ms=performance.now()-began;
        if(!still&&!native)renderer.adapt(ms);
        frames++;
        if(now-startTime>=600){
            fps=Math.round(1000*frames/(now-startTime));startTime=now;frames=0;
        }
        postMessage({type:'frame',p,fly:!!fly,aim:target?.name||'',fine:!!renderer.gpu&&(target?.kind==='wall'||target?.kind==='tower'),fps,ms,still,native,
            gpu:!!renderer.gpu,w:lastHit.w,h:lastHit.h,tris:lastHit.tris});
    }
    if(renderer.gpu)go('stop',5);
    else go('tour',east);
    requestAnimationFrame(refresh);
}
onmessage=({data})=>start(data).catch(err=>postMessage({type:'error',text:String(err.stack||err)}));
