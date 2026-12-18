// Procedural harbour score and effects. Bake short mono samples once and
// place voices at playback time, so a burst never creates a synth per shot.
function createSound(){
    const hz=24000, tau=Math.PI*2, {sin,cos,exp,pow,min,max}=Math;
    const sounds={}, recipes=new Map(), voices=new Map();
    let ctx,master,stage,far,clock,warmId,modeName='menu',level=.8;
    let step=0,nextBeat=0,nextHorn=0,danger=0,heavy=false;
    let phase,wave,count,ground,foot=0,ready,charged,wasDown=false,reloading=0;
    let motor,sawing=0;
    const until=new Map();
    const roll=(a,b)=>a+Math.random()*(b-a);
    const clamp=(x,a,b)=>max(a,min(b,x));
    // Audible radius, close level and minimum gap between matching attacks.
    const threats=[null,[62,.34,.42],[24,.50,.16],[38,.51,.26],
        [28,.51,.25],[22,.44,.22],[20,.67,.24]];
    // In GUNS order. Low resonance, length, slap, spray, close level,
    // and the uneven secondary contacts in milliseconds.
    const impacts=[
        [109,.149,.76,.55,.52,[12,26,51]],              // compact double thwack
        [154,.085,.94,.38,.43,[8,23]],                  // short, bright patter
        [ 76,.225,.73,.97,.70,[5,9,17,25,38,58,83,116]], // broad tearing burst
        [ 94,.197,1.35,.69,.64,[21,47,65,90]],          // snap, space, wet tail
        [ 68,.151,.53,.65,.61,[11,17,36,56]],           // low, dense punch
        [132,.128,.45,.82,.49,[18,42]]                  // rounded pop
    ];

    function bake(key,length,fn){
        recipes.set(key,{length,fn});
    }
    function sample(key){
        if(sounds[key])return sounds[key];
        const {length,fn}=recipes.get(key);
        recipes.delete(key);
        const n=Math.ceil(hz*length);
        const buf=new AudioBuffer({numberOfChannels:1,length:n,sampleRate:hz}),data=buf.getChannelData(0);
        let peak=.001;
        for(let i=0;i<n;i++){
            const v=fn(i/hz,i)*min(1,i/12,(n-i)/150);
            data[i]=v;
            peak=max(peak,Math.abs(v));
        }
        for(let i=0;i<n;i++)data[i]/=peak;
        sounds[key]=buf;
        return buf;
    }
    // Spread sample generation across the loading screen. A very early
    // interaction only needs to render its own clip synchronously.
    function warm(){
        const deadline=performance.now()+6;
        while(recipes.size&&performance.now()<deadline)sample(recipes.keys().next().value);
        if(recipes.size)warmId=setTimeout(warm,6);
    }
    function bakeBank(){
        // Articulated attack, low chest pulse, bright snap, reflected tail.
        const reports=[
            [117,.28,.57,.18],[165,.17,.71,.30],[83,.52,.49,.54],
            [91,.58,.82,.24],[73,.42,.36,.21],[193,.26,.83,.14]
        ];
        reports.forEach(([pitch,tail,edge,crack],gun)=>{
            let low=0,mid=0;
            bake('shot'+gun,tail+.08,(t,i)=>{
                const n=roll(-1,1);
                low+=.068*(n-low);
                mid+=edge*(n-mid);
                const pulse=sin(tau*pitch*(t*.59+.012*(1-exp(-105*t))));
                const pop=(n-mid)*2.5*exp(-t*180);
                const body=(pulse*.62+mid*.8+low*1.8)*exp(-t*12/tail);
                const slap=(mid-low)*crack*exp(-t*38);
                const echo=(low*2+mid*.18)*exp(-t*4/tail);
                const metal=i>1040&&i<1660?(n-mid)*.21*sin((i-1040)*.005):0;
                return Math.tanh((pop+body+slap+echo+metal)*1.9);
            });
        });
        // A brief cloth slap, a damped downward pressure pulse and a
        // ragged series of liquid transients. Vary the shape as well as
        // playback rate so repeated hits do not replay one identical click.
        function contact(key,pitch,span,slap,spray,accents){
            const drops=accents.map(ms=>[ms*.001*roll(.9,1.1),roll(510,1480),roll(.64,1.1)]);
            let low=0,mid=0,high=0;
            bake(key,span,t=>{
                const n=roll(-1,1);
                high+=.81*(n-high);
                mid+=.24*(n-mid);
                low+=.057*(mid-low);
                const pulse=sin(tau*pitch*(t*.72+.008*(1-exp(-173*t))));
                const mass=(.66*pulse+2.1*low+.62*(mid-low))*exp(-6*t/span);
                const snap=(high-low)*slap*exp(-164*t);
                let wet=0;
                for(let i=0;i<drops.length;i++){
                    const drop=drops[i],u=t-drop[0];
                    if(u<0||u>.028)continue;
                    const pop=sin(tau*drop[1]*(u+.002*(1-exp(-525*u))));
                    wet+=drop[2]*exp(-189*u)*(.48*pop+mid-low+.36*(high-mid));
                }
                return Math.tanh((mass+snap+wet*spray)*1.58);
            });
        }
        impacts.forEach(([pitch,span,slap,spray,,accents],gun)=>{
            for(let k=0;k<2;k++)contact('flesh'+gun+k,pitch,span,slap,spray,accents);
        });
        contact('crack',296,.099,2.06,.89,[3,7,14,23,41]);
        contact('thud',89,.192,.69,.34,[12,27,44]);
        contact('tear',127,.184,.52,1.25,[6,12,23,31,48,72,95]);
        contact('bone',183,.27,1.7,.88,[4,12,30,52,69,107,142,199]);
        contact('collapse',71,.70,.32,.54,[25,73,108,177,205,241,318,366,435,521]);
        contact('rupture',65,.42,.96,1.53,[4,13,21,26,35,48,69,98,115,152,193,230]);
        let deep=0,wash=0;
        bake('blast',1.55,t=>{
            const n=roll(-1,1);
            wash+=.055*(n-wash);
            deep+=.024*(wash-deep);
            return Math.tanh(6*deep+1.3*wash+n*exp(-40*t)+.7*sin(210*t+7*(1-exp(-120*t)))*exp(-9*t))*exp(-2.35*t);
        });
        // The scatter round has a second, spatial report at the detonation.
        // A short drop in pitch, then a delayed wash of displaced air.
        let shell=0,air=0;
        bake('detonate',.89,t=>{
            const n=roll(-1,1);
            shell+=.115*(n-shell);
            air+=.018*(shell-air);
            const pressure=sin(tau*(48*t+1.21*(1-exp(-72*t))));
            const split=(n-shell)*exp(-102*t)+(shell*2.1+.87*pressure)*exp(-14*t);
            const tail=4.2*air*exp(-5*t)*min(1,t*27);
            return Math.tanh(1.58*split+tail);
        });
        // Several irregular secondary contacts within a single voice.
        // A bursting window should not allocate one audio node per shard.
        function fragments(key,span,n,cut,frequency,decay){
            const chips=Array.from({length:n},(_,i)=>[i?roll(.018,.81*span):0,
                frequency*roll(.69,1.58),i?roll(.16,.58):1]);
            let smooth=0;
            bake(key,span,t=>{
                const s=roll(-1,1);
                smooth+=cut*(s-smooth);
                let sum=0;
                for(const [start,hz,g] of chips){
                    const age=t-start;
                    if(age>=0 && age<6/decay)
                        sum+=g*(smooth*2+sin(tau*hz*age))*exp(-age*decay);
                }
                return sum;
            });
        }
        fragments('shatter',.54,20,.39,3540,53);
        fragments('splinter',.26,6,.22,415,75);
        fragments('gravel',.29,10,.51,1094,122);
        bake('dent',.38,t=>(sin(3105*t)+sin(5026*t)+.53*sin(8170*t))*exp(-16*t)+roll(-2,2)*exp(-136*t));
        function noise(key,length,cut,edge,freq){
            let low=0,high=0;
            bake(key,length,t=>{
                const n=roll(-1,1);
                low+=cut*(n-low);
                high+=edge*(n-high);
                const hit=freq?.13*sin(tau*freq*(t+.005*(1-exp(-110*t)))):0;
                return (high-low+hit)*exp(-5*t/length);
            });
        }
        noise('step',.18,.027,.22,104);
        noise('coat',.27,.13,.47,0);
        noise('click',.064,.54,.88,1700);
        noise('bolt',.117,.44,.96,703);
        noise('impact',.15,.11,.57,147);
        noise('crumple',.34,.35,.97,0);
        noise('drum',.53,.019,.077,58);
        noise('snare',.29,.22,.65,195);
        let draft=0,airflow=0;
        bake('sweep',.237,t=>{
            const n=roll(-1,1);
            draft+=.035*(n-draft);
            airflow+=(.37-.96*t)*(n-airflow);
            return (airflow-draft)*exp(-328*(t-.103)**2);
        });
        // Motor, gear whine and chain chatter. All tones repeat in half a second.
        function chain(t){
            const a=tau*122*t+.48*sin(tau*14*t)+.26*sin(tau*6*t);
            const teeth=.26*sin(a*7)+.12*sin(a*13)+roll(-.46,.46);
            return Math.tanh(.54*sin(a)+.32*sin(2*a)+teeth*(.78+.34*sin(a)));
        }
        bake('saw',.5,chain);
        bake('sawTap',.158,t=>chain(t)*min(1,t*65,(.158-t)*24));
        // A short cable ratchet and the descending tail of a high-energy shot.
        bake('reel',.62,t=>{
            const ratchet=sin(tau*(36*t+44*t*t));
            return (.36*sin(tau*(240*t+390*t*t))+roll(-.75,.75))*
                (.37+.63*ratchet**6)*min(1,t*50,(.62-t)*6);
        });
        bake('arc',1.04,t=>{
            const tone=tau*(86*t+29*(1-exp(-18*t)));
            return (sin(tone)+.38*sin(1.5*tone)+roll(-.6,.6)*sin(59*t))*exp(-3.8*t);
        });
        bake('beat',.22,t=>sin(275*t+3*sin(18*t))*exp(-21*t));
        bake('ring',.30,t=>(sin(7540*t)+.7*sin(12330*t)+.31*sin(18708*t))*exp(-15*t));
        bake('ping',.20,t=>sin(2936*t+1.1*sin(5983*t)*exp(-57*t))*exp(-20*t));
        bake('siren',1.64,t=>{
            const a=tau*(268*t-27*t*t+3*sin(8*t));
            return (sin(a)+.42*sin(a*1.49)+.19*sin(a*2)) *min(1,t*12)*exp(-1.9*t);
        });
        bake('horn',3.5,t=>(sin(579*t)+sin(856*t)+.66*sin(1150*t)+.31*sin(1748*t))*min(1,t*3)*min(1,(3.5-t)*.67));
        bake('bell',2.15,t=>(sin(1382*t)+.65*sin(2783*t)*exp(-3*t)+.37*sin(4187*t)*exp(-6*t))*exp(-2.4*t));
        bake('pad',4.6,t=>{
            const a=345.58*t;
            return (sin(a)+.77*sin(1.004*a)+.59*sin(1.498*a)+.25*sin(a*2+.31*sin(3*t))+.13*sin(a*3))*min(t*2,1)*min(1,(4.6-t)*.56);
        });
        bake('bass',.55,t=>(sin(t*345.58)+.32*sin(691*t)+.14*sin(1037*t))*min(1,t*42)*exp(-6*t));
        let wind=0,foam=0;
        bake('wind',5.75,t=>{
            const n=roll(-1,1);
            wind+=.014*(n-wind);
            foam+=.22*(n-foam);
            return (wind+foam*.08)*(.75+.17*sin(t*2)+.08*cos(t*4))*min(1,t*2,(5.75-t)*2);
        });
        // Irregular pulses through three vocal formants. Each call has a
        // separate contour. The same voices slowed down form the distant pack.
        // The three attack voices sweep up, snap down or grunt twice.
        for(let k=0;k<6;k++){
            const length=[1.26,.79,1.59,1,.30,.50][k],f=[83,153,204,243,195,68][k];
            let a=0,last=0;
            function formant(freq,damp){
                let p=0,q=0;
                const c=2*damp*cos(tau*freq/hz);
                return x=>{
                    const y=(1-damp)*x+c*p-damp*damp*q;
                    q=p;p=y;
                    return y;
                };
            }
            const throat=k<3?k:5-k;
            const f1=formant(460+throat*104,.975),f2=formant(930+throat*235,.962),f3=formant(1950+throat*430,.928);
            bake(k<3?'cry'+k:'threat'+(k-2),length,t=>{
                const u=t/length;
                const contour=k===3?.68+.73*u:k===4?1.61-u:k===5?.92+.18*sin(12*u):.75+sin(3.7*u)*.4;
                a+=tau*f/hz*(contour+.06*sin(46*t)+.07*sin(78*t)+roll(-.065,.065));
                const pulse=Math.tanh(sin(a)*4);
                const air=pulse-last+roll(-.27,.27);
                last=pulse;
                const envelope=k===5?.13+.87*Math.abs(sin(tau*u)):min(1,u*10,(1-u)*3);
                return Math.tanh(f1(air)*9+f2(air)*6+f3(air)*3)*envelope*(.83+.17*sin(91*t));
            });
        }
        // Throat clearing, claws on the ledge and a sac filling under
        // pressure. The hiss on landing is distinct from the launch cue.
        let throat=0,scrape=0,sac=0;
        bake('threat4',.65,t=>{
            const n=roll(-1,1);
            throat+=.21*(n-throat);
            const gulp=sin(704*t+4*sin(75*t))*(.6+.4*sin(53*t));
            return (throat+.46*gulp)*exp(-4*t)+(n-throat)*.67*exp(-22*(t-.41)**2);
        });
        bake('threat5',.38,t=>{
            const n=roll(-1,1);
            scrape+=.31*(n-scrape);
            const grab=exp(-29*t)+.73*exp(-43*Math.abs(t-.19));
            return (n-scrape+.46*sin(5260*t+sin(82*t))+sin(1120*t))*grab;
        });
        bake('threat6',.85,t=>{
            const n=roll(-1,1);
            sac+=.08*(n-sac);
            const pulse=sin(tau*(4*t+7*t*t));
            const stretch=sin(tau*(93*t+137*t*t)+2*pulse);
            return (.32+t)*(.54+.44*pulse)*(sac*2+.6*stretch+.24*n);
        });
        noise('sizzle',.81,.19,.86,0);
    }

    function volume(x){
        level=clamp(x,0,1);
        if(ctx)master.gain.setTargetAtTime(level,ctx.currentTime,.012);
    }
    function unlock(){
        if(!ctx){
            ctx=new AudioContext({latencyHint:'interactive'});
            master=ctx.createGain();master.gain.value=level;
            const limiter=ctx.createDynamicsCompressor();
            limiter.threshold.value=-10;
            limiter.knee.value=9;limiter.ratio.value=12;
            limiter.attack.value=.001;limiter.release.value=.16;
            const safe=ctx.createWaveShaper();
            safe.curve=Float32Array.from({length:1025},(_,i)=>Math.tanh(i/512-1));
            limiter.connect(safe).connect(master).connect(ctx.destination);
            stage=ctx.createGain();stage.connect(limiter);
            far=ctx.createBiquadFilter();far.type='lowpass';far.frequency.value=1980;
            far.connect(stage);
            // Short reflections from the ticket hall, shared across voices.
            const delay=ctx.createDelay(.25),echo=ctx.createGain(),wall=ctx.createBiquadFilter();
            delay.delayTime.value=.113;echo.gain.value=.19;wall.frequency.value=1830;
            stage.connect(delay).connect(wall).connect(echo).connect(limiter);
            nextBeat=ctx.currentTime+.08;
            nextHorn=nextBeat+3;
            document.addEventListener('visibilitychange',visibility);
            clock=setInterval(score,85);
        }
        if(ctx.state==='suspended')ctx.resume().catch(()=>{});
    }
    function visibility(){
        master.gain.setTargetAtTime(document.hidden?0:level,ctx.currentTime,.035);
    }
    function allow(key,delay){
        const now=ctx.currentTime;
        if(until.get(key)>now)return false;
        until.set(key,now+delay);
        return true;
    }
    function play(key,gain,rate=1,pan=0,delay=0,distant=false){
        if(!ctx||!level||gain<.003||voices.size>=64||(gain<.25&&voices.size>=48))return;
        const src=ctx.createBufferSource(),amp=ctx.createGain();
        src.buffer=sample(key);src.playbackRate.value=rate; amp.gain.value=gain;
        src.connect(amp);
        const out=distant?far:stage;
        if(Math.abs(pan)>.025){
            const lr=ctx.createStereoPanner();
            lr.pan.value=clamp(pan,-1,1);
            amp.connect(lr).connect(out);
        }else amp.connect(out);
        voices.set(src,amp.gain);
        src.onended=()=>voices.delete(src);
        src.start(ctx.currentTime+delay);
        return src;
    }
    function rev(p){
        const now=ctx.currentTime;
        const swing=p.hp>0&&p.gun===SAW&&!p.drawing?p.swing:0;
        // A tap may begin and end before the first frame or LAN confirmation.
        if(!p.fireHeld&&swing>sawing&&allow('sawTap',.085))play('sawTap',.21,.88,.11);
        sawing=swing;
        if(motor&&!voices.has(motor))motor=null;
        if(swing&&p.fireHeld){
            if(!motor){
                motor=play('saw',.21,.58,.11);
                if(!motor)return;
                motor.loop=true;
                motor.playbackRate.setTargetAtTime(1,now,.042);
            }
            // Keep one voice alive only while the game supplies fresh frames.
            // This deadline also covers a lost connection or a hidden tab.
            motor.stop(now+.2);
        }else if(motor){
            voices.get(motor).setTargetAtTime(0,now,.014);
            motor.playbackRate.setTargetAtTime(.48,now,.024);
            motor.stop(now+.065);
            motor=null;
        }
    }
    function click(){
        if(!ctx||!allow('button',.04))return;
        play('click',.17,1.15);play('ping',.075,1.65);
    }
    function mode(name){
        if(name===modeName)return;
        modeName=name;
        if(name==='menu'||name==='over'){
            phase=wave=count=ground=ready=charged=undefined;
            wasDown=false;reloading=sawing=0;danger=0;heavy=false;foot=0;
        }
        if(!ctx)return;
        // Cancel delayed cues and fade sounding clips for a click-free pause.
        if(name!=='game'){
            const now=ctx.currentTime;
            for(const [src,volume] of voices){
                volume.setTargetAtTime(0,now,.006);
                src.stop(now+.03);
            }
            voices.clear();until.clear();step=0;nextBeat=ctx.currentTime+.08;
        }
        if(name==='over'){
            play('horn',.19,.68);play('bell',.14,1);play('bell',.13,.75,0,.4);play('drum',.33,.74,0,.4);
        }
    }
    // Eighth-note scheduler. Never catch up an entire hidden browser tab.
    function score(){
        if(!ctx||ctx.state!=='running'||!level||document.hidden||modeName==='pause')return;
        const now=ctx.currentTime,combat=modeName==='game'&&phase==='wave';
        if(nextBeat<now)nextBeat=now;
        if(now>=nextHorn){
            play('horn',combat?.041:.079,roll(.79,1.05),roll(-.68,.68));
            nextHorn=now+roll(28,51);
        }
        if(allow('wind',3.85))play('wind',combat?.045:.085,roll(.88,1.09),roll(-.6,.6));
        while(nextBeat<now+.14){
            const delay=nextBeat-now,i=step%16,bar=step>>4;
            const pitch=n=>pow(2,n/12),root=[-2,-5,-9,-4][bar%4];
            if(i===0)play('pad',combat?.058:.087,pitch(root+5),bar%2?.42:-.42,delay);
            if(!combat){
                const note=[10,null,17,13,null,12,8,null,10,null,17,null,13,12,null,5][step>>2];
                if(step%4===0&&note!==null)play('bell',.086,pitch(note),roll(-.46,.46),delay);
            }else{
                if(i%4===0||i===7||danger>.55&&i===10)
                    play('bass',.108,pitch(root+(i===7?12:5)),0,delay);
                if(i%8===0||i===6||danger>.45&&i===11||heavy&&i===15)
                    play('drum',.115+.09*danger,i===11?1.37:.93,0,delay);
                if(i%8===4)play('snare',.078,.76,.19,delay);
                if(danger>.25&&i%2)play('coat',.044,1.52,step%4===1?.39:-.39,delay);
                if(i===14)play('bell',.075,pitch(root+17),-.41,delay);
            }
            step=(step+1)%64;
            nextBeat+=combat?(heavy?.24:.266):.383;
        }
    }
    function side(p,x,z){
        const dx=x-p.x,dz=z-p.z;
        return .87*(dx*cos(p.yaw)-dz*sin(p.yaw))/max(1,Math.hypot(dx,dz));
    }
    function impact(p,e,own){
        // Only authoritative shots carry contacts. Fold multiple pellets
        // and targets into one accent located at the nearest impact.
        const a=e.impacts;
        let nearest=Infinity,pan=0,flags=0,hits=0;
        for(let i=0;i<a.length;i+=5){
            const x=a[i+1]*.01,y=a[i+2]*.01,z=a[i+3]*.01;
            const d=Math.hypot(x-p.x,y-p.y-1.66,z-p.z);
            if(d<nearest){nearest=d;pan=side(p,x,z);}
            flags|=a[i+4];
            hits+=a[i+4]>>2;
        }
        if(!own&&(nearest>28||voices.size>36||!allow('teamImpact',.074)))return;
        const head=flags&1,fatal=flags&2,weight=min(4,hits-1);
        const close=1/(1+nearest*.061);
        const gain=(own?impacts[e.gun][4]*(.64+.36*close):.29*close)*(e.blast?.59:1);
        // Leave room for the report offline. Online the report has normally
        // played already while waiting for the host's confirmation.
        const delay=e.confirmed?0:.015+min(.029,nearest*.001);
        const rate=roll(.92,1.08)*(1-.026*weight);
        play('flesh'+e.gun+(Math.random()<.5?0:1),gain*(1+.048*weight),rate,pan,delay,!own&&nearest>15);
        if(!own)return;
        if(head||fatal){
            play(head?'crack':'tear',gain*(head?.78:.58),roll(.91,1.13),pan,delay+(head?.004:.021));
        }
        if(hits>1&&(e.gun===2||e.gun===3)&&voices.size<36){
            play('tear',gain*.42,rate*(e.gun===2?.79:1.27),pan+roll(-.4,.4),delay+(e.gun===2?.013:.044));
        }
    }
    function detonation(p,e,own){
        const [x,y,z,r]=e.blast;
        const d=Math.hypot(x-p.x,y-p.y-1.66,z-p.z);
        if(!own&&(d>103||!allow('teamBlast',.087)))return;
        const pan=side(p,x,z),gain=(own?.78:.54)/(1+d*.045);
        const delay=(e.confirmed?0:.022)+min(.12,d/343);
        play('detonate',gain,roll(.96,1.04)*(1.18-.083*r),pan,delay,d>31);
        if(voices.size<36)play('gravel',gain*.32,roll(.73,1.16),pan,delay+.103,d>19);
    }
    function contactSound(p,e,own){
        // Nearby broken material gets one additional voice even in a chain.
        function sound(x,y,z,type,broken,delay){
            const d=Math.hypot(x-p.x,y-p.y-1.66,z-p.z);
            if(d>(own?93:36)||(!own&&!allow('teamSurface',.089)))return;
            const pan=side(p,x,z);
            const gain=(own?.42:.27)*(broken?1.27:1)/(1+d*.069);
            const when=delay+min(.13,d/343);
            const rate=roll(.89,1.13);
            if(type==='glass'){
                play(broken?'shatter':'ring',gain,rate*(broken?1:1.39),pan,when,d>24);
            }else if(type==='metal'){
                play('dent',gain,rate*(broken?.67:1),pan,when,d>24);
            }else if(type==='trash'){
                play('crumple',gain,rate*.81,pan,when,d>20);
                if(broken)play('impact',gain*.88,rate*.65,pan,when+.028);
            }else if(type==='wood'){
                play('splinter',gain,rate,pan,when,d>20);
            }else{
                play('gravel',gain,type==='ground'?rate*.71:rate*1.12,pan,when,d>20);
            }
        }
        const s=e.surface;
        if(s)sound(s[0],s[1],s[2],s[6],s[8],.019);
        const q=e.shards?.find(a=>a[4]!==s?.[7]);
        if(q)sound(q[0],q[1],q[2],q[3],true,.063);
    }
    function crowd(v,p,actors){
        if(!allow('pack',.13))return;
        // Resolve only the nearest threats at ~8 Hz. Work and polyphony
        // stay bounded even during a many-thousand-actor stress run.
        const packed=actors instanceof Float32Array;
        let range=48*48,pan=0,special=0,specialD=30*30,specialPan=0;
        if(actors)for(let i=0;i<actors.length;i+=packed?10:1){
            const a=actors[i],x=packed?actors[i+1]:a.x,z=packed?actors[i+3]:a.z;
            const flat=(x-p.x)**2+(z-p.z)**2;
            if(flat>=range&&flat>=specialD)continue;
            const y=packed?actors[i+2]:a.y,d=flat+3*(y-p.y)**2;
            const kind=packed?actors[i+5]:a.kind;
            if(d<range){range=d;pan=side(p,x,z);}
            if(d<specialD&&isSpecial(kind)){special=kind;specialD=d;specialPan=side(p,x,z);}
        }
        const near=1-Math.sqrt(range)/48;
        danger=clamp(v.alive/260+.55*near+(p.hp<35?.12:0),0,1);
        if(special&&allow('warning',roll(2.3,4.2))){
            const skill=INFECTED[special].skill;
            play(skill===1?'cry2':'cry1',.17,isBoss(special)?.48:[1,1.12,1.13,.53,.82,1.43,.72,.61][skill],specialPan);
        }
        if(near>0&&allow('bite',roll(.55,1.35))){
            play(near>.78?'cry1':'cry0',.05+.16*near,roll(.71,1.16),pan,0,near<.55);
        }
        if(near>.39&&allow('rush',roll(.1,.24))){
            play('step',.112*near,roll(.66,1.5),pan+roll(-.35,.35));
        }
        if(v.alive&&allow('distant',roll(.38,.74))){
            const dir=v.focus?side(p,v.focus.x,v.focus.z):0;
            play('cry0',.035+.095*danger,roll(.40,.78),dir+roll(-.39,.39),0,true);
            play('wind',.058*danger,roll(2,3),dir,0,true);
        }
    }
    function cue(v,p,e){
        const own=e.pid===p.id&&!e.drone;
        if(!own&&e.type==='note'&&e.pid!==undefined)return;
        const spatial=Number.isFinite(e.x)&&Number.isFinite(e.z);
        const pan=spatial?side(p,e.x,e.z):0;
        const d=spatial?Math.hypot(e.x-p.x,(e.y??p.y)-p.y,e.z-p.z):0;
        const gain=1/(1+d*.061);
        switch(e.type){
            case 'boss':
                play('horn',.26,.72);
                play('drum',.57,.68,0,.22);
                play('cry2',.36,.48,0,.4);
                break;
            case 'coreHit':
                play('bolt',.36,.5);
                play('siren',.26,1.48);
                play('siren',.21,1.83,0,.32);
                break;
            case 'shot':{
                if(e.blast)detonation(p,e,own);
                if(e.surface||e.shards)contactSound(p,e,own);
                if(e.impacts?.length)impact(p,e,own);
                if(!own&&(d>132||voices.size>39||!allow('teamFire',.034)))break;
                if(!e.confirmed)play('shot'+e.gun,own?.56:.32*gain,roll(.95,1.045)*(e.drone?1.45:1),own?0:pan,0,d>21);
                if(own&&!e.confirmed&&e.gun!==2&&p.ammo<=3&&allow('lastRounds',.12))play('bolt',.17,1.48,.28,.05);
                break;
            }
            case 'threat':{
                const skill=INFECTED[e.kind].skill,cue=threats[skill];
                if(!cue||d>=cue[0]||!allow('threat'+e.kind,cue[2]))break;
                // Don't lay a generic warning over the attack itself.
                until.set('warning',max(until.get('warning')||0,ctx.currentTime+1.1));
                play('threat'+skill,cue[1]*gain,isBoss(e.kind)?.74:roll(.96,1.04),pan,0,d>18);
                break;
            }
            case 'crash':
                if(e.kind===7){
                    if(d<48&&allow('bone',.13))play('bone',.63*gain,roll(.89,1.03),pan,0,d>25);
                }else if(INFECTED[e.kind].skill===3){
                    if(d<36&&allow('ram',.22)){
                        play('impact',.58*gain,.54,pan,0,d>20);
                        play('drum',.54*gain,.74,pan,.024);
                    }
                }else if(e.kind===0&&d<54&&allow('collapse',.41)){
                    play('collapse',.51*gain,roll(.78,.96),pan,0,d>22);
                }
                break;
            case 'kill':
                if(d<32&&allow('body',.11)){
                    const fall=roll(.29,.43);
                    play('impact',.26*gain,roll(.48,.74),pan,fall);
                    play('step',.18*gain,.7,pan,fall+.037);
                }
                if(own&&allow('kill',.09))play('ping',.085,1.83,0,.073);
                break;
            case 'mark':
                play('ping',.19,1.15,pan);
                play('ping',.16,1.48,pan,.09);
                break;
            case 'pulse':
                if(allow('pulse',.16)){
                    play('ring',.17*gain,1.45,pan);
                    play('snare',.31*gain,1.8,pan);
                }
                break;
            case 'blast':
                if(e.acid){
                    if(d<24&&allow('acid',.18)){
                        play('tear',.29*gain,1.29,pan);
                        play('sizzle',.29*gain,.83,pan,.055);
                    }
                    break;
                }
                if(e.pid===-1){
                    if(d<47&&allow('rupture',.21)){
                        play('rupture',.68*gain,roll(.89,1.08),pan,0,d>22);
                        play('blast',.40*gain,1.35,pan,.028,d>22);
                    }
                    break;
                }
                if(allow('blast',.12))play('blast',.29+.51*gain,roll(.9,1.13),pan,0,d>39);
                if(e.shards)contactSound(p,e,own);
                break;
            case 'hurt':
                if(own&&allow('hurt',.11)){
                    play('impact',.46,.71,pan);
                    play('drum',.34,.81);
                }
                break;
            case 'reload':
                if(own&&e.gun===2){
                    play('bolt',.24,.63,-.11,.18);
                    play('ring',.095,1.4,.26,.33);
                }else if(own){
                    play('bolt',.26,.86,.18);
                    play('coat',.20,.6,.13,.09);
                    play('click',.17,.71,.24,.21);
                }
                break;
            case 'swap':
                if(own){
                    play('coat',.24,.82);
                    if(e.gun===CLUB)play('dent',.13,1.23,.24,.12);
                    else play('bolt',.21,e.gun===SAW?.64:1.36,.22,.14);
                }
                break;
            case 'melee':
                if(d>=18)break;
                if(e.gun===SAW){
                    if(!own&&allow('teamSaw',.085))play('sawTap',.13*gain,roll(.94,1.03),pan);
                    if(e.hit&&allow(own?'cut':'teamCut',.084))
                        play('tear',(own?.37:.19)*gain,roll(1.23,1.58),pan);
                }else if(own||allow('teamSwing',.085)){
                    play(e.quick?'coat':'sweep',.37*gain,e.quick?.67:roll(.95,1.09),pan);
                    if(e.hit){
                        play('thud',.49*gain,roll(.91,1.11),pan,.083);
                        if(!e.quick)play('dent',.25*gain,roll(.89,1.1),pan,.095);
                    }
                }
                break;
            case 'hook':
                if(own){
                    play('bolt',.33,1.18,-.34);
                    play('reel',e.miss?.14:.23,e.miss?1.45:1,-.21,e.miss?.12:.025);
                    if(!e.miss)play('dent',.19,.76,pan,.08);
                }else if(!e.miss&&d<35)play('dent',.24*gain,1,pan);
                break;
            case 'ult':{
                const level=own?1:gain,dir=own?0:pan;
                play('drum',.5*level,.68,dir);
                if(e.hero===0){
                    play('arc',.54*level,.74,dir);
                    play('blast',.39*level,.8,dir,.074);
                }else if(e.hero===1){
                    for(const [i,rate] of [1,1.5,2,2.5].entries())play('bell',.22,rate,dir,i*.09);
                }else if(e.hero===2){
                    play('arc',.42*level,1.31,dir);
                    play('sizzle',.35*level,.61,dir,.026);
                }else{
                    for(let i=0;i<5;i++)play('arc',.19*level,1.4+i*.26,dir+(i%2?.48:-.48),i*.064);
                }
                break;
            }
            case 'skill':
                if(own||d<22){
                    const rate=[1.25,1.5,1.12,1,.67,.84,.75,1.68][e.role]||1;
                    play('drum',.27*gain,rate);
                    play('ping',.23*gain,rate,pan);
                    play('bell',.18*gain,rate*1.5,pan,.097);
                }
                break;
            case 'loot':
            case 'heal':
                if(own){
                    play('coat',.22,1.1);play('ping',.14,1.33);play('ping',.13,2,0,.078);
                }
                break;
            case 'note':
                if(allow('radio',.65))play('click',.136,1.48);
                break;
        }
    }
    function tick(v,p,events,dt,actors){
        if(modeName!=='game'||!ctx||!level||document.hidden||!p)return;
        const start=phase!==v.phase||wave!==v.wave;
        if(start){
            phase=v.phase;wave=v.wave;heavy=!!v.xl;
            danger=0;step=0;nextBeat=ctx.currentTime+.09;count=null;
            if(phase==='wave'){
                play('siren',.19,heavy?.72:1);
                play('drum',.45,.87);
            }else if(phase==='prep'){
                play('bell',.18,1.13);play('bell',.15,1.68,0,.22);
                if(wave>1)play('bell',.17,2.26,0,.44);
            }
        }
        if(phase==='prep'&&count!==Math.ceil(v.left)){
            count=Math.ceil(v.left);
            if(count>0&&count<=5)play('ping',.185,count===1?1.5:1);
            if(count===10)play('siren',.113,1.19);
        }
        if(ready===false&&p.skill<=0)play('ring',.091,.81);
        ready=p.skill<=0;
        if(charged===false&&p.charge>=ULT_COST){
            play('ping',.16,1.31);
            play('bell',.19,2,0,.09);
        }
        charged=p.charge>=ULT_COST;
        if(p.gun===2&&reloading>.72&&p.reload>0&&p.reload<=.72){
            play('coat',.24,.79,.19);
            play('bolt',.25,.86,.13,.082);
        }
        if(reloading&&!p.reload&&p.ammo>0&&p.hp>0&&!events.some(e=>e.pid===p.id&&(e.type==='swap'||e.type==='shot'||e.type==='melee'))){
            play('bolt',.25,1.17,.16);
            play('click',.21,.85,.21,.061);
        }
        reloading=p.reload;
        rev(p);
        if(!wasDown&&p.down>0){play('drum',.46,.55);play('siren',.17,.55);}
        if(wasDown&&p.hp>0)play('bell',.2,2);
        wasDown=p.down>0;
        if((p.hp>0&&p.hp<=28||wasDown)&&allow('heart',wasDown?.84:.65)){
            play('beat',.26,1.14);play('beat',.166,1,0,.175);
        }
        for(const e of events)cue(v,p,e);
        if(phase==='wave')crowd(v,p,actors);
        const speed=Math.hypot(p.vx,p.vz);
        if(p.grounded&&p.hp>0){
            if(ground===false)play('step',.25,.73);
            foot+=speed*min(.1,dt);
            if(foot>(speed>7?2.24:1.91)){
                foot=0;
                play('step',speed>7?.172:.123,roll(.88,1.19),roll(-.2,.2));
                play('coat',.066,roll(.78,1.21),.14,.032);
            }
        }
        ground=p.grounded;
    }
    function dispose(){
        clearInterval(clock);
        clearTimeout(warmId);
        document.removeEventListener('visibilitychange',visibility);
        if(ctx)ctx.close().catch(()=>{});
        ctx=null;
        voices.clear();until.clear();recipes.clear();
        for(const key in sounds)delete sounds[key];
    }
    bakeBank();
    warmId=setTimeout(warm,0);
    return {unlock,volume,mode,tick,click,dispose};
}
