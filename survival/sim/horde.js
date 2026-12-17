// The authoritative simulation owns position, damage, and promotion into a chase.
// No camera or draw distance participates in wave completion.
function createHorde(s) {
    const v = s.v, actors = s.enemies;
    const size = [1, 1.07, .92, 1.34, 1.12, 1.04];
    const health = [50, 100, 90, 240, 130, 95];
    const speed = [5.15, 4.6, 6.6, 5, 4.8, 6.3];
    // One 128 KiB table of linked-list heads, reused each simulation tick.
    // The 4 m cells wrap every 1024 m; queries check exact world coordinates.
    // Zero ends a chain. The wire protocol caps a snapshot at 20,000 actors.
    const active = new Uint16Array(4), cells = new Uint16Array(256*256);
    const cell = a => Math.floor(a / 4);
    const bucket = (x,z) => ((x & 255)<<8) | (z & 255);
    let serial = 0, frame = 0, time = 0, next = 0, frenzy = 0, flank = -1;
    v.roaming = v.roamKills = 0;

    function index() {
        cells.fill(0);
        let roaming=0;
        for (let i = 0; i < actors.length; i++) {
            const e = actors[i], k = bucket(cell(e.x),cell(e.z));
            if (e.roamer) roaming++;
            e.next = cells[k] - 1;
            cells[k] = i + 1;
        }
        v.roaming=roaming;
        v.alive=actors.length-roaming;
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
    function choose(front) {
        let best = Infinity, result;
        for (const lane of routes[front]) {
            let cost = lane.count/lane.length * 5 + s.rand()*.45;
            if (lane.last >= 0) cost += Math.max(0, 1-(time-lane.last)*4);
            if (cost < best) {best = cost; result = lane;}
        }
        return result;
    }

    function spawn(lane, distance, kind, roamer=null) {
        const hp = health[kind];
        const e = {id:++serial, x:0,y:0,z:0,yaw:0, vx:0,vy:0,vz:0, grounded:true,
            hp, maxHp:hp, kind, scale:size[kind]*(.94 + .12*s.rand()),
            hit:0, attack:0, head:false, stun:0, repel:0, vault:0, next:-1,
            lane, roamer, d:distance, i:0, side:(s.rand()-.5)*.4, target:null, trail:null,
            pace:speed[kind]*(.9 + .19*s.rand())*(1 + Math.min(.2,(v.wave-1)*.009)),
            delay:.45, wind:0, chase:0, jump:0, charge:0, gate:0, scream:kind===1 ? 3 : 0,
            climbing:null, tries:0, shiftX:0, shiftZ:0, home:0, px:0,pz:0, link:0,
            avoidX:0,avoidZ:0, gateX:0};
        actors.push(e);
        if (roamer) return e;
        e.home=e.side;
        place(e);
        lane.count++;
        lane.last = time;
        v.sent++;
        return e;
    }

    // Guard what a player could be watching out to the crowd draw distance.
    // A car hood can hide the chest ray without hiding the head.
    function watched(p,e) {
        const dx=e.x-p.x,dz=e.z-p.z,d2=dx*dx+dz*dz;
        if (d2>320**2 || dx*Math.sin(p.yaw)+dz*Math.cos(p.yaw)>0) return false;
        const dy=e.y+1.55-(p.y+1.66),d=Math.sqrt(d2+dy*dy);
        return d<.1 || s.trace.shot(p.x,p.y+1.66,p.z,dx/d,dy/d,dz/d,d)>=d-.06 || s.clear(p,e);
    }
    // Current targets still count against the per-player chase budget.
    function retain(keep) {
        active.fill(0);
        let n=0;
        for (const e of actors) {
            if (!e.roamer || e.hp<=0 || !keep(e)) {
                e.hp=0;
                continue;
            }
            if (e.target) active[e.target.id]++;
            actors[n++]=e;
        }
        actors.length=n;
    }
    function repopulate(groups) {
        const budget=groups.reduce((n,g)=>n+g.count,0);
        retain(e=>budget && (e.target || v.players.some(p=>
            (Math.abs(p.y-e.y)<2 && (p.x-e.x)**2+(p.z-e.z)**2<38**2) || watched(p,e))));
        // Retained actors count against the new population budget.
        for (const group of groups) {
            const {x,y=0,z}=group, count=Math.min(group.count,budget-actors.length);
            if (count<2) break;
            if (actors.some(e=>(e.x-x)**2+(e.z-z)**2<12**2)) continue;
            const pack={x,y,z,alert:0};
            if (v.wave>1 && v.players.some(p=>watched(p,pack))) continue;
            const spots=[], radius=Math.min(3.8,1+.39*count);
            // The site is a neighbourhood, not a formation. Reject overlap,
            // hidden rooms across a wall, ledges and occupied pickup space.
            for (let i=0;i<count*10 && spots.length<count;i++) {
                const a=2*Math.PI*s.rand(),r=radius*Math.sqrt(s.rand());
                const sx=x+Math.sin(a)*r,sz=z+Math.cos(a)*r;
                const spot={x:sx,y:y+.03,z:sz,yaw:0,grounded:true};
                if (spots.some(q=>(sx-q.x)**2+(sz-q.z)**2<1.1**2) ||
                    v.players.some(p=>(sx-p.x)**2+(sz-p.z)**2<20**2) ||
                    v.items.some(q=>(sx-q.x)**2+(sz-q.z)**2<1.5**2)) continue;
                s.motion.step(spot,1/60,0,0,false,false);
                if (!spot.grounded || Math.abs(spot.y-y)>.15 || Math.hypot(spot.x-sx,spot.z-sz)>.01 ||
                    !s.clear(pack,spot) || s.trace(sx,spot.y+.05,sz,0,1,0,1.8)<1.8) continue;
                if (v.wave>1 && v.players.some(p=>watched(p,spot))) continue;
                spots.push(spot);
            }
            if (spots.length<2) continue;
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

    function send() {
        const quota = v.quota, wave = v.wave;
        const interval = Math.max(17, 41 - wave*2 - v.difficulty*3);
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
            const lane = choose(diverted ? flank : v.front);
            const kind = (n+1)%interval === 0 ? 1 + Math.floor(s.rand()*5) : 0;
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
            if (n < 13) continue;
            const strain = wounded > v.players.length/2 ? 1.35 : 1;
            next += gap * strain * (frenzy > 0 ? .58 : 1) * (.8 + s.rand()*.4);
            if (Math.floor(groups*v.sent/quota) !== group) next += v.xl ? 1.6 : 3.6;
        }
    }

    function damage(e, amount, p, head=false) {
        if (e.hp <= 0 || amount <= 0) return false;
        e.hp = Math.max(0, e.hp-amount);
        e.hit = .18;
        if (e.roamer) e.roamer.alert=frame+240;
        if (e.hp > 0) return false;
        if (e.roamer) v.roamKills++;
        e.head = head;
        if (e.climbing && e.climbing.slot >= 0) {
            const pile = e.climbing.pile;
            if (pile.epoch === e.climbing.epoch) {
                pile.slots &= ~(1<<e.climbing.slot);
                if (++pile.losses >= 2) topple(pile,p);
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
    function topple(pile,player) {
        pile.epoch++;
        pile.cause=player;
        pile.slots = pile.losses = 0;
        pile.closed = time + 2.5;
    }
    function joinPile(e) {
        const pile = piles[e.x < 0 ? 0 : 1];
        if (time < pile.closed || (e.kind !== 5 && s.rand() > .56)) return;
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
                if (p.cause && e.y>1 && damage(e,24*e.y,p.cause)) return;
            }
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
            go(e,c.x,layer?1.23:0,layer?-91.48:-92.1,step*.85);
        } else if (c.stage===1) {
            if (go(e,c.x,3.05,-91.24,step)) c.stage=2;
        } else if (c.stage===2) {
            if (go(e,c.x,3.05,-90.39,step)) c.stage=3;
        } else if (c.stage===3) {
            if (go(e,c.x,0,-88.45,step*1.36)) {
                c.stage=4;
                const x=e.x,z=e.z;
                e.d = e.lane.land; place(e);
                c.tx=e.x; c.tz=e.z; e.x=x; e.z=z;
            }
        } else if (go(e,c.tx,0,c.tz,step)) e.climbing=null;
    }

    function acquire(e) {
        let range2 = (e.roamer ? 24 : e.kind ? 16 : 10)**2, found;
        for (const p of v.players) {
            if (p.hp <= 0 || active[p.id] >= (e.kind ? 8 : 5) || Math.abs(p.y-e.y) > 1.6) continue;
            const d = (p.x-e.x)**2 + (p.z-e.z)**2;
            if (d>=range2) continue;
            if (e.roamer && frame>=e.roamer.alert) {
                const ahead=(e.x-p.x)*Math.sin(e.yaw)+(e.z-p.z)*Math.cos(e.yaw);
                // The host retains events for .32 s, longer than a scan cycle.
                // Only an actual discharge carries past ordinary sight range.
                if (d>(p.run ? 16 : ahead>0 ? 12 : 7)**2 &&
                    !v.events.some(a=>a.type==='shot' && a.pid===p.id && !a.drone)) continue;
            }
            if (s.clear(e,p)) {range2=d; found=p;}
        }
        if (!found) return;
        if (e.roamer) e.roamer.alert=Math.max(e.roamer.alert,frame+120);
        active[found.id]++;
        e.target = found;
        e.chase = 6 + s.rand()*3;
        e.trail = [e.x,e.y,e.z];
        if (e.kind===2 || e.kind===3) {e.charge=1.35; e.stun=.35;}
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

    // A chase takes the same solid-world path as the FPS capsule. Retrace
    // breadcrumbs if the target flees or breaks sight, then rejoin the stream.
    function chase(e,dt,pace) {
        const p=e.target, trail=e.trail, j=trail.length-3;
        e.chase -= dt;
        if (p && (p.hp <= 0 || e.chase<=0 ||
            ((frame+e.id)%12===0 && (Math.abs(p.y-e.y)>2 || !s.clear(e,p))))) {
            active[p.id]--; e.target=null; e.wind=0;
            e.attack=0; e.charge=0; e.vy=0;
        }
        if (!e.target) {
            if (go(e,trail[j],trail[j+1],trail[j+2],pace*dt)) {
                trail.length=j;
                if (!j) {e.trail=null; e.jump=0; if (e.roamer) e.grounded=true;}
            }
            return;
        }
        const dx=p.x-e.x, dz=p.z-e.z, d=Math.sqrt(dx*dx+dz*dz);
        e.yaw = Math.atan2(-dx,-dz);
        const toxic=e.kind===4;
        const reach = toxic ? 4.8 : e.kind===3 ? 2.1 : 1.1 + (e.id%7)*.09;
        let speed=0;
        if (e.wind>0) {
            e.wind -= dt;
            if (e.wind<=0 && d<reach+.42 && Math.abs(p.y-e.y)<1.75 && s.clear(e,p)) {
                // A street pack has no gate to rush. Stay in contact while
                // landing blows, still breaking off when sight is lost.
                if (e.roamer) e.chase=Math.max(e.chase,3);
                const strength = [.75,1,1.23][v.difficulty];
                if (toxic) {
                    s.emit({type:'blast',pid:-1,x:e.x,y:e.y+1,z:e.z});
                    for (const q of v.players)
                        if (q.hp>0 && Math.abs(q.y-e.y)<1.8 && (q.x-e.x)**2+(q.z-e.z)**2<27 && s.clear(e,q))
                            s.hurt(q,Math.round(8*strength),e);
                } else s.hurt(p,Math.round([8,7,11,20,0,10][e.kind]*strength),e);
            }
        } else if (d < reach) {
            if (e.delay<=0) {
                e.attack=.5; e.wind=.25; e.delay=toxic ? 2.85 : 1.62 + s.rand()*.55;
            }
        } else if (e.attack<=0) speed = Math.min(9.6,pace * (e.charge>0 ? 1.75 : 1));
        if (speed || !e.grounded) {
            const sweep = speed && d<4 && e.charge<=0 ? e.side * 2 : 0;
            const cos=Math.cos(e.yaw+sweep),sin=Math.sin(e.yaw+sweep);
            e.vx=-sin*speed; e.vz=-cos*speed;
            const jump = e.kind===2 && e.charge>0 && d<6 && !e.jump;
            if (jump) e.jump=1;
            s.motion.step(e,dt,Math.cos(sweep)*speed/9.75,-Math.sin(sweep)*speed/9.75,true,jump);
            if (e.roamer && (!e.grounded || (e.x-e.roamer.x)**2+(e.z-e.roamer.z)**2>28**2)) {
                e.chase=0;
                return;
            }
            if ((e.x-trail[j])**2+(e.y-trail[j+1])**2+(e.z-trail[j+2])**2>(e.roamer ? .04 : .36))
                trail.push(e.x,e.y,e.z);
            if (e.charge>0) e.charge-=dt;
        }
    }

    // One metre buckets centred on integer coordinates. Only four buckets
    // can intersect a disc of radius 0.5. Accumulate each pair once, before
    // moving anyone, so a trailing runner can ease off and its leader can
    // gain ground. No sorting or per-body arrays.
    const heads=new Uint16Array(256*256);
    function separate() {
        heads.fill(0);
        for (let i=0;i<actors.length;i++) {
            const e=actors[i];
            e.px=e.pz=0;
            if (e.hp<=0 || e.climbing && e.climbing.stage!==0 && e.climbing.stage!==4) continue;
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
    }

    // Only bodies displaced by contact need another capsule test. Keep it
    // separate so a pounce or vault retains its current vertical velocity.
    const probe={x:0,y:0,z:0,vx:0,vy:0,vz:0,yaw:0,grounded:false};
    function avoidPlayers(e,dt) {
        const x=e.x,z=e.z;
        const carry=!e.roamer && !e.target && !e.gate;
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
            if (r<.68) {
                e.x=p.x+(r ? ax*.68/r : .68);
                e.z=p.z+(r ? az*.68/r : 0);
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
            if (!e.trail && e.lane?.front && a>2.66 && a<6 && e.z<2.25 && e.lane.length-e.d<10) {
                const margin=Math.max(0,a-4.55)*.78;
                e.z=Math.max(-.45-margin,Math.min(.84+margin,e.z));
            }
            probe.x=e.x; probe.y=e.y; probe.z=e.z;
            probe.vx=probe.vy=probe.vz=0; probe.grounded=false;
            s.motion.step(probe,dt,0,0,false,false);
            if (following && probe.y>e.y+.06) {e.x=x;e.z=z;}
            else {e.x=probe.x; e.z=probe.z;}
        }
        e.avoidX=carry && Math.abs(e.x-x)>.001 ? e.x-x : 0;
        e.avoidZ=carry && Math.abs(e.z-z)>.001 ? e.z-z : 0;
    }

    function advance(e,dt) {
        e.hit=Math.max(0,e.hit-dt);
        e.attack=Math.max(0,e.attack-dt);
        e.delay-=dt;
        const factor=s.economy.block(e,dt);
        if (e.hp<=0) return;
        if (e.trail || e.climbing || e.stun>0) {
            e.x-=e.avoidX; e.z-=e.avoidZ;
        }
        if (e.repel>0) {
            e.repel -= dt;
            if (e.trail) {e.chase=0; chase(e,dt,9);}
            else if (e.gate>0) {
                e.gate=1.6;
                e.z=Math.max(Math.abs(e.x)>1.96 ? -.45 : -2.93,e.z-8*dt);
            }
            else if (e.lane && !e.climbing) {e.d=Math.max(0,e.d-8*dt); e.gate=0; e.shiftX=e.shiftZ=0; place(e);}
        }
        if (e.stun>0) {e.stun-=dt; e.wind=0; return;}
        if (e.repel>0) return;
        if (e.roamer && !e.trail) {stroll(e,dt,factor); return;}
        if (e.scream>0) {
            if (e.scream===3 && e.d < e.lane.length*.8) {
                if ((frame+e.id)%12===0 && v.players.some(p => p.hp>0 && (p.x-e.x)**2+(p.z-e.z)**2<38**2 && s.clear(e,p)))
                    e.scream-=dt;
            } else if ((e.scream-=dt)<=0) {
                if (frenzy<=0) s.emit({type:'note',text:'呼号者惊动了尸群'});
                frenzy=4;
                e.attack=.5;
            }
        }
        if (e.climbing) {climb(e,dt); return;}
        const pace=e.pace*factor*(frenzy>0 && !e.roamer ? 1.22 : 1)*(e.hit>.11 && e.kind!==3 ? .52 : 1);
        if (e.gate>0 || e.target) {
            e.x+=Math.max(-.07,Math.min(.07,e.px));
            e.z+=Math.max(-.07,Math.min(.07,e.pz));
        }
        if (e.trail) {chase(e,dt,pace); return;}
        if (e.gate>0) {
            // Keep advancing through the opening during the interception window.
            const f=dt/Math.max(.45,e.gate);
            turn(e,Math.atan2(e.x-e.gateX,Math.min(-.8,e.z-6.2)));
            e.x+=(e.gateX-e.x)*f;
            e.z+=(6.2-e.z)*f;
            if (e.z>-.56 && Math.abs(e.x)>2) e.z=Math.max(-.45,e.z);
            const width=e.z<-.45 ? 1.96 : 2.65+Math.max(0,.89-e.z)*.86;
            e.x=Math.max(-width,Math.min(width,e.x));
            e.z=Math.min(6.45,Math.max(-2.93,e.z));
            e.gate-=dt;
            if (e.gate<=.48) e.attack=e.gate;
            if (e.gate<=0) {
                const loss=[.9,1.1,1.4][v.difficulty]*(e.kind===3 ? 3 : e.kind ? 1.5 : 1);
                v.gate=Math.max(0,v.gate-loss);
                e.hp=0;
            }
            return;
        }
        const lane=e.lane, before=e.d;
        const seg=lane.parts[e.i];
        const push=e.px*seg.dx+e.pz*seg.dz;
        const slide=(e.home-e.side)*.035+e.px*seg.dz-e.pz*seg.dx;
        e.side=Math.max(-.2,Math.min(.2,e.side+Math.max(-.06,Math.min(.06,slide))));
        e.d+=dt*pace+Math.max(-dt*pace*.82,Math.min(.06,push));
        if (e.d>lane.parts[e.i].end) {
            const seg=lane.parts[e.i+1];
            if (seg?.links) branch(e,seg);
        }
        place(e);
        if (v.guard>0 && e.d>=e.lane.length-6) {
            v.guard--;
            damage(e,e.hp,null);
            if (!(v.guard%6)) s.emit({type:'pulse',pid:-1,x:0,y:1,z:1,
                hits:[Math.round(e.x*10),Math.round((e.y+1)*10),Math.round(e.z*10)]});
            if (!v.guard) s.emit({type:'note',text:'闸门应急拦截已耗尽'});
        } else if (e.d>=e.lane.length-1.6-e.id%5*.31) {
            e.gate=1.45+s.rand()*.5; e.attack=.5;
            e.gateX=!e.lane.front ? e.lane.offset*2.55 : Math.sign(e.x)*(.25+e.id%6*.45);
        } else if (before<lane.climb && e.d>=lane.climb && lane.land>lane.climb) {
            joinPile(e);
        } else if (e.vault>0) {
            e.vault=Math.max(0,e.vault-dt);
            e.y+=1.55*Math.sin(e.vault*Math.PI/.55);
        } else if ((frame+e.id)%12===0 && e.tries<2 && Math.abs(e.lane.parts[e.i].dy)<.05) {
            acquire(e);
            if (e.target) e.tries++;
        }
    }

    function begin() {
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
        if (v.phase!=='prep' || !actors.length) return;
        frame++;
        stepActors(dt);
    }

    function stepActors(dt) {
        separate();
        for (const e of actors) if (e.hp>0) {
            advance(e,dt);
            if (v.players.length) avoidPlayers(e,dt);
        }
        let count=0;
        for (const e of actors) {
            if (e.hp>0) actors[count++]=e;
            else {
                if (e.target) active[e.target.id]--;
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
            const e=spawn(lane,(lane.length-30)*s.rand(),i%59===58 ? 1+i%5 : 0);
            e.yaw=lane.parts[e.i].yaw;
        }
        index();
    }
    return {begin,tick,burst,near,damage,repopulate,tickRoam};
}
