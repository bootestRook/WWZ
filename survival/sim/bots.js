// Deployment and subsequent bot travel must agree about which streets are
// connected. Share one visibility graph for the whole match.
function createWayfinder(trace) {
    const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z,a.y-b.y);

    // Sight lines alone miss luggage and narrow turns. Sample both sides of
    // the capsule close to the ground as well as the centre at chest height.
    function passage(a,b) {
        const d=distance(a,b);
        if (d<.15) return true;
        const x=(b.x-a.x)/d,y=(b.y-a.y)/d,z=(b.z-a.z)/d;
        // All of the station's deck transitions run along Z. Diagonal
        // shortcuts can look open yet pass through air over the atrium.
        if (Math.abs(y)>.38 || (Math.abs(a.y-b.y)>1.5 &&
            (Math.abs(y)<.25 || Math.abs(a.x-b.x)>2.7)) ||
            trace(a.x,a.y+1.05,a.z,x,y,z,d)<d-.06) return false;
        for (const side of [-.38,.38]) {
            if (trace(a.x+side*z,a.y+.39,a.z-side*x,x,y,z,d)<d-.04) return false;
        }
        const outside=Math.max(Math.abs(a.x),Math.abs(b.x))>220;
        if (outside && trace(a.x,a.y+1.76,a.z,x,y,z,d)<d-.04) return false;
        if ((Math.min(a.z,b.z)<-110 || outside) &&
            Math.abs(a.y)<.2 && Math.abs(b.y)<.2) {
            for (let i=1;i<d;i+=1.5) if (trace(a.x+i*x,.7,a.z+i*z,0,-1,0,1.5)>1.05) return false;
        }
        return !trace.crossesBar(a,b);
    }
    // Waypoints at the ticket gates, luggage ramps, gallery and pier.
    // Connect clear neighbours once. Reuse the graph for all four fronts.
    const nodes=[
        [0,0],[0,-9],[0,-19],[0,22],[0,44],[0,-63],[0,-75],[0,-87],
        [.5,-59],[-13,-54.5],[13,-56],
        [-2,-93],[2,-95],[7,-101],[-15,-102],[0,-116],[-8,-96],[-19,-101],
        [0,-21],[0,-38,6],[0,-42,6],[-6,-42,6],[-6,-49,6],[-17,-49,6],
        [-17,-66,6],[0,-66,6],[0,-70,6],[0,-84,10],[0,-94,10],
        [-48,-24,-6],[-48,-50,-6],[-8,-50,-6],[-8,-24,-6],[32,-50,-6],[32,-24,-6],
        // Surface routes from the outlying supply sites. The collapsed
        // roadway has no wall to stop a straight line falling into B1.
        [0,-126],[3,-114],[3,-111],[9,-105],
        [-38,-164],[-14,-137],[-8,-134],[-8,-128],[-2,-113],[7,-107],
        [68,-170],[38,-149],[35,-149],[8,-131],[2,-122],[5,-113],[11,-110],[8,-104],
        [-206,-35],[-170,-29],[-164,-26],[-128,-23],[-107,-17],[159,-30],[123,-27],
        [0,-258],[-24,-255],[-33,-246],[-48,-213],[-48,-207],[-51,-204],[-57,-204],
        [-51,-195],[-51,-192],[-39,-183],[-33,-171],
        [-34,-390],[-43,-354],[-34,-333],[-16,-300],[-4,-285],[-7,-279],
        [-16,-276],[-16,-273],[-13,-273],[-10,-270],[-13,-258],[-10,-255],
        // Pass the torn end of the mall railing before turning onto the landing.
        [273.25,-222.5,2.625],[273.25,-219.5,3],
        [-32,-8],[32,-8],
        // Keep both narrow aisles between the core and the luggage usable.
        [-2.45,2.1],[2.45,2.1],[-2.45,8],[2.45,8]
    ];
    for (const side of [-1,1]) {
        for (const [x,z,y] of [[13,-28],[32,0],[32,-24],[49,-24],
            [72,-24],[72,-30],[72,-47,-6],[72,-50,-6],[60,-50,-6],
            [64,-28],[64,-47,6],[56,-47,6],[56,-66,6],[56,-10,6],
            [68,-8],[40,-40],[29,-40],[17,-40],[85,-8],[85,-24]]) {
            nodes.push([side*x,z,y]);
        }
    }
    // The western alley and quay feed customs, the construction site feeds
    // the north bridge, and the freight yards lead to the east landing.
    const streets=[
        [-442,-464],[-398,-458],[-394,-452],[-390,-416],[-384,-410],[-354,-406],[-348,-418],
        [-314,-370],[-304,-356],[-274,-352],[-260,-304],[-254,-238],[-230,-208],
        [-228,-176],[-224,-174],[-206,-108],
        [440,-514],[439,-469],[416,-468],[398,-440],[364,-422],[304,-362],[302,-344],
        [284,-340],[284,-326],[260,-308],[186,-284],[180,-278],[138,-258],
        [130,-242],[80,-216],[68,-194],[70,-175],
        [-414,-20],[-330,-22],[-274,-24],[-400,30],[-320,34],[-240,32],[-227,26],[-160,32],[-114,34],
        [430,-36],[408,-22],[370,-14],[286,-14],[202,-22],[170,-24]
    ];
    const graph=nodes.concat(streets).map(([x,z,y=0],i)=>({x,y,z,street:i>=nodes.length,edges:[]}));
    let linked=false;
    return function route(from,to,trail,requireArrival=false) {
        if (passage(from,to)) return [to];
        // On tight turns reuse the leader's recent footsteps, including
        // detours into rooms that lie off the main station paths.
        if (trail?.length && distance(to,trail.at(-1))<4) {
            for (let i=trail.length-1;i>=0;i--) {
                if (trace.crossesBar(trail[i],trail[i+1]||to)) break;
                if (distance(from,trail[i])<16 && passage(from,trail[i])) {
                    return [...trail.slice(i),to];
                }
            }
        }
        if (!linked) {
            for (const a of graph) for (const b of graph) {
                if (a===b) break;
                const d=distance(a,b);
                if (d>(a.street || b.street ? 86 : 42) || !passage(a,b)) continue;
                a.edges.push([b,d]);
                b.edges.push([a,d]);
            }
            linked=true;
        }
        for (const a of graph) {
            a.visited=false;
            a.prev=null;
            const cost=distance(from,a);
            a.cost=cost<(a.street ? 86 : 42) && passage(from,a) ? cost : Infinity;
            a.h=distance(a,to);
        }
        let last=null;
        for (;;) {
            let best=Infinity, node;
            for (const a of graph) if (!a.visited && a.cost+a.h<best) {
                node=a;
                best=a.cost+a.h;
            }
            if (!node) {
                if (requireArrival) return null;
                break;
            }
            if (!last || node.h<last.h) last=node;
            if (node.h<42 && passage(node,to)) {last=node;break;}
            node.visited=true;
            for (const [b,d] of node.edges) if (node.cost+d<b.cost) {
                b.cost=node.cost+d;
                b.prev=node;
            }
        }
        // Off the street graph, a best-effort last leg can otherwise add
        // back the very same shortcut that failed the clearance check.
        const result=trace.crossesBar(last||from,to) ? [] : [to];
        for (let n=last;n;n=n.prev) result.unshift(n);
        return result.length ? result : [from];
    };
}

