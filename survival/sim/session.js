function deployTeam(players,fill){
    const team=players.map(p=>({...p}));
    for(let id=0;fill&&id<4;id++)if(!team.some(p=>p.id===id)){
        const hero=HEROES.findIndex((_,i)=>!team.some(p=>p.hero===i));
        const role=[1,3,0,2,7,4,5,6].find(i=>!team.some(p=>p.role===i));
        team.push({id,name:HEROES[hero].name,hero,role,bot:true});
    }
    return team;
}
function deployCorners(s,seed){
    // Keep retries for a blocked alley independent of loot and wave rolls.
    let state=Math.imul(seed^0x85ebca6b,0x9e3779b1);
    state^=state>>>16;
    const random=()=>((state=Math.imul(1664525,state)+1013904223>>>0)/4294967296);
    const corners=[[-394,-452],[416,-468],[-414,-20],[430,-36]];
    const rally={x:0,y:0,z:-75};
    const debris=s.world.objects.filter(o=>!o.shapes?.length && o.m && Math.abs(o.m[9])>320 &&
        o.m[10]>=-.2 && o.m[10]<2 && (o.m[11]<-410 || o.m[11]>-65));
    for(const p of s.v.players){
        const [[ax,az]]=corners.splice(Math.floor(random()*corners.length),1);
        // Sample the district, reserving its known street entrance as the
        // final candidate. No roofs, water, basements or locked courtyards.
        for(let i=0;i<=96;i++){
            const x=i===96?ax:Math.sign(ax)*(325+random()*132);
            const z=i===96?az:az<-400?-531+random()*111:-55+random()*95;
            // Small bags and the pallet under a cache have no collider.
            if(s.world.salvage?.some(a=>(x-a.x)**2+(z-a.z)**2<3.5**2))continue;
            if(debris.some(({m})=>(x-m[9])**2+(z-m[11])**2<2.4**2))continue;
            if(![[0,0],[.8,0],[-.8,0],[0,.8],[0,-.8]].every(([u,w])=>
                Math.abs(s.trace(x+u,2,z+w,0,-1,0,3)-2)<.03))continue;
            const path=s.route({x,y:.04,z},rally,null,true);
            if(!path)continue;
            // A street entrance can itself be the first graph node. Skip
            // reached nodes using the same radius as the crew navigator.
            const next=path.find(a=>Math.hypot(x-a.x,z-a.z)>.48);
            const leg=Math.hypot(x-next.x,z-next.z);
            if(leg<4 || (x-next.x)*x+(z-next.z)*(z-rally.z)<0)continue;
            const yaw=Math.atan2(x-next.x,z-next.z);
            if(s.trace(x,1.66,z,-Math.sin(yaw),0,-Math.cos(yaw),4)<4)continue;
            // Sprint to the first junction. Railings and pavement edges
            // can clear an eye ray but still trap the capsule.
            const test={x,y:.04,z,yaw},ticks=Math.round(leg*60/9.75)+6;
            for(let j=0;j<ticks;j++){
                s.motion.step(test,1/60,1,0,true,false);
                if(j>=6&&Math.abs(test.y)>.02)break;
            }
            if(!test.grounded || Math.abs(test.y)>.02 || Math.hypot(test.x-next.x,test.z-next.z)>.2)continue;
            Object.assign(p,{x,y:.04,z,yaw});
            break;
        }
        if(p.x==null)throw Error('出生区域没有通向客运站的安全街道');
    }
}
// Give each neighbourhood a share of the population. Broken evacuation
// routes attract larger groups than quiet side streets. A cache raises the
// odds, but never guarantees a guard or reveals every pack on the map.
function streetGroups(s){
    const {v,rand}=s, groups=[];
    const sites=(s.world.salvage||[]).filter(a=>a.scene||a.district==='relief');
    const distance=(a,b)=>(a.x-b.x)**2+(a.z-b.z)**2;
    const old=[...new Set(s.enemies.map(e=>e.roamer).filter(Boolean))];
    for(const [district,points] of Map.groupBy(sites,a=>a.district)){
        const occupied=v.wave===1&&points.some(a=>v.players.some(p=>distance(a,p)<80**2));
        const choices=points.map(site=>{
            const stock=v.items.find(a=>a.x===site.x&&a.z===site.z);
            const crowd=['tent','bus','aid','block'].includes(site.scene);
            const ahead=occupied&&v.players.some(p=>distance(site,p)<145**2&&
                (p.x-site.x)*Math.sin(p.yaw)+(p.z-site.z)*Math.cos(p.yaw)>35);
            const weight=(crowd?2:1)+(stock?.value>=65?3:stock?1:0)+(ahead?3:0);
            return {site,crowd,stock,priority:Math.pow(rand(),1/weight)};
        }).sort((a,b)=>b.priority-a.priority);
        let left=(occupied?3:2)+Math.floor(rand()*2);
        for(const {site,crowd,stock} of choices){
            if(district==='relief'&&!stock)continue;
            for(let i=0;i<12;i++){
                // Approach from pavement in front of the scene, with a
                // short clear walk to the spill rather than across a wall.
                const angle=site.yaw+(rand()-.5)*2.9, r=6+rand()*9;
                const x=site.x+Math.sin(angle)*r,z=site.z+Math.cos(angle)*r;
                const pos={x,y:0,z};
                // Reserve the actual defence area, not the entire bridge and
                // all of the city above and below its approaches.
                if(Math.abs(x)<118&&z>-114 || Math.abs(x)>457 || z>48 || z< -531 ||
                    groups.some(a=>distance(pos,a)<34**2) || old.some(a=>Math.abs(a.y)<2&&distance(pos,a)<21**2) ||
                    v.players.some(p=>Math.abs(p.y)<2&&distance(pos,p)<39**2) ||
                    v.items.some(a=>Math.abs(a.y)<2&&distance(pos,a)<5**2) ||
                    Math.abs(s.trace(x,1.9,z,0,-1,0,2.4)-1.9)>.05 || !s.clear(site,pos))continue;
                const count=2+Math.floor(rand()*3)+(crowd?2:0)+(stock?.value>=65?1:0);
                groups.push({...pos,count});
                left--;
                break;
            }
            if(!left)break;
        }
    }
    // Surveyed guard positions are on the same floor as their supplies.
    // A street directly over a tunnel neither occupies nor protects it.
    for(const {gx:x,y,gz:z} of s.world.outposts||[]){
        const pos={x,y,z};
        if(v.players.some(p=>Math.abs(p.y-y)<2 && distance(pos,p)<39**2) ||
            groups.some(a=>Math.abs(a.y-y)<2 && distance(pos,a)<17**2))continue;
        groups.push({...pos,count:2+Math.floor(rand()*(y< -2?3:2)),patrol:true});
    }
    for(let i=groups.length-1;i>0;i--){
        const j=Math.floor(rand()*(i+1));
        [groups[i],groups[j]]=[groups[j],groups[i]];
    }
    return groups;
}
function moveSurvivor(motion,p,input,dt){
    p.yaw=input.yaw??p.yaw;
    p.pitch=Math.max(-1.47,Math.min(1.47,input.pitch??p.pitch));
    if(p.hp<=0)return;
    const run=!!input.run&&!input.aim&&!input.fire&&!input.use;
    const speed=(input.aim?.64:input.use?.5:1);
    p.run=run&&!!(input.f||input.r);
    motion.step(p,dt,(input.f||0)*speed,(input.r||0)*speed,run,!!input.jump);
}
function createSession(world,options){
    let seed=options.seed>>>0,serial=0,grace=0,readyDelay=0;
    const dt=1/60, difficulty=options.difficulty??0;
    const fronts=[[0,-78],[-68,-8],[67,-24],[-72,-28]];
    const players=options.players.map(({id,name,hero,role,bot})=>{
        const gun=ROLES[role].weapon;
        return {id,name,hero,role,bot:!!bot,pitch:0,vx:0,vy:0,vz:0,grounded:false,hp:100,shield:0,down:0,
            cash:150,kills:0,heads:0,saves:0,med:1,skill:0,buff:0,gun,primary:gun,
            ammo:GUNS[gun].mag,stock:GUNS[gun].stock,reload:0,aim:false,ready:false,
            interact:'',progress:0,shop:false,seq:0};
    });
    const v={time:0,phase:'prep',wave:1,front:0,xl:false,left:0,gate:100,coreHit:-10,bank:0,kills:0,
        quota:0,sent:0,alive:0,cleared:0,difficulty,surge:!!options.surge,players,events:[],items:[],broken:[],
        task:null,reason:'',focus:null};
    const solids=defenceObjects(world.objects);
    const s={world,v,enemies:[],lanes:createLanes(),motion:createMotion(solids),
        trace:createTrace(solids,world.meshes),rand:()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296),
        emit,kill,hurt,revive,clear,step,view:()=>v};
    const hurtUntil=[],rescue=[];
    s.breach=createBreach(s);
    s.surfaces=createSurfaces(s);
    s.route=createWayfinder(s.trace);
    deployCorners(s,seed);
    s.combat=createCombat(s);
    s.horde=createHorde(s);
    s.economy=createEconomy(s);
    const botControl=createBots(s);
    prepare();
    return s;

    function emit(e){
        if(e.type==='loot'&&v.task?.kind==='loot')v.task.now=Math.min(v.task.goal,v.task.now+1);
        if(e.type==='blast'&&e.pid>=0&&e.radius===8) s.surfaces.burst(e,e.x,e.y,e.z,5);
        v.events.push({...e,id:++serial,t:v.time});
    }
    function clear(a,b){
        const dx=b.x-a.x,dy=b.y-a.y,dz=b.z-a.z,l=Math.hypot(dx,dy,dz);
        return l<.1||s.trace(a.x,a.y+1.05,a.z,dx/l,dy/l,dz/l,l)>=l-.06;
    }
    function hurt(p,damage,from){
        if(p.hp<=0||damage<=0||v.time<(hurtUntil[p.id]||0))return;
        hurtUntil[p.id]=v.time+.27;
        const absorbed=Math.min(p.shield,damage);
        p.shield-=absorbed;
        p.hp=Math.max(0,p.hp-Math.max(0,damage-absorbed));
        emit({type:'hurt',pid:p.id,x:from?.x??p.x,y:from?.y??p.y,z:from?.z??p.z});
        if(!p.hp){
            p.down=22;p.aim=false;p.reload=0;p.vx=p.vz=0;
            p.fireHeld=false;p.fireQueue=0;
            emit({type:'note',text:p.name+' 倒地'});
        }
    }
    function revive(p,hp){
        p.hp=hp;p.down=0;p.shield=0;p.aim=false;p.reload=0;
        hurtUntil[p.id]=v.time+3;
        emit({type:'heal',pid:p.id,x:p.x,y:p.y,z:p.z});
    }
    function kill(p,e,head=false){
        v.kills++;
        if(p){
            p.kills++;if(head)p.heads++;
            if(!p.bot&&(e.kind||p.kills%6===0))p.cash+=e.kind?4:1;
        }
        const task=v.task;
        if(task&&((task.kind==='head'&&head)||(task.kind==='special'&&e.kind)))
            task.now=Math.min(task.goal,task.now+1);
        emit({type:'kill',pid:p?.id??-1,eid:e.id,x:e.x,y:e.y,z:e.z,yaw:e.yaw,
            kind:e.kind,head:!!head,scale:e.scale});
    }
    function prepare(){
        const w=v.wave;
        v.phase='prep'; v.xl=w%5===0;
        const previous=v.front;
        v.front=w<=5?[0,0,1,2,3][w-1]:(previous+1+Math.floor(s.rand()*3))%4;
        const [x,z]=fronts[v.front];
        v.focus={x,y:0,z};
        // Report flanking routes while the squad can still split up.
        const flank=(v.front+1+((seed>>>8)%3))%4;
        v.flank=w>=4?{index:flank,x:fronts[flank][0],y:0,z:fronts[flank][1]}:null;
        const human=players.filter(p=>!p.bot).length;
        const size=(.64+.12*(players.length-1)+.09*(human-1));
        const total=v.surge?(1000+95*(w-1))*(1+.16*Math.max(0,human-1)):
            (140+36*w+Math.min(800,w*w*1.5))*size;
        v.quota=Math.round(Math.min(v.surge?4800:3200,
            total*[1,1.2,1.38][difficulty]*(v.xl?1.7:1)));
        v.sent=0;v.alive=0;v.guard=0;readyDelay=0;
        v.left=(w===1?150:w%5===1?115:Math.max(30,62-Math.max(0,w-10)*1.5))+(human===1?15:0);
        const tasks=[['loot','搜索补给',2],['head','精准击倒',10],['protect','守住核心',1],['special','消灭变异体',3],['head','精准击倒',18]];
        const [kind,name,goal]=tasks[(w-1)%tasks.length];
        v.task={kind,name,goal,now:0,reward:40,initial:v.gate};
        for(const p of players){
            p.ready=false;
            if(p.hp<=0){
                Object.assign(p,{x:-1.8+p.id*1.15,y:.05,z:-18,yaw:0,pitch:0,vy:0});
                revive(p,65);
            }
            if(p.bot){s.combat.refill(p);p.hp=Math.min(100,p.hp+35);}
        }
        s.economy.refresh();
        s.horde.repopulate(streetGroups(s));
        emit({type:'note',text:(v.xl?'大型潮汐　':v.surge?'千人潮　':'集结　')+FRONTS[v.front]});
    }
    function attack(){
        v.phase='wave';v.left=0;
        if(v.xl&&v.bank>0){
            v.guard=Math.ceil(v.quota*.004*v.bank);
            v.bank=0;
            emit({type:'note',text:'应急拦截已启动'});
        }
        s.horde.begin();
        emit({type:'wave',wave:v.wave});
    }
    function finish(reason){
        v.phase='over';v.reason=reason;
        emit({type:'over'});
    }
    function reward(){
        const t=v.task;
        if(t.kind==='protect'&&v.gate>=t.initial)t.now=1;
        const bonus=t.now>=t.goal?t.reward:0;
        const pay=(v.xl?165:95)+bonus;
        for(const p of players)p.cash+=pay;
        v.cleared=v.wave++;
        prepare();
        emit({type:'note',text:'第 '+v.cleared+' 波守住　+'+pay+' 物资'+(bonus?'　含任务奖励':'')});
    }
    function assist(p,input){
        const near=players.find(q=>q.down>0&&q!==p&&Math.hypot(q.x-p.x,q.y-p.y,q.z-p.z)<3.2&&clear(p,q));
        if(!near||!input.use)rescue[p.id]=null;
        if(!near)return;
        p.interact='按住 E　救助 '+near.name;
        if(!input.use)return;
        let r=rescue[p.id];
        if(!r||r.id!==near.id)r=rescue[p.id]={id:near.id,start:v.time};
        p.progress=Math.min(1,(v.time-r.start)/2);
        if(p.progress>=1){
            revive(near,45);p.saves++;p.cash+=10;
            emit({type:'note',text:p.name+' 救起了 '+near.name});
        }
    }
    function mark(p){
        if(p.mark&&p.mark.until>v.time+7)return;
        const dx=-Math.sin(p.yaw)*Math.cos(p.pitch),dy=Math.sin(p.pitch),dz=-Math.cos(p.yaw)*Math.cos(p.pitch);
        const d=s.trace(p.x,p.y+1.66,p.z,dx,dy,dz,125);
        p.mark={x:p.x+d*dx,y:p.y+1.66+d*dy,z:p.z+d*dz,until:v.time+8};
        emit({type:'mark',pid:p.id,x:p.mark.x,y:p.mark.y,z:p.mark.z});
    }
    function step(inputs={}){
        if(v.phase==='over')return;
        v.time+=dt;
        let first=0;
        while(first<v.events.length&&v.events[first].t<v.time-.32)first++;
        if(first)v.events.splice(0,first);
        const commands={};
        for(const p of players){
            p.progress=0;p.interact='';p.shop=false;
            if(p.mark&&p.mark.until<=v.time)p.mark=null;
            if(p.hp<=0){p.down=Math.max(0,p.down-dt);continue;}
            const input=(p.bot?botControl(p,dt):inputs[p.id])||{actions:[]};
            if(!input.actions)input.actions=[];
            commands[p.id]=input;
            if(input.seq!=null)p.seq=input.seq;
            if(v.phase==='prep'&&input.actions?.includes('ready'))p.ready=true;
            moveSurvivor(s.motion,p,input,dt);
            if(!p.bot&&input.actions.includes('mark'))mark(p);
            assist(p,input);
        }
        s.economy.tick(dt,commands);
        for(const p of players)if(commands[p.id])s.combat.tick(p,commands[p.id],dt);
        if(v.phase==='prep'){
            s.horde.tickRoam(dt);
            if(players.length&&players.every(p=>p.hp<=0))return finish('小队失去战斗力');
            v.left=Math.max(0,v.left-dt);
            // An abandoned room has no human vote. Give the takeover crew
            // time to get back from the city limits before the first tide.
            const gathering=v.wave===1 && players.every(p=>p.bot) &&
                players.some(p=>Math.hypot(p.x-v.focus.x,p.z-v.focus.z)>14);
            if(!gathering&&players.every(p=>p.bot||p.ready)){
                readyDelay+=dt;
                v.left=Math.min(v.left,Math.max(0,1.25-readyDelay));
            }
            if(v.left<=0)attack();
            return;
        }
        s.horde.tick(dt);
        v.gate=Math.max(0,v.gate);
        if(!v.gate)return finish('供能核心被摧毁');
        if(players.every(p=>p.hp<=0))return finish('小队失去战斗力');
        if(v.sent>=v.quota&&v.alive===0){
            grace+=dt;
            if(grace>.85){grace=0;reward();}
        }else grace=0;
    }
}
