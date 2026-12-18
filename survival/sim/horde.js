// The authoritative simulation owns position, damage, and promotion into a chase.
// No camera or draw distance participates in wave completion.
function createHorde(s) {
    const v = s.v, actors = s.enemies;
    const grid = createChaseGrid(s);
    const bossHealth=1+.55*Math.max(0,v.players.filter(p=>!p.bot).length-1);
    const retargetRadius=10, retargetGain=3, retargetCooldown=3*60;
    // One 128 KiB table of linked-list heads, reused each simulation tick.
    // The 4 m cells wrap every 1024 m; queries check exact world coordinates.
    // Zero ends a chain. The wire protocol caps a snapshot at 20,000 actors.
    const active = new Uint16Array(4), cells = new Uint16Array(256*256);
    const cell = a => Math.floor(a / 4);
    const bucket = (x,z) => ((x & 255)<<8) | (z & 255);
    let serial = 0, frame = 0, time = 0, next = 0, frenzy = 0, flank = -1;
    let hallPressure=0;
    v.roaming = v.roamKills = v.pursuing = v.pursuitKills = 0;
    v.acid=[];
    v.boss=null;

    function index() {
        cells.fill(0);
        let roaming=0, pursuing=0, besiegers=0;
        for (let i = 0; i < actors.length; i++) {
            const e = actors[i], k = bucket(cell(e.x),cell(e.z));
            if (e.roamer) roaming++;
            else if (e.pursuer) pursuing++;
            else if (e.siege && !e.trail) besiegers++;
            e.next = cells[k] - 1;
            cells[k] = i + 1;
        }
        v.roaming=roaming;
        v.pursuing=pursuing;
        v.alive=actors.length-roaming-pursuing;
        // About two dozen bodies fit on the exposed faces. As their
        // queue fills, back up the approach without stopping reinforcements.
        hallPressure=Math.min(.95,Math.max(0,besiegers-24)/48);
    }

    function near(x, z, r) {
        const list = [], r2 = r*r;
        if ((r*.5+2)**2 >= actors.length) {
            for (const e of actors)
                if (e.hp > 0 && (e.x-x)**2 + (e.z-z)**2 <= r2) list.push(e);
            return list;
        }
        for (let i = cell(x-r); i <= cell(x+r); i++)
            for (let j = cell(z-r); j <= cell(z+r); j++) {
                let n = cells[bucket(i,j)] - 1;
                while (n >= 0) {
                    const e = actors[n];
                    if (e.hp > 0 && (e.x-x)**2 + (e.z-z)**2 <= r2) list.push(e);
                    n = e.next;
                }
            }
        return list;
    }

    // Metres of progress on a shared polyline. Only a runner reaching the next
    // corner needs to change segments. The two north fences flank the open gap.
    function route(points, front) {
        let length = 0, climb = -1, land = 0;
        const parts = [];
        for (let i = 1; i < points.length; i++) {
            const [x,y,z] = points[i-1], [bx,by,bz] = points[i];
            const len = Math.hypot(bx-x, by-y, bz-z);
            if (len < .001) continue;
            const dx = (bx-x)/len, dy = (by-y)/len, dz = (bz-z)/len;
            if (!front && dz > 0 && Math.abs(y) < .2) {
                if (z <= -95 && bz > -95) climb = length + (-95-z)/dz;
                if (z <= -86 && bz > -86) land = length + (-86-z)/dz;
            }
            parts.push({x,y,z,dx,dy,dz, start:length, end:length+len, yaw:Math.atan2(-dx,-dz)});
            length += len;
        }
        // A runner has the same lateral offset on both sides of a corner.
        for (let i=0; i<parts.length; i++) {
            const m=parts[i], a=parts[i-1]||m, b=parts[i+1]||m;
            m.sx=(m.dz+a.dz)*.5; m.sz=-(m.dx+a.dx)*.5;
            m.tx=(b.dz-a.dz)*.5/(m.end-m.start);
            m.tz=(a.dx-b.dx)*.5/(m.end-m.start);
        }
        return {parts, length, climb, land, front, last:-1, count:0, density:new Uint16Array(Math.ceil(2*length)+8)};
    }
    const routes = s.lanes.map((lanes, front) => lanes.map(points => route(points,front)));
    // The two underground ramps reach opposite doors. Spread each group of
    // four across its own doorway instead of funnelling it into one half.
    for (const group of routes) group.forEach((lane,i)=>{
        lane.offset=lane.front===3 ? (i%4-1.5)/1.5 : (i-3.5)/3.5;
    });
    // Mark parallel lanes at a shared cross section once. Never switch across
    // the vehicles outside the north gate, a bridge edge, or a storey change.
    for (const group of routes) for (const lane of group) {
        for (const seg of lane.parts) {
            if (seg.start < lane.land || seg.end-seg.start < 3 || seg.dy || lane.length-seg.start < 12) continue;
            for (const [laneIndex,other] of group.entries()) {
                if (lane === other) continue;
                const i=other.parts.findIndex(a => a.y===seg.y && !a.dy && a.end-a.start>3 &&
                    a.dx*seg.dx+a.dz*seg.dz>.96 && (a.x-seg.x)**2+(a.z-seg.z)**2<1.22);
                if (i>=0) (seg.links ??= []).push({laneIndex, i});
            }
        }
    }

    // Half-metre bins give runners headway and let them compare the next
    // three metres of each lane without pairing up individual actors.
    function pressure(lane,d) {
        let n=0;
        for (let i=d+1;i<=d+6;i++) n+=lane.density[i];
        return n;
    }
    function branch(e,seg) {
        const busy = pressure(e.lane,seg.start*2|0);
        if (busy < 2) return;
        for (const next of seg.links) {
            const lane=routes[e.lane.front][next.laneIndex];
            const dest=lane.parts[next.i], d=dest.start*2|0;
            if (pressure(lane,d) >= busy-1) continue;
            e.shiftX = seg.x-dest.x;
            e.shiftZ = seg.z-dest.z;
            e.d += dest.start-seg.start;
            e.lane.count--;
            e.lane = lane;
            e.lane.count++;
            e.lane.density[d+1]++;
            e.i = next.i;
            break;
        }
    }

    function place(e) {
        const parts = e.lane.parts;
        while (e.i < parts.length-1 && e.d > parts[e.i].end) e.i++;
        while (e.i > 0 && e.d < parts[e.i].start) e.i--;
        const seg = parts[e.i], d = e.d-seg.start;
        const side = e.d < e.lane.climb-6 ? e.side*.22 : e.side;
        e.x = seg.x + seg.dx*d + (seg.sx+seg.tx*d)*side;
        e.z = seg.z + seg.dz*d + (seg.sz+seg.tz*d)*side;
        if (e.shiftX || e.shiftZ) {
            const f = Math.max(0,1-d/2.5);
            e.x += e.shiftX*f; e.z += e.shiftZ*f;
            if (!f) e.shiftX=e.shiftZ=0;
        }
        e.y = seg.y + seg.dy*d;
        // Feed the full width of the open boarding gate, not a single point.
        const remaining=e.lane.length-e.d;
        if (remaining<6) {
            const f=1-remaining/6;
            if (!e.lane.front) e.x+=e.lane.offset*1.88*f;
            else {
                // Exit the queue rails before turning around the gate posts.
                const entry=Math.max(-.45,e.z+(.22+e.lane.offset*.72)*f);
                const bend=Math.max(0,2.75-remaining);
                e.z=Math.min(.84+.6*Math.max(0,remaining-4.55),entry)+bend*.68;
            }
        }
        turn(e,seg.yaw);
    }
    function turn(e,yaw) {
        let angle = yaw-e.yaw;
        if (angle>Math.PI) angle-=Math.PI*2;
        if (angle<-Math.PI) angle+=Math.PI*2;
        e.yaw += Math.max(-.21,Math.min(.21,angle));
        if (e.yaw>Math.PI) e.yaw-=2*Math.PI;
        if (e.yaw<-Math.PI) e.yaw+=2*Math.PI;
    }

    // Balance incoming packets between the available lanes. A block shifts
    // subsequent traffic towards a free approach without moving existing actors.
    function choose(front,large) {
        let best = Infinity, result;
        for (const lane of routes[front]) {
            // The first east fork starts beneath a 3.5 m canopy.
            if (large && front===2 && lane.offset<0) continue;
            let cost = lane.count/lane.length * 5 + s.rand()*.45;
            if (lane.last >= 0) cost += Math.max(0, 1-(time-lane.last)*4);
            if (cost < best) {best = cost; result = lane;}
        }
        return result;
    }

    // Each cleared wave and each five minutes on the session clock add a step.
    // Retained street packs keep their original stats and any wounds.
    let growth = -1, strikes;
    function spawn(lane, distance, kind, roamer=null) {
        const progress = Math.min(1, (v.wave-1 + Math.floor(v.time/300))/32);
        if (progress !== growth) {
            growth = progress;
            const strength = [.75,1,1.23][v.difficulty] * (1 + .5*growth);
            const vitality = (1 + .3*v.difficulty) * (1 + .16*growth);
            v.infectedHp = INFECTED.map(t=>Math.round(t.hp*vitality*(isBoss(t.kind)?bossHealth:1)));
            strikes = INFECTED.map(t=>Math.round(t.strike*strength));
        }
        const hp=v.infectedHp[kind], type=INFECTED[kind];
        const variation=kind===0 ? .12 : .06;
        const e = {id:++serial, x:0,y:0,z:0,yaw:0, vx:0,vy:0,vz:0, grounded:true,
            hp, maxHp:hp, kind, strike:strikes[kind], scale:type.scale*(1+variation*(s.rand()-.5)),
            hit:0, attack:0, head:false, stun:0, repel:0, vault:0, next:-1,
            lane, roamer, d:distance, i:0, side:(s.rand()-.5)*.4, target:null, trail:null,
            pace:type.speed*(.9 + .19*s.rand())*(1 + .2*growth),
            delay:.45, wind:0, nav:null, special:null, readyAt:0, action:0, recover:0, mantle:null, crossing:null,
            siege:false, scream:type.skill===1,
            climbing:null, tries:0, shiftX:0, shiftZ:0, home:0, px:0,pz:0, link:0,
            avoidX:0,avoidZ:0, wing:0, pursueAt:0, retargetAt:0};
        actors.push(e);
        if (!lane) return e;
        e.home=e.side;
        place(e);
        lane.count++;
        lane.last = time;
        v.sent++;
        return e;
    }

    function pursue(spot,p){
        const e=spawn(null,0,0);
        e.pursuer=true;
        e.assignedPlayer=p;
        lockTarget(e,p);
        e.lip=spot.lip;
        // 4 is a pounce for leapers and a low crawl for ordinary runners.
        // Start prone in the blind side passage, behind the return wall.
        e.exit=spot;
        e.action=4;
        spot.phase=0;
        e.y=spot.y+(spot.sill||0);
        crawl(e,spot,0);
        e.trail=[spot.x,spot.y,spot.z];
    }

    // Keep nearby ambient patrols in place between waves. Reinforcements
    // use the wall openings independently of these patrols.
    function nearbyPatrol(spot) {
        return v.players.some(p=>(p.hp>0 || p.down>0) && Math.abs(spot.y-p.y)<2 &&
            (p.x-spot.x)**2+(p.z-spot.z)**2<38**2);
    }
    // Only the main wave has a quota for leaving the core assault.
    function retain(keep) {
        active.fill(0);
        let n=0;
        for (const e of actors) {
            if (e.lane || e.hp<=0 || !keep(e)) {
                e.hp=0;
                continue;
            }
            actors[n++]=e;
        }
        actors.length=n;
    }
    function repopulate(groups) {
        const budget=groups.reduce((n,g)=>n+g.count,0);
        retain(e=>budget && (e.target || e.roamer && nearbyPatrol(e)));
        // Retained actors count against the new population budget. Give
        // surveyed patrols a place before optional incident-site packs.
        const order=actors.length ? groups.toSorted((a,b)=>Number(!!b.patrol)-Number(!!a.patrol)) : groups;
        for (const group of order) {
            const {x,y=0,z}=group, count=Math.min(group.count,budget-actors.length);
            if (count<1) break;
            if (actors.some(e=>Math.abs(e.y-y)<2 && (e.x-x)**2+(e.z-z)**2<12**2)) continue;
            const pack={x,y,z,alert:0,patrol:!!group.patrol};
            if (nearbyPatrol(pack)) continue;
            const spots=[], radius=Math.min(3.8,1+.39*count);
            // The site is a neighbourhood, not a formation. Reject overlap,
            // hidden rooms across a wall, ledges and occupied pickup space.
            for (let i=0;i<count*10 && spots.length<count;i++) {
                const a=2*Math.PI*s.rand(),r=radius*Math.sqrt(s.rand());
                const sx=x+Math.sin(a)*r,sz=z+Math.cos(a)*r;
                const spot={x:sx,y:y+.03,z:sz,yaw:0,grounded:true};
                if (spots.some(q=>(sx-q.x)**2+(sz-q.z)**2<1.1**2) ||
                    v.items.some(q=>Math.abs(q.y-y)<2 && (sx-q.x)**2+(sz-q.z)**2<1.5**2)) continue;
                s.motion.step(spot,1/60,0,0,false,false);
                if (!spot.grounded || Math.abs(spot.y-y)>.04 || Math.hypot(spot.x-sx,spot.z-sz)>.01 ||
                    !s.clear(pack,spot) || s.trace(sx,spot.y+.05,sz,0,1,0,1.8)<1.8 ||
                    Math.abs(s.trace(sx,spot.y+1.8,sz,0,-1,0,2)-1.8)>.05) continue;
                spots.push(spot);
            }
            for (const q of spots) {
                const e=spawn(null,0,0,pack);
                e.x=q.x; e.y=q.y; e.z=q.z;
                e.yaw=(s.rand()*2-1)*Math.PI;
                e.walkUntil=0;
                e.strollAt=frame+s.rand()*150;
            }
        }
        index();
    }

    // Put the boss at the head of the main column. Distribute the elites
    // evenly across the wave, including packets sent together after a pause.
    function waveKind(n,wave,quota) {
        if (!n) return 0;
        const count=Math.min(Math.floor(quota/10),Math.max(0,wave-2)*2);
        const i=Math.round(n*count/quota);
        if (i<Math.round((n+1)*count/quota))
            return ELITES[((wave-3)*(wave-2)+i)%ELITES.length].kind;
        return RUNNERS[Math.floor(s.rand()*RUNNERS.length)].kind;
    }
    function send() {
        const quota = v.quota, wave = v.wave;
        const groups = Math.min(6, 3 + Math.floor(wave/4));
        const gap = (Math.min(61, 23+quota*.032) / quota) * (v.xl ? .65 : 1);
        const wounded = v.players.filter(p => p.hp < 25).length;
        while (v.sent < quota && time >= next) {
            const n = v.sent, ratio = n/quota, group = Math.floor(groups*ratio);
            const diverted = (v.xl || wave >= 4) && group > 0 && s.rand() < (v.xl ? .35 : .2);
            if (diverted && flank < 0) {
                flank = v.flank?.index ?? (v.front+1+Math.floor(s.rand()*3))%4;
                s.emit({type:'note', text:'侧翼来袭 · '+FRONTS[flank]});
            }
            const boss=!n && wave%5===0;
            const lane = choose(diverted ? flank : v.front,boss);
            const kind = boss ? BOSSES[(wave/5-1)%BOSSES.length].kind : waveKind(n,wave,quota);
            // Stagger the vanguard behind cover. Move a packet down the lane
            // if a scavenger is standing in the usual spawning area.
            const e = spawn(lane, n < 14 ? lane.length * (.29 - n*.016) : 0, kind);
            while (e.d>0 && v.players.some(p=>p.hp>0 && s.clear(p,e))) {
                e.d=Math.max(0,e.d-7);
                place(e);
            }
            for (let attempt=0;attempt<4;attempt++) {
                if (!v.players.some(p=>p.hp>0 && Math.abs(e.y-p.y)<2 && (p.x-e.x)**2+(p.z-e.z)**2<15**2)) break;
                e.d=Math.min(lane.length*.5,e.d+18);
                place(e);
            }
            e.yaw=lane.parts[e.i].yaw;
            if (boss) {
                v.boss={id:e.id,kind,hp:e.hp,maxHp:e.maxHp,at:v.time,front:lane.front};
                s.emit({type:'boss',kind,eid:e.id,front:lane.front});
            }
            if (n < 13) continue;
            const strain = wounded > v.players.length/2 ? 1.35 : 1;
            next += gap * strain * (frenzy > 0 ? .58 : 1) * (.8 + s.rand()*.4);
            if (Math.floor(groups*v.sent/quota) !== group) next += v.xl ? 1.6 : 3.6;
        }
    }

    // Allow a burst of damage to count immediately. Replenish only the
    // allowance with time, never the actual meter (especially in surge).
    const budgets = new WeakMap();
    function credit(p,damage) {
        const last=budgets.get(p);
        const available=last ? Math.min(900,last.left+(v.time-last.time)*120) : 900;
        const gain=Math.min(damage,available);
        p.charge=Math.min(ULT_COST,p.charge+gain);
        budgets.set(p,{time:v.time,left:available-gain});
    }
    function damage(e, amount, p, head=false, direct=false, source='') {
        if (e.hp <= 0 || amount <= 0) return false;
        if (e.kind===7 && direct && p && !head && e.hp>v.infectedHp[7]*.55) {
            const x=p.x-e.x,z=p.z-e.z;
            if (-x*Math.sin(e.yaw)-z*Math.cos(e.yaw)>.45*Math.hypot(x,z))
                amount=Math.max(1,Math.round(amount*.38));
        }
        const before=e.hp;
        e.hp = Math.max(0, e.hp-amount);
        if (v.boss?.id===e.id) {
            if (e.hp>0) v.boss.hp=e.hp;
            else v.boss=null;
        }
        if (p?.hp>0 && p.charge<ULT_COST && source!=='ult') credit(p,before-e.hp);
        if (e.kind===7 && before>v.infectedHp[7]*.55 && e.hp<=v.infectedHp[7]*.55)
            s.emit({type:'crash',kind:7,x:e.x-.4*Math.sin(e.yaw),y:e.y+e.scale,z:e.z-.4*Math.cos(e.yaw)});
        e.hit = .18;
        if (e.roamer) e.roamer.alert=frame+240;
        if (e.hp > 0) {
            if (direct && e.special && !e.special.launched && !isBoss(e.kind) && (e.kind===1 || head)) stagger(e,.82);
            // A surviving victim can break off to retaliate. Automatic
            // turrets and chain damage must not reveal their owner's position.
            if (direct && !e.trail && !e.climbing && !e.roamer && !e.vault && !e.repel)
                acquire(e,p);
            return false;
        }
        if (e.roamer) v.roamKills++;
        if (e.pursuer) v.pursuitKills++;
        e.head = head;
        if (e.climbing && e.climbing.slot >= 0) {
            const pile = e.climbing.pile;
            if (pile.epoch === e.climbing.epoch) {
                pile.slots &= ~(1<<e.climbing.slot);
                if (++pile.losses >= 2) topple(pile);
            }
        }
        s.kill(p, e, head);
        return true;
    }

    function go(e, x,y,z, step) {
        const dx=x-e.x, dy=y-e.y, dz=z-e.z;
        const d = Math.sqrt(dx*dx+dy*dy+dz*dz);
        if (Math.abs(dx)+Math.abs(dz) > .01) e.yaw = Math.atan2(-dx,-dz);
        if (d <= step) {e.x=x; e.y=y; e.z=z; return true;}
        e.x += dx*step/d; e.y += dy*step/d; e.z += dz*step/d;
        return false;
    }

    // Bodies wedged against either side of the isolation fence support a
    // shortcut over it. Loss of two supports releases the whole pile.
    const piles = [{side:-1},{side:1}];
    function topple(pile) {
        s.emit({type:'crash',kind:0,x:pile.side*7,y:1,z:-92});
        pile.epoch++;
        pile.slots = pile.losses = 0;
        pile.closed = time + 2.5;
    }
    function joinPile(e) {
        const pile = piles[e.x < 0 ? 0 : 1];
        if (isBoss(e.kind) || time < pile.closed || (e.kind !== 5 && s.rand() > .56)) return;
        let slot = -1;
        if (pile.slots !== 63 && e.kind !== 5) {
            if (!pile.slots) pile.until = time + 8;
            slot = 0;
            while (pile.slots & (1<<slot)) slot++;
            pile.slots |= 1<<slot;
        }
        if (slot<0 && time<pile.release) return;
        if (slot<0) pile.release=time+.05;
        const x = pile.side * (6.44 + (slot < 0 ? pile.column++%4*.45 : slot%3*.63));
        e.climbing = {pile, epoch:pile.epoch, slot, stage:0, x, ox:e.x, oz:e.z};
    }
    function climb(e, dt) {
        const c=e.climbing, p=c.pile;
        let step=e.pace*dt;
        // Let approach and landing traffic yield without nudging a climber
        // through the fence or dislodging the supporting bodies.
        if (c.stage===0 || c.stage===4) {
            const x=(c.stage===0?c.x:c.tx)-e.x,z=(c.stage===0?-93.8:c.tz)-e.z;
            const push=(x*e.px+z*e.pz)/Math.max(.3,Math.sqrt(x*x+z*z));
            step+=Math.max(-.68*step,Math.min(.05,push));
        }
        if (p.epoch !== c.epoch && c.stage < 2) {
            if (c.stage !== -1) {
                c.stage=-1; e.hit=.18; e.vy=0;
            }
            e.action=7+Math.min(.99,-e.vy/11);
            e.vy -= dt*18;
            e.y = Math.max(0,e.y + e.vy*dt);
            // Step back from the left divider before turning into the gap.
            if (e.y===0 && e.z> -92.96) go(e,c.x,0,-93,step);
            else if (e.y === 0 && go(e,c.ox,0,c.oz,step)) {
                e.climbing=null; e.stun=.75; e.vy=0;
            }
            return;
        }
        if (c.stage===0) {
            if (go(e,c.x,0,-93.8,step)) c.stage=1;
        } else if (c.stage===1 && c.slot>=0) {
            const layer = c.slot>=3;
            const braced=go(e,c.x,layer?1.23:0,layer?-91.48:-92.1,step*.85);
            if (braced) {
                e.yaw=Math.PI;
                e.action=8+(time*.8+e.id*.31)%1;
            } else if(layer) e.action=1+e.y/1.5;
        } else if (c.stage===1) {
            // Close on the face, climb the last metres vertically, then
            // swing both feet over the top before releasing the grip.
            if (e.z < -91.37) {
                if (go(e,c.x,0,-91.36,step) && e.kind===5) cue(e);
                return;
            }
            e.yaw=Math.PI;
            e.action=1+(e.y/1.42)%1;
            if (go(e,c.x,3.05,-91.36,step*.82)) {c.stage=2;c.t=0;}
        } else if (c.stage===2) {
            const t=Math.min(1,(c.t+=dt)/.3);
            e.action=2+.48*t;
            e.z=-91.36+t;
            e.y=3.05+1.16*t*(1-t);
            if(t===1) {c.stage=3;c.t=0;}
        } else if (c.stage===3) {
            const t=Math.min(1,(c.t+=dt)/.56);
            e.action=2.48+.43*t;
            e.y=3.05*(1-t*t);
            e.z=-90.36+1.91*t;
            if (t===1) {
                c.stage=4;
                const x=e.x,z=e.z;
                e.d = e.lane.land; place(e);
                c.tx=e.x; c.tz=e.z; e.x=x; e.z=z;
            }
        } else {
            if ((c.t+=dt)<.71) e.action=2.91+.085*(c.t-.56)/.15;
            if (go(e,c.tx,0,c.tz,step)) e.climbing=null;
        }
    }

    function canTarget(e,p) {
        return p.hp>0 && (!e.lane || active[p.id]<(isSpecial(e.kind) ? 8 : 5));
    }
    function canSeeTarget(e,p) {
        return p.y>=e.y-1.6 && s.clear(e,p) || canSeeOver(e,p);
    }
    function lockTarget(e,p) {
        if (e.lane) {
            if (e.target) active[e.target.id]--;
            active[p.id]++;
        }
        // The route back belongs to the runner. Only the forward path and
        // any planned jump belong to the previous target.
        e.nav=e.lip=null;
        e.target=p;
        e.retargetAt=frame+retargetCooldown;
    }
    function acquire(e,attacker) {
        let range2 = (attacker ? 22 : e.roamer ? 24 : isBoss(e.kind) ? 20 : isElite(e.kind) ? 16 : 10)**2, found;
        for (const p of v.players) {
            if (attacker && p!==attacker) continue;
            if (!canTarget(e,p)) continue;
            const d = (p.x-e.x)**2 + (p.z-e.z)**2;
            if (d>=range2) continue;
            // Keep pressure on the objective. Runners already pounding it
            // react to contact and gunfire, while flankers hunt defenders.
            if (e.siege && !attacker && d>2.6**2 && !e.wing && !isBoss(e.kind) &&
                INFECTED[e.kind].skill!==2 && INFECTED[e.kind].skill!==4 &&
                !(d<8**2 && loud(p))) continue;
            if (e.roamer && frame>=e.roamer.alert) {
                const ahead=(e.x-p.x)*Math.sin(e.yaw)+(e.z-p.z)*Math.cos(e.yaw);
                // The host retains events for .32 s, longer than a scan cycle.
                if (d>(p.run ? 16 : ahead>0 ? 12 : 7)**2 && !loud(p)) continue;
            }
            if (canSeeTarget(e,p)) {range2=d; found=p;}
        }
        if (!found) return;
        if (e.roamer) e.roamer.alert=Math.max(e.roamer.alert,frame+120);
        lockTarget(e,found);
        e.wind=e.attack=0;
        e.trail = [e.x,e.y,e.z];
    }
    function retarget(e) {
        const current=e.target;
        const distance=Math.hypot(current.x-e.x,current.y-e.y,current.z-e.z);
        if (distance<=retargetGain) return;
        const limit2=Math.min(retargetRadius,distance-retargetGain)**2;
        let best=Infinity, found;
        for (const p of v.players) {
            if (p===current || !canTarget(e,p) || e.pursuer && p.bot) continue;
            const dy=p.y-e.y;
            if (Math.abs(dy)>1.6) continue;
            const d2=(p.x-e.x)**2+dy*dy+(p.z-e.z)**2;
            if (d2>limit2 || d2>=best || !canSeeTarget(e,p)) continue;
            best=d2;
            found=p;
        }
        if (found) lockTarget(e,found);
    }
    function loud(p) {
        return v.events?.some(a=>a.pid===p.id && !a.drone &&
            (a.type==='shot' || (a.type==='melee' && a.gun===SAW)));
    }

    // Short walks interspersed with pauses. Keep idle bodies on their own
    // patch of pavement, even where a street ends at a ramp or a quay.
    function stroll(e,dt,factor) {
        if ((frame+e.id)%12===0) acquire(e);
        if (e.target) return;
        const pack=e.roamer;
        if (frame>=e.strollAt) {
            const dx=e.x-pack.x,dz=e.z-pack.z;
            e.heading=dx*dx+dz*dz>2.4**2 ? Math.atan2(dx,dz) : Math.PI*(2*s.rand()-1);
            e.walkUntil=frame+45+s.rand()*85;
            e.strollAt=e.walkUntil+60+s.rand()*180;
        }
        const walking=frame<e.walkUntil;
        if (!walking && !e.px && !e.pz) return;
        if (walking) turn(e,e.heading);
        const x=e.x,y=e.y,z=e.z,pace=walking ? e.pace*.15*factor : 0;
        e.x+=Math.max(-.07,Math.min(.07,e.px));
        e.z+=Math.max(-.07,Math.min(.07,e.pz));
        e.vx=-Math.sin(e.yaw)*pace; e.vz=-Math.cos(e.yaw)*pace;
        s.motion.step(e,dt,pace/6,0,false,false);
        const r2=(e.x-pack.x)**2+(e.z-pack.z)**2;
        if (!e.grounded || Math.abs(e.y-pack.y)>.22 ||
            (r2>4.3**2 && r2>(x-pack.x)**2+(z-pack.z)**2)) {
            e.x=x; e.y=y; e.z=z; e.vy=0; e.grounded=true;
            e.walkUntil=0;
        }
    }

    // The wind-up locks a place or a direction. Steering never tracks a
    // sidestep after the cue, and attacks have to pass the same solids as guns.
    function cue(e,type='threat') {
        s.emit({type,kind:e.kind,x:e.x,y:e.y+1,z:e.z});
    }
    function stagger(e,seconds) {
        e.special=null;
        e.stun=Math.max(e.stun,seconds);
        e.wind=e.attack=e.vx=e.vz=0;
        e.action=7;
    }
    function ready(e,p,d) {
        if (!e.grounded || e.wind>0 || e.attack>0 || frame<e.readyAt) return false;
        const k=INFECTED[e.kind].skill, boss=isBoss(e.kind);
        if (!(k===2 && d>=(e.kind===2?2.7:1.8) && d<=6.45 || k===3 && d>=3 && d<=12 ||
              k===4 && d<=(boss?19:13) && v.acid.length<12 ||
              k===6 && d<=(boss?4.8:e.kind===17?3.1:2.25))) return false;
        if (Math.abs(p.y-e.y)>1.5 || !s.clear(e,p)) return false;
        const wind=k===2?(e.kind===18?.22:.31):k===3?.5:k===4?.68:.94;
        e.special={t:0,wind,x:p.x,y:p.y,z:p.z,d,dir:e.yaw};
        e.vx=e.vz=0;
        e.readyAt=frame+(e.kind===18?130:boss?190:k===4?235:270);
        cue(e);
        return true;
    }

    // Sample the same parabolic arc the client draws. Discard a blocked lob
    // rather than creating an unseen pool on the opposite side of cover.
    function spit(e,m) {
        const {x,z}=m;
        const out=Math.min(.56*e.scale,m.d*.5);
        const sx=e.x-out*Math.sin(e.yaw),sy=e.y+1.28*e.scale,sz=e.z-out*Math.cos(e.yaw);
        if (out && s.trace(e.x,sy,e.z,-Math.sin(e.yaw),0,-Math.cos(e.yaw),out)<out) return;
        const ground=s.trace(x,m.y+.25,z,0,-1,0,2.5);
        if (ground>=2.5 || v.acid.length>=12) return;
        const y=m.y+.25-ground;
        let ax=sx,ay=sy,az=sz;
        for(let i=1;i<=10;i++) {
            const t=i/10;
            const dx=sx+(x-sx)*t-ax,dy=sy+(y-sy)*t+3.2*t*(1-t)-ay,dz=sz+(z-sz)*t-az;
            const l=Math.hypot(dx,dy,dz);
            if(l>.001 && s.trace(ax,ay,az,dx/l,dy/l,dz/l,l)<l-.02) return;
            ax+=dx;ay+=dy;az+=dz;
        }
        const land=v.time+.24+m.d/19;
        // Align the film with ramp gradients without tilting it up kerbs.
        function slope(dx,dz) {
            const a=s.trace(x-dx,y+.45,z-dz,0,-1,0,.9);
            const b=s.trace(x+dx,y+.45,z+dz,0,-1,0,.9);
            return Math.abs(a+b-.9)<.035 && Math.abs(a-b)<.56 ? a-b : 0;
        }
        const swamp=e.kind===19;
        v.acid.push({sx,sy,sz,x,y,z,gx:slope(.5,0),gz:slope(0,.5),fired:v.time,land,
            end:land+(swamp?4.5:2.7),r:swamp?3.45:2.55,next:land,strike:e.strike});
    }
    function splash(at,r,damage) {
        for (const p of v.players)
            if (p.hp>0 && Math.abs(p.y-at.y)<1.65 && (p.x-at.x)**2+(p.z-at.z)**2<r*r && s.clear(at,p))
                s.hurt(p,damage,at);
    }
    function slam(e,r) {
        s.emit({type:'blast',pid:-1,x:e.x,y:e.y+.08,z:e.z,radius:r});
        splash(e,r,e.strike);
    }
    function pools() {
        for (let i=v.acid.length-1;i>=0;i--) {
            const a=v.acid[i];
            if (v.time>=a.end) {v.acid.splice(i,1); continue;}
            if (v.time<a.next) continue;
            const first=a.next===a.land;
            if(first) s.emit({type:'blast',pid:-1,acid:true,x:a.x,y:a.y,z:a.z});
            splash(a,a.r,first?a.strike:Math.ceil(a.strike*.4));
            a.next+=.85;
        }
    }
    function rememberStep(e) {
        if (e.roamer) return;
        const t=e.trail,i=t.length-3;
        if ((e.x-t[i])**2+(e.y-t[i+1])**2+(e.z-t[i+2])**2>(e.special ? .04 : .36))
            t.push(e.x,e.y,e.z);
    }
    function perform(e,dt,factor) {
        const m=e.special,k=INFECTED[e.kind].skill,boss=isBoss(e.kind);
        m.t+=dt;
        const u=m.t/m.wind;
        if (k===1 || k===4 || k===6) {
            e.action=(k===4?6:3)+Math.min(.999,u);
            if (u<1) return;
            e.special=null;
            if (k===1) {
                if (boss) slam(e,7);
                if(frenzy<=0) s.emit({type:'note',text:SPECIAL[e.kind]+'惊动了尸群'});
                frenzy=Math.max(frenzy,boss?7:4);
                for(const q of near(e.x,e.z,32)) if (q.roamer) q.roamer.alert=frame+240;
            } else if (k===4) {
                spit(e,m);
                // Each flank lob has its own arc and cover test.
                if (boss) for (const off of [-4,4])
                    spit(e,{...m,x:m.x+off*Math.cos(m.dir),z:m.z-off*Math.sin(m.dir),d:Math.hypot(m.d,off)});
            } else if (e.kind===6) {
                s.emit({type:'blast',pid:-1,eid:e.id,x:e.x,y:e.y+.75,z:e.z,radius:3.35});
                splash(e,3.35,e.strike);
                damage(e,e.hp,null);
                return;
            } else slam(e,boss?5.8:3.65);
            e.delay=.72;
            e.recover=.24;
            return;
        }
        const leap=k===2, span=leap?.67:Math.min(1.32,(m.d+1.6)/9.6);
        const t=m.t-m.wind, prep=leap?.3:.25;
        e.action=(leap?4:5)+(t<0 ? prep*u : prep+(1-prep)*Math.min(.999,t/span));
        if(t<0) return;
        const speed=(leap?Math.min(9.75,m.d/span):9.6)*factor;
        e.yaw=m.dir;
        const x=e.x,z=e.z,dx=-Math.sin(m.dir),dz=-Math.cos(m.dir);
        e.vx=dx*speed;e.vz=dz*speed;
        s.motion.step(e,dt,speed/9.75,0,true,leap && !m.launched);
        m.launched=true;
        rememberStep(e);
        const wall=(e.x-x)*dx+(e.z-z)*dz<speed*dt*.45;
        if (leap && !e.grounded) return;
        const victim=v.players.find(p=>p.hp>0 && Math.abs(p.y-e.y)<1.45 &&
            (p.x-e.x)**2+(p.z-e.z)**2<(leap?1.48:1.14)**2 && s.clear(e,p));
        if (!leap && !victim && !wall && t<span) return;
        if (boss) slam(e,leap?3.8:3.1);
        else if (victim) s.hurt(victim,e.strike,e);
        else if (!leap && wall) cue(e,'crash');
        e.delay=victim?1.45:.95;
        stagger(e,victim?.34:wall?1.18:.72);
    }

    // Seeing the head above a rail is different from seeing through a wall.
    // At the foot of a ledge, also check clearance up to the lip.
    function canSeeOver(e,p) {
        const lift=p.y-e.y;
        if (!s.trace || lift< -1.4 || lift>(e.kind===5 ? 3.2 : 1.4)) return false;
        const rise=Math.max(0,lift), eye=e.y+1.6;
        return (!rise || s.trace(e.x,eye,e.z,0,1,0,rise)>=rise) &&
            s.trace(e.x,eye+rise,e.z,p.x-e.x,lift-rise,p.z-e.z,1)>=.995;
    }

    // Sweep the actual 35 cm capsule over three straight segments. A centre
    // ray alone misses the handrails, eaves and bevels of the broken road.
    function tryMantle(e,p,dx,dz,d) {
        if (!s.trace || !e.grounded || d<1.65 || p.y<e.y-1.4) return false;
        const ux=dx/d, uz=dz/d, yaw=Math.atan2(-dx,-dz);
        const body={x:e.x,y:e.y,z:e.z,yaw,vx:ux*6,vy:0,vz:uz*6,grounded:true};
        s.motion.step(body,.05,1,0,false,false);
        // Approaching a slope or small stair is still ordinary walking.
        if ((body.x-e.x)*ux+(body.z-e.z)*uz>.24) return false;

        const travel=Math.min(d-.7,1.45), x=e.x+ux*travel, z=e.z+uz*travel;
        for (const q of v.players) {
            if (q.hp<=0 || Math.abs(q.y-e.y)>1.5) continue;
            const ax=q.x-e.x, az=q.z-e.z;
            const u=Math.max(0,Math.min(travel,ax*ux+az*uz));
            if ((ax-u*ux)**2+(az-u*uz)**2<.68**2) return false;
        }
        function clearSegment(ax,ay,az,across,dy,land=false) {
            const dt=across ? travel/6 : 1/60;
            body.x=ax; body.y=ay; body.z=az; body.grounded=false;
            body.vx=across ? ux*6 : 0; body.vz=across ? uz*6 : 0;
            // Cancel the gravity applied by motion.step during this sweep.
            body.vy=dy/dt+19.5*dt;
            s.motion.step(body,dt,across ? 1 : 0,0,false,false);
            return (land ? body.grounded && Math.abs(body.y-ay-dy)<.09 : Math.abs(body.y-ay-dy)<.001) &&
                Math.abs(body.x-(across ? x : ax))+
                Math.abs(body.z-(across ? z : az))<.002;
        }
        const limit=e.kind===5 ? 3.2 : 1.4;
        let h=.4001;
        while (h<=limit+.001 && !clearSegment(e.x,e.y+h,e.z,true,0)) h+=.2;
        if (h>limit+.001 || !clearSegment(e.x,e.y,e.z,false,h)) return false;
        const top=e.y+h, depth=s.trace(x,top,z,0,-1,0,h+.45);
        if (depth>h+.4 || !clearSegment(x,top,z,false,-depth-.02,true)) return false;
        const y=body.y, down=top-y;
        if (down<0) return false;
        // No blind dives, or landing balanced on the rail itself.
        for (const a of [-.19,.19]) {
            const foot=s.trace(x+a*ux,y+.25,z+a*uz,0,-1,0,.5);
            if (Math.abs(foot-.25)>.12) return false;
        }
        mount(e,e,{x,y,z},top);
        return true;
    }

    function mount(e,base,{x,y,z},top) {
        // Keep one reverse traversal per ledge. Generic ground breadcrumbs
        // can skip corners to avoid players, which would cut through a wall.
        e.nav=null;
        if (!e.roamer) {
            const mark=e.trail.push(base.x,base.y,base.z,x,y,z);
            e.crossing={sx:base.x,sy:base.y,sz:base.z,x,y,z,top,mark,previous:e.crossing};
        }
        startMantle(e,base.x,base.y,base.z,x,y,z,top);
        s.emit({type:'threat',kind:5,x:e.x,y:e.y,z:e.z});
    }

    function startMantle(e,sx,sy,sz,x,y,z,top) {
        e.yaw=Math.atan2(sx-x,sz-z);
        e.avoidX=e.avoidZ=e.vx=e.vy=e.vz=0; e.grounded=false;
        e.mantle={sx,sy,sz,x,y,z,top,t:0,rise:(top-sy)/(e.kind===5 ? 3.6 : 2.7),
            across:Math.hypot(x-sx,z-sz)/4.4,fall:Math.sqrt(2*(top-y)/19.5)};
        e.action=1;
    }

    function reverseMantle(e,dt) {
        const m=e.crossing;
        e.crossing=m.previous;
        e.trail.length-=3;
        startMantle(e,m.x,m.y,m.z,m.sx,m.sy,m.sz,m.top);
        tickMantle(e,dt);
    }

    function tickMantle(e,dt) {
        const m=e.mantle;
        if (!m.t) {
            if (!go(e,m.sx,m.sy,m.sz,e.pace*dt)) {
                avoidPlayers(e,dt);
                return;
            }
            e.avoidX=e.avoidZ=0;
            e.yaw=Math.atan2(m.sx-m.x,m.sz-m.z);
        }
        m.t+=dt;
        if (m.t<m.rise) {
            e.y=m.sy+(m.top-m.sy)*m.t/m.rise;
            e.action=1+((e.y-m.sy)/1.25)%1;
        } else {
            const u=Math.min(1,(m.t-m.rise)/m.across);
            const air=Math.max(0,m.t-m.rise-m.across);
            e.x=m.sx+(m.x-m.sx)*u; e.z=m.sz+(m.z-m.sz)*u;
            e.y=Math.max(m.y,m.top-9.75*air*air);
            e.action=2+.52*u+.479*Math.min(1,air/(m.fall+.1));
            if (air>=m.fall+.1) {
                e.grounded=true;
                e.mantle=null;
            }
        }
    }

    function disengage(e) {
        if(e.lane)active[e.target.id]--;
        e.nav=e.lip=null;
        e.target=null; e.wind=0;
        e.attack=0;
        if(!e.dropping)e.vy=0;
    }
    // Losing sight or finding no better target never ends a chase.
    function chase(e,dt,pace) {
        if (e.target && e.target.hp<=0) disengage(e);
        else if (e.target && v.players.length>1 && frame>=e.retargetAt && (frame+e.id)%12===0 &&
            e.grounded && e.wind<=0 && e.attack<=0) retarget(e);
        const p=e.target, trail=e.trail, j=trail.length-3;
        if(e.target && !e.lane && !e.lip && e.grounded && e.y-p.y>1.6 &&
            (!e.nav || frame>=e.nav.check) && !e.nav?.path && !e.nav?.climb)
            e.lip=pursuitDrop(s,e,p);
        if (e.lip) {
            // Only a validated one-way jump needs a fixed take-off point.
            const dx=e.lip.x-e.x,dz=e.lip.z-e.z;
            if (dx*dx+dz*dz>.35**2) {
                e.yaw=Math.atan2(-dx,-dz);
                s.motion.step(e,dt,pace/9.75,0,true,false);
                rememberStep(e);
            } else {
                e.yaw=e.lip.leap;
                e.nav=e.lip=null;
                e.dropping=true;
                e.avoidX=e.avoidZ=0;
                stepDrop(s,e,dt,true);
            }
            return;
        }
        if (!e.target) {
            if (e.roamer) {
                // A street patrol has no lane to rejoin. Start a new patrol
                // here without dragging the other members of the pack along.
                e.roamer={x:e.x,y:e.y,z:e.z,alert:0};
                e.trail=null;
                e.walkUntil=0;
                return;
            }
            if (e.crossing?.mark===trail.length) return reverseMantle(e,dt);
            // A defender can stand on a return point. In the hall, allow
            // a short step around them, but never skip a change in height.
            if (go(e,trail[j],trail[j+1],trail[j+2],pace*dt) ||
                e.siege && (e.x-trail[j])**2+(e.z-trail[j+2])**2<(j ? .36 : .72)**2 && Math.abs(e.y-trail[j+1])<.025) {
                trail.length=j;
                if (!j) {
                    e.trail=null;
                    if (e.pursuer) e.hp=0; // Withdraw without a kill or bounty.
                    if (e.siege) e.pursueAt=frame+150;
                }
            }
            return;
        }
        const dx=p.x-e.x, dz=p.z-e.z, d=Math.sqrt(dx*dx+dz*dz);
        e.yaw = Math.atan2(-dx,-dz);
        if ((!e.nav || e.nav.direct && !e.nav.climb) && (frame+e.id)%6===0 &&
            !e.wind && e.attack<=0 && tryMantle(e,p,dx,dz,d)) return;
        if (isSpecial(e.kind) && ready(e,p,d)) return;
        const reach=isBoss(e.kind) ? 2.45 : e.kind===3 ? 2.1 : 1.1+(e.id%7)*.09;
        let speed=0;
        if (e.wind>0) {
            e.wind = Math.max(0,e.wind-dt);
            if (e.wind<=0 && d<reach+.42 && Math.abs(p.y-e.y)<1.75 && s.clear(e,p)) {
                s.hurt(p,e.kind===6 ? Math.ceil(e.strike*.4) : e.strike,e);
            }
        } else if (d < reach && Math.abs(p.y-e.y)<1.75 && s.clear(e,p)) {
            if (e.delay<=0) {
                e.attack=.5; e.wind=.25; e.delay=1.62 + s.rand()*.55;
            }
        } else if (e.attack<=0) {
            const waypoint=grid.steer(e,p,frame,canSeeOver);
            if (!waypoint) {
                e.vx=e.vz=0;
                return;
            }
            if (waypoint.landing && Math.hypot(e.x-waypoint.x,e.y-waypoint.y,e.z-waypoint.z)<.2)
                return mount(e,waypoint,waypoint.landing,waypoint.top);
            e.yaw=Math.atan2(e.x-waypoint.x,e.z-waypoint.z);
            speed=Math.min(9.6,pace);
        }
        if (speed || !e.grounded) {
            const sweep = speed && d<4 && e.nav?.direct && !e.nav.climb ? e.side * 2 : 0;
            const cos=Math.cos(e.yaw+sweep),sin=Math.sin(e.yaw+sweep);
            e.vx=-sin*speed; e.vz=-cos*speed;
            if (s.motion.step(e,dt,Math.cos(sweep)*speed/9.75,-Math.sin(sweep)*speed/9.75,true,false,false))
                return damage(e,e.hp,null);
            rememberStep(e);
        }
    }

    // One metre buckets centred on integer coordinates. Only four buckets
    // can intersect a disc of radius 0.5. Accumulate each pair once, before
    // moving anyone, so a trailing runner can ease off and its leader can
    // gain ground. No sorting or per-body arrays.
    const heads=new Uint16Array(256*256);
    function separate() {
        heads.fill(0);
        let boss;
        for (let i=0;i<actors.length;i++) {
            const e=actors[i];
            e.px=e.pz=0;
            if (e.hp<=0 || e.mantle || e.climbing && e.climbing.stage!==0 && e.climbing.stage!==4) continue;
            if (v.boss && v.boss.id===e.id) boss=e;
            const x=Math.floor(e.x),z=Math.floor(e.z);
            for(let a=x;a<=x+1;a++) for(let b=z;b<=z+1;b++) {
                let h=heads[bucket(a,b)];
                while(h) {
                    const q=actors[h-1];
                    h=q.link;
                    let dx=e.x-q.x,dz=e.z-q.z;
                    const d2=dx*dx+dz*dz;
                    if(d2>=.25 || Math.abs(e.y-q.y)>.68) continue;
                    if (!d2) {dx=.001; dz=.001;}
                    const f=.32*(.5/Math.sqrt(d2 || .000002)-1);
                    dx*=f; dz*=f;
                    e.px+=dx; e.pz+=dz;
                    q.px-=dx; q.pz-=dz;
                }
            }
            const k=bucket(Math.floor(e.x+.5),Math.floor(e.z+.5));
            e.link=heads[k]; heads[k]=i+1;
        }
        // A single wider query keeps ordinary runners clear of the boss's
        // shoulders without enlarging every pair search in a mass wave.
        if (boss) for (const q of near(boss.x,boss.z,1.1)) {
            if (q===boss || q.climbing || q.mantle || Math.abs(q.y-boss.y)>.68) continue;
            const dx=q.x-boss.x,dz=q.z-boss.z,d=Math.hypot(dx,dz);
            const f=.26*(1.1/Math.max(.01,d)-1);
            q.px+=dx*f; q.pz+=dz*f;
        }
    }

    // Only bodies displaced by contact need another capsule test. Keep it
    // separate so a pounce or vault retains its current vertical velocity.
    const probe={x:0,y:0,z:0,vx:0,vy:0,vz:0,yaw:0,grounded:false};
    function avoidPlayers(e,dt) {
        const x=e.x,z=e.z;
        const carry=!e.roamer && !e.target && !e.siege;
        const following=carry && !e.trail && !e.climbing;
        if (e.avoidX || e.avoidZ) {
            e.x+=e.avoidX*.93;
            e.z+=e.avoidZ*.93;
        }
        for (const p of v.players) {
            if (p.hp<=0) continue;
            const dx=e.x-p.x,dz=e.z-p.z,d2=dx*dx+dz*dz;
            if (d2>=2.56 || Math.abs(e.y-p.y)>1.5) continue;
            if (following) {
                const seg=e.lane.parts[e.i];
                const side=dx*seg.dz-dz*seg.dx;
                const push=Math.sign(side || e.home)*Math.min(.11,Math.max(0,.82-Math.abs(side)));
                e.x+=seg.dz*push; e.z-=seg.dx*push;
            }
            const ax=e.x-p.x,az=e.z-p.z,r=Math.sqrt(ax*ax+az*az);
            const clearance=isSpecial(e.kind) ? .35+.32*e.scale : .68;
            if (r<clearance) {
                e.x=p.x+(r ? ax*clearance/r : clearance);
                e.z=p.z+(r ? az*clearance/r : 0);
            }
        }
        if (e.target || e.trail || Math.abs(e.x-x)+Math.abs(e.z-z)>.025) {
            // A player can stand in a tight turn for the entire wave. Avoid
            // accumulating metres of offset and snapping back at the gate.
            const ax=e.x-x,az=e.z-z,d=Math.sqrt(ax*ax+az*az);
            const reach=e.lane && e.d<e.lane.climb-6 ? .2 : .98;
            const f=d>reach ? reach/d : 1;
            e.x=x+e.avoidX+Math.max(-.13,Math.min(.13,ax*f-e.avoidX));
            e.z=z+e.avoidZ+Math.max(-.13,Math.min(.13,az*f-e.avoidZ));
            const a=Math.abs(e.x);
            if (!e.trail && !e.siege && e.lane?.front && a>2.66 && a<6 && e.z<2.25 && e.lane.length-e.d<10) {
                const margin=Math.max(0,a-4.55)*.78;
                e.z=Math.max(-.45-margin,Math.min(.84+margin,e.z));
            }
            probe.x=e.x; probe.y=e.y; probe.z=e.z;
            probe.vx=probe.vy=probe.vz=0; probe.grounded=false;
            s.motion.step(probe,dt,0,0,false,false);
            if (following && probe.y>e.y+.06) {e.x=x;e.z=z;}
            else {
                e.x=probe.x; e.z=probe.z;
                if (e.trail && probe.y>e.y) e.y=probe.y;
            }
        }
        e.avoidX=carry && Math.abs(e.x-x)>.001 ? e.x-x : 0;
        e.avoidZ=carry && Math.abs(e.z-z)>.001 ? e.z-z : 0;
    }

    // The four approach streams meet just north of the machine. Fan out
    // around its near corners, then strike the closest face, never its centre.
    function besiege(e,dt,pace) {
        const {x,z,half}=CORE;
        if ((frame+e.id)%12===0 && !e.wind && e.delay<1 && frame>=e.pursueAt) {
            acquire(e);
            if (e.target) return;
        }
        const dx=e.x-x, dz=e.z-z;
        const gapX=Math.max(0,Math.abs(dx)-half), gapZ=Math.max(0,Math.abs(dz)-half);
        const close=gapX*gapX+gapZ*gapZ<1.12**2;
        const slot=(e.id%7-3)*.4;
        const around=e.wing*dx>half+.34;
        const side=around && dz<slot-.16;
        if (e.wind>0 || close && !side) {
            turn(e,Math.atan2(dx,dz));
            if (e.wind>0) {
                e.wind=Math.max(0,e.wind-dt);
                if (!e.wind && close && v.gate>0) {
                    const loss=[.65,.82,1][v.difficulty]*(isBoss(e.kind) ? 10 : e.kind===3 ? 3 : isElite(e.kind) ? 1.5 : 1);
                    v.gate=Math.max(0,v.gate-loss);
                    if (!coreUnderAttack(v)) s.emit({type:'coreHit'});
                    v.coreHit=v.time;
                }
            } else if (e.delay<=0) {
                e.attack=.5; e.wind=.32; e.delay=1.5+s.rand()*.48;
            }
        } else {
            const tx=x+(e.wing ? e.wing*(half+.74) : slot);
            const tz=z+(around ? slot : -half-.7);
            // Yield to the bodies in front rather than cancelling their
            // separation impulse with a full running step every tick.
            const axial=(e.px*(tx-e.x)+e.pz*(tz-e.z))/Math.max(.1,Math.hypot(tx-e.x,tz-e.z));
            go(e,tx,0,tz,pace*dt*Math.max(.08,1+Math.min(0,axial)*60));
        }
        e.vx=e.vz=0;
        s.motion.step(e,dt,0,0,false,false);
    }

    function crawl(e,q,t){
        // A quarter turn through the side passage. Face the tangent to
        // the curve so hands lead the shoulders around the jamb.
        const turn=Math.min(1,t/.43), side=q.side*1.32*(1-turn)**2;
        const clear=q.sill ? .37 : .52;
        let back;
        if(t<.43){
            back=1.95-.65*turn*turn;
            e.yaw=q.yaw-q.side*Math.atan2(1.32*(1-turn),.65*turn);
        }else{
            e.yaw=q.yaw;
            const rise=(t-.65)/.35;
            if(t<.65)back=1.30+(clear-1.30)*(t-.43)/.22;
            else if(q.sill){
                // Drop after the hips are past the sill. Gravity is
                // independent of run speed. Land with the knees bent.
                back=clear*(1-rise);
                e.y=q.y+Math.max(0,q.sill-9.75*(rise*.51)**2);
            }else back=clear*(1-rise*rise);
        }
        e.x=q.x-q.nx*back+q.nz*side;
        e.z=q.z-q.nz*back-q.nx*side;
        e.action=t<1 ? 4+t : 0;
    }

    function advance(e,dt) {
        e.action=0;
        e.hit=Math.max(0,e.hit-dt);
        e.attack=Math.max(0,e.attack-dt);
        e.delay-=dt;
        if(e.exit){
            const q=e.exit;
            e.action=4;
            if(q.wait>0){q.wait-=dt;return;}
            const rate=q.phase<.65 ? e.pace/6.4 : q.sill ? .35/.51 : e.pace/5.4;
            const t=q.phase=Math.min(1,q.phase+dt*rate);
            crawl(e,q,t);
            if(t===1)e.exit=null;
            return;
        }
        const factor=s.economy.block(e,dt);
        if (e.hp<=0) return;
        if(e.dropping){
            if(stepDrop(s,e,dt,false)){e.hp=0;return;}
            e.action=2+Math.min(.99,Math.max(0,(6.6-e.vy)/22));
            if(e.grounded){
                // A one-way drop must not become a reverse climb into thin air.
                e.dropping=false;
                e.crossing=null;
                e.trail=[e.x,e.y,e.z];
            }
            return;
        }
        if (e.trail || e.climbing || e.stun>0) {
            e.x-=e.avoidX; e.z-=e.avoidZ;
        }
        if (e.mantle) {
            tickMantle(e,dt);
            return;
        }
        if (e.special && (e.stun>0 || e.repel>0)) {
            e.special=null;
        }
        if (e.repel>0) {
            e.repel -= dt;
            if (e.target) {
                e.nav=e.lip=null;
                e.wind=e.attack=0;
                e.vx=Math.sin(e.yaw)*8;
                e.vz=Math.cos(e.yaw)*8;
                s.motion.step(e,dt,-8/9.75,0,true,false);
                rememberStep(e);
            }
            else if (e.trail) chase(e,dt,9);
            else if (e.siege) {
                e.wind=e.attack=0;
                e.vx=e.vz=0;
                e.z-=8*dt;
                s.motion.step(e,dt,0,0,false,false);
            }
            else if (e.lane && !e.climbing) {e.d=Math.max(0,e.d-8*dt); e.shiftX=e.shiftZ=0; place(e);}
        }
        if (e.stun>0) {
            e.recover=0;
            e.stun-=dt; e.wind=0;
            e.action=7+Math.max(0,Math.min(.999,1-e.stun));
            return;
        }
        if (e.repel>0 || e.hp<=0) return;
        if (e.recover>0) {
            const skill=INFECTED[e.kind].skill;
            e.action=skill===6 ? 3.999 : (skill===1?3:6)+Math.min(.999,e.recover/.24);
            e.recover-=dt;
            return;
        }
        if (e.roamer && !e.trail) {stroll(e,dt,factor); return;}
        if (e.climbing) {climb(e,dt); return;}
        if ((e.scream || e.kind===22 && frame>=e.readyAt && !e.wind && !e.attack) &&
            !e.vault && (e.target || e.d>=e.lane.length*.8 ||
            (frame+e.id)%12===0 && v.players.some(p=>p.hp>0 && (p.x-e.x)**2+(p.z-e.z)**2<38**2 && s.clear(e,p)))) {
            e.scream=false;
            e.readyAt=frame+600;
            e.special={t:0,wind:1.15};
            cue(e);
        }
        if (e.special) {perform(e,dt,factor); return;}
        const boss=isBoss(e.kind);
        const pace=e.pace*factor*(frenzy>0 && !e.roamer ? 1.22 : 1)*
            (boss ? (e.hp<e.maxHp/2 ? 1.2 : 1) : e.hit>.11 && e.kind!==3 ? .52 : 1);
        if (e.siege && !e.trail || e.target) {
            e.x+=Math.max(-.07,Math.min(.07,e.px));
            e.z+=Math.max(-.07,Math.min(.07,e.pz));
        }
        if (e.trail) {chase(e,dt,pace); return;}
        if (e.siege) {besiege(e,dt,pace); return;}
        const lane=e.lane, before=e.d;
        const seg=lane.parts[e.i];
        const push=e.px*seg.dx+e.pz*seg.dz;
        const slide=(e.home-e.side)*.035+e.px*seg.dz-e.pz*seg.dx;
        e.side=Math.max(-.2,Math.min(.2,e.side+Math.max(-.06,Math.min(.06,slide))));
        const flow=hallPressure ? 1-hallPressure*Math.min(1,Math.max(0,(96-lane.length+e.d)/32)) : 1;
        e.d+=flow*(dt*pace+Math.max(-dt*pace*.82,Math.min(.06,push)));
        if (e.d>lane.parts[e.i].end) {
            const seg=lane.parts[e.i+1];
            if (seg?.links) branch(e,seg);
        }
        place(e);
        if (v.guard>0 && !boss && e.d>=e.lane.length-6) {
            v.guard--;
            damage(e,e.hp,null);
            if (!(v.guard%6)) s.emit({type:'pulse',pid:-1,x:CORE.x,y:1,z:CORE.z,
                hits:[Math.round(e.x*10),Math.round((e.y+1)*10),Math.round(e.z*10)]});
            if (!v.guard) s.emit({type:'note',text:'核心应急拦截已耗尽'});
        } else if (e.d>=e.lane.length-1.6-e.id%5*.31) {
            e.siege=true;
            e.wing=e.id%5<2 ? (e.x<CORE.x ? -1 : 1) : 0;
        } else if (before<lane.climb && e.d>=lane.climb && lane.land>lane.climb) {
            joinPile(e);
        } else if (e.vault>0) {
            e.vault=Math.max(0,e.vault-dt);
            e.action=2+.999*(1-e.vault/.55);
            e.y+=1.55*Math.sin(e.vault*Math.PI/.55);
        } else if ((frame+e.id)%12===0 && e.tries<2 && Math.abs(e.lane.parts[e.i].dy)<.05) {
            acquire(e);
            if (e.target) e.tries++;
        }
    }

    function begin() {
        v.boss=null;
        retain(()=>true);
        index();
        for (const group of routes) for (const lane of group) {
            lane.count=0; lane.last=-1; lane.density.fill(0);
        }
        for (const p of piles) Object.assign(p,{epoch:0,slots:0,losses:0,closed:0,until:0,cause:null,column:0,release:0});
        time=next=frenzy=v.sent=0;
        flank=-1;
    }

    function tick(dt) {
        if (v.phase!=='wave') return;
        frame++; time+=dt; frenzy-=dt;
        for (const p of piles) if (p.slots && time>p.until) topple(p);
        if (v.sent<v.quota && time>=next) send();
        for (const group of routes) for (const lane of group) lane.density.fill(0);
        for (const e of actors) if (e.hp>0 && e.lane && !e.trail && !e.climbing) e.lane.density[e.d*2|0]++;
        stepActors(dt);
    }

    function tickRoam(dt) {
        if (v.phase!=='prep' || (!actors.length && !v.acid.length)) return;
        frame++;
        stepActors(dt);
    }

    function stepActors(dt) {
        grid.tick();
        pools();
        separate();
        for (const e of actors) if (e.hp>0) {
            advance(e,dt);
            if (v.players.length && !e.mantle && !e.exit && !e.dropping && e.hp>0) avoidPlayers(e,dt);
        }
        let count=0;
        for (const e of actors) {
            if (e.hp>0) actors[count++]=e;
            else {
                if (e.target && e.lane) active[e.target.id]--;
                if (e.lane) e.lane.count--;
            }
        }
        actors.length=count;
        index();
    }

    // Test harness only. No client command maps to this method.
    function burst(n) {
        actors.length=0;
        begin();
        v.quota=n;
        const all=routes.flat();
        for (let i=0; i<n; i++) {
            const lane=all[i%all.length];
            const type=i%59===58 ? ELITES[Math.floor(i/59)%ELITES.length] : RUNNERS[i%RUNNERS.length];
            const e=spawn(lane,(lane.length-30)*s.rand(),type.kind);
            e.yaw=lane.parts[e.i].yaw;
        }
        index();
    }
    return {begin,tick,burst,near,damage,repopulate,tickRoam,pursue,climbBase:grid.climbBase};
}