// Crew issue the same inputs as a human. Perception and timers stay on the
// host, so reconnecting does not require transferring an AI state.
function createBots(s) {
    const v=s.v, brains=new WeakMap(), rescuers=new WeakMap();
    const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z,a.y-b.y);
    // Estimate the detour to the ramps for both rescues and reinforcements.
    const travel=(a,b)=>distance(a,b)+(Math.abs(a.y-b.y)>2 ? 35 : 0);
    const point=(x,z,y=0)=>({x,y,z});
    const angle=a=>Math.atan2(Math.sin(a),Math.cos(a));
    const clamp=(x,n)=>Math.max(-n,Math.min(n,x));

    // Leave the centre of the human's field of view clear.
    const spots=[
        [[-5,3],[3.5,3],[-3,8],[3,8]],
        [[-2,-2],[1,4],[7,-2],[7,3]],
        [[1,-3],[-1,4],[-7,-1],[-7,4]],
        [[-2,3],[2,4],[4,5],[-4,5]]
    ];
    function post(t,focus,sector,slot,east=false) {
        t.sector=sector;
        // Before the first split, cover the exposed side of the approach
        // instead of standing behind the ticket booth or the west shed.
        if (v.surge && !v.flank && slot===2) {
            if (sector===0) return point(4,-80);
            if (sector===1) return point(-74,-5);
        }
        const [dx,dz]=spots[sector][slot];
        return point((east ? -focus.x : focus.x)+dx,focus.z+dz,focus.y);
    }
    function destination(p,t) {
        const crew=v.players.filter(q=>q.bot && q.hp>0);
        const slot=crew.indexOf(p), count=crew.length;
        t.sector=v.front;
        t.patient=null;
        const patients=v.players.filter(q=>q.down).sort((a,b)=>a.bot-b.bot);
        for (const q of v.players) if (!q.down) rescuers.delete(q);
        for (const patient of patients) {
            // Keep each helper committed through stair detours and send
            // unassigned crew to other patients, prioritising humans.
            let helper=rescuers.get(patient);
            if (!crew.includes(helper)) {
                const reachable=crew.filter(q=>distance(q,patient)<=2.8+9.75*(patient.down-2));
                if (!reachable.length) continue;
                helper=reachable.reduce((a,b)=>travel(a,patient)<=travel(b,patient) ? a : b);
                rescuers.set(patient,helper);
            }
            if (helper===p) {
                t.patient=patient;
                return patient;
            }
            crew.splice(crew.indexOf(helper),1);
        }
        // Send the closest available squadmate back when the column reaches
        // the hall. Keep the other entrances covered until contact.
        let recall=false;
        if (v.phase==='wave') {
            const incoming=s.horde.near(CORE.x,CORE.z,42);
            const hit=coreUnderAttack(v);
            if (incoming.some(e=>!e.roamer && Math.abs(e.y-CORE.y)<2)) t.guard=v.time+5;
            recall=hit || t.guard>v.time;
            if (recall) {
                // A pack can spill around the chassis. Leave the north
                // approach to get a clear shot at the back or side panel.
                const back=incoming.find(e=>e.siege && !e.target && e.z>CORE.z-.5);
                const watch=back ? point(CORE.x+(back.x<CORE.x ? -2.45 : 2.45),CORE.z+3) :
                    point(CORE.x,CORE.z-5);
                crew.sort((a,b)=>travel(a,watch)-travel(b,watch));
                if (crew[0]===p) return watch;
                if (crew[1]===p && (hit || incoming.some(e=>e.siege)))
                    return back ? point(CORE.x,CORE.z-5) : point(CORE.x+(p.x<CORE.x ? -6 : 6),CORE.z-3);
            }
        } else t.guard=0;
        // Commit a defender when the route is announced. Retain the two
        // separate ramp posts when the main force arrives from below.
        const flank=v.flank, spread=flank && (v.surge || v.wave>=8);
        const leader=!slot && v.players.find(q=>!q.bot && q.hp>0);
        if (flank && slot===count-1 && (count>1 ||
            !v.players.some(q=>!q.bot && q.hp>0 && distance(q,flank)<18))) {
            return post(t,flank,flank.index,1);
        }
        if (spread && count>=2) {
            const basement=v.front===3 || flank.index===3;
            if (basement && slot===(count===2 ? 0 : 1)) {
                const eastHeld=v.front===3 && v.players.some(q=>!q.bot && q.hp>0 && q.x>48 && q.z<-16);
                return post(t,v.front===3 ? v.focus : flank,3,1,!eastHeld);
            }
            // The lookout can accompany a long supply run during a
            // break. Budget the trip back before the countdown expires.
            if (!recall && slot===(basement ? 0 : 1) && count>=3) {
                const away=leader && (distance(leader,v.focus)>10 || Math.abs(leader.y)>2);
                const trip=away && v.phase==='prep' && v.left>Math.hypot(leader.x,leader.z)/8+4 &&
                    (v.left>75 || t.follow===leader || leader.z<-95 || Math.abs(leader.x)>100);
                if (!trip) return point(0,-6);
            }
        }
        if (leader) {
            if (leader!==t.leader) { t.leader=leader; t.trail=[]; }
            const step=t.trail.length ? distance(leader,t.trail.at(-1)) : Infinity;
            if (leader.grounded && step>1) {
                if (step>6) t.trail.length=0;
                if (t.trail.length===18) t.trail.shift();
                t.trail.push(point(leader.x,leader.z,leader.y));
            }
            const d=distance(leader,v.focus);
            // Do not set out across town if the escort cannot also make it
            // back before the next wave. A nearby leader still gets cover.
            if ((v.wave>1 || d<120) && (Math.abs(leader.y-v.focus.y)>1.8 || d>10) &&
                (d<48 || v.phase==='prep' && v.left>(travel(p,leader)+d)/8+4)) return leader;
        }
        return post(t,v.focus,v.front,slot,v.front===3 && slot===1);
    }

    function navigate(p,t,dt,input) {
        t.plan-=dt;
        if (t.plan<=0 || v.front!==t.front || t.patient && !t.patient.down) {
            t.plan=.27;
            const dest=destination(p,t);
            const follow=dest.id!=null ? dest : null;
            if (!t.goal || distance(t.goal,dest)>1.5 || t.front!==v.front || t.stuck || follow!==t.follow) {
                t.goal=point(dest.x,dest.z,dest.y);
                t.path=s.route(p,t.goal,dest===t.leader ? t.trail : null);
                t.follow=follow;
                t.front=v.front;
                t.stuck=false;
            }
            t.range=t.patient ? 1.75 : dest.id!=null ? 3.8 : .7;
        }
        if (t.patient?.down>0 && distance(p,t.patient)<2.8 && s.clear(p,t.patient)) {
            input.use=true;
            t.check=null;
            t.watch=0;
            return null;
        }
        while (t.path.length>1 && distance(p,t.path[0])<.48) t.path.shift();
        const node=t.path[0], d=distance(p,node);
        if (t.path.length===1 && d<t.range) {
            t.check=null;
            t.watch=0;
            return null;
        }
        if (t.watch<=0) {
            t.stuck=t.check && distance(p,t.check)<.34;
            t.check=point(p.x,p.z,p.y);
            t.watch=.6;
            if (t.stuck) {
                t.dodge=.28;
                t.sign*=-1;
                input.jump=true;
            }
        }
        t.watch-=dt;
        t.dodge-=dt;
        const heading=Math.atan2(p.x-node.x,p.z-node.z)+(t.dodge>0 ? t.sign*1.13 : 0);
        // Short footsteps around a bend do not mean the leader is close.
        input.run=t.follow ? distance(p,t.follow)>4 : d>4 && (!t.target || distance(p,t.target)>16);
        const speed=Math.min(1,d*.65);
        input.f=speed*Math.cos(heading-input.yaw);
        input.r=-speed*Math.sin(heading-input.yaw);
        return heading;
    }

    // Stagger perception and cap visibility queries even inside dense crowds.
    function scan(p,t) {
        const radius=v.flank ? 30 : v.surge ? 68 : 48;
        const threats=s.horde.near(p.x,p.z,radius);
        const nearest=[], mark=v.players.find(q=>!q.bot && q.mark?.until>v.time)?.mark;
        t.close=0;
        for (const e of threats) {
            if (e.hp<=0) continue;
            const d2=(e.x-p.x)**2+(e.y-p.y)**2+(e.z-p.z)**2;
            if (d2<9) t.close++;
            let score=d2*(isBoss(e.kind)?.3:isElite(e.kind)?.55:1);
            // Keep tracking a moving target instead of alternating every
            // scan. Wind-ups and attacks on a teammate take precedence.
            if (e===t.target) score*=.65;
            if (e.siege && !e.target) score*=.12;
            else if (e.wind>0) score*=.25;
            else if (e.target) score*=e.target===p ? .48 : .72;
            if (mark && (mark.x-e.x)**2+(mark.z-e.z)**2+(mark.y-e.y)**2<36) score*=.45;
            if (nearest.length===6 && score>=nearest[5].score) continue;
            let i=nearest.length;
            while (i>0 && score<nearest[i-1].score) i--;
            nearest.splice(i,0,{score,e});
            if (nearest.length>6) nearest.pop();
        }
        const visible=e=>{
            const x=e.x-p.x, y=e.y+1.17*e.scale-p.y-1.66, z=e.z-p.z;
            const d=Math.hypot(x,y,z);
            return d<.1 || s.trace.shot(p.x,p.y+1.66,p.z,x/d,y/d,z/d,d)>=d-.1;
        };
        t.target=nearest.find(a=>visible(a.e))?.e;
        // A truck can hide the whole leading pack. Sample up to ten more
        // across the column, rotating the sample on successive scans.
        if (!t.target && !v.flank && threats.length>6) {
            const step=Math.ceil(threats.length/10);
            t.offset=((t.offset||0)+1)%step;
            for (let i=t.offset;i<threats.length;i+=step) {
                const e=threats[i];
                if (e.hp>0 && visible(e)) {t.target=e;break;}
            }
        }
        t.pressure=threats.length;
    }
    function ability(p,t,range) {
        switch (p.role) {
            case 0: case 7: return t.target && t.pressure>=5;
            case 1: {
                // During the peak of a mass wave a lone injured bot should
                // not spend the squad's only long-distance rescue.
                if (v.surge && v.xl && v.alive>500) {
                    return v.players.some(q=>q.down>0 || (!q.bot && q.hp>0 && q.hp<30)) ||
                        v.players.filter(q=>q.hp>0 && q.hp<48).length>=2;
                }
                return v.players.some(q=>q.down>0 || (q.hp>0 && q.hp<48));
            }
            case 2: return v.players.some(q=>{
                if (q.hp<=0) return false;
                for (let slot=0;slot<2;slot++) {
                    const {gun,ammo}=weaponSlot(q,slot);
                    if (gun>=0 && ammo+reserve(q,gun)<GUNS[gun].stock*(q.bot ? .2 : .35)) return true;
                }
                return false;
            });
            case 3: return v.gate<=80 || v.items.some(a=>a.hp>0 && a.hp<a.maxHp*.35);
            case 4: return t.target && t.pressure>=9 && range<26;
            case 5: return range<14 && p.shield<30;
            case 6: return range<5 && t.pressure>=4;
        }
    }
    return function botInput(p,dt) {
        let t=brains.get(p);
        if (!t || v.time-t.last>.3) {
            t={scan:p.id*.02,plan:0,watch:0,dodge:0,sign:1,pressure:0,bash:0};
            brains.set(p,t);
        }
        t.last=v.time;
        t.scan-=dt;
        const think=t.scan<=0 || t.target?.hp<=0;
        if (think) {
            scan(p,t);
            t.scan=t.close ? .075 : .16+.01*p.id;
        }
        const actions=[];
        const input={yaw:p.yaw,pitch:p.pitch,f:0,r:0,run:false,jump:false,aim:false,fire:false,use:false,actions};
        const heading=navigate(p,t,dt,input);
        const enemy=t.target?.hp>0 ? t.target : null;
        const range=enemy ? distance(p,enemy) : Infinity;
        const look=input.use ? t.patient : enemy;
        const yaw=look ? Math.atan2(p.x-look.x,p.z-look.z) : heading ??
            [0,Math.PI/2,-Math.PI/2,0][t.sector]+.24*Math.sin(v.time*.8+p.id*2);
        const pitch=look ? Math.atan2(look.y+(input.use?.65:look.scale*1.17)-p.y-1.66,
            Math.hypot(look.x-p.x,look.z-p.z)) : 0;
        const turn=clamp(angle(yaw-p.yaw),dt*(range<5 ? 9 : 5));
        input.yaw=p.yaw+turn;
        input.pitch=p.pitch+clamp(pitch-p.pitch,dt*4);
        // The movement values were projected into the pre-turn camera.
        const c=Math.cos(turn),sn=Math.sin(turn);
        const f=input.f,r=input.r;
        input.f=c*f-sn*r;
        input.r=sn*f+c*r;

        const lined=enemy && Math.abs(angle(yaw-input.yaw))<.09 && Math.abs(pitch-input.pitch)<.12;
        if (think && p.charge>=ULT_COST && (p.hero===1 ?
            v.players.some(q=>q.down>0 || (q.hp>0 && q.hp<30)) :
            !input.use && lined && range<55 && t.pressure>=12)) actions.push('ult');
        else if (think && !p.skill && (p.role!==4 || lined) && ability(p,t,range)) actions.push('skill');
        if (input.use) return input;
        if (think && p.hp<35 && p.med && !actions.length) actions.push('med');
        const held=weaponConfig(p), other=p.slot ? p.primary : p.secondary;
        if (!held) {
            if (lined && range<=2.1) actions.push('melee');
            return input;
        }
        // On takeover either slot can hold a melee weapon. Keep it out a
        // little longer on retreat so a moving enemy cannot force a swap loop.
        if (held.melee || GUNS[other]?.melee) {
            const drawn=!!held.melee, melee=drawn ? held : weaponConfig(weaponSlot(p,1-p.slot));
            const loaded=drawn ? p.otherAmmo || reserve(p,other) : p.ammo || reserve(p);
            const close=!enemy || !loaded || range<=melee.range+(drawn ? 1.5 : .7);
            if (close!==drawn) actions.push('swap');
            if (close || drawn) {
                input.fire=close && !!lined && range<=melee.range;
                return input;
            }
        } else if (p.otherAmmo || reserve(p,other)) {
            if (p.slot || (!p.ammo && !reserve(p) && !actions.includes('skill'))) actions.push('swap');
        }
        if (think && !enemy && p.ammo<held.mag*.45 && reserve(p) && !p.reload) actions.push('reload');
        // Fire from the hip while following. Aiming between bursts would
        // cancel sprint, even for a passing glimpse of a distant patrol.
        const following=input.run && t.follow;
        if (lined && (!following || range<=16 && Math.abs(enemy.y-p.y)<=2)) {
            const pressure=v.surge ? 1 : Math.min(1,Math.max(0,(v.wave-3)/8));
            const rushed=pressure>0 && (enemy.wind>0 || t.close>=2);
            if (range<=2.1 && t.bash<=v.time && !p.reload && (rushed || !p.ammo || p.role===6)) {
                actions.push('melee');
                t.bash=v.time+(p.role===6 ? .55 : 2.4-pressure*1.25);
                return input;
            }
            // Short covering bursts leave room for the player to respond.
            // A precision burst can pierce four targets, so it recurs less often.
            const precision=p.gun===3 || p.gun===2;
            const cycle=(precision ? 2.8 : 1.45)*(1-.5*pressure)+v.difficulty*.08;
            const burst=(v.time+p.id*.34)%cycle;
            const covering=t.follow && enemy.target===t.follow && distance(enemy,t.follow)<5;
            input.aim=range>12 && !t.patient && !following;
            input.fire=covering || burst<(precision ? .082 : .18+pressure*.13) ||
                (p.hp<42 && range<2.1 && burst<.4);
        }
        return input;
    };
}
