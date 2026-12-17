// Check the floor as well as the width of a running capsule. The road
// above the station has holes that an unobstructed eye ray can cross.
function pursuitPassage(s,a,b){
    const dy=b.y-a.y;
    if(Math.abs(dy)>.45 || !s.clear(a,b))return false;
    const d=Math.hypot(b.x-a.x,b.z-a.z);
    if(d<.15)return true;
    const dx=(b.x-a.x)/d,dz=(b.z-a.z)/d;
    for(const r of [-.36,.36]){
        if(s.trace(a.x+r*dz,a.y+.4,a.z-r*dx,dx,dy/d,dz,d)<d-.04)return false;
    }
    if(s.trace.crossesBar(a,b))return false;
    for(let i=.5;i<d;i+=.75){
        const floor=s.trace(a.x+i*dx,a.y+.7+i*dy/d,a.z+i*dz,0,-1,0,1.5);
        if(floor<.39||floor>1.05)return false;
    }
    return true;
}

// Validate the same jump the runner will make. The floor under the target
// must actually be reachable, not just visible across a gap or through glass.
function stepDrop(s,body,dt,launch){
    const speed=4;
    if(launch){
        body.vx=-Math.sin(body.yaw)*speed;
        body.vz=-Math.cos(body.yaw)*speed;
    }
    return s.motion.step(body,dt,speed/6,0,false,launch,false);
}
function pursuitDrop(s,a,b){
    const d=Math.hypot(b.x-a.x,b.z-a.z);
    if(d<2 || a.y-b.y<1.5 || a.y-b.y>26)return;
    const dx=(b.x-a.x)/d,dz=(b.z-a.z)/d;
    // Stop just short of the first lip. Leave a short run-up for railings.
    for(let i=.5;i<Math.min(d,36);i+=.5){
        if(s.trace(a.x+i*dx,a.y+.4,a.z+i*dz,0,-1,0,2)<2)continue;
        const offset=Math.max(0,i-1.65);
        const lip={x:a.x+offset*dx,y:a.y,z:a.z+offset*dz,leap:Math.atan2(-dx,-dz)};
        if(!pursuitPassage(s,a,lip))return;
        const test={...lip,yaw:lip.leap,grounded:true};
        for(let frame=0;frame<144;frame++){
            if(stepDrop(s,test,1/60,!frame))return;
            if(test.grounded){
                if(Math.abs(test.y-b.y)<.35 && pursuitPassage(s,test,b))return lip;
                return;
            }
        }
        return;
    }
}

