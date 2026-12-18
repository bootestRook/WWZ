const element=id=>document.getElementById(id);
function fatal(reason){
    const boot=element('boot');boot.hidden=false;
    boot.querySelector('span').textContent='载入中断　'+(reason?.message||reason);
    boot.querySelector('i').hidden=true;
    console.error(reason);
}
function unpack(id){
    const node=element(id);
    const raw=atob(node.textContent),data=new Uint8Array(raw.length);
    for(let i=0;i<raw.length;i++)data[i]=raw.charCodeAt(i);
    node.remove();
    return new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('gzip')));
}
function recall(key,defaults){
    try{return {...defaults,...JSON.parse(localStorage.getItem('undertow.'+key))};}
    catch{return {...defaults};}
}
function saveLocal(key,data){
    try{localStorage.setItem('undertow.'+key,JSON.stringify(data));}catch{}
}
function setupFullscreen(notice){
    let automatic=true,entering;
    async function setFullscreen(on){
        automatic=false;
        try{
            if(on){
                entering=document.documentElement.requestFullscreen();
                await entering;
            }else{
                if(entering)await entering;
                if(document.fullscreenElement)await document.exitFullscreen();
            }
        }catch{notice('浏览器未允许全屏，可按 F11');}
    }
    function start(){
        if(automatic&&document.fullscreenEnabled&&!document.fullscreenElement)setFullscreen(true);
    }
    // Keep a short Escape press in the game. F8 still exits fullscreen.
    if(navigator.keyboard?.lock)document.addEventListener('fullscreenchange',()=>{
        if(document.fullscreenElement)navigator.keyboard.lock(['Escape']).catch(()=>{});
        else navigator.keyboard.unlock();
    });
    // The launcher permits immediate fullscreen. A normal tab needs a user gesture.
    navigator.permissions.query({name:'fullscreen',allowWithoutGesture:true})
        .then(p=>{if(p.state==='granted')start();}).catch(()=>{});
    document.addEventListener('click',start,{once:true});
    document.addEventListener('keydown',e=>{
        if(e.repeat||e.ctrlKey||e.altKey||e.metaKey)return;
        if(e.code==='F8'){
            e.preventDefault();
            e.stopPropagation();
            setFullscreen(false);
        }else if(e.code!=='Escape'&&e.code!=='F11'&&!e.target.closest('[data-op="fullscreen"]'))start();
    },true);
    return ()=>setFullscreen(!document.fullscreenElement);
}
async function launch(){
    const city=element('city'), menu=element('menu'), root=element('combat'),overlay=element('overlay'),
        hands=element('hands'),pad=element('pad'),boot=element('boot'),signal=element('signal');
    const settings=recall('preferences',{sensitivity:1,volume:.65,fov:70,auto:true,quality:1,shake:true,
        radarScale:1,radarTransparency:.06});
    const profile=recall('profile',{games:0,best:0,kills:0}),watch=element('watch');
    const model={screen:'home',mode:'solo',name:'幸存者',difficulty:0,bots:true,surge:false,role:0,hero:0,
        address:'',...recall('player',{}),room:null,id:0,busy:false,error:'',profile,sound:settings.volume>0};
    const music=createSound(),stats={fps:0,ms:0,w:0,h:0,ping:0,lan:false,visible:0,show:false};
    let toastTimer;
    const fullscreen=setupFullscreen(notice);
    function applySettings(){
        music.volume(settings.volume);
        root.style.setProperty('--radar-scale',settings.radarScale);
        root.style.setProperty('--radar-opacity',1-settings.radarTransparency);
    }
    applySettings();music.mode('menu');
    const unlock=()=>music.unlock();
    document.addEventListener('pointerdown',unlock,{once:true,capture:true});
    document.addEventListener('keydown',unlock,{once:true,capture:true});
    const [world,engine,materials]=await Promise.all([
        unpack('scene').json(),unpack('worker').blob(),unpack('materials').arrayBuffer()
    ]);
    const src=URL.createObjectURL(new Blob([engine],{type:'text/javascript'}));
    const worker=new Worker(src),surface=city.transferControlToOffscreen();
    let rendererReady=false,busy=false,queued=null,actorBuffer;
    const frameTimes=[];
    let since=0,doneAt=0;
    function resetMeter(){
        since=doneAt=stats.fps=stats.p95=frameTimes.length=0;
    }
    document.addEventListener('visibilitychange',resetMeter);
    let stepX=0,stepY=0,stepZ=0;
    let local=null,replica=null,view=null,player=null,hud=null,drawHands=null,panel='',inMap=false,following=-1;
    let lastId=0,ads=0,acc=0,last=0,impulse=0,over=false,waiting=false,offline=false;
    const playing=()=>!!(local||replica);
    const active=()=>playing()&&!!view&&!panel&&!inMap&&!over&&!offline;
    const controls=createControls(city,pad,active,shortcut,settings);
    let preview;
    const armory=()=>preview??=createWeaponPreview();
    const ui=createMenu(menu,menuAction,armory),panels=createPanels(overlay,panelAction,armory);
    const map=createTactical(element('tactical'),world,()=>closePanel(true));
    const link=createLink({room:onRoom,state:onState,retry:onRetry,error:onError});
    function notice(text){
        signal.textContent=text;signal.hidden=false;
        clearTimeout(toastTimer);toastTimer=setTimeout(()=>signal.hidden=true,2200);
    }
    function savePlayer(){
        const {name,difficulty,bots,surge,role,hero,address}=model;
        saveLocal('player',{name,difficulty,bots,surge,role,hero,address});
    }
    function refreshMenu(){
        menu.hidden=false;model.sound=settings.volume>0;
        ui.show({...model});
    }
    function showPanel(kind,message=''){
        if(inMap){map.hide();inMap=false;}
        panel=kind;overlay.hidden=false;pad.hidden=true;controls.release();
        panels.show(kind,{v:view,p:player,settings,host:!model.room||model.id===model.room.host,
            lan:!!model.room,message});
        if(playing()&&!replica&&['pause','settings'].includes(kind))music.mode('pause');
    }
    function closePanel(focus=false){
        overlay.hidden=true;overlay.replaceChildren();panel='';
        if(inMap){map.hide();inMap=false;}
        if(playing()){
            music.mode(over?'over':'game');pad.hidden=!active();
            if(focus&&active())controls.capture();
        }
    }
    function resetGame(){
        queued=null;
        if(playing())controls.release();
        local=replica=view=player=hud=null;
        acc=ads=lastId=impulse=0;over=offline=false;
        root.hidden=pad.hidden=hands.hidden=watch.hidden=true;following=-1;
        root.replaceChildren();closePanel();
        signal.hidden=true;music.mode('menu');
    }
    function home(){
        link.leave();resetGame();
        Object.assign(model,{screen:'home',mode:'solo',id:0,busy:false,error:'',room:null});
        refreshMenu();
    }
    function enter(){
        menu.hidden=true;overlay.hidden=true;root.hidden=pad.hidden=false;
        hands.hidden=false;drawHands??=createHands(hands);
        hud=createHUD(root,world);music.mode('game');controls.setLook(player);
        resetMeter();
        stepX=stepY=stepZ=0;
        acc=lastId=ads=impulse=0;over=false;stats.lan=!!replica;
    }
    function single(){
        resetGame();model.id=0;
        const {hero,role,difficulty}=model;
        local=createSession(world,{difficulty,surge:model.surge,seed:crypto.getRandomValues(new Uint32Array(1))[0],
            players:deployTeam([{id:0,name:HEROES[hero].name,hero,role,bot:false}],model.bots)});
        view=local.v;player=view.players[0];enter();controls.capture();
    }
    function onRoom({room,id}){
        const seat=room.players.find(q=>q.id===id);
        Object.assign(model,{room,id,mode:'lan',busy:false,error:'',name:seat.name,hero:seat.hero,
            role:seat.role,bots:room.bots,surge:room.surge,difficulty:room.difficulty});
        if(room.phase==='game'||room.phase==='over'){
            if(!replica||offline){
                resetGame();replica=createReplica(world,id);menu.hidden=true;
                waiting=true;
            }else if(over)showPanel('over');
            return;
        }
        resetGame();model.screen=room.phase;refreshMenu();
    }
    function onState(frame){
        if(!replica)return;
        replica.receive(frame);
        if(waiting){
            view=frame.v;player=view.players.find(p=>p.id===model.id);
            waiting=false;enter();
            if(!document.pointerLockElement&&matchMedia('(pointer:fine)').matches)notice('点击画面控制视角');
        }
    }
    function onRetry(n){
        offline=true;showPanel('disconnect','正在重新连接房主　'+n+' / 9');
    }
    function onError(text,closed){
        if(closed){
            resetGame();Object.assign(model,{mode:'lan',screen:'map',room:null,id:0});
        }
        model.error=text;model.busy=false;
        if(playing())notice(text);else refreshMenu();
    }
    function menuAction(op,data={}){
        music.click();model.error='';
        if(op==='settings')return showPanel('settings');
        if(op==='fullscreen')return fullscreen();
        if(op==='sound'){
            settings.volume=settings.volume?0:.65;music.volume(settings.volume);saveLocal('preferences',settings);
        }else if(op==='solo'||op==='lan'){
            model.mode=op;model.screen='map';
        }else if(op==='create'||op==='join'){
            const here=location.protocol==='file:'?'127.0.0.1:19707':location.host;
            const {hero,role,bots,surge,difficulty}=model;
            model.name=data.name;if(data.address)model.address=data.address;
            savePlayer();model.busy=true;refreshMenu();
            return link.connect(op==='create'?here:data.address,op,{...data,hero,role,bots,surge,difficulty});
        }else if(op==='select'){
            Object.assign(model,data);savePlayer();
            if(model.room)return link.send(op,data);
        }else if(op==='back'){
            if(model.room&&model.screen==='hero'&&model.room.host===model.id)return link.send('back');
            if(model.room||model.busy){
                link.leave();
                Object.assign(model,{room:null,id:0,busy:false,screen:'map'});
            }else if(model.screen==='hero')model.screen='map';
            else return home();
        }else if(model.room){
            if(op==='start')controls.capture();
            return link.send(op);
        }else if(op==='advance')model.screen='hero';
        else if(op==='start')return single();
        refreshMenu();
    }
    function panelAction(op,data){
        if(op==='set'){
            Object.assign(settings,data);saveLocal('preferences',settings);applySettings();
            return;
        }
        music.click();
        switch(op){
        case 'fullscreen':return fullscreen();
        case 'settings':return showPanel('settings');
        case 'buy':return controls.tap('buy:'+data);
        case 'quit':return home();
        case 'again':if(replica)return link.send('again');return single();
        case 'close':
            if(panel==='settings'&&playing())return showPanel('pause');
            closePanel(true);if(!playing())refreshMenu();
        }
    }
    function shortcut(key){
        if(key==='escape'){
            if(panel)panelAction(panel==='over'||panel==='disconnect'?'quit':'close');
            else if(inMap)closePanel(true);
            else if(active())showPanel('pause');
            else if(!playing()&&model.screen!=='home')menuAction('back');
            else return false;
            return true;
        }
        if(panel){
            if(key!=='interact'||panel!=='shop')return false;
            panelAction('close');
            return true;
        }
        if(!view)return false;
        if(inMap){
            if(key==='map')closePanel(true);
            return true;
        }
        if(key==='next'&&following>=0){
            const living=view.players.filter(q=>q.hp>0);
            if(living.length)following=living[(living.findIndex(q=>q.id===following)+1)%living.length].id;
        }else if(key==='pause')showPanel('pause');
        else if(key==='map'){
            inMap=true;pad.hidden=true;controls.release();map.open(view,player);
            if(local)music.mode('pause');
        }else if(key==='stats')stats.show=!stats.show;
        else if(key==='interact'){
            // Rescue/search get the held key. Opening a station consumes
            // this keydown, so finishing a search never opens a menu.
            if(player.pickup){controls.tap('take:'+player.pickup);return true;}
            if(player.interact||!player.shop)return false;
            showPanel('shop');
        }else return false;
        return true;
    }
    function finish(){
        if(over)return;
        over=true;
        // Receiving the same final snapshot after a reload is not a new game.
        if(!view.match||profile.lastMatch!==view.match){
            profile.games++;profile.kills+=player.kills;
            profile.best=Math.max(profile.best,view.cleared);
            profile.lastMatch=view.match;
            saveLocal('profile',profile);
        }
        music.mode('over');showPanel('over');
    }
    worker.onerror=e=>fatal(e.message);
    worker.onmessage=({data:m})=>{
        if(m.type==='error'){rendererReady=false;fatal(m.text);return;}
        if(m.type==='ready'){URL.revokeObjectURL(src);rendererReady=true;return;}
        if(m.type!=='done')return;
        busy=false;
        // Send the most recent camera immediately. The buffer returned by
        // this completion can be reused while the next frame is in flight.
        if(queued){
            const next=queued;queued=null;
            render(next.cam,next.time,next.battle);
        }
        if(m.buffer&&(!actorBuffer||m.buffer.byteLength>actorBuffer.byteLength))actorBuffer=m.buffer;
        if(!boot.hidden){
            boot.hidden=true;refreshMenu();
            if(link.resume())onRetry(1);
        }
        const t=performance.now();
        if(!doneAt)since=t;
        else frameTimes.push(t-doneAt);
        doneAt=t;
        if(t-since>=500){
            stats.fps=Math.round(frameTimes.length*1000/(t-since));
            stats.p95=frameTimes.sort((a,b)=>a-b)[Math.floor(frameTimes.length*.95)];
            since=t;frameTimes.length=0;
        }
        Object.assign(stats,{w:m.w,h:m.h,ms:m.ms,visible:m.visible});
    };
    worker.postMessage({canvas:surface,world,materials},[surface,materials]);
    function render(cam,time,battle){
        if(!rendererReady)return;
        if(busy){queued={cam,time,battle};return;}
        busy=true;
        if(battle)actorBuffer=null;
        worker.postMessage({cam,time,battle,aspect:innerWidth/Math.max(1,innerHeight),
            h:Math.round(innerHeight*devicePixelRatio*settings.quality),auto:settings.auto},
            battle?[battle.actors.buffer]:[]);
    }
    function frame(now){
        const dt=Math.min(.1,(now-(last||now))*.001);last=now;
        if(!playing()||!view){
            const scene=model.screen==='home'?[0,11.7,-100.1,.13,-.26]:
                model.screen==='map'?[0,2.3,-253,-.07,-.03]:[1,2.05,9,Math.PI,.03];
            const [x,y,z,yaw,pitch]=scene;
            render({x,y,z,yaw,pitch,fov:1.05},now*.001);
            requestAnimationFrame(frame);return;
        }
        const pause=over||offline||local&&(inMap||panel==='pause'||panel==='settings');
        const [dx,dy]=controls.tick(dt);
        const predicted=[];
        if(!pause){
            acc+=dt;
            while(acc>=1/60){
                const cmd=controls.sample();
                const body=local?player:replica.predictedPlayer;
                const {x,y,z}=body;
                if(local)local.step({0:cmd});
                else {
                    const shot=replica.predict(cmd);
                    if(shot)predicted.push(shot);
                    link.send('input',cmd);
                }
                stepX=body.x-x;stepY=body.y-y;stepZ=body.z-z;
                acc-=1/60;
            }
        }
        const snapshot=local?{v:local.v,actors:actorData(local.enemies,actorBuffer)}:replica.visible(actorBuffer);
        actorBuffer=snapshot.actors.buffer;
        view=snapshot.v;player=view.players.find(q=>q.id===model.id);
        const events=view.events.filter(e=>e.id>lastId);
        const feedback=replica?predicted:events;
        for(const ev of events){
            lastId=ev.id;
            if(replica)feedback.push(replica.confirmed(ev)?{...ev,confirmed:true}:ev);
        }
        for(const ev of feedback)if(ev.pid===model.id){
            if(ev.type==='shot'&&!ev.confirmed)controls.recoil(ev);
            if(ev.type==='hurt')impulse=.028;
        }
        if(view.phase==='over')finish();
        if(panel==='shop'&&!player.shop)closePanel();
        const spectate=player.respawn>0&&!over&&view.players.some(q=>q.hp>0);
        const target=spectate?(view.players.find(p=>p.id===following&&p.hp>0)||
            view.players.find(p=>p.hp>0)||player):player;
        if(spectate){
            following=target.id;
            if(watch.dataset.id!==String(target.id))watch.dataset.id=target.id;
            const label='观战　'+target.name+'　·　空格切换　·　'+Math.ceil(player.respawn)+' 秒后在附近复活';
            if(watch.textContent!==label)watch.textContent=label;
        }else if(!spectate&&following>=0){
            controls.setLook(player);following=-1;
        }
        watch.hidden=!spectate||!!panel||inMap;
        const aim=target.aim&&target.hp>0;
        ads+=((aim?1:0)-ads)*(1-Math.exp(-18*dt));
        impulse*=Math.exp(-12*dt);
        const eyes=spectate?target:controls.angle;
        const current={...target,yaw:eyes.yaw,pitch:eyes.pitch};
        // Interpolate only the last completed movement step. Never delay
        // mouse look, replay a respawn or smooth a server correction twice.
        if(pause||spectate||!player.hp||stepX*stepX+stepY*stepY+stepZ*stepZ>.64){
            stepX=stepY=stepZ=0;
        }else{
            const back=1-acc*60;
            current.x-=stepX*back;current.y-=stepY*back;current.z-=stepZ*back;
        }
        const fov=settings.fov*Math.PI/180*(1-ads*(target.gun===3?.48:.27));
        const cam={x:current.x,y:current.y+(target.hp>0?1.66:1),z:current.z,
            yaw:eyes.yaw,pitch:eyes.pitch+(settings.shake?impulse*Math.sin(now*.056):0),fov};
        stats.fov=2*Math.atan(Math.tan(fov*.5)*Math.max(1,1.18*innerHeight/innerWidth));
        stats.ping=link.ping;stats.actors=snapshot.actors;
        if(active()&&current.hp>0&&!current.hook){
            const target=aimHook((local||replica).trace,current);
            if(target.index>=0)current.hookRange=target.distance;
        }
        hud(view,current,events,ads,dt,stats);
        hands.hidden=target.hp<=0||inMap||over;
        if(!hands.hidden)cam.muzzle=drawHands(current,pause?0:dt,feedback,ads,dx,dy);
        if(inMap)map.tick(view,spectate?player:current,snapshot.actors);
        if(panel)panels.update(view,player,events);
        if(!pause)music.tick(view,current,feedback,dt,snapshot.actors);
        render(cam,view.time,{v:view,actors:snapshot.actors,self:target.id});
        requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
}
launch().catch(fatal);
