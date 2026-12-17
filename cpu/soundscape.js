// One mix per page. All envelopes run on the audio clock, including when the
// renderer is reusing a stationary view. No timers or external audio assets.
function createSoundscape(ctx,fires){
    const rand=(a,b)=>a+Math.random()*(b-a);
    function gain(out,level){
        const g=ctx.createGain();
        g.gain.value=level;g.connect(out);
        return g;
    }
    function pan(out,x){
        const p=ctx.createStereoPanner();
        p.pan.value=x;p.connect(out);
        return p;
    }
    function band(out,hz,q,type='bandpass'){
        const f=ctx.createBiquadFilter();
        f.type=type;f.frequency.value=hz;f.Q.value=q;f.connect(out);
        return f;
    }
    const trim=.8,master=gain(ctx.destination,trim);
    const mix=ctx.createDynamicsCompressor();
    mix.threshold.value=-12;mix.knee.value=7;mix.ratio.value=8;
    mix.attack.value=.003;mix.release.value=.13;mix.connect(master);
    const room=band(mix,9400,-3,'lowpass');
    const reflection=gain(room,.11),wall=ctx.createDelay(.2);
    wall.delayTime.value=.106;
    room.connect(wall).connect(band(reflection,820,.73));

    // Independent offsets and rates prevent the wind, embers and crowd
    // from pulsing in unison. Only the six persistent beds loop.
    const noise=ctx.createBuffer(1,ctx.sampleRate*5,ctx.sampleRate);
    const samples=noise.getChannelData(0);
    for(let i=0;i<samples.length;i++)samples[i]=rand(-1,1);
    function air(out,hz,q,rate,level){
        const volume=gain(out,level),filter=band(volume,hz,q);
        const src=ctx.createBufferSource();
        src.buffer=noise;src.loop=true;src.playbackRate.value=rate;
        src.connect(filter);src.start(0,rand(0,5));
        return {level:volume.gain,frequency:filter.frequency};
    }
    const outside=gain(room,0);
    const wind=[-1,1].map(side=>air(pan(outside,side*.76),290,1.05,1+side*.086,0));
    const bass=air(room,69,.75,.76,0);
    const flame=pan(outside,0),fire=air(flame,154,.68,.69,0);
    const rush=pan(outside,0),feet=air(rush,92,.67,.57,0),voices=air(rush,421,1.37,.87,0);

    const live=new Set();
    function one(src,out,at,level,life,rise){
        const env=gain(out,0);
        env.gain.setValueAtTime(0,at);
        env.gain.linearRampToValueAtTime(level,at+rise);
        env.gain.exponentialRampToValueAtTime(.00001,at+life);
        src.connect(env);
        live.add(src);src.onended=()=>live.delete(src);
        src.start(at,src.buffer?rand(0,2):0);src.stop(at+life);
    }
    function hiss(out,at,hz,level,life,q=.79,rise=.002){
        const src=ctx.createBufferSource();
        src.buffer=noise;
        one(src,band(out,hz,q),at,level,life,rise);
    }
    function tone(out,at,hz,end,level,life,rise=.005,type='sine'){
        const src=ctx.createOscillator();src.type=type;
        src.frequency.setValueAtTime(hz,at);
        src.frequency.exponentialRampToValueAtTime(end,at+life*.66);
        one(src,out,at,level,life,rise);
    }
    let muted=false,paused=false,previous,pace=0,side=1;
    let clank=ctx.currentTime+rand(2,6),siren=ctx.currentTime+rand(8,15),growl=0,ember=0;
    function gate(){
        const t=ctx.currentTime,off=paused||muted;
        master.gain.cancelScheduledValues(t);
        master.gain.setTargetAtTime(off?0:trim,t,off?.005:.035);
        if(off){
            master.gain.setValueAtTime(0,t+.05);
            for(const src of live)src.stop(t+.04);
            previous=null;pace=0;
        }
    }
    function mute(value){if(muted!==value){muted=value;gate();}}

    function walk(p,fly,t,below){
        // Stride follows actual ground travel. A teleport, flight or a
        // discontinuity in the frame stream never generates a footstep.
        if(!fly && p.grounded!==false && previous){
            const dt=t-previous.t,d=Math.hypot(p.x-previous.x,p.z-previous.z);
            if(dt>0 && dt<.35 && d<12*dt+.18 && Math.abs(p.y-previous.y)<.65){
                const velocity=Math.min(10,d/dt);
                pace+=d/(1.18+.164*velocity);
                if(pace>=1){
                    pace-=1;side=-side;
                    const foot=pan(room,.15*side),weight=.54+.056*velocity;
                    const hard=below || p.y>2;
                    tone(foot,t,rand(101,127),46,.085*weight,.115);
                    hiss(foot,t,hard?510:286,.41*weight,.118);
                    hiss(foot,t+.042,rand(1200,2300),.122*weight,.14);
                    if(hard)tone(foot,t+.004,368,334,.031,.153);
                    else hiss(foot,t+.084,rand(2300,4150),.044,.062);
                }
            }else pace=0;
        }else pace=0;
        previous=fly||p.grounded===false?null:{x:p.x,y:p.y,z:p.z,t};
    }

    function update(p,fly,stop=false){
        if(paused!==stop){paused=stop;gate();}
        if(!p||paused||muted)return;
        const t=ctx.currentTime,below=p.y< -1.8;
        const set=(a,v,s=.16)=>a.setTargetAtTime(v,t,s);
        const gust=.51+.24*Math.sin(.48*t)+.17*Math.sin(1.23*t)+.08*Math.sin(2.78*t);
        const rightX=Math.cos(p.yaw),rightZ=-Math.sin(p.yaw);
        const bearing=(x,z)=>(rightX*x+rightZ*z)/Math.hypot(x,z,2);
        if(!previous || below!==(previous.y< -1.8)){
            set(outside.gain,below?.13:1);
            set(room.frequency,below?1680:9400);
            set(reflection.gain,below?.46:.11);
        }
        set(bass.level,(below?.32:.18)+.09*gust);
        for(let i=0;i<2;i++){
            const lift=gust+.13*Math.sin(t*1.31+3*i);
            set(wind[i].frequency,209+lift*312,.52);
            set(wind[i].level,.037+.089*lift,.33);
        }
        if(t>=clank){
            clank=t+rand(7,19);
            const iron=pan(room,rand(-.75,.75)),hz=rand(276,439);
            tone(iron,t,hz,hz*.976,.017,1.21);
            tone(iron,t,hz*2.67,hz*2.6,.008,.55);
            hiss(iron,t+.068,1120,.071,.41);
        }
        if(t>=siren){
            siren=t+rand(24,47);
            const far=pan(outside,rand(-.6,.6));
            for(const partial of [1,1.007,2]){
                tone(far,t,289*partial,448*partial,.009/partial,5.4,2);
                tone(far,t+2.47,443*partial,231*partial,.007/partial,5.1,.82);
            }
        }
        let heat=0,direction=0;
        for(const [x,y,z,r] of fires){
            const dx=x-p.x,dz=z-p.z;
            const k=r/(1+(dx*dx+dz*dz+(y-p.y)**2)*.014);
            heat+=k;direction+=k*k*bearing(dx,dz);
        }
        set(flame.pan,.84*direction/(.01+heat*heat),.072);
        heat=Math.min(1,heat);
        set(fire.level,heat*rand(.33,.54),.076);
        if(t>=ember && heat>.08){
            ember=t+rand(.06,.21);
            for(let k=0;k<3;k++)hiss(flame,t+rand(0,.106),rand(925,4800),heat*rand(.05,.24),rand(.01,.08),.81,.0006);
        }
        // The crowd fills the section between the gate and both ramps.
        const dx=-p.x,dz=Math.max(-150,Math.min(-105,p.z))-p.z;
        const mass=1/(1+(dx*dx+dz*dz+p.y*p.y)*.0023);
        set(rush.pan,.64*bearing(dx,dz),.08);
        set(feet.level,mass*rand(.56,.9),.08);
        set(voices.level,mass*rand(.17,.31));
        set(voices.frequency,rand(278,580),.24);
        if(t>=growl && mass>.07){
            growl=t+rand(.29,1.11);
            const mouth=pan(outside,rand(-.69,.69));
            const pitch=rand(66,168),life=rand(.55,1.54);
            tone(band(mouth,rand(370,590),2.4),t,pitch,pitch*.54,mass*.168,life,.13,'sawtooth');
            hiss(mouth,t,rand(820,1140),mass*.32,life,3,.14);
        }
        walk(p,fly,t,below);
    }

    // Route impacts through the same compressor and mute gate as the street.
    function crash({glass,kind}){
        if(paused||muted)return;
        const time=ctx.currentTime;
        const large=kind==='shed';
        for(let i=0;i<5;i++){
            const at=time+i*(large?.12:.047);
            const hz=i?(glass?rand(3600,8400):rand(470,1570)):270;
            const src=ctx.createBufferSource();
            src.buffer=noise;
            src.playbackRate.value=rand(.7,1.25);
            one(src,band(room,hz,.85,i?'bandpass':'lowpass'),at,i?.23/i:.54,(large?.74:.39)-i*.04,.002);
        }
    }
    return {update,crash,mute};
}
