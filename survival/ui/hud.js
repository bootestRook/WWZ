function createHUD(root){
    // Icons share a 24-unit stencil. Names and event text only enter text nodes.
    const paths={
        gate:'M3 21V4h18v17M7 21V8h10v13M8 12h8M8 16h8',
        cash:'M3 7h18v13H3zM8 7V4h8v3M3 12h6v2h6v-2h6',
        charge:'M14 2 4 14h7l-1 8 10-12h-7z',
        med:'M9 3h6v6h6v6h-6v6H9v-6H3V9h6z',
        kill:'M4 11a8 8 0 1 1 16 0v4l-4 2v4H8v-4l-4-2zM8 11l2 1m4 0 2-1m-4 7v3',
        cache:'M3 7l9-4 9 4v10l-9 4-9-4zM3 7l9 4 9-4M12 11v10M7 5l10 4v4',
        shop:'M4 10v11h16V10M2 10l3-7h14l3 7-2 2h-4l-2-2-2 2-2-2-2 2H4zM9 21v-5h6v5',
        focus:'M12 1 23 12 12 23 1 12zM8 14l4-5 4 5',
        goal:'M4 21V3l8 2 8-2v11l-8 2-8-2',
        marker:'M4 6l8 5 8-5M4 13l8 5 8-5'
    };
    const icon=k=>`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linejoin="round" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="${paths[k]}"/></svg>`;
    const badge='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linejoin="round" stroke-width="1.9" stroke-linecap="round" aria-hidden="true"><path/></svg>';
    const field=k=>`<span data-h="${k}"></span>`;
    const bar=k=>`<i class="gauge"><i data-h="${k}"></i></i>`;
    const pad=n=>String(n).padStart(2,'0');
    const compass=['北','东北','东','东南','南','西南','西','西北'];
    const ticks=Array.from({length:13},(_,i)=>`<i><span>${compass[(i+6)%8]}</span></i>`).join('');
    root.innerHTML=`
        <div class="vitals-flash" data-h="flash"></div>
        <div class="mission">
            <div class="brief">
                <div class="wave">${field('wave')}<small>波次</small></div>
                <div class="zone"><b>${field('front')}</b>${field('phase')}</div>
                <div class="timer">${field('timer')}${field('caption')}</div>
            </div>
            <div class="gate">${icon('gate')}闸门${bar('gatehp')}${field('gate')}${icon('charge')}${field('bank')}</div>
            <div class="order" data-h="order">${icon('goal')}${field('task')}${field('score')}${field('reward')}</div>
            <div class="ready" data-h="rally"><kbd>T</kbd>提前开波</div>
        </div>
        <div class="heading"><div class="ticks" data-h="ticks">${ticks}</div><b data-h="bearing"></b><i data-h="threat"></i></div>
        <div class="marks">${'<div class="pin" hidden><b></b><span></span><i></i></div>'.repeat(12)}</div>
        <div class="team">${`<div class="mate" hidden>${badge}<div><b></b><i class="gauge"><i></i></i></div><span></span></div>`.repeat(3)}</div>
        <div class="loadout">
            <div class="identity"><b data-h="role"></b><span data-h="who"></span>${icon('kill')}${field('kills')}</div>
            <div class="hp">${icon('med')}${field('hp')}<div>${bar('health')}${bar('armor')}</div>${field('shield')}</div>
            <div class="kit"><div data-h="skill"><kbd>Q</kbd>${badge}${field('ability')}${field('skilltime')}${bar('cool')}</div>
            <div class="aid"><kbd>G</kbd>${icon('med')}${field('med')}</div></div>
        </div>
        <div class="magazine">
            <div class="money">${icon('cash')}物资${field('cash')}</div>
            <div class="gun">${field('gun')}<kbd data-h="slot"></kbd></div>
            <div class="count">${field('ammo')}<i>/</i>${field('stock')}</div>
            ${bar('shots')}
            <div class="hotkeys"><kbd>R</kbd>换弹<kbd>V</kbd>近战<kbd>M</kbd>地图</div>
        </div>
        <div class="sight" data-h="sight">
            <div class="reticle" data-h="cross"><i></i><i></i><i></i><i></i></div>
            <div class="hit" data-h="hit"><i></i><i></i><i></i><i></i></div>
            <div class="wound" data-h="wound"><svg viewBox="0 0 100 100"><path d="M31 8Q50 -4 69 8Q50 2 31 8" fill="#ff473a"/></svg></div>
            <div class="flank" data-h="flank">${icon('marker')}${field('warning')}</div>
            <div class="streak" data-h="streak"></div>
            <div class="reload" data-h="reload">${field('reloadtext')}${bar('reloadbar')}</div>
        </div>
        <div class="action" data-h="action">
            <div data-h="use"><span data-h="hold"></span><kbd data-h="key"></kbd>${field('useText')}${bar('using')}</div>
            <div data-h="buy"><kbd>B</kbd>物资站</div>
        </div>
        <div class="rescue" data-h="rescue">${icon('med')}${field('state')}</div>
        <div class="dispatch" data-h="dispatch" aria-live="polite"></div>
        <div class="telemetry" data-h="stats"></div>`;
    const ui=Object.fromEntries(Array.from(root.querySelectorAll('[data-h]'),el=>[el.dataset.h,el]));
    const mates=Array.from(root.querySelectorAll('.mate'),el=>({el,name:el.querySelector('b'),bar:el.querySelector('i i'),status:el.querySelector('span'),badge:el.querySelector('path')}));
    const pins=Array.from(root.querySelectorAll('.pin'),el=>({el,icon:el.querySelector('b'),title:el.querySelector('span'),arrow:el.querySelector('i')}));
    function text(el,value){
        if(el.textContent!==String(value))el.textContent=value;
    }
    function gauge(el,fraction){
        const transform='scaleX('+Number(Math.max(0,Math.min(1,fraction)).toFixed(3))+')';
        if(el.style.transform!==transform)el.style.transform=transform;
    }
    function show(el,value){
        if(el.hidden===!!value)el.hidden=!value;
    }
    function roleIcon(el,n){
        if(el.getAttribute('d')!==ROLE_MARKS[n])el.setAttribute('d',ROLE_MARKS[n]);
    }
    const myBadge=ui.skill.querySelector('path');
    const touch=matchMedia('(pointer:coarse)');
    const labels=Array.from(ui.ticks.querySelectorAll('span'));
    function updateStatus(v,p,ads){
        const prep=v.phase==='prep',sec=Math.max(0,Math.ceil(v.left)),role=ROLES[p.role],gun=GUNS[p.gun];
        root.classList.toggle('h-prep',prep);
        root.classList.toggle('h-xl',!!v.xl);
        root.classList.toggle('h-urgent',prep&&sec<=10);
        root.classList.toggle('h-gate',v.gate<=30);
        root.classList.toggle('h-low',p.hp<=30);
        root.classList.toggle('h-empty',p.ammo<=gun.mag*.2);
        text(ui.wave,pad(v.wave));
        text(ui.front,FRONTS[v.front]);
        text(ui.phase,(v.xl?'巨潮':v.surge?'千人潮':'尸潮')+(prep?'将至':'来袭'));
        text(ui.timer,prep?pad(Math.floor(sec/60))+':'+pad(sec%60):Math.max(0,v.quota-v.sent)+v.alive);
        text(ui.caption,prep?'准备时间':'本波剩余');
        text(ui.gate,Math.ceil(v.gate)+'%');
        gauge(ui.gatehp,v.gate/100);
        text(ui.bank,v.guard>0?'×'+v.guard:Math.floor(v.bank)+'%');
        const task=v.task;
        show(ui.order,task&&task.goal);
        if(task&&task.goal){
            const done=task.now>=task.goal;
            ui.order.classList.toggle('complete',done);
            text(ui.task,task.name);
            text(ui.score,done?'达成':task.now+'/'+task.goal);
            text(ui.reward,'+'+task.reward);
        }
        show(ui.rally,prep&&!p.ready&&p.hp>0);
        let m=0;
        for(const mate of v.players){
            if(mate.id===p.id)continue;
            const row=mates[m++];
            show(row.el,true);
            row.el.classList.toggle('out',mate.hp<=0);
            roleIcon(row.badge,mate.role);
            text(row.name,mate.name);
            text(row.status,mate.down>0?Math.ceil(mate.down)+'s':mate.hp<=0?'阵亡':prep&&mate.ready?'就绪':Math.round(Math.hypot(mate.x-p.x,mate.z-p.z,mate.y-p.y))+'m');
            gauge(row.bar,mate.hp/100);
        }
        while(m<mates.length)show(mates[m++].el,false);
        text(ui.role,role.name);
        text(ui.who,p.name);
        text(ui.kills,p.kills);
        text(ui.hp,Math.ceil(p.hp));
        gauge(ui.health,p.hp/100);
        gauge(ui.armor,p.shield/100);
        text(ui.shield,p.shield>0?'+'+Math.ceil(p.shield):'');
        roleIcon(myBadge,p.role);
        text(ui.ability,role.skill);
        const active=p.buff>0, cooling=p.skill>0;
        ui.skill.classList.toggle('cooling',cooling&&!active);
        text(ui.skilltime,active?Math.ceil(p.buff)+'s':cooling?Math.ceil(p.skill)+'s':'');
        gauge(ui.cool,1-p.skill/role.cool);
        text(ui.med,p.med);
        text(ui.cash,p.cash);
        text(ui.gun,gun.name);
        text(ui.slot,p.gun===5?'2':'1');
        text(ui.ammo,pad(p.ammo));
        text(ui.stock,p.stock);
        gauge(ui.shots,p.ammo/gun.mag);
        show(ui.rescue,p.hp<=0);
        show(ui.sight,p.hp>0);
        if(p.hp<=0)text(ui.state,p.down>0?'等待救援　'+Math.ceil(p.down)+'s':'已阵亡　等待下一波');
        show(ui.reload,p.reload>0||p.ammo<=0);
        text(ui.reloadtext,p.reload>0?'换弹中':p.stock>0?(touch.matches?'换弹':'R　换弹'):'弹药耗尽　切换武器');
        gauge(ui.reloadbar,p.reload>0?1-p.reload/gun.reload:0);
        show(ui.action,p.hp>0&&(p.interact||p.shop)&&ads<.6);
        ui.action.classList.toggle('store',p.shop&&!p.interact&&v.phase==='wave');
        show(ui.use,p.interact);
        show(ui.buy,p.shop);
        if(p.interact){
            const parts=p.interact.match(/^(按住|长按|按)?\s*([A-Z])\s*(.+)$/);
            text(ui.hold,touch.matches?'按住交互':parts?.[1]||'');
            text(ui.key,parts?.[2]||'E');
            text(ui.useText,parts?.[3]||p.interact);
            gauge(ui.using,p.progress);
        }
    }
    // Project a small fixed set of landmarks with the same axes as streetView.
    function directions(v,p,ads,stats){
        const {fov,actors}=stats;
        const w=innerWidth,h=innerHeight,F=h/(2*Math.tan(fov/2));
        const sa=Math.sin(p.yaw),ca=Math.cos(p.yaw),sp=Math.sin(p.pitch),cp=Math.cos(p.pitch);
        const bearing=(-p.yaw*180/Math.PI%360+360)%360;
        text(ui.bearing,String(Math.round(bearing)%360).padStart(3,'0'));
        ui.ticks.style.transform='translateX('+(-10-bearing*4/45).toFixed(2)+'em)';
        for(let i=0;i<labels.length;i++)show(labels[i],Math.abs((i-2)*45-bearing)>28);
        // Only the closest off-axis attacker merits a warning. Vertical
        // separation excludes the lower tunnels and upper gallery.
        let enemy=-1,best=12*12,angle=0;
        for(let i=0;i<actors.length;i+=10){
            const x=actors[i+1]-p.x,z=actors[i+3]-p.z,d=x*x+z*z;
            if(d>=best||actors[i+6]<=0||Math.abs(actors[i+2]-p.y)>2.3)continue;
            const side=x*ca-z*sa,fw=-sa*x-ca*z;
            if(fw>0&&Math.abs(side)<fw*1.2)continue;
            enemy=actors[i+5];best=d;angle=Math.atan2(side,fw);
        }
        show(ui.flank,enemy>=0);
        if(enemy>=0){
            ui.flank.style.transform='rotate('+angle+'rad)';
            ui.warning.style.transform='rotate('+(-angle)+'rad)';
            text(ui.warning,enemy?SPECIAL[enemy]:'');
        }
        let used=0;
        const gap=Math.min(112,w*.25);
        const landscape=touch.matches&&h<=565;
        const portrait=touch.matches&&w<=520;
        const maxX=w/2-(landscape?Math.min(248,w*.31):58);
        const maxY=h/2-Math.min(h*.34,portrait?222:landscape?134:75);
        function mark(target,key,label,height,important=false){
            const x=target.x-p.x,y=target.y-p.y,z=target.z-p.z;
            const dist=Math.hypot(x,y,z),dy=y+height-(p.hp>0?1.66:1);
            const side=ca*x-sa*z,fw=-sa*x-ca*z,depth=fw*cp+dy*sp;
            const a=Math.atan2(side,fw);
            if(key==='focus'){
                ui.threat.style.left='calc(50% + '+Math.max(-39,Math.min(39,a*200/Math.PI)).toFixed(1)+'%)';
                show(ui.threat,dist>6);
                if(dist<6||ads>.6)return;
            }else if(!important&&ads>.6)return;
            let u=F*side/depth,t=F*(fw*sp-dy*cp)/depth;
            const corner=u<-w*.5+255&&(t<-h*.5+165||t>h*.5-215)||u>w*.5-180&&t>h*.5-182;
            const edge=depth<.1||Math.abs(u)>maxX||Math.abs(t)>maxY||corner;
            if(edge){
                if(!important)return;
                u=maxX*Math.sin(a);
                t=-Math.min(maxY,h*.29)*Math.cos(a);
            }
            // Leave the sight and fixed corner strips clear.
            if(Math.abs(u)<gap*.7&&Math.abs(t)<62)t=-62;
            const free=y=>{
                if(Math.abs(y)>Math.max(62,maxY)||Math.abs(u)<gap*.7&&Math.abs(y)<54)return false;
                for(let i=0;i<used;i++)if(Math.abs(pins[i].x-u)<gap&&Math.abs(pins[i].y-y)<40)return false;
                return true;
            };
            if(!free(t)){
                if(!important)return;
                if(free(t-43))t-=43;
                else if(free(t+43))t+=43;
                else return;
            }
            const pin=pins[used++];
            pin.x=Math.round(u);pin.y=Math.round(t);
            pin.el.style.transform='translate('+pin.x+'px,'+pin.y+'px)';
            if(pin.key!==key){
                pin.key=key;
                pin.icon.innerHTML=icon(key);
                pin.el.className='pin pin-'+key;
            }
            show(pin.el,true);show(pin.arrow,edge);show(pin.icon,!edge);
            if(edge)pin.arrow.style.transform='rotate('+a+'rad)';
            text(pin.title,label+(label?' ':'')+Math.round(dist)+'m');
        }
        for(const mate of v.players)if(mate.id!==p.id&&mate.down>0)mark(mate,'med',mate.name,1.5,true);
        mark(v.focus,'focus',FRONTS[v.front],2.7,true);
        if(v.flank&&ads<.55&&Math.hypot(v.flank.x-p.x,v.flank.z-p.z)>8)
            mark(v.flank,'goal','侧翼·'+FRONTS[v.flank.index],2.7,true);
        for(const mate of v.players)if(mate.mark&&ads<.55)
            mark(mate.mark,'goal',mate.id===p.id?'标记':mate.name,.23,true);
        for(const mate of v.players)if(mate.id!==p.id&&mate.hp>0)mark(mate,'marker',mate.name,2.25);
        let shop,loot,gate,storeDist=Infinity,lootDist=v.phase==='prep'?44:12;
        for(const item of v.items){
            if(item.type==='gate'){gate=item;continue;}
            const x=item.x-p.x,z=item.z-p.z;
            if(-sa*x-ca*z<0)continue;
            const d=Math.hypot(x,item.y-p.y,z);
            if(item.type==='shop'){
                if(d<storeDist){shop=item;storeDist=d;}
            }else if(d<lootDist&&(item.type==='cache'||item.type==='med'||item.type==='ammo')){loot=item;lootDist=d;}
        }
        if(gate&&v.gate<75&&Math.hypot(gate.x-p.x,gate.z-p.z)>6)mark(gate,'gate','闸门',2.8,v.gate<=30);
        if(shop&&!p.shop&&(v.phase==='prep'||storeDist<22))mark(shop,'shop','补给',1.9);
        if(loot&&lootDist>2&&!p.interact)mark(loot,'cache',lootDist<12?loot.name:'',1.25);
        while(used<pins.length)show(pins[used++].el,false);
    }
    // Arm length in px, duration in seconds and initial outward travel.
    // Follow GUNS order. A rapid hit must settle before the next one.
    const strikes=[
        [7,.108,.38], [6,.078,.24], [9,.173,.52],
        [10,.15,.26], [8,.103,.48], [6,.133,.42]
    ];
    const reduced=matchMedia('(prefers-reduced-motion: reduce)');
    let hitAt=-Infinity,hitSpan=1,hitKick,hitRank;
    function strike(e,now){
        // Only the resolved contacts belong to this shot. The same tick can
        // also contain kills from a pulse, drone or other equipment.
        let rank=0,count=0;
        if(e.impacts)for(let i=4;i<e.impacts.length;i+=5){
            const flags=e.impacts[i];
            rank=Math.max(rank,flags&3);
            count+=flags>>2;
        }
        if(hitAt===now&&rank<hitRank)return;
        const [arm,span,kick]=e.type==='melee'?[8,.13,.33]:strikes[e.gun];
        const fatal=rank&2,head=rank&1;
        hitAt=now;hitRank=rank;hitSpan=span+(fatal?.055:head?.024:0);hitKick=kick;
        ui.hit.className='hit'+(fatal?' fatal':'')+(head?' head':'')+(count>1?' multi':'');
        ui.hit.style.setProperty('--arm',arm+(fatal?2:head?1:0)+'px');
    }
    let lastTime=-1,lastPlayer,noticeUntil=0,chainUntil=0,chain=0,wounded=0,fromX,fromZ;
    function feedback(v,p,events,ads){
        const now=v.time;
        if(now<lastTime||lastPlayer!==p.id){
            noticeUntil=chainUntil=wounded=chain=0;
            hitAt=-Infinity;
        }
        lastTime=now;lastPlayer=p.id;
        for(const e of events){
            if(e.pid!=null&&e.pid!==p.id)continue;
            if(e.type==='note'||e.type==='loot'){
                text(ui.dispatch,e.text);
                noticeUntil=now+2.4;
            }else if(e.type==='hurt'){
                wounded=now+.65;fromX=e.x;fromZ=e.z;
            }else if(e.type==='kill'){
                chain=now<chainUntil?chain+1:1;
                chainUntil=now+1.7;
                text(ui.streak,(e.head?'精准击杀':e.kind?SPECIAL[e.kind]:'击杀')+(chain>1?' ×'+chain:''));
            }else if((e.type==='shot'&&e.impacts?.length)||(e.type==='melee'&&e.hit)){
                strike(e,now);
            }
        }
        show(ui.dispatch,now<noticeUntil);
        show(ui.streak,chainUntil-now>.48);
        const age=(now-hitAt)/hitSpan;
        show(ui.hit,age<1);
        if(age<1){
            ui.hit.style.opacity=Math.min(1,(1-age)*1.8);
            ui.hit.style.scale=reduced.matches?'1':(1+hitKick*Math.max(0,1-age*2.6)**2+age*age*.22).toFixed(3);
        }
        const hurt=Math.max(0,(wounded-now)/.65);
        ui.flash.style.opacity=Math.min(1,hurt+(p.hp<30?.38:0));
        ui.wound.style.opacity=Math.min(1,hurt*2);
        if(hurt){
            const angle=Math.atan2(fromX-p.x,p.z-fromZ)+p.yaw;
            ui.wound.style.transform='rotate('+angle+'rad)';
        }
        const gap=5+(1-ads)*(.52*Math.hypot(p.vx,p.vz)+GUNS[p.gun].spread*230+4)+(p.bloom||0)*13;
        ui.cross.style.setProperty('--gap',gap.toFixed(1)+'px');
    }
    return function draw(v,p,events,ads,dt,stats){
        updateStatus(v,p,ads);
        directions(v,p,ads,stats);
        feedback(v,p,events,ads);
        show(ui.stats,stats.show);
        if(stats.show){
            text(ui.stats,Math.round(stats.fps)+' FPS   '+Number(stats.ms).toFixed(1)+' ms\n'+stats.w+' × '+stats.h+
                '\n帧间隔 P95  '+Number(stats.p95||0).toFixed(1)+' ms'+
                '\n在场 '+(v.alive+v.roaming)+'   视锥内 '+stats.visible+(stats.lan?'\n延迟 '+Math.round(stats.ping)+' ms':''));
        }
    };
}
