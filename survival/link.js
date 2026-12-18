function createLink(callbacks){
    let ws,auth,timeout,retry,tries=0,server,ping=0;
    const stored='undertow.room';
    function save(value){
        auth=value;
        try{if(value)sessionStorage.setItem(stored,JSON.stringify(value));else sessionStorage.removeItem(stored);}catch{}
    }
    function send(op,data){
        if(ws?.readyState!==1)return false;
        ws.send(JSON.stringify({op,...data}));return true;
    }
    function close(){
        clearTimeout(timeout);clearTimeout(retry);
        ws?.close();ws=null;
    }
    function leave(){
        send('leave');close();save(null);tries=0;
    }
    function fail(text){
        close();save(null);callbacks.error(text,true);
    }
    function validate(raw){
        const m=raw.trim().replace(/^(https?|wss?):\/\//i,'').replace(/\/$/,'').match(/^([\d.]+|localhost)(?::(\d+))?$/);
        if(!m)return;
        const host=m[1]==='localhost'?'127.0.0.1':m[1],port=+(m[2]||19707);
        const ip=host.split('.');
        if(ip.length!==4||ip.some(n=>String(Number(n))!==n||Number(n)>255)||port<1||port>65535)return;
        if(!/^(?:127\.|10\.|192\.168\.|172\.(?:1[6-9]|2\d|3[01])\.|169\.254\.|100\.(?:6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.)/.test(host))return;
        return host+':'+port;
    }
    function connect(addr,op,data){
        close();
        server=validate(addr);
        if(!server)return fail('请输入局域网主机的 IPv4 地址和端口');
        let socket;
        try{socket=ws=new WebSocket('ws://'+server+'/ws');}
        catch{return fail('浏览器无法连接主机，请使用局域网启动器');}
        socket.binaryType='arraybuffer';
        timeout=setTimeout(()=>{if(ws===socket)socket.close();},5500);
        socket.onopen=()=>{if(ws===socket)send(op,{...data,protocol:FRAME_MAGIC});};
        socket.onmessage=({data})=>{
            if(ws!==socket)return;
            if(typeof data!=='string'){
                let frame;
                try{frame=decodeState(data);}catch{return fail('未能读取房主的对局，请使用相同版本');}
                callbacks.state(frame);return;
            }
            const m=JSON.parse(data);
            if(m.op==='room'){
                if(m.protocol!==FRAME_MAGIC){
                    send('leave');
                    return fail('局域网版本不一致，请全部使用同一份游戏包');
                }
                clearTimeout(timeout);tries=0;
                save({server,code:m.room.code,token:m.token});
                callbacks.room(m);
            }else if(m.op==='error'){
                if(!auth||op==='resume'&&timeout!==null&&tries)fail(m.text);
                else callbacks.error(m.text,false);
            }else if(m.op==='pong')ping=performance.now()-m.t;
        };
        socket.onclose=e=>{
            if(ws!==socket)return;
            clearTimeout(timeout);
            if(e.code===4001)return fail('该席位已在另一窗口恢复');
            if(!auth)return fail(op==='create'?'请先双击「启动断潮联机.cmd」，再创建房间':'连接失败，请确认主机地址与局域网权限');
            if(++tries>9)return fail('无法重新连接房主');
            callbacks.retry(tries);
            retry=setTimeout(()=>connect(auth.server,'resume',{code:auth.code,token:auth.token}),Math.min(3500,tries*550));
        };
    }
    function resume(){
        try{auth=JSON.parse(sessionStorage.getItem(stored));}catch{}
        if(!auth)return false;
        tries=1;connect(auth.server,'resume',{code:auth.code,token:auth.token});return true;
    }
    setInterval(()=>{if(auth)send('ping',{t:performance.now()});},1500);
    return {send,connect,resume,leave,get ping(){return ping;}};
}

// Local inputs are sampled at 60 Hz. Reconcile against the server's input
// acknowledgement without applying an old mouse angle to the local camera.
function createReplica(world,id){
    const solids=defenceObjects(world.objects),motion=createMotion(solids),trace=createTrace(solids);
    const history=[],pending=[],step=1/60;
    const replayCuts=createBreachReplay(world.objects,null,motion,trace);
    let current,seq=0,local,broken=0;
    let last=0,clock,offset,jitter=0,ox=0,oy=0,oz=0;
    const frames=[];
    function apply(cmd){
        if(moveSurvivor(motion,trace,local,cmd,step))return false;
        return local.hp>0&&predictTrigger(local,cmd,step);
    }
    function receive(frame){
        const v=frame.v,old=local;
        const phase=v.time-performance.now()*.001;
        // Estimate the fastest recent path. Reserve more interpolation
        // time only when arrivals bunch up, then ease back towards 50 ms.
        if(!current||v.time-current.v.time>.18||Math.abs(phase-offset)>.4){
            frames.length=0;offset=phase;jitter=0;clock=undefined;
        }
        offset=Math.max(phase,offset-.0001);
        jitter=Math.min(.085,Math.max(0,jitter-.00045,offset-phase-.003));
        const reuse=frames.length===6?frames.shift():null;
        const slots=reuse?.slots||new Uint32Array(32768);
        for(let j=0;j<frame.actors.length;j+=10)slots[frame.actors[j]&32767]=j;
        frames.push({frame,slots});
        current=frame;
        while(broken<v.broken.length){
            const id=v.broken[broken++];
            motion.update(world.objects[id],[]);
            trace.remove(id);
        }
        replayCuts(v.cuts);
        const player=v.players.find(p=>p.id===id);
        local={...player,reserves:player.reserves.slice()};
        if(!old||!local.hp||!old.hp){
            // A final shot and a knockdown may arrive in the same snapshot.
            // Keep its sequence until the event loop acknowledges it.
            history.length=0;ox=oy=oz=0;
        }else{
            while(history.length&&history[0].seq<=local.seq)history.shift();
            for(const i of history)apply(i);
            // Only blend sub-metre prediction corrections. Never drift through
            // a wall after respawn, a prolonged disconnect or a teleport.
            ox+=old.x-local.x;oy+=old.y-local.y;oz+=old.z-local.z;
            if(ox*ox+oy*oy+oz*oz>.64)ox=oy=oz=0;
        }
    }
    function predict(cmd){
        cmd.seq=++seq;
        history.push(cmd);if(history.length>24)history.shift();
        // After 250 ms without an input acknowledgement, let the host
        // resume feedback. It may already have stopped held input.
        if(!apply(cmd)||(seq-local.seq>15&&!cmd.actions?.includes('fire')))return;
        // Replaying an older snapshot can move a discharge to another input
        // tick. The weapon and shot number stay the same, even across reloads.
        const {gun,shotNumber}=local;
        if(pending.some(a=>a.gun===gun&&a.shotNumber===shotNumber&&seq-a.seq<=24))return;
        const shot={type:'shot',pid:id,gun,seq,shotNumber,x:local.x,y:local.y+1.66,z:local.z};
        pending.push(shot);
        if(pending.length>16)pending.shift();
        return shot;
    }
    function confirmed(ev){
        if(ev.pid!==id||ev.type!=='shot'||ev.drone)return false;
        const n=pending.findIndex(a=>a.gun===ev.gun&&a.shotNumber===ev.shotNumber);
        if(n<0)return false;
        pending.splice(n,1);
        return true;
    }
    function blendPose(from,to,t){
        // Never extrapolate into another action, or blend a crouch into a roar.
        if(Math.fround(t)>=1)return to;
        const action=from|0;
        if(action!==(to|0))return from;
        if((action===1||action===8)&&from-to>.5){
            const phase=from-action+(to+1-from)*t;
            return action+Math.min(.999,phase%1);
        }
        return from+(to-from)*t;
    }
    function visible(buffer){
        const {actors:a,v}=current;
        const now=performance.now(),dt=Math.min(.1,(now-last)/1000);
        last=now;
        const target=Math.min(v.time+.013,now*.001+offset-.05-jitter);
        if(clock===undefined||target-clock>.16)clock=target;
        else clock=Math.max(clock,Math.min(v.time+.013,clock+dt+Math.max(-dt*.2,Math.min(dt*.2,(target-clock-dt)*.24))));
        let i=frames.length-1;
        while(i>1&&frames[i-1].frame.v.time>clock)i--;
        const left=frames[i-1],right=frames[i],previous=left?.frame,next=right.frame;
        const gap=previous?next.v.time-previous.v.time:0;
        const t=gap>0?Math.max(0,Math.min(1.26,(clock-previous.v.time)/gap)):1;
        const old=previous?.actors,newer=next.actors;
        const b=new Float32Array(buffer?.byteLength>=a.byteLength?buffer:
            new ArrayBuffer(Math.ceil(a.length/2560)*10240),0,a.length);
        b.set(a);
        if(old&&(t!==1||next!==current)){
            for(let j=0;j<b.length;j+=10){
                const id=a[j],key=id&32767,k=left.slots[key],m=next===current?j:right.slots[key];
                if(old[k]!==id||newer[m]!==id)continue;
                b[j+1]=old[k+1]+(newer[m+1]-old[k+1])*t;
                b[j+2]=old[k+2]+(newer[m+2]-old[k+2])*t;
                b[j+3]=old[k+3]+(newer[m+3]-old[k+3])*t;
                const angle=newer[m+4]-old[k+4];
                b[j+4]=old[k+4]+(angle-2*Math.PI*Math.round(angle/(2*Math.PI)))*t;
                if(old[k+9]>=1||newer[m+9]>=1||a[j+9]>=1)
                    b[j+9]=blendPose(old[k+9],newer[m+9],t);
            }
        }
        const decay=Math.exp(-dt*21);
        ox*=decay;oy*=decay;oz*=decay;
        const players=v.players.map(p=>{
            if(p.id===id)return {...local,x:local.x+ox,y:local.y+oy,z:local.z+oz};
            const q=previous?.v.players.find(o=>o.id===p.id),r=next.v.players.find(o=>o.id===p.id);
            if(!q||!r||q.hp<=0||r.hp<=0||p.hp<=0)return p;
            const angle=r.yaw-q.yaw;
            return {...p,x:q.x+(r.x-q.x)*t,y:q.y+(r.y-q.y)*t,z:q.z+(r.z-q.z)*t,
                yaw:q.yaw+(angle-2*Math.PI*Math.round(angle/(2*Math.PI)))*t,pitch:q.pitch+(r.pitch-q.pitch)*t};
        });
        return {v:{...v,time:Math.max(v.time,clock+.05),players},actors:b};
    }
    return {receive,predict,visible,confirmed,trace,get predictedPlayer(){return local;}};
}
