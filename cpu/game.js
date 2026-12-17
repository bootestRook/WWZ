'use strict';
const el=id=>document.getElementById(id);
const display=el('city'), hud=el('hud'), help=el('help'), boot=el('boot');
const touch=matchMedia('(pointer:coarse)').matches;
const keys=new Set();
function fail(reason){
    boot.hidden=false;
    boot.textContent='载入中断　'+reason;
    console.error(reason);
}
function bytes(id){
    const data=atob(el(id).textContent),out=new Uint8Array(data.length);
    for(let i=0;i<data.length;i++)out[i]=data.charCodeAt(i);
    return out;
}
const unpack=id=>new Response(new Blob([bytes(id)]).stream().pipeThrough(new DecompressionStream('gzip')));
async function bootGame(){
    const [world,engine,materials]=await Promise.all([
        unpack('scene').json(),unpack('worker').blob(),unpack('materials').arrayBuffer()
    ]);
    const original=world.objects.length;
    const src=URL.createObjectURL(new Blob([engine],{type:'text/javascript'}));
    const worker=new Worker(src);
    const post=(type,values={})=>worker.postMessage({type,...values});
    let p,timeout,active=false,showHud=true,showStats=false,drag=null,lastReport=0;
    let hidden=[];
    const map=createMap(world,go,closeMap);
    let audio,sound,flight=false,muted=false;
    function listen(){
        if(!window.AudioContext||muted)return;
        if(!audio){
            audio=new AudioContext();
            sound=createSoundscape(audio,world.fires);
        }
        if(audio.state==='suspended')audio.resume();
    }
    const inMap=()=>!el('atlas').hidden;
    function toast(text){
        el('notice').textContent=text;
        clearTimeout(timeout);timeout=setTimeout(()=>el('notice').textContent='',1250);
    }
    function free(){
        keys.clear();drag=null;
        post('clear');
        el('stick').firstElementChild.style.transform='';
        if(document.pointerLockElement)document.exitPointerLock();
    }
    function pause(value){
        active=!value;
        if(p)sound?.update(p,flight,value);
        hud.hidden=value||!showHud;
        if(value)free();
        post('pause',{value});
    }
    function closeMap(){map.hide();pause(false);}
    function atlas(below=false){
        if(!p)return;
        if(inMap()&&map.below===below){closeMap();return;}
        pause(true);map.show(below,p);
    }
    function go(to,index){
        if(inMap())closeMap();
        post('go',{to,index});
    }
    function zone(o,flight){
        if(flight)return '自由飞行';
        let score=Infinity,label='';
        for(const group of [world.stops,world.junctions,world.tours]){
            for(const [name,x,y,z] of group){
                const d=(o.x-x)**2+(o.z-z)**2+(o.y-y)**2*3;
                if(group!==world.stops&&d>36**2)continue;
                if(d<score){score=d;label=name;}
            }
        }
        return label;
    }
    let fine=false;
    function actionLabel(){
        const action=touch?'拆除':(lock()?'左键　拆除':'E　拆除')+(fine?'　 V　开凿':'');
        if(el('action').textContent!==action)el('action').textContent=action;
    }
    function info(m){
        p=m.p;
        flight=m.fly;
        if(!boot.hidden){
            boot.hidden=true;active=true;hud.hidden=false;
            URL.revokeObjectURL(src);
        }
        hud.classList.toggle('fly',m.fly);
        hud.classList.toggle('focus',!!m.aim);
        if(el('target').textContent!==m.aim)el('target').textContent=m.aim;
        fine=m.fine;actionLabel();
        const ts=performance.now();
        if((m.gpu||!m.still)&&ts-lastReport<85)return;
        lastReport=ts;
        sound?.update(p,flight,!active);
        el('zone').textContent=zone(p,m.fly);
        el('height').textContent=(p.y<-.05?'':'+')+(Math.abs(p.y)<.05?0:p.y).toFixed(1)+' m';
        const a=((Math.round(-p.yaw*180/Math.PI)%360)+360)%360;
        el('north').textContent=['北','东北','东','东南','南','西南','西','西北'][Math.round(a/45)%8];
        el('bearing').textContent=String(a).padStart(3,'0')+'°';
        el('compass').style.setProperty('--angle',-a+'deg');
        el('stats').textContent=(m.gpu?'CPU + WebGPU  ':'CPU  ')+(m.still&&!m.gpu?'静止':(m.fps||'…')+' FPS')+'\n'+m.w+' × '+m.h+'\n'+(m.native?'原生':'自动')+'  '+m.ms.toFixed(1)+' ms';
    }
    worker.onerror=e=>fail(e.message);
    worker.onmessage=({data:m})=>{
        if(m.type==='error')fail(m.text);
        if(m.type==='frame')info(m);
        if(m.type==='visit'&&p)toast(m.label);
        if(m.type==='impact')sound?.crash({kind:'shed'});
        if(m.type==='change'){
            for(const i of hidden)world.objects[i].active=true;
            hidden=m.hidden;
            for(const i of hidden)world.objects[i].active=false;
            world.objects.length=original;world.objects.push(...m.extra);
            if(m.reset)toast('街区已复原');
            else if(m.hit){sound?.crash(m.hit);toast(m.hit.message||m.hit.name+'　/　已拆除');}
        }
    };
    const surface=display.transferControlToOffscreen();
    const size=()=>({aspect:innerWidth/innerHeight,pixelHeight:Math.round(innerHeight*devicePixelRatio)});
    worker.postMessage({world,materials,canvas:surface,wasm:bytes('wasm'),...size()},[surface,materials]);
    const resize=()=>post('resize',size());
    window.addEventListener('resize',resize);
    const lock=()=>document.pointerLockElement===display;
    function helpOpen(){pause(true);help.showModal();}
    help.onclose=()=>pause(false);
    el('dismiss').onclick=()=>help.close();
    el('atlasKey').onclick=()=>atlas();
    el('tourKey').onclick=()=>post('tour');
    el('gateKey').onclick=()=>go('stop',9);
    el('streetKey').onclick=()=>go('stop',10);
    el('towerKey').onclick=()=>post('tower');
    el('resetKey').onclick=()=>post('restore');
    el('helpKey').onclick=helpOpen;
    document.addEventListener('pointerlockchange',()=>{
        hud.classList.toggle('lock',lock());
        actionLabel();
        if(!lock()) { keys.clear();post('clear'); }
    });
    const look=(x,y)=>post('look',{x,y});
    display.onpointerdown=e=>{
        if(!active||e.button!==0)return;
        listen();
        if(e.pointerType==='touch'){
            drag={id:e.pointerId,x:e.clientX,y:e.clientY};
            display.setPointerCapture(e.pointerId);
        }else if(lock())post('break');
        else display.requestPointerLock()?.catch(()=>{el('capture').textContent='拖动转向　E 拆除';});
    };
    display.onpointermove=e=>{
        if(!active)return;
        if(drag?.id===e.pointerId){
            look((e.clientX-drag.x)*.005,(e.clientY-drag.y)*.005);
            drag.x=e.clientX;drag.y=e.clientY;
        }else if(!lock()&&(e.buttons&1)&&e.pointerType==='mouse')look(e.movementX*.003,e.movementY*.003);
    };
    display.onlostpointercapture=()=>{drag=null;};
    document.addEventListener('mousemove',e=>{if(active&&lock())look(e.movementX*.0022,e.movementY*.0022);});
    const stick=el('stick');
    function joystick(e){
        const b=stick.getBoundingClientRect();
        const dx=e.clientX-b.left-b.width/2,dy=e.clientY-b.top-b.height/2;
        const len=Math.max(31,Math.hypot(dx,dy)),x=dx/len,y=dy/len;
        stick.firstElementChild.style.transform='translate('+x*30+'px,'+y*30+'px)';
        post('stick',{stick:[x,-y]});
    }
    stick.onpointerdown=e=>{stick.setPointerCapture(e.pointerId);joystick(e);};
    stick.onpointermove=e=>{if(stick.hasPointerCapture(e.pointerId))joystick(e);};
    stick.onlostpointercapture=()=>{stick.firstElementChild.style.transform='';post('stick',{stick:[0,0]});};
    el('smash').onpointerdown=()=>{listen();post('break');};
    el('up').onpointerdown=()=>post('jump');
    window.addEventListener('blur',free);
    document.addEventListener('visibilitychange',()=>{if(p&&!inMap()&&!help.open)pause(document.hidden);});
    const pushKeys=()=>post('keys',{keys:[...keys]});
    document.addEventListener('keydown',e=>{
        if(!p||e.ctrlKey||e.altKey||e.metaKey||help.open)return;
        if(e.code==='Space'||e.code.startsWith('Arrow'))e.preventDefault();
        if(e.repeat)return;
        const c=e.code;
        if(c==='KeyU'){
            muted=!muted;
            if(!muted)listen();
            sound?.mute(muted);
            toast(muted?'声音已关闭':'声音已开启');
            return;
        }
        if(active)listen();
        if(c==='KeyM'||c==='KeyB'){atlas(c==='KeyB');return;}
        if(/^Digit\d$/.test(c)){go('stop',Number(c[5]));return;}
        if(c==='KeyN'){go('stop',10);return;}
        keys.add(c);
        if(inMap()){if(c==='Escape')closeMap();return;}
        if(!active)return;
        pushKeys();
        switch(c){
            case 'Escape': free();break;
            case 'Space':post('jump');break;
            case 'KeyF':post('fly');break;
            case 'KeyT':post('junction');break;
            case 'KeyJ':post('tour');break;
            case 'KeyG':post('tower');break;
            case 'KeyC':post('quality');break;
            case 'KeyR':go('stop',0);break;
            case 'KeyE':listen();post('break');break;
            case 'KeyV':listen();post('break',{fine:true});break;
            case 'KeyX':post('restore');break;
            case 'KeyH':showHud=!showHud;hud.hidden=!showHud;break;
            case 'KeyP':showStats=!showStats;el('stats').hidden=!showStats;break;
            case 'Slash':helpOpen();break;
        }
    });
    document.addEventListener('keyup',e=>{keys.delete(e.code);if(active)pushKeys();});
    let prev=0;
    function tick(t){
        if(inMap())map.tick(Math.min(.08,(t-prev)*.001),keys,p);
        prev=t;requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);
}
bootGame().catch(e=>fail(e.message));
