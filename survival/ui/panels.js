// These panels never advance the simulation. A purchase is only an input until
// the host's next state and event confirm it, including in single player.
function createPanels(root,send) {
    const two=n=>String(n).padStart(2,'0');
    const timer=t=>two(Math.floor(t/60))+':'+two(Math.floor(t%60));
    const esc=s=>String(s??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
    const signs={
        cash:'M2 7l10-5 10 5v11l-10 5-10-5zm0 0 10 5 10-5m-10 5v11M7 5l10 5v5',
        next:'M3 12h17m-7-7 7 7-7 7', exit:'M13 4H4v16h9M9 12h12m-5-5 5 5-5 5',
        full:'M3 9V4h6m6 0h6v5M3 15v5h6m6 0h6v-5',
        close:'M5 5l14 14M5 19 19 5', gear:'M3 6h5m4 0h9M3 12h10m4 0h4M3 18h2m4 0h12M8 4v4h4V4zM13 10v4h4v-4zM5 16v4h4v-4Z',
        replay:'M4 4v6h6M4 10a8 8 0 1 1 2 8', alert:'M12 2L1 21h22zM12 9v5m0 2v2',
        radio:'M3 3a13 13 0 0 0 0 17m18 0a13 13 0 0 0 0-17M7 6a8 8 0 0 0 0 11m10 0a8 8 0 0 0 0-11M10 11a2 2 0 1 1 4 0 2 2 0 0 1-4 0m2 2v9',
        0:'M2 7h20v13H2zM7 7V4h10v3M2 13h20m-15-3v6m10-6v6',
        1:'M9 3h6v6h6v6h-6v6H9v-6H3V9h6z', 2:'M2 21V4h20v17M6 21V8h12v13M6 12h12M6 16h12M1 21h22',
        3:'M14 1 5 14h6l-1 9 9-14h-6zM3 4v6m18 5v6',
        4:'M10 4h8v7H6V4zm8 2h5m-13 5-6 10m10-10 6 10M12 13v8M1 3v3h5',
        5:'M4 22V2m16 20V2M2 6h20v11H2zM3 11l5-5m-6 11L13 6m-4 11L20 6m-4 11 6-6',
        6:'M4 11l8-6 8 6m-16 7 8-6 8 6', 7:'M3 5l7 7-7 7m8-14 7 7-7 7m11-14v14',
        8:'M3 21l6-7m12 7-6-7M12 12v10M2 11l3-4 3 4m8 0 3-4 3 4M9 7l3-4 3 4',
        9:'M4 12a8 8 0 1 0 16 0 8 8 0 1 0-16 0M12 1v7m0 8v7M1 12h7m8 0h7',
        10:'M12 2l9 4v7l-9 9-9-9V6zM8 7v5l4 4 4-4V7',
        11:'M5 22V5h14v17zM9 2h6M8 18h8M8 14h8M8 10h8',
        12:'M2 19l5-5 3 3-5 5zM8 15 18 3q3-3 4 1L10 17M5 16l3 3',
        13:'M2 13h10v8H2zM4 13V9h5v4M12 16l9-9q3-5-2-5L9 12M6 17h3M15 14l2 2m1-5 2 2'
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
            ['G','使用医疗包'],['按住 F','搜索或救援'],['F','开关物资站'],['M','战术地图'],['T','提前就绪'],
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
    function shop({p}) {
        const primary=ROLES[p.role].weapon;
        const weapons=[6,7,8,9,10,11];
        if(GUNS[primary].melee)weapons.unshift(SHOP.findIndex(item=>item.equip===primary));
        const offer=i=>{
            const {name,desc,cost}=SHOP[i];
            return `<button data-buy="${i}">${icon(i)}<span><strong>${name}</strong><small>${desc}</small></span>
                <b>${cost}${icon('cash')}</b></button>`;
        };
        return header('物资站',position()+`<div class="p-balance">${icon('cash')}${live('cash')}</div>`)+`
            <div class="p-shop">
                <div><h3>补给与布防<small>核心 ${live('gate')}　医疗包 ${live('med')}</small></h3>
                    ${[0,1,2,3,4,5].map(offer).join('')}</div>
                <div><h3>武器与储备<small>应急蓄能 ${live('bank')}</small></h3>
                    ${weapons.map(offer).join('')}</div>
            </div>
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

    let active,slots,offers,until;
    function show(kind,model) {
        active=kind;
        root.dataset.panel=kind;
        root.innerHTML=`<section role="dialog" aria-modal="true" aria-labelledby="p-title" tabindex="-1">
            ${({settings,pause,shop,over,disconnect})[kind](model)}</section>`;
        slots=Object.fromEntries([...root.querySelectorAll('[data-slot]')].map(el=>[el.dataset.slot,el]));
        offers=root.querySelectorAll('[data-buy]');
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
        setText('gate',Math.ceil(v.gate)+'%');
        setText('med',p.med+'/3');
        setText('bank',v.bank+'%');
        for(const e of events)if(e.type==='note' && e.pid===p.id){
            setText('feedback',e.text);
            until=performance.now()+2350;
        }
        if(performance.now()>=until)setText('feedback','布防位置　'+FRONTS[v.front]);
        for(const button of offers){
            const i=+button.dataset.buy;
            const gun=SHOP[i].equip,weapon=gun!==undefined;
            const equipped=weapon&&p.primary===gun;
            const upgrade=equipped ? GUNS[gun].upgrades[p.upgrades[gun]] : undefined;
            const id=upgrade??i,offer=SHOP[id];
            if(weapon){
                const name=upgrade===undefined ? gunName(p,gun) : offer.name;
                const title=button.querySelector('strong'),label=button.querySelector('small');
                if(title.textContent!==name)title.textContent=name;
                if(label.textContent!==offer.desc)label.textContent=offer.desc;
            }
            if(i===0){
                const label=button.querySelector('small');
                const desc=GUNS[p.primary].melee ? (v.phase==='wave'?'交战中仅补充副手备弹':'补满副手弹药') :
                    v.phase==='wave'?'交战中仅补充主副武器备弹':p.primary===2?'补充散射备弹和副手弹药':offer.desc;
                if(label.textContent!==desc)label.textContent=desc;
            }
            const disabled=i===1 && p.med>=3?'已满':i===2 && v.gate>=100?'完好':
                i===2 && coreUnderAttack(v)?'受袭':
                equipped && upgrade===undefined?'满级':i===11 && v.bank>=100?'已满':'';
            if(button.dataset.status!==disabled || button.value!==String(id)){
                button.value=id;
                button.dataset.status=disabled;
                button.disabled=!!disabled;
                button.lastElementChild.innerHTML=disabled||offer.cost+icon('cash');
            }
            button.classList.toggle('p-short',!disabled && offer.cost>p.cash);
        }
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
        }else if(buy!==undefined)send('buy',+button.value);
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
