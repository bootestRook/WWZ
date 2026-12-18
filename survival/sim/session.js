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
    // Most sites are quiet. A small share of dense groups keeps the total
    // population close to the old patrol average without identical fights.
    function packSize(roll){
        if(roll<.40)return 1;
        if(roll<.70)return 2;
        if(roll<.87)return 3+Math.floor(rand()*2);
        if(roll<.96)return 5+Math.floor(rand()*3);
        return 8+Math.floor(rand()*5);
    }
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
                const count=packSize(rand()+(crowd ? .24 : .05)+(stock?.value>=65 ? .10 : 0));
                groups.push({...pos,count});
                left--;
                break;
            }
            if(!left)break;
        }
    }
    // Leave room for the whole patrol on its floor.
    for(const {gx:x,y,gz:z} of s.world.outposts||[]){
        const pos={x,y,z};
        if(v.players.some(p=>Math.abs(p.y-y)<2 && distance(pos,p)<39**2) ||
            groups.some(a=>Math.abs(a.y-y)<2 && distance(pos,a)<17**2))continue;
        const count=packSize(rand());
        groups.push({...pos,count:y< -2 ? Math.max(2,count) : count,patrol:true});
    }
    for(let i=groups.length-1;i>0;i--){
        const j=Math.floor(rand()*(i+1));
        [groups[i],groups[j]]=[groups[j],groups[i]];
    }
    return groups;
}
// The sight, prediction and host all stop at the first solid, even on a miss.
function aimHook(trace,p){
    const c=Math.cos(p.pitch),dx=-Math.sin(p.yaw)*c,dy=Math.sin(p.pitch),dz=-Math.cos(p.yaw)*c;
    const hit=trace.contact(p.x,p.y+1.66,p.z,dx,dy,dz,HOOK.range,false);
    if(hit&&hit.distance>=2)return hit;
    const distance=hit?.distance??HOOK.range;
    return {index:-1,distance,point:[p.x+dx*distance,p.y+1.66+dy*distance,p.z+dz*distance]};
}
function fireHook(trace,p){
    const {point:[x,y,z],index,distance,normal}=aimHook(trace,p);
    p.hookAge=0;
    p.hookMiss=index<0?{x,y,z,distance}:null;
    if(p.hookMiss)return;
    const [nx,ny,nz]=normal,floor=ny>=Math.SQRT1_2;
    p.hook={x,y,z,index,distance,floor};
    if(Math.abs(ny)<Math.SQRT1_2&&y>p.y+2.1){
        const len=Math.hypot(nx,nz);
        p.hook.wall={x:nx/len||0,z:nz/len||0};
    }
    p.hookFlight={x:0,z:0};
    if(p.grounded&&(!floor||y>p.y+.2))p.vy=4.5;
    else if(y>p.y+1.66&&p.vy<0)p.vy*=.25;
}
function arriveHook(trace,p){
    const h=p.hook,x=h.x-p.x,z=h.z-p.z,r=Math.hypot(x,z);
    const dy=h.y-p.y-1.66;
    if(h.floor){
        if(Math.hypot(r,h.y-p.y)>=.85)return;
    }else if(Math.hypot(r,p.grounded?Math.max(0,dy):dy)>=1.25)return;
    p.hook=null;
    if(!h.wall)return;
    // Keep sideways momentum when skimming a wall. Push off only along its normal.
    const {x:nx,z:nz}=h.wall;
    if(trace(h.x+nx*.5,h.y+1.35,h.z+nz*.5,-nx,0,-nz,1)<1){
        const push=Math.max(0,4.5-p.vx*nx-p.vz*nz);
        p.vx+=nx*push;p.vz+=nz*push;
        p.vy=10.5;
    }else{
        // Reel over a lip. The capsule must still clear it.
        p.hookFlight={x:-nx||0,z:-nz||0};
        p.vy=12;
    }
}
function swingSurvivor(motion,trace,p,input,dt){
    const h=p.hook;
    let speed=34;
    if(h){
        const x=h.x-p.x,eye=h.y-p.y-1.66,z=h.z-p.z,line=Math.hypot(x,eye,z);
        const hit=trace.pick(p.x,p.y+1.66,p.z,x/line,eye/line,z/line,line+.05);
        if(hit?.index!==h.index||hit.distance<line-.05||line>HOOK.range+.001||p.hookAge>2.7){
            // The anchor broke, the cable crossed a corner or the body got stuck.
            p.hook=null;
        }else{
            // Aim and check occlusion from the eye, but bring the feet to walkable surfaces.
            const y=h.floor?h.y-p.y:eye,d=h.floor?Math.hypot(x,y,z):line;
            // Catch outward motion on a new line. Preserve lateral swing until the final approach.
            const radial=(p.vx*x+p.vy*y+p.vz*z)/d;
            const brake=Math.min(1,dt*Math.max(0,10-d));
            const pull=(78*dt-Math.min(0,radial)+brake*radial)/d;
            p.vx+=x*pull-p.vx*brake;
            p.vy+=y*pull-p.vy*brake;
            p.vz+=z*pull-p.vz*brake;
            speed=Math.min(speed,Math.sqrt(96*d+(h.floor?0:84)));
        }
    }
    const f=input.f||0,r=input.r||0,c=Math.cos(p.yaw),s=Math.sin(p.yaw);
    if(f||r){
        const steer=24*dt/Math.max(1,Math.hypot(f,r));
        p.vx+=(r*c-f*s)*steer;
        p.vz-=(f*c+r*s)*steer;
    }else if(p.vy>0){
        p.vx+=p.hookFlight.x*24*dt;
        p.vz+=p.hookFlight.z*24*dt;
    }
    p.vy-=(p.hook?6:19.5)*dt;
    const scale=Math.min(1,speed/Math.hypot(p.vx,p.hook?p.vy:0,p.vz));
    p.vx*=scale;p.vz*=scale;
    if(p.hook)p.vy*=scale;
    if(motion.integrate(p,dt,false))return true;
    if(p.hook&&p.hookAge>0){
        arriveHook(trace,p);
        // A low obstacle can block the body while the line still clears it.
        if(p.grounded&&p.hookAge>.1&&Math.hypot(p.vx,p.vz)<.5)p.hook=null;
    }
    if(p.grounded&&!p.hook)p.hookFlight=null;
}
function moveSurvivor(motion,trace,p,input,dt){
    p.yaw=input.yaw??p.yaw;
    p.pitch=Math.max(-1.47,Math.min(1.47,input.pitch??p.pitch));
    if(p.hp<=0)return;
    const aim=input.aim&&p.gun>=0&&!GUNS[p.gun].melee;
    const run=!!input.run&&!aim&&!input.fire&&!input.use;
    const speed=(aim?.64:input.use?.5:1);
    p.run=run&&!!(input.f||input.r);
    if(p.hook||p.hookMiss)p.hookAge+=dt;
    if(p.hookMiss&&p.hookAge>=HOOK.missTime)p.hookMiss=null;
    const hook=input.actions?.includes('hook');
    if(p.hook&&(hook||input.jump))p.hook=null;
    else if(hook)fireHook(trace,p);
    if(p.hookFlight)return swingSurvivor(motion,trace,p,input,dt);
    return motion.step(p,dt,(input.f||0)*speed,(input.r||0)*speed,run,!!input.jump,false);
}
function createSession(world,options){
    let seed=options.seed>>>0,serial=0,grace=0,readyDelay=0;
    const dt=1/60, difficulty=options.difficulty??0;
    const fronts=[[0,-78],[-68,-8],[67,-24],[-72,-28]];
    const players=options.players.map(({id,name,hero,role,bot})=>{
        const gun=ROLES[role].weapon;
        return {id,name,hero,role,bot:!!bot,pitch:0,vx:0,vy:0,vz:0,grounded:false,
            hp:TRAINING.health.values[0],shield:0,shieldMax:0,down:0,respawn:0,pressure:0,
            cash:150,kills:0,heads:0,saves:0,med:1,skill:0,buff:0,gun,primary:gun,
            ammo:GUNS[gun].mag,reload:0,aim:false,ready:false,
            hook:null,hookAge:0,hookMiss:null,hookFlight:null,interact:'',progress:0,shop:false,seq:0};
    });
    const v={time:0,phase:'prep',wave:1,front:0,xl:false,left:0,gate:100,coreHit:-10,bank:0,kills:0,
        quota:0,sent:0,alive:0,cleared:0,difficulty,surge:!!options.surge,players,events:[],items:[],broken:[],
        task:null,reason:'',focus:null};
    const solids=defenceObjects(world.objects);
    const s={world,v,enemies:[],lanes:createLanes(),motion:createMotion(solids),
        trace:createTrace(solids,world.meshes),rand:()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296),
        emit,kill,hurt,revive,clear,step,view:()=>v};
    const hurtUntil=[],rescue=[];
    // Respawn retries do not change the next loot or wave rolls.
    let returnSeed=seed^0x51baf2d3;
    const returnRandom=()=>((returnSeed=Math.imul(1664525,returnSeed)+1013904223>>>0)/4294967296);
    s.breach=createBreach(s);
    s.surfaces=createSurfaces(s);
    s.route=createWayfinder(s.trace);
    deployCorners(s,seed);
    const lastGround=[];
    for(const {id,x,y,z} of players)lastGround[id]={x,y,z};
    s.combat=createCombat(s);
    s.horde=createHorde(s);
    const reinforce=createPursuit(s);
    s.economy=createEconomy(s);
    const botControl=createBots(s);
    prepare();
    return s;

    function emit(e){
        if(e.type==='loot'&&v.task?.kind==='loot')v.task.now=Math.min(v.task.goal,v.task.now+1);
        if(e.type==='blast'&&e.role===4) s.surfaces.burst(e,e.x,e.y,e.z,5);
        v.events.push({...e,id:++serial,t:v.time});
    }
    function clear(a,b){
        const dx=b.x-a.x,dy=b.y-a.y,dz=b.z-a.z,l=Math.hypot(dx,dy,dz);
        return l<.1||s.trace(a.x,a.y+1.05,a.z,dx/l,dy/l,dz/l,l)>=l-.06;
    }
    function hurt(p,damage,from,environment){
        if(p.hp<=0||damage<=0||(!environment&&v.time<(hurtUntil[p.id]||0)))return;
        if(!environment)hurtUntil[p.id]=v.time+.27;
        const absorbed=Math.min(p.shield,damage);
        p.shield-=absorbed;
        const armor=environment?0:trainingValue(p,'armor');
        // Keep fractional damage on small hits without leaving a floating-point sliver of HP.
        p.hp=Math.max(0,Math.round(p.hp*100-(damage-absorbed)*(100-armor))/100);
        emit({type:'hurt',pid:p.id,x:from?.x??p.x,y:from?.y??p.y,z:from?.z??p.z});
        if(!p.hp){
            p.down=22;p.aim=p.run=false;p.reload=0;p.vx=p.vy=p.vz=0;
            p.hook=p.hookMiss=p.hookFlight=null;
            p.pressure=0;p.shop=false;p.interact='';p.progress=0;
            rescue[p.id]=null;
            p.fireHeld=false;p.fireQueue=p.swing=0;
            // A last hit over open water must not leave an unreachable body.
            const depth=Math.max(1,p.y+12);
            if(environment==='water' || (!p.grounded && s.trace(p.x,p.y+.12,p.z,0,-1,0,depth)>=depth)){
                Object.assign(p,lastGround[p.id],{grounded:true});
                die(p,'落水阵亡');
            }
            if(!players.some(q=>q.hp>0)){
                for(const q of players)if(q.down)die(q);
            }else if(p.down)emit({type:'note',text:p.name+' 倒地'});
        }
    }
    function die(p,cause='阵亡'){
        p.down=0;p.respawn=30;p.buff=0;
        emit({type:'note',text:p.name+' '+cause+'，'+p.respawn+' 秒后在附近复活'});
    }
    function revive(p,hp){
        p.hp=hp;p.down=p.respawn=0;p.shield=p.shieldMax=0;p.aim=false;p.reload=0;
        hurtUntil[p.id]=v.time+3;
        emit({type:'heal',pid:p.id,x:p.x,y:p.y,z:p.z});
    }
    function recover(p){
        if(p.down>0){
            // A downed grappler loses the rope, not gravity. Keep the
            // rescue point attached to the body until it reaches a floor.
            if(!p.grounded && s.motion.step(p,dt,0,0,false,false,false)){
                Object.assign(p,lastGround[p.id],{grounded:true,vy:0});
                die(p,'落水阵亡');
                return;
            }
            p.down-=dt;
            if(p.down<1e-8)die(p);
        }else if(p.respawn>0){
            p.respawn-=dt;
            if(p.respawn<1e-8){
                const {x,y,z}=respawnPoint(s,p,returnRandom);
                Object.assign(p,{x,y,z,vx:0,vy:0,vz:0,grounded:false});
                revive(p,trainingValue(p,'health'));
            }
        }
    }
    function move(p,input){
        const y=p.y;
        // A capsule can still touch the lip when its centre is over water.
        if(p.grounded && s.trace(p.x,y+.12,p.z,0,-1,0,.3)<.3){
            const q=lastGround[p.id];
            q.x=p.x;q.y=y;q.z=p.z;
        }
        if(moveSurvivor(s.motion,s.trace,p,input,dt))return hurt(p,p.hp+p.shield,null,'water');
        if(!p.hookAge&&(p.hook||p.hookMiss)){
            const {x,y,z}=p.hook||p.hookMiss;
            emit({type:'hook',pid:p.id,x,y,z,miss:!!p.hookMiss});
        }
    }
    function kill(p,e,head=false){
        v.kills++;
        const reward=!p||p.bot ? 0 : isBoss(e.kind) ? 5 : isElite(e.kind) ? 3 : 1;
        if(p){
            p.kills++;if(head)p.heads++;
            p.cash+=reward;
        }
        const task=v.task;
        if(task&&((task.kind==='head'&&head)||(task.kind==='special'&&isSpecial(e.kind))))
            task.now=Math.min(task.goal,task.now+1);
        emit({type:'kill',pid:p?.id??-1,eid:e.id,x:e.x,y:e.y,z:e.z,yaw:e.yaw,
            kind:e.kind,head:!!head,scale:e.scale,reward});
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
            p.pressure=0;
            if(p.bot&&p.hp>0){s.combat.refill(p);p.hp=Math.min(trainingValue(p,'health'),p.hp+35);}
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
        p.interact='按住 F　救助 '+near.name;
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
        for(const p of players)if(p.hp<=0)recover(p);
        for(const p of players){
            p.progress=0;p.interact='';p.shop=false;p.pickup=0;
            if(p.mark&&p.mark.until<=v.time)p.mark=null;
            if(p.hp<=0)continue;
            const input=(p.bot?botControl(p,dt):inputs[p.id])||{actions:[]};
            if(!input.actions)input.actions=[];
            move(p,input);
            if(p.hp<=0)continue;
            commands[p.id]=input;
            if(input.seq!=null)p.seq=input.seq;
            if(v.phase==='prep'&&input.actions?.includes('ready'))p.ready=true;
            if(!p.bot&&input.actions.includes('mark'))mark(p);
            assist(p,input);
        }
        s.economy.tick(dt,commands);
        for(const p of players)if(commands[p.id])s.combat.tick(p,commands[p.id],dt);
        s.combat.tickFields();
        if(v.phase==='prep'){
            s.horde.tickRoam(dt);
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
        if(v.sent<v.quota||v.alive)reinforce();
        s.horde.tick(dt);
        v.gate=Math.max(0,v.gate);
        if(!v.gate)return finish('供能核心被摧毁');
        if(v.sent>=v.quota&&v.alive===0){
            grace+=dt;
            if(grace>.85){grace=0;reward();}
        }else grace=0;
    }
}
