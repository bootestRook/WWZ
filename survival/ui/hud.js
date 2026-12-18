function createRadar(canvas,world){
    // Rasterise each floor once. The radar uses the big map's street plan
    // without its breakable glass, search sites or wave overlays.
    const scale=1.5,ink='#061722',turn=Math.PI*2;
    function floor(below){
        const map=document.createElement('canvas');
        // World bounds plus a narrow margin. X spans ±512 m, Z spans -576 to 160.
        map.width=1024*scale;map.height=736*scale;
        const g=map.getContext('2d'),paths=cityPlan(world,[]);
        g.scale(scale,scale);g.translate(512,576);
        function draw(key,fill,line){
            if(!paths[key])return;
            g.fillStyle=fill;g.fill(paths[key]);
            if(line){g.strokeStyle=line;g.lineWidth=.6;g.stroke(paths[key]);}
        }
        if(below){
            draw('tunnels','#27505a');draw('subwall','#233643','#7299a0');
        }else{
            draw('river','#163c50');draw('ground','#172e39');draw('roads','#38505e');
            draw('lawn','#23413e');draw('upper','#48646c');
            draw('block','#293f4b');draw('wall','#415e6b','#7895a1');
        }
        draw('ramp','#295958','#67a197');
        return map;
    }
    const surface=floor(false),tunnels=floor(true);
    const c=canvas.getContext('2d',{alpha:false});
    c.setTransform(2,0,0,2,180,180);
    c.lineJoin='round';
    function disk(r,color){
        c.beginPath();c.arc(0,0,r,0,turn);
        c.fillStyle=color;c.fill();
    }
    function arrow(yaw,self,color,down){
        disk(10,ink);disk(8.5,color);disk(6.5,ink);
        c.fillStyle=color;
        if(down){
            c.fillRect(-5,-1.6,10,3.2);c.fillRect(-1.6,-5,3.2,10);
        }else{
            c.rotate(yaw);
            if(self)c.scale(1.26,1.26);
            c.beginPath();c.moveTo(0,-6);c.lineTo(5,4.5);c.lineTo(0,2.5);c.lineTo(-5,4.5);c.fill();
        }
    }
    const beam=c.createLinearGradient(0,0,0,-69);
    beam.addColorStop(0,'#72ffe47a');beam.addColorStop(1,'#72ffe400');
    // One tiny dot per occupied cell keeps dense waves from filling the map.
    const cell=4,cols=Math.ceil(180/cell),occupied=new Uint8Array(cols*cols);
    const elites=[];
    function contacts(p,actors,below){
        occupied.fill(0);elites.length=0;
        let boss;
        c.save();c.rotate(p.yaw);c.beginPath();
        for(let i=0;i<actors.length;i+=10){
            if(actors[i+6]<=0||(actors[i+2]< -2.5)!==below)continue;
            let x=(actors[i+1]-p.x)*scale,z=(actors[i+3]-p.z)*scale;
            const d2=x*x+z*z;
            if(d2>82*82)continue;
            const kind=actors[i+5],large=isBoss(kind);
            // Keep close contacts outside the player's arrow, on the same bearing.
            const limit=large?23:15;
            if(d2<limit*limit){
                if(!d2)z=-limit;
                else {const k=limit/Math.sqrt(d2);x*=k;z*=k;}
            }
            if(large){
                const a=Math.atan2(x,-z)+p.yaw,r=Math.min(74,Math.hypot(x,z));
                boss=[r*Math.sin(a),-r*Math.cos(a)];
                continue;
            }
            const index=Math.floor((z+90)/cell)*cols+Math.floor((x+90)/cell);
            if(isElite(kind)){
                if(occupied[index]!==2)elites.push(x,z);
                occupied[index]=2;
                continue;
            }
            if(occupied[index])continue;
            occupied[index]=1;
            c.moveTo(x+1.5,z);c.arc(x,z,1.5,0,turn);
        }
        c.fillStyle='#ff3838';c.fill();
        for(let i=0;i<elites.length;i+=2)eliteContact(c,elites[i],elites[i+1]);
        c.restore();
        return boss;
    }
    let last=-Infinity;
    return (v,p,actors)=>{
        const now=performance.now();
        if(now-last<30)return;
        last=now;
        const below=p.y< -2.5,layer=below?tunnels:surface;
        c.fillStyle=ink;c.fillRect(-90,-90,180,180);
        c.save();c.rotate(p.yaw);
        c.drawImage(layer,(512+p.x)*scale-90,(576+p.z)*scale-90,180,180,-90,-90,180,180);
        c.strokeStyle='#b3d9eb6b';c.lineWidth=1.2;
        c.beginPath();c.arc(0,0,87,0,turn);c.stroke();
        for(let i=0;i<24;i++){
            c.fillStyle=i%6?'#bfd8e579':'#faffef';
            if(i)c.fillRect(-1,-87,2,i%6?3:6);
            c.rotate(turn/24);
        }
        c.restore();
        c.fillStyle=beam;c.beginPath();c.moveTo(0,0);c.lineTo(-46,-69);c.lineTo(46,-69);c.fill();
        const boss=contacts(p,actors,below);
        const northX=Math.sin(p.yaw),northY=-Math.cos(p.yaw);
        c.save();c.translate(northX*81,northY*81);
        disk(7,ink);c.font='bold 11px Arial';c.textAlign='center';c.fillStyle='#fbfbef';c.fillText('N',0,4);
        c.restore();
        const taken=[];
        if(boss){
            bossContact(c,...boss);
            taken.push(boss);
        }
        function mark(o,core){
            const x=o.x-p.x,z=o.z-p.z,d=Math.hypot(x,z)*scale;
            const r=Math.min(65,Math.max(core?32:28,d)),angle=Math.atan2(x,-z)+p.yaw;
            // Separate icons sharing a bearing at the rim or near the player.
            let u,w;
            for(const n of [0,1,-1,2,-2,3,-3]){
                const a=angle+n*22/r;
                u=r*Math.sin(a);w=-r*Math.cos(a);
                if(!taken.some(([a,b])=>(u-a)**2+(w-b)**2<20**2))break;
            }
            taken.push([u,w]);
            c.save();c.translate(u,w);
            const color=core?(coreUnderAttack(v)||v.gate<=30?'#ff7560':'#ffbb55'):o.down?'#ff7560':'#b7d8ff';
            if(d>65&&u*northX+w*northY<64){
                c.save();c.rotate(Math.atan2(u,-w));c.fillStyle=color;
                c.beginPath();c.moveTo(0,-20);c.lineTo(5,-15);c.lineTo(-5,-15);c.fill();
                c.restore();
            }
            if(core){
                c.rotate(Math.PI/4);
                c.fillStyle=ink;c.fillRect(-10,-10,20,20);
                c.fillStyle=color;c.fillRect(-8,-8,16,16);
                c.fillStyle=ink;c.fillRect(-5,-5,10,10);
                c.fillStyle=color;c.fillRect(-2.5,-2.5,5,5);
            }else arrow(p.yaw-o.yaw,false,color,o.down);
            c.restore();
        }
        const core=v.items.find(o=>o.type==='core');
        if(core)mark(core,true);
        for(const mate of v.players)if(mate.id!==p.id&&(mate.hp>0||mate.down))mark(mate,false);
        c.save();c.scale(1.23,1.23);arrow(0,true,'#74f3cf',false);c.restore();
    };
}

