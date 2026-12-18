// Occupation marks shared with the HUD. A 24-unit viewBox, stroked paths.
const ROLE_MARKS = [
    'M4 10l8-6 8 6M4 16l8-6 8 6M4 22l8-6 8 6',
    'M9 3h6v6h6v6h-6v6H9v-6H3V9h6z',
    'M3 8l9-5 9 5v10l-9 4-9-4zM3 8l9 4 9-4m-9 4v10M7 6l9 4v5',
    'M4 21V6h16v15m-16-4h16M3 21h18M8 6V3m8 3V3M8 11h1m6 0h1M12 6v11',
    'M12 2l2 6 6-4-3 6 5 2-6 2 4 6-6-3-2 5-2-5-6 3 3-6-5-2 6-2-4-6 6 4z',
    'M12 2L3 6l2 9 7 7 7-7 2-9zM12 7v9',
    'M5 19L18 6l3-2-1 4L7 21M4 12l8 8M7 9L3 3l6 4M15 18l4 3 2-2-3-4',
    'M2 5h6m8 0h6M2 19h6m8 0h6M5 5v4l4 2m10-6v4l-4 2M5 19v-4l4-2m10 6v-4l-4-2M9 10h6v4H9z',
];

function meleeInput(g,touch){
    return (g.auto?'按住':touch?'点按':'单击')+(touch?'攻击':'左键');
}