// A local attack follows living human players, independently of the gate quota.
function createPursuit(s){
    const v=s.v, sizes=[[12,20],[20,30],[32,44],[46,60]];
    let review=0, areas=new Map(), wave=0;
    function roll(n){
        const [low,high]=sizes[n-1];
        const a=s.rand(), b=s.rand();
        // Same inclusive bounds on all difficulties. Harder waves favour
        // the upper end without making any single pack size predictable.
        const r=[Math.min(a,b),a,Math.max(a,b)][v.difficulty];
        return low+Math.floor(r*(high-low+1));
    }
    const dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
    function approaches(p){
        const doors=(s.world.entrances||[]).filter(q=>q.y-p.y>=-9 && q.y-p.y<=26 && dist(q,p)<85);
        const routes=[];
        function connect(from,limit){
            for(let i=doors.length-1;i>=0;i--){
                const door=doors[i];
                if(from!==p && Math.abs(door.y-from.y)>.45)continue;
                const d2=(door.x-from.x)**2+(door.z-from.z)**2;
                if(d2>limit*limit)continue;
                let lip;
                if(!pursuitPassage(s,door,from)){
                    if(from!==p || !(lip=pursuitDrop(s,door,p)))continue;
                }
                const length=Math.sqrt(d2)+(from.length||0);
                routes.push({door,lip,length,angle:Math.atan2(door.x-p.x,door.z-p.z)});
                doors.splice(i,1);
            }
        }
        connect(p,85);
        // Explore bends only when a straight street doesn't supply enough
        // routes. Each step is checked in the runners' direction, uphill or
        // downhill. Search nodes are waypoints, never extra spawn sites.
        const queue=[p], visited=new Set([0]);
        // Spend extra work on a second approach only for isolated platforms
        // or streets whose thin walls cannot conceal an emerging runner.
        for(let i=0;i<queue.length && i<224 && doors.length;i++){
            if(routes.length>=(i<18?6:i<128?3:2))break;
            const from=queue[i];
            for(let u=-1;u<=1;u++)for(let w=-1;w<=1;w++){
                const x=from.x+u*3,z=from.z+w*3;
                const key=Math.round(x-p.x)*1024+Math.round(z-p.z);
                if(visited.has(key))continue;
                const y=from.y+1.5-s.trace(x,from.y+1.5,z,0,-1,0,3);
                if(Math.abs(y-from.y)>1.35 || !s.clear({x,y,z},from))continue;
                const d=Math.hypot(u,w)*3;
                const test={x,y,z,yaw:Math.atan2(u,w),grounded:true,vx:-u*15/d,vz:-w*15/d};
                s.motion.step(test,d/5,5/6,0,false,false);
                if(!test.grounded || Math.hypot(test.x-from.x,test.y-from.y,test.z-from.z)>.24)continue;
                const step={x,y,z,length:(from.length||0)+d};
                visited.add(key);
                queue.push(step);
                connect(step,i<8?75:42);
            }
        }
        // First favour a short route, then entrances furthest in bearing
        // from the ones already selected. No camera or player heading.
        const selected=[];
        for(let i=0;i<6 && routes.length;i++){
            let best=-Infinity,index=0;
            for(const [j,q] of routes.entries()){
                let gap=2;
                for(const a of selected)gap=Math.min(gap,1-Math.cos(q.angle-a.angle));
                const score=gap*55-q.length+s.rand()*8;
                if(score>best){best=score;index=j;}
            }
            selected.push(...routes.splice(index,1));
        }
        return selected;
    }
    function exitSlot(route,side){
        const {door,lip}=route, {nx,nz,y}=door;
        const x=door.x+side*nz,z=door.z-side*nx;
        // Only the body occupying this lane can block it. Holding the other
        // side of the opening, even at arm's reach, leaves this lane active.
        const occupied=q=>Math.abs(q.y-y)<1.8 && (q.x-x)**2+(q.z-z)**2<.72**2;
        if(v.players.some(p=>(p.hp>0||p.down>0)&&occupied(p)) ||
            s.enemies.some(e=>e.hp>0 && occupied(e.exit||e)) || v.items.some(occupied))return;
        const spot={x,y:y+.03,z,yaw:Math.atan2(-nx,-nz),grounded:true};
        s.motion.step(spot,1/60,0,0,false,false);
        const clearance=door.sill ? door.sill+.80 : 1.8;
        if(!spot.grounded || Math.hypot(spot.x-x,spot.y-y,spot.z-z)>.05 ||
            s.trace(x,y+.06,z,0,1,0,clearance)<clearance)return;
        return {...spot,nx,nz,lip,sill:door.sill,side:Math.sign(side)};
    }
    return function reinforce(){
        if(wave!==v.wave){areas.clear();wave=v.wave;review=0;}
        if(v.time<review)return;
        review=v.time+.5;
        const outside=[], current=new Map();
        const departures=new Map();
        for(const p of v.players){
            p.pressure=0;
            if(!p.bot && p.hp>0 && !inStronghold(p))outside.push(p);
        }
        const active=outside.length?s.enemies.filter(e=>e.pursuer && e.hp>0 && e.target):[];
        // Walk connected neighbours, including the teammates reached via a
        // third player. Swapping seats must not split a group in two.
        outside.sort((a,b)=>a.x-b.x||a.z-b.z||a.y-b.y);
        while(outside.length){
            const group=[outside.pop()];
            for(const q of group)for(let j=outside.length-1;j>=0;j--){
                const p=outside[j];
                if(Math.abs(q.y-p.y)<3 && (q.x-p.x)**2+(q.z-p.z)**2<=48**2)
                    group.push(...outside.splice(j,1));
            }
            const key=group.reduce((mask,p)=>mask|(1<<p.id),0);
            const area=areas.get(key)||{cap:0,next:0,paths:new Map(),turn:0};
            current.set(key,area);
            // A switch is not a casualty. Reserve the original group's slot
            // and account for the incoming threat in the new group only once.
            const count=active.filter(e=>group.includes(e.assignedPlayer) || group.includes(e.target)).length;
            const due=v.time>=area.next;
            if(due){
                // Refill losses. Only draw a new size for a depleted pack,
                // so a lower roll cannot pull healthy attackers out of combat.
                if(!area.cap || !count || !area.retry && count<sizes[group.length-1][0])area.cap=roll(group.length);
                area.next=v.time+3;
                area.paths.clear();
            }
            const cap=area.cap, refill=due || area.retry;
            // Regrouping can leave one player with more than their share.
            // Fill only vacancies in the group without recalling a runner.
            let vacancies=cap-count;
            area.retry=false;
            for(let turn=0;turn<group.length;turn++){
                const i=(area.turn+turn)%group.length,p=group[i];
                p.pressure=Math.max(cap,count);
                if(!refill || vacancies<=0)continue;
                const share=Math.floor((cap+i)/group.length);
                const hunters=active.filter(e=>e.target===p);
                if(hunters.length>=share)continue;
                // A repeated jump should not suppress a whole reinforcement.
                const drop=p.grounded?0:s.trace(p.x,p.y,p.z,0,-1,0,2);
                if(drop>=2){area.retry=true;continue;}
                const base=drop?{...p,y:p.y-drop}:p;
                let paths=area.paths.get(p);
                if(!paths || dist(paths.base,base)>4 || Math.abs(paths.base.y-base.y)>.6){
                    let routes=approaches(base);
                    if(!routes.length && base.y>.45){
                        // The roof has no entrance. Feed the same fixed
                        // exits that can reach the foot of the climb.
                        const foot=s.horde.climbBase(base,{x:p.x,y:0,z:p.z});
                        if(foot)routes=approaches(foot);
                    }
                    paths={base:{x:base.x,y:base.y,z:base.z},routes};
                    area.paths.set(p,paths);
                }
                let need=Math.min(vacancies,share-hunters.length);
                // Stagger both lanes, including runners assigned to different
                // teammates. The next group can start on either side.
                const first=s.rand()<.5?-.42:.42;
                for(const side of [first,-first])for(const route of paths.routes){
                    if(!need)break;
                    const spot=exitSlot(route,side);
                    if(!spot)continue;
                    spot.wait=departures.get(route.door)??s.rand()*.11;
                    departures.set(route.door,spot.wait+.17+s.rand()*.14);
                    s.horde.pursue(spot,p);
                    vacancies--;
                    need--;
                }
                if(need)area.retry=true;
            }
            area.turn=(area.turn+1)%group.length;
        }
        areas=current;
    };
}