function createHUD(root,world){
    // Icons share a 24-unit stencil. Names and event text only enter text nodes.
    const paths={
        core:'M12 1 23 12 12 23 1 12zM12 8 16 12 12 16 8 12z',
        cash:'M3 7h18v13H3zM8 7V4h8v3M3 12h6v2h6v-2h6',
        charge:'M14 2 4 14h7l-1 8 10-12h-7z',
        med:'M9 3h6v6h6v6h-6v6H9v-6H3V9h6z',
        kill:'M4 11a8 8 0 1 1 16 0v4l-4 2v4H8v-4l-4-2zM8 11l2 1m4 0 2-1m-4 7v3',
        goal:'M4 21V3l8 2 8-2v11l-8 2-8-2',
        marker:'M4 6l8 5 8-5M4 13l8 5 8-5'
    };
    const icon=k=>`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linejoin="round" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="${paths[k]}"/></svg>`;
    const badge='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linejoin="round" stroke-width="1.9" stroke-linecap="round" aria-hidden="true"><path/></svg>';
    const field=k=>`<span data-h="${k}"></span>`;
    const bar=k=>`<i class="gauge"><i data-h="${k}"></i></i>`;
    const ability=(kind,key)=>`<span class="cast-slot" data-h="${kind}">
        <span class="orb"><span class="glyph" data-h="${kind}Icon"></span>
            ${kind==='hook'?'':`<span class="tier" data-h="${kind}Tier"></span>`}
            <span class="readout" data-h="${kind}time"></span></span>
        <span class="bind"><kbd>${key}</kbd>${field(kind+'Name')}
            ${kind==='hook'?'':`<span class="path" data-h="${kind}Path"></span>`}</span></span>`;
    const pad=n=>String(n).padStart(2,'0');
    const compass=['北','东北','东','东南','南','西南','西','西北'];
    const ticks=Array.from({length:13},(_,i)=>`<i><span>${compass[(i+6)%8]}</span></i>`).join('');
    root.innerHTML=`
        <div class="cast-flash" data-h="cast" hidden></div>
        <div class="vitals-flash" data-h="flash"></div>
        <div class="mission">
            <div class="brief">
                <div class="wave">${field('wave')}<small>波次</small></div>
                <div class="zone"><b>${field('front')}</b>${field('phase')}</div>
                <div class="timer">${field('timer')}${field('caption')}</div>
            </div>
            <div class="gate">${icon('core')}<span class="core-label">核心</span>
                <span class="core-alert" role="alert" data-h="coreAlert" hidden>${icon('core')}核心受袭</span>
                ${bar('gatehp')}${field('gate')}${icon('charge')}${field('bank')}</div>
            <div class="boss" data-h="boss" hidden>
                <div class="boss-title"><b role="alert">${icon('kill')}${field('bossTag')}${field('bossName')}</b>${field('bossReadout')}</div>
                ${bar('bossHp')}
            </div>
            <div class="order" data-h="order">${icon('goal')}${field('task')}${field('score')}${field('reward')}</div>
            <div class="ready" data-h="rally"><kbd>T</kbd>提前开波</div>
            <div class="order" data-h="pursuit" hidden>${icon('marker')}${field('pressure')}</div>
        </div>
        <div class="heading"><div class="ticks" data-h="ticks">${ticks}</div><b data-h="bearing"></b></div>
        <canvas class="radar" data-h="radar" aria-label="小地图，显示自己、队友、核心与附近的感染者" width="360" height="360"></canvas>
        <div class="marks">${'<div class="pin" hidden><b></b><span></span><i></i></div>'.repeat(7)}</div>
        <div class="team">${`<div class="mate" hidden>${badge}<div><b></b><i class="gauge"><i></i></i></div><span></span></div>`.repeat(3)}</div>
        <div class="loadout">
            <div class="identity"><b data-h="role"></b><span data-h="who"></span>${icon('kill')}${field('kills')}</div>
            <div class="hp">${icon('med')}<span class="life">${field('hp')}${field('maxHp')}</span>
                <div class="vitals">${bar('health')}${bar('barrier')}<div>${field('armor')}${field('shield')}</div></div>
                <span class="aid"><kbd>G</kbd>${icon('med')}${field('med')}</span></div>
        </div>
        <div class="abilities">${ability('hook','C')}${ability('skill','E')}${ability('ult','Q')}</div>
        <div class="magazine">
            <div class="money">${icon('cash')}物资${field('cash')}</div>
            <div class="gun"><b data-h="slot"></b>${field('gun')}</div>
            <div class="count">${field('ammo')}<i>/</i>${field('stock')}<small data-h="caliber"></small></div>
            ${bar('shots')}
            <div class="melee-input">${field('mode')}${field('reach')}</div>
            <div class="stowed" data-h="stowed"></div>
            <div class="hotkeys"><kbd data-h="weaponKey"></kbd>${field('weaponAction')}<kbd>V</kbd>近战<kbd>X</kbd>丢弃</div>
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
            <div data-h="buy"><kbd>F</kbd>物资站</div>
        </div>
        <div class="rescue" data-h="rescue">${icon('med')}${field('state')}</div>
        <div class="dispatch" data-h="dispatch" aria-live="polite"></div>
        <div class="rate">${field('fps')} FPS</div>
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
    const radar=createRadar(ui.radar,world);
    const touch=matchMedia('(pointer:coarse)');
    const attackButton=document.querySelector('#pad [data-action="fire"]');
    const labels=Array.from(ui.ticks.querySelectorAll('span'));
    // One live meter per action. On touch it is also the control's face.
    if(touch.matches)for(const kind of ['hook','skill','ult']){
        document.querySelector('#pad [data-action="'+kind+'"]').replaceChildren(ui[kind]);
    }
    ui.hookIcon.innerHTML=abilityIcon('hook');
    text(ui.hookName,'钩锁');
    let heroId,roleId;
    function meter(slot,fraction,state){
        const fill=Math.floor(Math.max(0,Math.min(1,fraction))*100)+'%';
        if(slot.style.getPropertyValue('--fill')!==fill)slot.style.setProperty('--fill',fill);
        if(slot.dataset.state!==state)slot.dataset.state=state;
    }
    function abilities(p,role){
        if(heroId!==p.hero){
            heroId=p.hero;
            ui.ultIcon.innerHTML=abilityIcon('ult',heroId);
            ui.ult.style.setProperty('--ink',HEROES[heroId].color);
            text(ui.ultName,HEROES[heroId].ult);
        }
        if(roleId!==p.role){
            roleId=p.role;
            ui.skillIcon.innerHTML=abilityIcon('skill',roleId);
            ui.skill.style.setProperty('--ink',role.color);
            text(ui.skillName,role.skill);
        }
        text(ui.ultTier,p.ranks.ult+1);
        text(ui.skillTier,p.ranks.skill+1);
        text(ui.ultPath,abilityPath(p,'ult')?.name||'');
        text(ui.skillPath,abilityPath(p,'skill')?.name||'');
        const ready=p.charge>=ULT_COST;
        meter(ui.ult,p.charge/ULT_COST,ready?'ready':'charging');
        text(ui.ulttime,ready?'就绪':Math.floor(100*p.charge/ULT_COST)+'%');
        meter(ui.skill,1-p.skill/skillCooldown(p),p.buff>0?'active':p.skill>0?'cooling':'ready');
        text(ui.skilltime,p.buff>0?Math.ceil(p.buff)+'s':p.skill>0?Math.ceil(p.skill)+'s':'');
        const range=p.hook?Math.hypot(p.hook.x-p.x,p.hook.y-p.y-1.66,p.hook.z-p.z):p.hookRange;
        ui.cross.classList.toggle('in-reach',!!p.hookRange);
        meter(ui.hook,p.hook?1-range/p.hook.distance:1,p.hook?'active':'ready');
        text(ui.hooktime,range?Math.round(range)+'m':'');
    }
    function updateStatus(v,p,ads,gun){
        const prep=v.phase==='prep',sec=Math.max(0,Math.ceil(v.left)),role=ROLES[p.role];
        root.classList.toggle('h-prep',prep);
        root.classList.toggle('h-xl',!!v.xl);
        root.classList.toggle('h-urgent',prep&&sec<=10);
        root.classList.toggle('h-gate',v.gate<=30);
        const attack=coreUnderAttack(v),boss=v.boss;
        root.classList.toggle('h-impact',attack);
        show(ui.coreAlert,attack);
        root.classList.toggle('h-boss',!!boss);
        show(ui.boss,boss);
        if(boss){
            const entering=v.time-boss.at<4;
            ui.boss.classList.toggle('incoming',entering);
            text(ui.bossTag,entering?'BOSS 来袭':'BOSS');
            text(ui.bossName,SPECIAL[boss.kind]);
            text(ui.bossReadout,entering?FRONTS[boss.front]:Math.ceil(boss.hp)+' / '+boss.maxHp);
            gauge(ui.bossHp,boss.hp/boss.maxHp);
        }
        const maxHp=trainingValue(p,'health');
        root.classList.toggle('h-low',p.hp<=maxHp*.3);
        root.classList.toggle('h-empty',!!gun&&!gun.melee&&p.ammo<=gun.mag*.2);
        root.classList.toggle('h-melee',!gun||!!gun.melee);
        text(ui.wave,pad(v.wave));
        text(ui.front,FRONTS[v.front]);
        text(ui.phase,(v.xl?'巨潮':v.surge?'千人潮':'尸潮')+(prep?'将至':'来袭'));
        text(ui.timer,prep?pad(Math.floor(sec/60))+':'+pad(sec%60):Math.max(0,v.quota-v.sent)+v.alive);
        text(ui.caption,prep?'准备时间':'本波剩余');
        text(ui.gate,corePercent(v.gate)+'%');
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
        const pursued=v.phase==='wave' && p.hp>0 && p.pressure>0;
        show(ui.pursuit,pursued);
        if(pursued)text(ui.pressure,'据点外追击 · 最多 '+p.pressure+' 只');
        let m=0;
        for(const mate of v.players){
            if(mate.id===p.id)continue;
            const row=mates[m++];
            show(row.el,true);
            row.el.classList.toggle('out',mate.hp<=0);
            roleIcon(row.badge,mate.role);
            text(row.name,mate.name);
            text(row.status,mate.down>0?'求援 '+Math.ceil(mate.down)+'s':
                mate.respawn>0?'复活 '+Math.ceil(mate.respawn)+'s':
                prep&&mate.ready?'就绪':Math.round(Math.hypot(mate.x-p.x,mate.z-p.z,mate.y-p.y))+'m');
            gauge(row.bar,mate.hp/trainingValue(mate,'health'));
        }
        while(m<mates.length)show(mates[m++].el,false);
        text(ui.role,role.name);
        text(ui.who,p.name);
        text(ui.kills,p.kills);
        text(ui.hp,Math.ceil(p.hp));
        text(ui.maxHp,'/ '+maxHp);
        gauge(ui.health,p.hp/maxHp);
        gauge(ui.barrier,p.shield>0?p.shield/p.shieldMax:0);
        text(ui.armor,'护甲 '+trainingValue(p,'armor')+'%');
        text(ui.shield,p.shield>0?'盾 +'+Math.ceil(p.shield):'');
        abilities(p,role);
        text(ui.med,p.med);
        text(ui.cash,p.cash);
        text(ui.gun,gun?gunName(p,true):'空手');
        text(ui.slot,p.slot?'2 副':'1 主');
        const other=weaponSlot(p,1-p.slot);
        text(ui.stowed,(p.slot?'1 主　':'2 副　')+gunName(other,true));
        const reload=gun?.mag===1?'装填':'换弹';
        text(ui.weaponKey,!gun||gun.melee?'M':'R');
        text(ui.weaponAction,!gun||gun.melee?'地图':reload);
        const action=gun?.melee?'攻击':'开火';
        if(touch.matches&&attackButton.textContent!==action){
            text(attackButton,action);
            attackButton.setAttribute('aria-label',action);
        }
        show(ui.reload,gun&&!gun.melee&&(p.reload>0||p.ammo<=0));
        if(!gun){
            text(ui.mode,'V　快速近战');text(ui.reach,'');
        }else if(gun.melee){
            text(ui.mode,meleeInput(gun,touch.matches));
            text(ui.reach,gun.range+' m');
        }else{
            text(ui.ammo,pad(p.ammo));
            text(ui.stock,reserve(p));
            text(ui.caliber,AMMO[gun.ammoType].name);
            gauge(ui.shots,p.ammo/gun.mag);
            text(ui.reloadtext,p.reload>0?reload+'中':reserve(p)>0?(touch.matches?'':'R　')+reload:'弹药耗尽　切换武器');
            gauge(ui.reloadbar,p.reload>0?1-p.reload/gun.reload:0);
        }
        show(ui.rescue,p.hp<=0);
        show(ui.sight,p.hp>0);
        if(p.hp<=0)text(ui.state,p.down>0?'等待救援　'+Math.ceil(p.down)+'s':Math.ceil(p.respawn)+' 秒后在本区复活');
        show(ui.action,p.hp>0&&(p.interact||p.shop)&&ads<.6);
        ui.action.classList.toggle('store',p.shop&&!p.interact&&v.phase==='wave');
        show(ui.use,p.interact);
        show(ui.buy,p.shop&&!p.interact);
        if(p.interact){
            const parts=p.interact.match(/^(按住|长按|按)?\s*([A-Z])\s*(.+)$/);
            text(ui.hold,touch.matches?(p.pickup?'交互':'按住交互'):parts?.[1]||'');
            text(ui.key,parts?.[2]||'F');
            text(ui.useText,parts?.[3]||p.interact);
            gauge(ui.using,p.progress);
        }
    }
    // Only deliberate squad pings and requests for help go over the world.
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
            text(ui.warning,isSpecial(enemy)?SPECIAL[enemy]:'');
        }
        let used=0;
        const gap=Math.min(112,w*.25);
        const landscape=touch.matches&&h<=565;
        const portrait=touch.matches&&w<=520;
        const maxX=w/2-(landscape?Math.min(248,w*.31):58);
        const maxY=h/2-Math.min(h*.34,portrait?222:landscape?134:75);
        function mark(target,key,label,height){
            const x=target.x-p.x,y=target.y-p.y,z=target.z-p.z;
            const dist=Math.hypot(x,y,z),dy=y+height-(p.hp>0?1.66:1);
            const side=ca*x-sa*z,fw=-sa*x-ca*z,depth=fw*cp+dy*sp;
            const a=Math.atan2(side,fw);
            let u=F*side/depth,t=F*(fw*sp-dy*cp)/depth;
            const corner=u<-w*.5+255&&(t<-h*.5+165||t>h*.5-215)||u>w*.5-206&&(t>h*.5-182||t<-h*.5+252);
            const edge=depth<.1||Math.abs(u)>maxX||Math.abs(t)>maxY||corner;
            if(edge){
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
        for(const mate of v.players)if(mate.id!==p.id&&mate.down>0)mark(mate,'med',mate.name,1.5);
        for(const mate of v.players)if(mate.mark&&ads<.55)
            mark(mate.mark,'goal',mate.id===p.id?'标记':mate.name,.23);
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
        let rank=e.splashKill||e.kill ? 2 : 0,count=0;
        if(e.impacts)for(let i=4;i<e.impacts.length;i+=5){
            const flags=e.impacts[i];
            rank=Math.max(rank,flags&3);
            count+=flags>>2;
        }
        if(hitAt===now&&rank<hitRank)return;
        const [arm,span,kick]=e.type==='melee'?(e.weapon===2?[6,.09,.19]:[8,.13,.33]):strikes[e.gun];
        const fatal=rank&2,head=rank&1;
        hitAt=now;hitRank=rank;hitSpan=span+(fatal?.055:head?.024:0);hitKick=kick;
        ui.hit.className='hit'+(fatal?' fatal':'')+(head?' head':'')+(count>1?' multi':'');
        ui.hit.style.setProperty('--arm',arm+(fatal?2:head?1:0)+'px');
    }
    let lastTime=-1,lastPlayer,noticeUntil=0,chainUntil=0,chain=0,bounty=0,wounded=0,fromX,fromZ;
    let castUntil=0,castLength;
    function feedback(v,p,events,ads,gun){
        const now=v.time;
        if(now<lastTime||lastPlayer!==p.id){
            noticeUntil=chainUntil=wounded=chain=castUntil=0;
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
            }else if(e.type==='ult'||e.type==='skill'||e.type==='hook'&&!e.miss){
                const duration=e.type==='ult'?.85:e.type==='skill'?.48:.26;
                if(now+duration>castUntil){
                    castUntil=now+duration;castLength=duration;
                    ui.cast.dataset.kind=e.type;
                    ui.cast.style.color=e.type==='ult'?HEROES[p.hero].color:e.type==='skill'?ROLES[p.role].color:'';
                }
            }else if(e.type==='kill'){
                chain=now<chainUntil?chain+1:1;
                bounty=(chain>1?bounty:0)+e.reward;
                chainUntil=now+1.7;
                text(ui.streak,(e.head?'精准击杀':isSpecial(e.kind)?SPECIAL[e.kind]:'击杀')+(chain>1?' ×'+chain:'')+(bounty?'　物资 +'+bounty:''));
            }else if((e.type==='shot'&&(e.impacts?.length||e.splash))||(e.type==='melee'&&e.hit)){
                strike(e,now);
            }
        }
        show(ui.dispatch,now<noticeUntil);
        show(ui.cast,now<castUntil&&p.hp>0);
        if(!ui.cast.hidden)ui.cast.style.opacity=((castUntil-now)/castLength*(reduced.matches?.3:1)).toFixed(2);
        show(ui.streak,chainUntil-now>.48);
        const age=(now-hitAt)/hitSpan;
        show(ui.hit,age<1);
        if(age<1){
            ui.hit.style.opacity=Math.min(1,(1-age)*1.8);
            ui.hit.style.scale=reduced.matches?'1':(1+hitKick*Math.max(0,1-age*2.6)**2+age*age*.22).toFixed(3);
        }
        const hurt=Math.max(0,(wounded-now)/.65);
        ui.flash.style.opacity=Math.min(1,hurt+(root.classList.contains('h-low')?.38:0));
        ui.wound.style.opacity=Math.min(1,hurt*2);
        if(hurt){
            const angle=Math.atan2(fromX-p.x,p.z-fromZ)+p.yaw;
            ui.wound.style.transform='rotate('+angle+'rad)';
        }
        const gap=!gun?10:gun.melee?(gun.auto?7:12):5+(1-ads)*(.52*Math.hypot(p.vx,p.vz)+gun.spread*230+4)+(p.bloom||0)*13;
        ui.cross.style.setProperty('--gap',gap.toFixed(1)+'px');
    }
    return function draw(v,p,events,ads,dt,stats){
        const gun=weaponConfig(p);
        updateStatus(v,p,ads,gun);
        radar(v,p,stats.actors);
        directions(v,p,ads,stats);
        feedback(v,p,events,ads,gun);
        text(ui.fps,stats.fps||'–');
        show(ui.stats,stats.show);
        if(stats.show){
            text(ui.stats,'渲染  '+Number(stats.ms).toFixed(1)+' ms\n'+stats.w+' × '+stats.h+
                '\n帧间隔 P95  '+Number(stats.p95||0).toFixed(1)+' ms'+
                '\n在场 '+(v.alive+v.roaming+v.pursuing)+'   视锥内 '+stats.visible+(stats.lan?'\n延迟 '+Math.round(stats.ping)+' ms':''));
        }
    };
}
