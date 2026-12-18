// The station only submits orders. Both solo and LAN render the confirmed inventory.
function createShop(root,armory,icon) {
    const tabs={supplies:'补给与布防',arms:'武器购买',upgrade:'武器升级',
        skill:TRAINING.skill.name,ult:TRAINING.ult.name,stats:'个人属性'};
    const labels=['主武器','副武器'];
    const price=n=>`<b class="s-price">${n}${icon('cash')}</b>`;
    const image=gun=>`<img data-gun="${gun}" alt="" draggable="false">`;
    const bullets=[
        'M4 35V17l2-4 2-8 2 8 2 4v18zm12 0V17l2-4 2-8 2 8 2 4v18zm12 0V17l2-4 2-8 2 8 2 4v18z',
        'M4 35V18a4 5 0 0 1 8 0v17zm12 0V18a4 5 0 0 1 8 0v17zm12 0V18a4 5 0 0 1 8 0v17z',
        'M6 35V10h12v25zm16 0V10h12v25zM6 27h12m4 0h12',
        'M8 35V17l2-4 3-11 3 11 2 4v18zm16 0V17l2-4 3-11 3 11 2 4v18z'
    ];
    const ammunition=i=>`<svg viewBox="0 0 40 40" fill="none" stroke="currentColor" stroke-width="1.8"
        stroke-linejoin="round" aria-hidden="true"><path d="${bullets[i]}M4 31h32"/></svg>`;
    let tab='supplies',selected,player,world,layout,treeView,preview=0;
    root.innerHTML=`<nav aria-label="物资站分类">${Object.entries(tabs).map(([key,name])=>
        `<button data-page="${key}">${name}</button>`).join('')}</nav>
        <div class="s-body">
            <aside></aside>
            <div class="s-goods"></div>
        </div>`;
    const side=root.querySelector('aside'),goods=root.querySelector('.s-goods');
    function loadout(p) {
        return labels.map((label,slot)=>{
            const w=weaponSlot(p,slot),g=GUNS[w.gun],holding=p.slot===slot&&g;
            const info=!g?'':g.melee?'近战':AMMO[g.ammoType].name;
            return `<button class="s-slot" data-select="${slot}" ${!g?'disabled':''}
                aria-pressed="${!!g&&(tab==='upgrade'?selected===slot:!!holding)}">
                <span><kbd>${slot+1}</kbd>${label}${holding?'<em>手持中</em>':''}</span>
                ${g?image(w.gun):'<i>＋</i>'}
                <strong>${gunName(w,!!w.tree)}</strong>
                <small>${info}${g&&!g.melee?`<span data-load="${slot}"></span>`:''}</small>
            </button>`;
        }).join('');
    }
    function supplies(p) {
        const ammo=AMMO.map(({name,rounds,cost,offer},i)=>{
            const used=labels.filter((_,slot)=>GUNS[weaponSlot(p,slot).gun]?.ammoType===i);
            const forSlot=used.length===2?'主副共用':used[0];
            return `<button data-buy="${offer}" class="s-pack ${forSlot?'s-matched':''}">
                ${ammunition(i)}
                <span><strong>${name} <em>+${rounds}</em></strong>
                <small>储备 <b data-reserve="${i}"></b>${forSlot?'　'+forSlot:''}</small></span>
                ${price(cost)}</button>`;
        });
        const tools=[1,2,11,5,3,4].map(i=>{
            const o=SHOP[i];
            return `<button data-buy="${i}">${icon(i)}<span><strong>${o.name}</strong>
                <small data-detail="${i}"></small></span>${price(o.cost)}</button>`;
        });
        return `<h3>弹药补给<small>储备无上限</small></h3><div class="s-packs">${ammo.join('')}</div>
            <h3>战场支援<small data-sector></small></h3><div class="s-aid">${tools.join('')}</div>`;
    }
    function weapons(p) {
        const cards=[];
        for(const [id,{equip:gun,cost}] of SHOP.entries()){
            const g=GUNS[gun];
            if(!g||g.melee&&ROLES[p.role].weapon!==gun)continue;
            const owned=gun===p.primary||gun===p.secondary;
            const stats=g.melee?`伤害 ${g.damage[0]} · 距离 ${g.range} m`:
                `${AMMO[g.ammoType].name}　${g.mag} + ${AMMO[g.ammoType].rounds} 发`;
            cards.push(`<button data-buy="${id}" ${g.melee?'class="s-role"':''} ${owned?'disabled':''}>
                <strong>${g.name}</strong>${image(gun)}
                <span><small>${stats}</small>${owned?'<em>已装备</em>':price(cost)}</span></button>`);
        }
        const slot=pickupSlot(p);
        return `<h3>武器库<small>${weaponSlot(p,slot).gun<0?'装入':'替换'}${labels[slot]}</small></h3>
            <div class="s-arms">${cards.join('')}</div>`;
    }
    const levels=Array.from({length:LEVEL_CAP},(_,i)=>i+1);
    function ladder(level) {
        return `<div class="s-tiers">${levels.map((t,i)=>`<b class="${i<=level?'done':''}">${t}</b>`).join('')}</div>`;
    }
    const order=(id,slot)=>slot===undefined?id:id+':'+slot;
    function upgradeControls(level,id,slot) {
        const max=id===undefined;
        return `<div class="s-up-actions">
                ${max?'':`<button class="s-up" data-buy="${order(id,slot)}">升级至 ${level+2}级${price(SHOP[id].cost)}</button>`}
                <button data-view="tree" class="${max?'s-up':'s-preview'}">${max?'进阶天赋':'预览天赋'}${icon('next')}</button>
            </div>`;
    }
    const talentIcons={boost:'power',cooldown:'clock',revive:'health',shield:'armor',share:'armor',
        heal:'health',med:1,repair:2,refund:11,haste:'clock'};
    function talents(w,paths,title,slot) {
        const chosen=paths.find(r=>w.tree&r.mask),path=chosen||paths[preview],ready=w.level===LEVEL_CAP-1;
        const learned=path.nodes.filter(n=>w.tree&n.bit).length;
        const status=chosen?`已点亮 ${learned} / ${path.nodes.length}`:ready?'三选一 · 进阶后锁定':'10级开放进阶';
        const routes=paths.map((r,i)=>{
            const active=r===path,n=r.nodes[0];
            return `<button data-branch="${i}" aria-pressed="${active}" ${chosen?'disabled':''}>
                <b>0${i+1}</b><span>${r.name}<small>${n.name} ${n.effect}</small></span>
                ${chosen?icon(active?'check':'lock'):''}</button>`;
        });
        const nodes=path.nodes.map((n,i)=>{
            const on=!!(w.tree&n.bit),available=canLight(w,n);
            const state=on?'lit':available?'open':'locked';
            const action=on?icon('check')+'已点亮':(available?(i?'点亮':'确认进阶'):icon('lock'))+price(SHOP[n.offer].cost);
            return `<button class="s-node ${state}" data-node="${i}" ${available?`data-buy="${order(n.offer,slot)}"`:'disabled'}>
                ${icon(talentIcons[n.stat]??n.stat)}<strong>${n.name}</strong><em>${n.effect}</em><span>${action}</span></button>`;
        });
        const links=['M16 50H33V25H50 M33 50V75H50','M50 25H67V50','M50 75H67V50','M67 50H84']
            .map((d,i)=>`<path d="${d}" class="${w.tree&path.nodes[i].bit?'lit':''}"/>`).join('');
        return `<h3 class="s-tree-title">${title}<small>${status}</small>
                <button data-view="model">${tab==='upgrade'?'武器':tab==='skill'?'技能':'大招'}详情</button></h3>
            <div class="s-routes" aria-label="进阶路线">${routes.join('')}</div>
            <div class="s-tree" aria-label="${path.name}天赋树">
                <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">${links}</svg>
                ${nodes.join('')}
            </div>`;
    }
    function upgrade(p) {
        const w=weaponSlot(p,selected),g=weaponConfig(w);
        if(!g)return '<div class="s-none">未携带武器</div>';
        const level=w.level,id=g.upgrades[level],max=id===undefined;
        if(treeView??max)return talents(w,g.paths,gunName(w,true),selected);
        const next=max?level:level+1;
        const clean=n=>+n.toFixed(2);
        const stat=(title,values,suffix='')=>`<div><small>${title}</small><b>${clean(values[level])}${suffix}</b>
            ${max?'':`<em>→　${values[next]}${suffix}</em>`}</div>`;
        const stats=stat(g.melee?'每击伤害':'单发伤害',g.damage,g.pellets>1?' × '+g.pellets:'')+
            (g.blast?stat('爆心伤害',g.blast.map(b=>b.power))+stat('爆炸半径',g.blast.map(b=>b.radius),' m'):'');
        const detail=g.melee?`距离 ${clean(g.range)} m · 最多命中 ${g.targets} 人 · ${clean(g.interval)} 秒/击`:
            `${AMMO[g.ammoType].name} · ${g.mag} 发弹匣 · ${g.mag===1?clean(g.reload)+' 秒/发':Math.round(60/g.interval)+' 发/分'}`;
        return `<h3>${labels[selected]}　${gunName(w)}<small>${detail}</small></h3>
            <div class="s-model" role="img" aria-label="${g.name}，可旋转"><span>拖动旋转</span></div>
            ${ladder(level)}
            <div class="s-stats">${stats}</div>
            ${upgradeControls(level,id,selected)}`;
    }
    function profile(p) {
        const hero=HEROES[p.hero],role=ROLES[p.role];
        const row=(key,i,name)=>`<button class="s-ability" data-page="${key}" aria-pressed="${tab===key}">
            <kbd>${key==='skill'?'E':'Q'}</kbd>${abilityIcon(key,i)}${name}<em>${p.ranks[key]+1}级</em></button>`;
        return `<div class="s-profile">
            <div class="s-portrait" style="--accent:${hero.color}">
                <img src="${portrait(p.hero)}" alt="">
                <strong>${hero.name}<small>${role.name}</small></strong>
            </div>
            ${row('skill',p.role,role.skill)}${row('ult',p.hero,hero.ult)}
        </div>`;
    }
    function comparison(values,unit,level,current=values[level]) {
        const next=values[level+1];
        return `<span class="s-values"><b>${current}${unit}</b>
            ${next===undefined?'':`${icon('next')}<em>${next}${unit}</em>`}</span>`;
    }
    function ability(p) {
        const skill=tab==='skill',i=skill?p.role:p.hero,info=skill?ROLES[i]:HEROES[i];
        const power=abilityTrack(p,tab),level=p.ranks[tab],tree=p[tab+'Tree'];
        const path=abilityPath(p,tab),id=TRAINING[tab].upgrades[level];
        const title=`${info[tab]} ${level+1}级${path?' · '+path.name:''}`;
        if(treeView??(id===undefined))return talents({level,tree},power.paths,title);
        const current=skill?skillPower(p):ultPower(p);
        const cooldown=skill?`<div><small>冷却时间</small>
            ${comparison(levels.map((_,rank)=>skillCooldown(p,rank)),' 秒',level)}</div>`:'';
        return `<h3><kbd>${skill?'E':'Q'}</kbd>${title}<small data-state></small></h3>
            <div class="s-power" style="--accent:${info.color}">
                <div class="s-emblem">${abilityIcon(tab,i)}</div>
                <div class="s-effects"><div><small>${power.label}</small>
                    ${comparison(power.values,power.unit,level,current)}</div>${cooldown}</div>
            </div>
            ${ladder(level)}
            ${upgradeControls(level,id)}`;
    }
    function stats(p) {
        const cards=Object.entries(TRAINING).filter(([,track])=>track.values).map(([key,track])=>{
            const level=p.ranks[key],id=track.upgrades[level],max=id===undefined;
            return `<button data-stat="${key}" ${max?'disabled':`data-buy="${id}"`}>
                <span class="s-stat-title">${icon(key==='medicine'?1:key)}<strong>${track.name}</strong>
                    ${max?'<em>已满级</em>':price(SHOP[id].cost)}</span>
                ${comparison(track.values,track.unit,level)}
                <span class="s-pips" aria-label="${level} 级">${track.costs.map((_,i)=>
                    `<i class="${i<level?'done':i===level?'next':''}"></i>`).join('')}</span>
            </button>`;
        });
        return `<h3>个人属性<small data-state></small></h3><div class="s-attributes">${cards.join('')}</div>`;
    }
    function rebuild(p) {
        const focused=document.activeElement;
        const order=focused?.dataset.buy;
        const wasUpgrade=focused?.classList.contains('s-up');
        const slot=focused?.dataset.select;
        const stat=focused?.dataset.stat;
        const branch=focused?.dataset.branch;
        const personal=tab==='skill'||tab==='ult'||tab==='stats';
        for(const b of root.querySelectorAll('nav button'))b.setAttribute('aria-pressed',b.dataset.page===tab);
        side.setAttribute('aria-label',personal?'当前角色':'随身武器');
        side.innerHTML=personal?profile(p):loadout(p);
        goods.innerHTML=({supplies,arms:weapons,upgrade,skill:ability,ult:ability,stats})[tab](p);
        for(const img of root.querySelectorAll('img[data-gun]'))img.src=armory.picture(+img.dataset.gun);
        const model=goods.querySelector('.s-model');
        if(model)armory.mount(model,weaponSlot(p,selected).gun);
        if(slot!=null)side.children[slot].focus({preventScroll:true});
        if(branch!=null)goods.querySelector('[data-branch="'+branch+'"]').focus({preventScroll:true});
        if(order){
            const next=goods.querySelector(wasUpgrade?'.s-up':stat?'[data-stat="'+stat+'"]':'[data-buy="'+order+'"]');
            (next&&!next.disabled?next:root.querySelector('nav [aria-pressed=true]')).focus({preventScroll:true});
        }
    }
    const set=(node,value)=>{if(node.textContent!==value)node.textContent=value;};
    function update(v,p) {
        player=p;world=v;
        const key=[tab,selected,treeView,preview,p.slot,p.primary,p.secondary,p.level,p.otherLevel,p.tree,p.otherTree,
            p.hero,p.role,p.skillTree,p.ultTree,...Object.values(p.ranks)].join('/');
        if(layout!==key){layout=key;rebuild(p);}
        for(const el of side.querySelectorAll('[data-load]')){
            const w=weaponSlot(p,+el.dataset.load);
            set(el,w.ammo+' / '+reserve(p,w.gun));
        }
        const state=goods.querySelector('[data-state]');
        if(state&&tab==='skill')set(state,p.skill>0?'冷却中 · '+Math.ceil(p.skill)+' 秒':'技能就绪');
        if(state&&tab==='ult')set(state,p.charge>=ULT_COST?'大招就绪':'充能 '+Math.floor(p.charge*100/ULT_COST)+'%');
        if(tab==='stats')set(state,'生命 '+Math.ceil(p.hp)+' / '+trainingValue(p,'health')+'　护盾 '+Math.ceil(p.shield));
        if(tab==='supplies'){
            for(const el of goods.querySelectorAll('[data-reserve]'))set(el,String(p.reserves[el.dataset.reserve]));
            set(goods.querySelector('[data-sector]'),FRONTS[v.front]);
            for(const el of goods.querySelectorAll('[data-detail]')){
                const i=+el.dataset.detail;
                let desc,disabled=false;
                if(i===1){desc='持有 '+p.med+' / 3';disabled=p.med>=3;}
                else if(i===2){
                    disabled=v.gate>=100||coreUnderAttack(v);
                    desc=v.gate>=100?'核心完好':disabled?'核心受袭':corePercent(v.gate)+'% → '+corePercent(v.gate+25)+'%';
                }else if(i===11){desc=v.bank>=100?'蓄能已满':v.bank+'% → '+Math.min(100,v.bank+25)+'%';disabled=v.bank>=100;}
                else{
                    const type=['grid','turret','wall'][i-3];
                    const count=v.items.filter(a=>a.type===type&&a.front===v.front).length;
                    desc=SHOP[i].desc+'　'+count+'/2';disabled=count>=2;
                }
                set(el,desc);
                const button=el.closest('button');
                if(button.disabled!==disabled)button.disabled=disabled;
            }
        }
        for(const b of goods.querySelectorAll('[data-buy]')){
            const price=SHOP[b.dataset.buy.split(':')[0]].cost;
            b.classList.toggle('s-short',!b.disabled&&price>p.cash);
        }
    }
    root.addEventListener('click',e=>{
        const b=e.target.closest('button');
        if(!b||b.disabled||b.dataset.buy!=null)return;
        const {select,page,branch,view}=b.dataset;
        if(branch!=null)preview=+branch;
        else if(view){
            const level=tab==='upgrade'?weaponSlot(player,selected).level:player.ranks[tab];
            treeView=view==='tree'?true:level===LEVEL_CAP-1?false:undefined;
        }else{
            tab=page||'upgrade';
            selected=select==null?player.slot:+select;
            treeView=undefined;
            preview=0;
        }
        update(world,player);
        if(!b.isConnected&&branch==null&&select==null)root.querySelector('nav [aria-pressed=true]').focus({preventScroll:true});
        goods.scrollTop=0;
    });
    function hint(){
        if(tab==='upgrade'){
            const w=weaponSlot(player,selected);
            if(w.gun<0)return '可在武器购买页装备武器';
            if(w.tree)return labels[selected]+'　·　'+weaponPath(w).name+'路线';
            return w.level===LEVEL_CAP-1?'10级　·　选择进阶路线':'升至 10 级解锁三条进阶路线';
        }
        if(tab==='arms')return player.primary>=0&&player.secondary>=0?
            '购入后将丢下 '+gunName(player):'购入后装入空槽';
        if(tab==='skill'||tab==='ult'){
            const path=abilityPath(player,tab);
            if(path)return path.name+'路线　·　复活后保留';
            return player.ranks[tab]===LEVEL_CAP-1?'10级　·　选择进阶路线':'升至 10 级解锁三条进阶路线';
        }
        if(tab==='stats')return '本局有效　·　复活后保留';
        return '核心 '+corePercent(world.gate)+'%　·　应急蓄能 '+world.bank+'%';
    }
    return {update,hint};
}
