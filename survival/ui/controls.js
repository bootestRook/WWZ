function createControls(canvas,pad,active,hotkey,settings){
    let yaw=0,pitch=0,kick=0,sway=0,dx=0,dy=0,stickX=0,stickY=0,drag=null;
    const held=new Set(),actions=[];
    const actionMap={KeyR:'reload',KeyQ:'ult',KeyE:'skill',KeyC:'hook',KeyV:'melee',KeyG:'med',KeyT:'ready',KeyZ:'mark',
        Digit1:'primary',Digit2:'secondary',KeyX:'drop'};
    const keys={KeyM:'map',KeyF:'interact',KeyP:'stats',Space:'next',Escape:'escape'};
    const coarse=matchMedia('(pointer:coarse)').matches;
    const locked=()=>document.pointerLockElement===canvas;
    function capture(){
        if(!coarse&&!locked())canvas.requestPointerLock?.()?.catch(()=>{});
    }
    function reset(){
        held.clear();actions.length=0;stickX=stickY=dx=dy=0;drag=null;
        pad.querySelector('i').style.transform='';
    }
    function release(){
        reset();if(locked())document.exitPointerLock();
    }
    function setLook(p){
        yaw=p.yaw;pitch=p.pitch;kick=sway=0;reset();
    }
    const clampPitch=angle=>Math.max(-1.47,Math.min(1.47,angle));
    function look(x,y){
        const rate=.0022*settings.sensitivity*(held.has('aim')?.63:1);
        dx+=x*rate;dy+=y*rate;
        yaw-=x*rate;pitch=clampPitch(pitch-y*rate);
    }
    function recoil(ev){
        if(ev.drone||ev.gun==null)return;
        const rise=GUNS[ev.gun].kick*(held.has('aim')?.57:.95);
        kick=Math.min(.16,kick+rise);pitch=clampPitch(pitch+rise*.13);
        sway=Math.max(-.012,Math.min(.012,sway+(Math.random()-.5)*rise*.28));
    }
    function tick(dt){
        const x=+held.has('ArrowLeft')-held.has('ArrowRight');
        const y=+held.has('ArrowUp')-held.has('ArrowDown');
        yaw+=x*dt*1.85;pitch=clampPitch(pitch+y*dt*1.85);
        kick*=Math.exp(-dt*11);
        sway*=Math.exp(-dt*13);
        const delta=[dx,dy]; dx=dy=0;return delta;
    }
    function tap(action){
        if(!actions.includes(action))actions.push(action);
    }
    function sample(){
        return {yaw:yaw+sway,pitch:clampPitch(pitch+kick),f:+held.has('KeyW')-held.has('KeyS')+stickY,
            r:+held.has('KeyD')-held.has('KeyA')+stickX,
            run:held.has('ShiftLeft')||held.has('ShiftRight')||Math.hypot(stickX,stickY)>.9,
            aim:held.has('aim'),fire:held.has('fire'),jump:held.delete('Space'),use:held.has('KeyF'),
            actions:actions.splice(0)};
    }
    addEventListener('keydown',e=>{
        if(e.repeat||e.ctrlKey||e.altKey||e.metaKey||
            (e.code!=='Escape'&&e.target.matches('input,textarea')))return;
        if(keys[e.code]&&hotkey(keys[e.code])){e.preventDefault();return;}
        if(!active())return;
        if(e.code==='Space'||e.code.startsWith('Arrow'))e.preventDefault();
        held.add(e.code);
        if(actionMap[e.code])tap(actionMap[e.code]);
    });
    addEventListener('keyup',e=>held.delete(e.code));
    addEventListener('blur',()=>{reset();if(active())hotkey('pause');});
    document.addEventListener('pointerlockchange',()=>{
        if(!locked()){reset();if(active())hotkey('pause');}
    });
    canvas.oncontextmenu=e=>e.preventDefault();
    canvas.onpointerdown=e=>{
        if(!active()||e.pointerType!=='touch')return;
        e.preventDefault();
        drag={id:e.pointerId,x:e.clientX,y:e.clientY};
        canvas.setPointerCapture(e.pointerId);
    };
    canvas.onlostpointercapture=e=>{if(e.pointerId===drag?.id)drag=null;};
    // Pointer events only report the first pressed and last released button.
    // Mouse events track simultaneous aim, fire and ping independently.
    canvas.onmousedown=e=>{
        if(!active())return;
        if(e.button===0){
            if(!coarse&&!locked()&&canvas.requestPointerLock){capture();return;}
            held.add('fire');tap('fire');
        }else if(e.button===2)held.add('aim');
        else if(e.button===1){e.preventDefault();tap('mark');}
    };
    addEventListener('mouseup',e=>{
        if(e.button===0||e.button===2)held.delete(e.button===0?'fire':'aim');
    });
    document.addEventListener('mousemove',e=>{
        if(active()&&(locked()||e.buttons))look(e.movementX,e.movementY);
    });
    canvas.onpointermove=e=>{
        if(active()&&drag?.id===e.pointerId){
            look((e.clientX-drag.x)*2,(e.clientY-drag.y)*2);
            drag.x=e.clientX;drag.y=e.clientY;
        }
    };
    let scroll=0;
    canvas.onwheel=e=>{
        if(!active()||performance.now()-scroll<180)return;
        scroll=performance.now();tap('swap');
    };
    const buttons=[['fire','开火',78,14],['aim','瞄准',15,14],['KeyF','交互',15,76],
        ['reload','换弹',150,13],['skill','技能',85,87],['Space','跳',150,76],
        ['swap','切换',205,15],['med','医疗',205,76],['melee','近战',260,15],
        ['ult','大招',260,76],['hook','钩锁',315,76],['drop','丢弃',315,15]];
    pad.innerHTML='<div><i></i></div>'+buttons.map(([a,text,x,y])=>
        '<button data-action="'+a+'" aria-label="'+text+'" style="right:'+x+'px;bottom:'+y+'px">'+text+'</button>').join('')+
        ['暂停','地图','标记','准备'].map((name,i)=>'<button data-action="'+['pause','map','mark','ready'][i]+
            '" style="left:'+(12+i*51)+'px;bottom:127px">'+name+'</button>').join('');
    for(const btn of pad.querySelectorAll('button')){
        const a=btn.dataset.action;
        btn.onpointerdown=e=>{
            e.preventDefault();if(!active())return;
            btn.setPointerCapture(e.pointerId);
            if(['pause','map'].includes(a)){hotkey(a);return;}
            if(a==='KeyF'&&hotkey('interact'))return;
            if(['KeyF','fire','aim','Space'].includes(a))held.add(a);
            if(!['KeyF','aim','Space'].includes(a))tap(a);
        };
        btn.onlostpointercapture=()=>{if(a!=='Space')held.delete(a);};
    }
    const stick=pad.querySelector('div');
    stick.onpointerdown=e=>{stick.setPointerCapture(e.pointerId);stick.onpointermove(e);};
    stick.onpointermove=e=>{
        if(!stick.hasPointerCapture(e.pointerId))return;
        const b=stick.getBoundingClientRect(),x=e.clientX-b.left-b.width/2,y=b.top+b.height/2-e.clientY;
        const d=Math.max(b.width*.36,Math.hypot(x,y));stickX=x/d;stickY=y/d;
        stick.firstChild.style.transform='translate('+stickX*29+'px,'+(-stickY*29)+'px)';
    };
    stick.onlostpointercapture=()=>{stickX=stickY=0;stick.firstChild.style.transform='';};
    return {release,capture,tap,sample,setLook,tick,recoil,get angle(){return {yaw:yaw+sway,pitch:clampPitch(pitch+kick)};}};
}