// The controller owns the room. Only unfinished form fields live here.
function createMenu(root, send, armory) {
    const esc = v => String(v ?? '').replaceAll('&','&amp;').replaceAll('<','&lt;')
        .replaceAll('>','&gt;').replaceAll('"','&quot;');
    const digits = n => String(n).padStart(2,'0');
    const faces = HEROES.map((_,i) => esc(portrait(i)));
    const icons = {
        solo:'M12 3a4.5 4.5 0 1 0 .01 0M4 21v-2c0-3 3-5 8-5s8 2 8 5v2z',
        lan:'M8 4a4 4 0 1 0 .01 0M1 20v-1c0-3 2.5-5 7-5s7 2 7 5v1zM15 4a4 4 0 1 1 0 8M17 14q6 0 6 6h-5',
        next:'M4 12h15M12 5l7 7-7 7', back:'M20 12H5m7-7-7 7 7 7',
        sound:'M3 9h4l5-5v16l-5-5H3zM16 8q4 4 0 8m3-11q7 7 0 14',
        mute:'M3 9h4l5-5v16l-5-5H3zM16 9l6 6m0-6-6 6',
        full:'M9 4H4v5m11-5h5v5m0 6v5h-5M4 15v5h5',
        settings:'M3 6h10m4 0h4M3 12h4m4 0h10M3 18h10m4 0h4M13 6a2 2 0 1 1 4 0 2 2 0 0 1-4 0M7 12a2 2 0 1 1 4 0 2 2 0 0 1-4 0M13 18a2 2 0 1 1 4 0 2 2 0 0 1-4 0',
        ship:'M6 17l-3-6 9-3 9 3-3 6M6 10V5h12v5M10 5V2h4v3M12 9v8M2 20l5-1 5 1 5-1 5 1',
        signal:'M4 20v-4m5 4v-8m5 8V8m5 12V4',
        surge:'M14 2 4 14h7l-1 8 10-12h-7z',
        orbit:'M4 9c-6 4 2 9 12 7m-2-3 3 3-3 3M20 15C26 11 18 6 8 8m2 3L7 8l3-3',
        copy:'M8 8h12v13H8zM4 16V4h12', bot:'M5 7h14v12H5zM12 3v4M2 11v4m20-4v4M9 12v2m6-2v2',
        ...ROLE_MARKS,
    };
    const icon = key => `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor"
        stroke-width="1.9" stroke-linejoin="round" stroke-linecap="round"><path d="${icons[key]}"/></svg>`;
    // Cut-out lettering on a slant, with a split waterline through both glyphs.
    const title = `<h1 aria-label="断潮"><svg viewBox="0 0 305 132" role="img" aria-label="断潮">
        <defs><mask id="m-stencil"><path fill="white" d="M0 0h305v132H0z"/>
        <path d="M0 86L83 76l-16 5 94-12-28 7 172-21v4L190 74l20-5-96 14 14-6L0 91zM6 98l51-7-51 10zM141 37l45-8-39 4zM197 100l71-10-68 13zM48 26l61-10-40 4z"/>
        </mask></defs>
        <g fill="currentColor" mask="url(#m-stencil)"><g transform="translate(22 3) skewX(-9)">
        <path d="M2 9h16v94h48l-4 15H2zM37 2h14v98H37zM19 39h49v14H19zM19 10l11 2 6 22H25zM58 10l12-3-7 27H52zM21 70l16-22v20L21 92zm30-17 16 17v19L51 72z"/>
        <path d="M73 13l53-11v16l-38 8v43l-4 28-8 25H60l9-29 4-31zM82 41h48v16H82zm19 9h16v74h-16z"/>
        <path d="M145 3l27 10v18l-27-12zm-3 31 27 10v18L142 50zm-4 89 17-52h16l-15 52z"/>
        <path d="M189 1h15v34h-15zM173 12h49v13h-49z"/>
        <path d="M173 31h46v52h-46zM188 43v8h17v-8zm0 19v9h17v-9z" fill-rule="evenodd"/>
        <path d="M170 89h49v14h-49zm18-12h16v47h-16zM225 6h55v118h-28l-3-15h15V21h-24v54l-3 29-6 20h-16l7-26 3-32zM235 39h33v14h-33zm0 34h33v14h-33z"/>
        </g></g><path fill="var(--m-accent)" d="M17 88l81-10-27 6zm125-14 127-16-34 8z"/>
        </svg></h1>`;
    let m, tab='create', draft;
    const button = (key,label,cls='',attrs='') =>
        `<button type="button" data-op="${key}" class="${cls}" ${attrs}>${label}</button>`;
    const toggle = (key,value,label,selected,disabled=false) =>
        button(`${key}:${value}`,label,'m-toggle',`aria-pressed="${selected}" ${disabled?'disabled':''}`);
    const action = (op,label,disabled=false) =>
        button(op,`<span>${label}</span>${icon('next')}`,'m-go',disabled?'disabled':'');
    const tool = (key,symbol,label) => button(key, icon(symbol),'m-icon',`aria-label="${label}"`);
    const text = (label,value) => `<span>${label} <b>${value}</b></span>`;
    function header() {
        const home=m.screen==='home', lan=m.mode==='lan';
        const left=home?`<div class="m-route">${icon('ship')} 北外滩 <i></i> 七号客运站</div>`
            :`${button('back',icon('back')+'返回','m-back')}<span class="m-stage">${lan?'多人游戏':'单人游戏'}</span>
            <span class="m-breadcrumb">地图选择</span>${m.screen==='hero'?'<span class="m-breadcrumb">角色选择</span>':''}`;
        return `<header>${left}<div class="m-tools">
            ${tool('sound',m.sound?'sound':'mute',m.sound?'关闭声音':'开启声音')}
            ${tool('fullscreen','full','切换全屏')}</div></header>`;
    }
    function home() {
        const stats=m.profile;
        return `<div class="m-home">
            ${title}
            <div class="m-mode"><i></i>无尽防守<i></i></div>
            <nav aria-label="选择游戏模式">
                ${button('solo',icon('solo')+'单人游戏'+icon('next'),'m-choice')}
                ${button('lan',icon('lan')+'多人游戏<small>局域网</small>'+icon('next'),'m-choice')}
            </nav>
            ${button('settings',icon('settings')+'游戏设置','m-settings')}
        </div>${stats.games?`<div class="m-record">${text('最高波次',digits(stats.best))}${text('累计击杀',stats.kills)}</div>`:''}`;
    }
    function controls(host) {
        const rule=(op,symbol,label)=>button(op,icon(symbol)+label+'<span></span>','m-switch',
            `aria-pressed="${!!m[op]}" ${host?'':'disabled'}`);
        return `<div class="m-label">行动难度</div><div class="m-diff">
            ${DIFFICULTIES.map((name,i)=>toggle('difficulty',i,
                '<span class="m-rank">'+'<i></i>'.repeat(i+1)+'</span>'+name,i===m.difficulty,!host)).join('')}
        </div>${rule('bots','bot','电脑队友补位')}
        ${rule('surge','surge','千人潮<small>首波千人 · 脉冲仅限尸潮</small>')}`;
    }
    function roster(compact) {
        const room=m.room;
        return `<aside class="m-team ${compact?'m-mini':''}" aria-label="小队成员">
            <div class="m-line">${icon('signal')}<span>房间号</span><b>${esc(room.code)}</b>
            ${button('copy', icon('copy')+'复制邀请','m-copy')}</div>
            <div class="m-invite">${esc(room.address)}</div>
            <div class="m-roster">${room.players.map(p=>{
                const state=p.offline?'离线':p.bot?'电脑':p.ready?'已就绪':p.id===room.host?'房主':compact?'选择中':'已加入';
                return `<div class="m-player" data-ready="${p.ready&&!p.offline}">
                    <img src="${faces[p.hero]}" alt="">
                    <div><strong>${esc(p.name)}</strong><small>${ROLES[p.role].name}</small></div>
                    <span>${state}</span></div>`;
            }).join('')}</div>
        </aside>`;
    }
    function lounge() {
        const join=tab==='join';
        return `<form class="m-connect" autocomplete="off">
            <nav>${toggle('tab','create','创建房间',!join)}${toggle('tab','join','加入房间',join)}</nav>
            <label>玩家昵称<input name="name" value="${esc(draft.name)}" placeholder="输入昵称" maxlength="12" required></label>
            ${join?`<label>主机地址<input name="address" value="${esc(draft.address)}" autocapitalize="off"
                placeholder="192.168.1.2:19707" maxlength="96" required></label>
                <label>房间号<input name="code" value="${esc(draft.code)}" placeholder="6 位数字" pattern="[0-9]{6}"
                    inputmode="numeric" maxlength="6" required></label>`:''}
            ${join?'<p class="m-hint">可将房主发来的邀请直接粘贴到主机地址栏。</p>':
                location.protocol==='file:'?'<p class="m-hint">开房前请双击「启动断潮联机.cmd」。</p>':''}
            <button class="m-go" type="submit"><span>${join?'加入房间':'创建房间'}</span>${icon('next')}</button>
        </form>`;
    }
    function map() {
        const host=!m.room || m.room.host===m.id, lan=m.mode==='lan';
        return `<div class="m-map">
            <div class="m-label m-location">${icon('ship')}上海&nbsp; · &nbsp;北外滩</div>
            <h1>七号客运站</h1><p>守住登船大厅的供能核心，掩护最后一班渡船撤离。</p>
            ${lan&&!m.room?lounge():`${controls(host)}
                ${action('advance',host?'选择角色':'等待房主选图',!host)}`}
        </div>${m.room?roster(false):''}`;
    }
    function detail(kind,index) {
        const ult=kind==='ult', info=ult?HEROES[index]:ROLES[index];
        const title=ult?info.ult:`${info.skill}<small>冷却 ${info.cool} 秒</small>`;
        return `<div class="m-detail" style="--skill-color:${info.color}">
            <div class="m-emblem">${abilityIcon(kind,index)}<kbd>${ult?'Q':'E'}</kbd></div>
            <div><h3>${title}</h3>
            <p>${info.desc}</p></div></div>`;
    }
    function weapon(gun) {
        const g=GUNS[gun];
        const blast=g.blast?.[0];
        const mode=g.melee?meleeInput(g,matchMedia('(pointer:coarse)').matches):g.mag===1?'单发装填':g.auto?'全自动':'半自动';
        const hit=g.melee?'无需弹药':AMMO[g.ammoType].name+' · '+(blast?
            `爆心 ${blast.power} · 半径 ${blast.radius} 米`:`最多命中 ${g.pierce+1} 个目标`);
        const stat=(label,value)=>`<div><dt>${label}</dt><dd>${value}</dd></div>`;
        const stats=g.melee?
            [stat('单次伤害',g.damage[0]),stat('间隔 (秒)',g.interval),stat('距离 (米)',g.range),stat('目标上限',g.targets)]:
            [stat('单发伤害',g.damage[0]+(g.pellets>1?' × '+g.pellets:'')),stat('射速 (发/分)',Math.round(60/g.interval)),
                stat('弹匣 / 备弹',g.mag+' / '+g.stock),stat(g.mag===1?'装填 (秒)':'换弹 (秒)',g.reload)];
        return `<section class="m-weapon" aria-label="起始武器">
            <h3>${gunName({gun,level:0,tree:0})}<small>${mode} · ${hit}</small></h3>
            <div class="m-model" aria-label="${g.name}模型，拖动旋转" role="img">
                <span>${icon('orbit')}拖动旋转</span>
            </div>
            <dl>${stats.join('')}</dl>
        </section>`;
    }
    function hero() {
        const h=HEROES[m.hero], r=ROLES[m.role], room=m.room;
        const team=room?.players, self=team?.find(p=>p.id===m.id);
        const host=room?.host===m.id;
        const waiting=team?.some(p=>p.id!==m.id && !p.bot && !p.ready && !p.offline);
        return `<div class="m-select">
            <div class="m-person" style="--m-paint:${h.color}">
                <img class="m-portrait" src="${faces[m.hero]}" alt="">
                <div class="m-ident"><div class="m-label">${h.tag}</div><h1>${h.name}</h1><p>${h.bio}</p></div>
                <div class="m-heroes" role="group" aria-label="选择角色">
                    ${HEROES.map((hero,i)=>toggle('hero',i,`<img src="${faces[i]}" alt="${hero.name}">`,m.hero===i)).join('')}
                </div>
                ${detail('ult',m.hero)}
            </div>
            <div class="m-loadout">
                <h2>选择职业</h2>
                <div class="m-jobs" role="group" aria-label="选择职业">
                    ${ROLES.map((role,i)=>toggle('role',i,icon(i)+role.name,m.role===i)).join('')}
                </div>
                ${detail('skill',m.role)}
                ${weapon(r.weapon)}
                <div class="m-launch">
                    ${room?button('ready',self?.ready?'取消准备':'准备',host?'m-ready':'m-go'):''}
                    ${(!room || host)?action('start',waiting?'等待队友':'开始游戏',waiting):''}
                </div>
            </div>
            ${room?roster(true):''}
        </div>`;
    }
    function show(next) {
        const changing=root.dataset.page!==next.screen || next.mode!==m?.mode;
        const prev=document.activeElement;
        const focus=!changing && root.contains(prev) && prev.dataset.op;
        const entering=next.screen==='map' && next.mode==='lan' && !next.room;
        if(entering && !draft) {
            draft={name:next.name,address:next.address,code:''};
            tab='create';
        } else if(next.mode!=='lan') draft=null;

        m=next;
        root.dataset.page=m.screen;
        root.classList.toggle('m-enter',changing);
        root.innerHTML=header()+({home,map,hero}[m.screen]())+
            '<div class="m-message" role="status"></div>';
        if(m.screen==='hero'){
            armory().mount(root.querySelector('.m-model'),ROLES[m.role].weapon);
        }
        root.querySelector('.m-message').textContent=m.busy?'正在连接…':m.error||'';
        if(m.busy) {
            for(const el of root.querySelectorAll('button:not(.m-back),input'))el.disabled=true;
        }
        if(changing) root.scrollTop=0;
        if(focus) root.querySelector(`[data-op="${focus}"]`)?.focus({preventScroll:true});
    }
    root.addEventListener('input',e=>{
        if(e.target.name && draft) draft[e.target.name]=e.target.value;
    });
    root.addEventListener('paste',e=>{
        if(e.target.name!=='address') return;
        const invite=e.clipboardData.getData('text').trim().match(/^(\S+)\s+(\d{6})$/);
        if(!invite)return;
        e.preventDefault();
        e.target.value=draft.address=invite[1];
        e.target.form.elements.code.value=draft.code=invite[2];
    });
    root.addEventListener('submit',e=>{
        e.preventDefault();
        const {name,address,code}=Object.fromEntries(new FormData(e.target));
        if(!name.trim() || (tab==='join' && !address.trim())){
            root.querySelector('.m-message').textContent='请填写昵称和所需的房间信息';
            return;
        }
        send(tab,tab==='create'?{name:name.trim()}:{name:name.trim(),address:address.trim(),code});
    });
    root.addEventListener('click',async e=>{
        const btn=e.target.closest('[data-op]');
        if(!btn || btn.disabled)return;
        const [op,value]=btn.dataset.op.split(':');
        if(op==='tab'){
            tab=value;
            show(m);
        } else if(op==='copy'){
            const message=root.querySelector('.m-message');
            const info=`${m.room.address} ${m.room.code}`;
            try {
                await navigator.clipboard.writeText(info);
                message.textContent='已复制主机地址和房间号';
                setTimeout(()=>message.textContent='',2200);
            } catch {
                message.textContent=info;
            }
        } else if(op==='bots' || op==='surge') send('select',{[op]:!m[op]});
        else if(value!==undefined) send('select',{[op]:Number(value)});
        else send(op);
    });
    window.addEventListener('keydown',e=>{
        if(!m || root.hidden || e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey ||
            document.querySelector('#overlay:not([hidden]):not(:empty)') || e.target.matches?.('input,textarea')) return;
        const active=document.activeElement;
        if(e.key==='Enter' && !root.contains(active)){
            e.preventDefault();
            if(!e.repeat)root.querySelector('.m-choice,.m-go:not(:disabled)')?.click();
        }
        if(!e.key.startsWith('Arrow'))return;
        e.preventDefault();
        const group=active.closest('.m-heroes,.m-diff,.m-jobs,nav') ||
            (!root.contains(active) && root.querySelector('nav,.m-diff,.m-heroes')) || root;
        const set=Array.from(group.querySelectorAll('button:not(:disabled)'));
        const dir=(e.key==='ArrowLeft' || e.key==='ArrowUp')?-1:1;
        const step=group.classList.contains('m-jobs') && ['ArrowUp','ArrowDown'].includes(e.key)?4:1;
        const i=set.indexOf(active);
        set[i<0?0:(i+dir*step+set.length)%set.length]?.focus();
    });
    return {show};
}

