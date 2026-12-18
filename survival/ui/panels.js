// These panels never advance the simulation. A purchase is only an input until
// the host's next state and event confirm it, including in single player.
function createPanels(root,send,armory) {
    const two=n=>String(n).padStart(2,'0');
    const timer=t=>two(Math.floor(t/60))+':'+two(Math.floor(t%60));
    const esc=s=>String(s??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
    const signs={
        check:'M3 12l6 6L21 5',
        clock:'M12 3a9 9 0 1 0 .1 0M12 7v5l4 2',
        lock:'M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0v3M12 14v4',
        damage:'M4 20 18 6l3-1-1 4L6 22M4 12l8 8',
        head:'M12 2v5m0 10v5M2 12h5m10 0h5M12 4a8 8 0 1 0 .1 0M12 10a2 2 0 1 0 .1 0',
        special:'M3 5l5 5 4-8 4 8 5-5-2 12H5zM5 21h14',
        rate:'M2 6h5l5 6-5 6H2l5-6zM12 6h5l5 6-5 6h-5l5-6z',
        spread:'M2 6V3h5M2 18v3h5M22 6V3h-5M22 18v3h-5M8 12h8m-4-4v8',
        pierce:'M6 3v18M13 3v18M1 12h21l-5-5m5 5-5 5',
        radius:'M12 5a7 7 0 1 0 .1 0M12 9a3 3 0 1 0 .1 0M2 8V2h6M16 22h6v-6',
        power:'M12 1l2 7 7-4-4 7 6 2-7 2 4 7-8-5-7 5 3-7-7-2 6-2-4-7 7 4z',
        pellets:'M12 3a3 3 0 1 0 .1 0M6 13a3 3 0 1 0 .1 0M18 13a3 3 0 1 0 .1 0',
        targets:'M12 3a3 3 0 1 0 .1 0M6 21v-4a6 6 0 0 1 12 0v4M6 6a3 3 0 0 0 0 6m12-6a3 3 0 0 1 0 6M4 14l-2 2v4m18-6 2 2v4',
        range:'M2 12h20M7 7l-5 5 5 5M17 7l5 5-5 5',
        stun:'M2 11q1-7 9-7t9 8q-1 7-10 6t-5-8q3-4 9-1t-2 5M2 20h5m10 0h5',
        health:'M12 21 3 12C-2 5 7 0 12 7 17 0 26 5 21 12ZM3 12h5l2-3 3 6 2-3h6',
        armor:'M12 2 3 6v5q1 7 9 11 8-4 9-11V6zM12 6v11M7 8l5-2 5 2',
        reload:'M21 11a9 9 0 1 0-2 7M21 4v7h-7M10 16V9l2-3 2 3v7z',
        cash:'M2 7l10-5 10 5v11l-10 5-10-5zm0 0 10 5 10-5m-10 5v11M7 5l10 5v5',
        next:'M3 12h17m-7-7 7 7-7 7', exit:'M13 4H4v16h9M9 12h12m-5-5 5 5-5 5',
        full:'M3 9V4h6m6 0h6v5M3 15v5h6m6 0h6v-5',
        close:'M5 5l14 14M5 19 19 5', gear:'M3 6h5m4 0h9M3 12h10m4 0h4M3 18h2m4 0h12M8 4v4h4V4zM13 10v4h4v-4zM5 16v4h4v-4Z',
        replay:'M4 4v6h6M4 10a8 8 0 1 1 2 8', alert:'M12 2L1 21h22zM12 9v5m0 2v2',
        radio:'M3 3a13 13 0 0 0 0 17m18 0a13 13 0 0 0 0-17M7 6a8 8 0 0 0 0 11m10 0a8 8 0 0 0 0-11M10 11a2 2 0 1 1 4 0 2 2 0 0 1-4 0m2 2v9',
        1:'M9 3h6v6h6v6h-6v6H9v-6H3V9h6z', 2:'M2 21V4h20v17M6 21V8h12v13M6 12h12M6 16h12M1 21h22',
        3:'M14 1 5 14h6l-1 9 9-14h-6zM3 4v6m18 5v6',
        4:'M10 4h8v7H6V4zm8 2h5m-13 5-6 10m10-10 6 10M12 13v8M1 3v3h5',
        5:'M4 22V2m16 20V2M2 6h20v11H2zM3 11l5-5m-6 11L13 6m-4 11L20 6m-4 11 6-6',
        11:'M5 22V5h14v17zM9 2h6M8 18h8M8 14h8M8 10h8'
    };
    const icon=k=>`<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor"
        stroke-width="1.85" stroke-linejoin="round">${'<path d="'+signs[k]+'"/>'}</svg>`;
    const action=(op,label,symbol,primary=false)=>`<button type="button" data-op="${op}" class="p-act${primary?' p-primary':''}">${label}${icon(symbol)}</button>`;
    const live=id=>`<span data-slot="${id}"></span>`;
    const closer=`<button type="button" data-op="close" class="p-x" aria-label="关闭">${icon('close')}</button>`;
    function header(name,aside='',close=true) {
        return `<header><b class="p-stamp" aria-hidden="true">07</b><h2 id="p-title">${name}</h2>${aside}${close?closer:''}</header>`;
    }
    const position=()=>`<div class="p-loc">${live('front')}${live('wave')}${live('timer')}</div>`;
    const value=(key,n)=>key==='sensitivity'?n.toFixed(2):key==='fov'?n+'°':Math.round(n*100)+'%';
    function settings({settings:s}) {
        const range=(key,label,min,max,step)=>`<label><span>${label}</span><input type="range" name="${key}" aria-label="${label}"
            min="${min}" max="${max}" step="${step}" value="${s[key]}"><output>${value(key,s[key])}</output></label>`;
        const toggle=(key,label)=>`<button data-toggle="${key}" aria-pressed="${s[key]}">${label}<span></span></button>`;
        return header('游戏设置')+`
            <div class="p-set">
                ${range('sensitivity','视角灵敏度',.2,3,.05)}
                ${range('fov','垂直视野',55,95,1)}
                ${range('volume','主音量',0,1,.01)}
                ${range('quality','渲染倍率',.5,1,.05)}
                ${range('radarScale','小地图大小',.75,1.5,.05)}
                ${range('radarTransparency','小地图透明度',0,1,.01)}
                ${toggle('auto','动态分辨率')}
                ${toggle('shake','镜头震动')}
            </div>
            <footer>${action('fullscreen','切换全屏','full')}${action('close','完成','next',true)}</footer>`;
    }
    function pause({lan}) {
        const controls=[['WASD','移动'],['Shift','冲刺'],['空格','跳跃'],['左键','开火或挥棍'],['按住左键','电锯切割'],['右键','瞄准'],
            ['R','换弹'],['1 / 2 · 滚轮','主副切换'],['V','快速近战'],['Q','角色大招'],['E','职业技能'],['C','发射或松开钩锁'],
            ['X','丢弃手持武器'],['F','瞄准地面武器拾取'],['G','使用医疗包'],['按住 F','搜索或救援'],['F','开关物资站'],['M','战术地图'],['T','提前就绪'],
            ['Z / 中键','小队标记'],['P','性能数据'],['Esc','返回 / 战场菜单']];
        return header(lan?'战场菜单':'已暂停',position())+`
            <div class="p-pause">
                <nav>${lan?`<div class="p-live">${icon('alert')}联机对局仍在继续</div>`:''}
                    ${action('close','继续游戏','next',true)}
                    ${action('settings','游戏设置','gear')}
                    ${action('quit','退出本局','exit')}
                </nav>
                <div class="p-keys" aria-label="操作按键">${controls.map(([key,desc])=>
                    `<div><kbd>${key}</kbd>${desc}</div>`).join('')}</div>
            </div>`;
    }
    function shop() {
        return header('物资站',position()+`<div class="p-balance">${icon('cash')}${live('cash')}</div>`)+`
            <div class="p-shop"></div>
            <footer><div role="status">${live('feedback')}</div>${action('close','返回防区','next',true)}</footer>`;
    }
    function over({v,p,lan,host}) {
        const team=v.players.slice().sort((a,b)=>b.kills-a.kills);
        return header('防守结束',`<div class="p-reason">${icon('alert')}${esc(v.reason)}</div>`,false)+`
            <div class="p-totals">
                <div>守住波次<strong>${two(+v.cleared)}</strong></div>
                <div>全队击杀<strong>${+v.kills}</strong></div>
                <div>坚守时间<strong>${timer(v.time)}</strong></div>
            </div>
            <div class="p-results">
                <div><span>小队成员</span><span>击杀</span><span>精准击倒</span><span>救援</span></div>
                ${team.map(q=>`<div class="${q.id===p.id?'p-self':''}">
                    <span><b>${esc(q.name)}</b><small>${ROLES[q.role].name}${q.bot?' · 电脑':q.id===p.id?' · 你':''}</small></span>
                    <b>${+q.kills}</b><b>${+q.heads}</b><b>${+q.saves}</b></div>`).join('')}
            </div>
            <footer>${action('quit','返回主菜单','exit')}${lan&&!host?'<span>等待房主再战</span>':
                action('again',lan?'返回选角':'再战一局','replay',true)}</footer>`;
    }
    function disconnect({message}) {
        return header('连接中断','',false)+`<div class="p-msg" role="status">${icon('radio')}${esc(message||'正在重连房间…')}</div>
            <footer>${action('quit','返回主菜单','exit')}</footer>`;
    }

    let active,slots,store,until;
    function show(kind,model) {
        active=kind;
        root.dataset.panel=kind;
        root.innerHTML=`<section role="dialog" aria-modal="true" aria-labelledby="p-title" tabindex="-1">
            ${({settings,pause,shop,over,disconnect})[kind](model)}</section>`;
        slots=Object.fromEntries([...root.querySelectorAll('[data-slot]')].map(el=>[el.dataset.slot,el]));
        store=kind==='shop'?createShop(root.querySelector('.p-shop'),armory(),icon):null;
        until=0;
        update(model.v,model.p,[]);
        root.firstElementChild.focus({preventScroll:true});
    }
    function setText(id,text) {
        if(slots[id].textContent!==String(text))slots[id].textContent=text;
    }
    function update(v,p,events) {
        if(!v || (active!=='shop' && active!=='pause'))return;
        setText('front',FRONTS[v.front]);
        setText('wave','第 '+v.wave+' 波');
        setText('timer',v.phase==='prep'?timer(Math.ceil(v.left)):'交战中');
        if(active!=='shop')return;
        setText('cash',p.cash);
        store.update(v,p);
        for(const e of events)if(e.type==='note' && e.pid===p.id){
            setText('feedback',e.text);
            until=performance.now()+2350;
        }
        if(performance.now()>=until)setText('feedback',store.hint());
    }
    root.addEventListener('input',e=>{
        const el=e.target;
        if(el.type!=='range')return;
        el.nextElementSibling.textContent=value(el.name,+el.value);
        send('set',{[el.name]:+el.value});
    });
    root.addEventListener('click',e=>{
        const button=e.target.closest('button');
        if(!button || button.disabled)return;
        const {op,toggle,buy}=button.dataset;
        if(toggle){
            const next=button.getAttribute('aria-pressed')!=='true';
            button.setAttribute('aria-pressed',String(next));
            send('set',{[toggle]:next});
        }else if(buy!==undefined)send('buy',buy);
        else if(op)send(op);
    });
    root.addEventListener('keydown',e=>{
        if(e.key!=='Tab')return;
        const controls=[...root.querySelectorAll('button:enabled,input:enabled')];
        const i=controls.indexOf(document.activeElement);
        e.preventDefault();
        controls[i<0&&e.shiftKey?controls.length-1:(i+(e.shiftKey?-1:1)+controls.length)%controls.length].focus();
    });
    return {show,update};
}
