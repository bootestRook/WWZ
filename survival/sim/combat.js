const SIDEARM = 5;
function initTrigger(p) {
    const other = GUNS[p.gun === SIDEARM ? p.primary : SIDEARM];
    p.otherAmmo = other.mag;
    p.otherStock = other.stock;
    p.fireDelay = p.fireQueue = p.swing = p.bloom = 0;
    p.fireHeld = p.drawing = false;
}
function startDraw(p) {
    p.reload = p.bloom = p.fireQueue = 0;
    p.fireDelay = Math.max(p.fireDelay,.21);
    p.drawing = true;
}
function settledBloom(p,dt) {
    return Math.max(0,p.bloom-dt*(p.aim ? 2.4 : 1.55));
}

// Single player, host and LAN replay all use the same 60 Hz trigger state.
// Only the host passes an effect handler. Damage and RNG never run in replay.
function predictTrigger(p,input,dt,effect) {
    if (p.hp <= 0) return false;
    const actions = input.actions || [];
    const delay = p.fireDelay > 0 ? p.fireDelay-dt : 0;
    p.fireDelay = delay > 1e-7 ? delay : 0;
    if (!p.fireDelay) p.drawing = false;
    p.swing = Math.max(0,p.swing-dt);
    p.fireQueue = Math.max(0,p.fireQueue-dt);
    p.bloom = settledBloom(p,dt);
    p.skill = Math.max(0,p.skill-dt);
    p.buff = Math.max(0,p.buff-dt);
    const reloadRate = p.role === 0 && p.buff ? 1.7 : 1;
    if (p.reload > 0) {
        p.reload -= dt*reloadRate;
        if (p.reload <= 1e-7) {
            p.reload = 0;
            const moved = Math.min(GUNS[p.gun].mag-p.ammo,p.stock);
            p.ammo += moved;
            p.stock -= moved;
        }
    }
    const tapped = (input.fire && !p.fireHeld) || actions.includes('fire');
    p.fireHeld = !!input.fire;
    if (!p.skill && actions.includes('skill')) {
        // Only this role changes timing on the prediction client.
        if (p.role === 0) p.buff = 10;
        if (effect?.(p,'skill') || p.role === 0) p.skill = ROLES[p.role].cool;
    }
    if (actions.includes('swap') || actions.includes(p.gun === SIDEARM ? 'primary' : 'secondary')) {
        [p.otherAmmo,p.ammo] = [p.ammo,p.otherAmmo];
        [p.otherStock,p.stock] = [p.stock,p.otherStock];
        p.gun = p.gun === SIDEARM ? p.primary : SIDEARM;
        startDraw(p);
        effect?.(p,'swap');
    }
    if (!p.swing && actions.includes('melee')) {
        p.swing = p.role === 6 ? .42 : .62;
        p.fireDelay = Math.max(p.fireDelay,.29,p.swing-.27);
        p.reload = p.fireQueue = 0;
        effect?.(p,'melee');
    }
    const busy = p.swing > .27 || (input.use && p.progress > 0);
    // A draw or deliberate reload cancel commits one press through the
    // previous shot's cooldown. Ordinary early taps have a shorter lifetime.
    if (!busy && tapped) {
        const committed = p.drawing || p.reload > 0;
        // A local reload may finish a few ticks ahead of the authority.
        // In the final 150 ms, carry the press through completion instead
        // of cancelling a nearly complete reload back to the old magazine.
        if (p.reload>0 && p.reload<=.15*reloadRate) {
            p.fireQueue = Math.max(p.fireDelay,p.reload)+dt;
        } else {
            p.fireQueue = !p.ammo ? .12 : committed ? p.fireDelay+dt : .25;
            if (p.ammo) p.reload = 0;
        }
    }
    p.aim = !!input.aim && !busy && !p.reload;
    if (busy) { p.fireQueue = 0; return false; }
    if (p.reload) return false;
    const g = GUNS[p.gun];
    const manual = !tapped && actions.includes('reload') && p.ammo < g.mag && p.stock;
    if (!manual && !p.fireDelay && p.ammo && (p.fireQueue > 1e-7 || (input.fire && (g.auto || p.bot)))) {
        p.ammo--;
        p.fireQueue = 0;
        const rapid = p.role === 0 && p.buff > 0;
        p.bloom = Math.min(1,p.bloom+(rapid ? .14 : .31));
        // Carry sub-frame remainder across shots, never across idle time.
        p.fireDelay = delay + g.interval*(rapid ? .62 : 1);
        return true;
    }
    if (manual || (!p.ammo && !p.fireDelay && p.stock)) {
        p.fireQueue = 0;
        p.reload = g.reload;
        p.aim = false;
        effect?.(p,'reload');
    } else if (tapped && !p.ammo && !p.stock) effect?.(p,'empty');
    return false;
}

function createCombat(s) {
    const v = s.v, eye = 1.66;
    const timers = new WeakMap();
    for (const p of v.players) initTrigger(p);
    function state(p) {
        if (!timers.has(p)) timers.set(p, {drone:0, notice:0});
        return timers.get(p);
    }
    function note(p,text) {
        const t = state(p);
        if (p.bot || t.notice > 0) return;
        t.notice = 1;
        s.emit({type:'note',text,pid:p.id});
    }
    function effect(p,type) {
        if (type === 'skill') return skill(p,state(p));
        if (type === 'melee') return melee(p);
        if (type === 'empty') return note(p,'弹药耗尽，切换武器或寻找补给');
        s.emit({type,pid:p.id,gun:p.gun,x:p.x,y:p.y,z:p.z});
    }
    function equip(p,gun) {
        if (p.gun === SIDEARM) {
            p.otherAmmo = p.ammo;
            p.otherStock = p.stock;
        }
        p.gun = p.primary = gun;
        p.ammo = GUNS[gun].mag;
        p.stock = GUNS[gun].stock;
        startDraw(p);
        effect(p,'swap');
    }
    function refill(p,stocksOnly=false) {
        const a = GUNS[p.gun], b = GUNS[p.gun === SIDEARM ? p.primary : SIDEARM];
        const needed = p.stock < a.stock || p.otherStock < b.stock ||
            (!stocksOnly && (p.ammo < a.mag || p.otherAmmo < b.mag));
        p.stock = a.stock;
        p.otherStock = b.stock;
        if (!stocksOnly) {
            p.ammo = a.mag;
            p.otherAmmo = b.mag;
            p.reload = 0;
        }
        return needed;
    }

    // Broad phase around a moving silhouette, then a separate forward-leaning
    // head and chest. Keep only the closest N contacts, even in a deep crowd.
    const contacts = [], cone = [], rays = [];
    function candidates(p,dx,dy,dz,limit,spread=0) {
        const indexed = s.enemies.length > 512;
        if (!indexed && !spread) return s.enemies;
        const flat = Math.sqrt(dx*dx+dz*dz), span = indexed ? 16/flat : Infinity;
        const ox = p.x, oy = p.y+eye, oz = p.z;
        cone.length = 0;
        // Reuse the horde grid in 16 m slices. The 2 m margin covers the
        // largest body. Overlapping queries own disjoint projection ranges.
        for (let from=-1;from<limit+2;from+=span) {
            const to = Math.min(from+span,limit+2), mid = (to+from)*.5;
            const targets = indexed ?
                s.horde.near(ox+dx*mid,oz+dz*mid,(to-mid)*flat+2+to*spread) : s.enemies;
            for (const e of targets) {
                if (e.hp <= 0) continue;
                const x = e.x-ox, y = e.y+.94*e.scale-oy, z = e.z-oz;
                const along = x*dx+y*dy+z*dz;
                if (along < from || along >= to) continue;
                const radius = along*spread+1.2*e.scale;
                if (x*x+y*y+z*z-along*along <= radius*radius) cone.push(e);
            }
        }
        return cone;
    }
    function trace(p,dx,dy,dz,wall,n,targets) {
        const ox = p.x, oy = p.y + eye, oz = p.z;
        let stop = wall;
        const flat = dx*dx + dz*dz;
        contacts.length = 0;
        for (const e of targets) {
            if (e.hp <= 0) continue;
            const k = e.scale, x = e.x-ox, y = e.y-oy, z = e.z-oz;
            const middle = y+.94*k, along = x*dx + middle*dy + z*dz;
            if (along < 0 || along > stop+1.15*k) continue;
            if (x*x + middle*middle + z*z - along*along > 1.32*k*k) continue;
            const leanX = -Math.sin(e.yaw)*k, leanZ = -Math.cos(e.yaw)*k;
            // Mean head centre over the three run cycles. Match the upper-body
            // offset in render/crowd.js while the infected reels from a hit.
            const flinch = e.hit/.18, reach = .345-.176*flinch;
            const hx = x+reach*leanX+.043*flinch*leanZ, hy = y+(1.49-.046*flinch)*k;
            const hz = z+reach*leanZ-.043*flinch*leanX;
            const h = hx*dx+hy*dy+hz*dz;
            const margin = Math.min(.085,along*.001);
            const headRadius = .218*k+margin;
            const disc = headRadius*headRadius - (hx*hx+hy*hy+hz*hz-h*h);
            const ht = disc >= 0 && h >= 0 ? Math.max(0,h-Math.sqrt(disc)) : Infinity;

            const cx = x+.09*leanX, cz = z+.09*leanZ, radius = .32*k+margin;
            const hor = cx*dx+cz*dz;
            const radial = cx*cx+cz*cz-radius*radius;
            const d = hor*hor-flat*radial;
            let bt = Infinity;
            if (flat > 1e-8 ? d >= 0 : radial <= 0) {
                const root = Math.sqrt(Math.max(0,d));
                const enter = flat > 1e-8 ? (hor-root)/flat : -Infinity;
                const leave = flat > 1e-8 ? (hor+root)/flat : Infinity;
                const feet = y+.045*k, upper = y+1.395*k;
                if (Math.abs(dy) < 1e-8) {
                    if (feet <= 0 && upper >= 0 && leave >= 0) bt = Math.max(0,enter);
                } else {
                    const top = upper/dy, bottom = feet/dy;
                    const first = Math.max(0,enter,Math.min(top,bottom));
                    if (first <= Math.min(leave,Math.max(top,bottom))) bt = first;
                }
            }
            const distance = Math.min(ht,bt);
            if (distance >= wall || distance > stop) continue;
            let i = contacts.length;
            // Cell lists and the full array visit overlapping bodies in
            // different orders. Resolve exact ties in stable spawn order.
            while (i && (contacts[i-1].distance > distance ||
                (contacts[i-1].distance === distance && contacts[i-1].e.id > e.id))) i--;
            if (i === n) continue;
            contacts.splice(i,0,{e,distance,head:ht < wall && ht <= bt+.4*k});
            if (contacts.length >= n) {
                contacts.length = n;
                stop = contacts[n-1].distance;
            }
        }
        return contacts.length ? contacts[0].distance : wall;
    }
    // The optional mass-wave rule couples a direct hit to nearby targets.
    // One discharge per cooldown, including multi-contact and scatter shots.
    function pulse(p,t,origin) {
        const hits=[];
        for (const e of s.horde.near(origin.x,origin.z,6)) {
            if (Math.abs(e.y-origin.y)>2.5 || !s.clear(origin,e)) continue;
            s.horde.damage(e,65,p);
            hits.push(Math.round(e.x*10),Math.round((e.y+1)*10),Math.round(e.z*10));
            if (hits.length===(p.bot ? 24 : 36)) break;
        }
        if (!hits.length) return;
        const humans=v.players.filter(q=>!q.bot).length;
        t.pulse=v.time+(p.bot ? 1.5 : .38+.12*(humans-1));
        s.emit({type:'pulse',pid:p.id,x:origin.x,y:origin.y,z:origin.z,hits});
    }
    // Each directly struck actor gets one mark: ID, contact XYZ in cm,
    // then (contact count << 2) | lethal << 1 | head. Keep an actual entry
    // point: the closest head contact wins, then the closest body contact.
    const depths = [];
    function impact(points,p,c,dx,dy,dz,killed) {
        let i = 0;
        while (i < points.length && points[i] !== c.e.id) i += 5;
        const head = Number(c.head), prior = points[i+4] || 0;
        points[i+4] = (prior+4) | (killed ? 2 : 0) | head;
        if (prior && ((prior&1) > head || ((prior&1) === head && depths[i/5] <= c.distance))) return;
        depths[i/5] = c.distance;
        points[i] = c.e.id;
        points[i+1] = Math.round((p.x+dx*c.distance)*100);
        points[i+2] = Math.round((p.y+eye+dy*c.distance)*100);
        points[i+3] = Math.round((p.z+dz*c.distance)*100);
    }
    function shoot(p,t,g,seq,bloom) {
        const moving = Math.min(1,Math.hypot(p.vx,p.vz)/6);
        const scatter = g.pellets > 1;
        const spread = g.spread*(scatter ? (p.aim ? .7 : 1) :
            (p.aim ? .3 : 1)*(.42 + 1.35*bloom + .48*moving + (p.grounded ? 0 : .75)));
        let impacts, head = false, tx,ty,tz,origin;
        let range = 0;
        const rot = s.rand()*Math.PI*2;
        for (let i=0;i<g.pellets;i++) {
            // A rotating disk pattern keeps scatter consistent from frame to frame.
            const offset = rot+i*2.39996;
            const radius = spread*Math.sqrt(scatter ? i/g.pellets : s.rand());
            const yaw = p.yaw+Math.cos(offset)*radius;
            const pitch = p.pitch+Math.sin(offset)*radius;
            const dx = -Math.sin(yaw)*Math.cos(pitch), dy = Math.sin(pitch);
            const dz = -Math.cos(yaw)*Math.cos(pitch);
            const wall = s.trace.shot(p.x,p.y+eye,p.z,dx,dy,dz,180);
            range = Math.max(range,wall);
            rays[4*i] = dx; rays[4*i+1] = dy; rays[4*i+2] = dz; rays[4*i+3] = wall;
        }
        // The central ray defines the cone. Use the farthest unobstructed
        // distance so a nearby corner never hides a valid outer pellet.
        const targets = candidates(p,rays[0],rays[1],rays[2],range,scatter ? spread : 0);
        for (let i=0;i<4*g.pellets;i+=4) {
            const dx = rays[i], dy = rays[i+1], dz = rays[i+2];
            const dist = trace(p,dx,dy,dz,rays[i+3],1+g.pierce,targets);
            if (!i || (!impacts && contacts.length)) {
                tx = p.x+dx*dist;
                ty = p.y+eye+dy*dist;
                tz = p.z+dz*dist;
            }
            for (const c of contacts) {
                origin ??= c.e;
                head ||= c.head;
                const damage = g.damage*(c.head ? 2.6 : 1);
                const killed = s.horde.damage(c.e,damage,p,c.head);
                impact(impacts ??= [],p,c,dx,dy,dz,killed);
            }
        }
        if(v.surge && (!p.bot || v.flank) && origin && v.time>=(t.pulse||0)) pulse(p,t,origin);
        const shot = {type:'shot',pid:p.id,seq,gun:p.gun,x:p.x,y:p.y+eye,z:p.z,tx,ty,tz,hit:!!impacts,head};
        if (impacts) shot.impacts = impacts;
        s.emit(shot);
    }

    function melee(p) {
        const fx = -Math.sin(p.yaw), fz = -Math.cos(p.yaw);
        let count = 0;
        for (const e of s.horde.near(p.x,p.z,2.7)) {
            const x = e.x-p.x, z = e.z-p.z;
            if (Math.abs(e.y-p.y) > 1.6 || x*fx+z*fz < .28*Math.hypot(x,z) || !s.clear(p,e)) continue;
            e.stun = Math.max(e.stun,.56);
            s.horde.damage(e,p.role === 6 ? 96 : 58,p);
            if (++count === (p.role === 6 ? 7 : 4)) break;
        }
        s.emit({type:'melee',pid:p.id,x:p.x,y:p.y,z:p.z,hit:count>0});
    }
    function shock(p) {
        const close = p.role === 6;
        let x=p.x, y=p.y+1, z=p.z;
        if (!close) {
            const dx = -Math.sin(p.yaw)*Math.cos(p.pitch), dy = Math.sin(p.pitch);
            const dz = -Math.cos(p.yaw)*Math.cos(p.pitch);
            const wall = s.trace.shot(p.x,p.y+eye,p.z,dx,dy,dz,105);
            const d = Math.max(0,trace(p,dx,dy,dz,wall,1,candidates(p,dx,dy,dz,wall))-.18);
            x += dx*d;
            y = p.y+eye+dy*d;
            z += dz*d;
        }
        const radius = close ? 6 : 8;
        const origin = {x,y:y-1,z};
        let hit = false;
        for (const e of s.horde.near(x,z,radius)) {
            const distance = Math.hypot(e.x-x,e.y+1-y,e.z-z);
            if (distance > radius || !s.clear(origin,e)) continue;
            if (close) {
                e.repel = .55;
                e.stun = 1.25;
            }
            s.horde.damage(e,close ? 68 : 235-15*distance,p);
            hit = true;
        }
        if (hit) s.emit({type:'blast',pid:p.id,x,y,z,radius});
        return hit;
    }
    function drone(p,t) {
        t.drone = .24;
        const source = {x:p.x,y:p.y+1.14,z:p.z};
        let best = Infinity, target;
        for (const e of s.horde.near(p.x,p.z,26)) {
            const distance = (e.x-p.x)**2+(e.y-source.y)**2+(e.z-p.z)**2;
            if (distance < best && s.clear(source,e)) {
                best = distance;
                target = e;
            }
        }
        if (!target) return;
        s.horde.damage(target,54,p);
        s.emit({type:'shot',pid:p.id,gun:1,drone:true,x:p.x,y:p.y+2.14,z:p.z,
            tx:target.x,ty:target.y+1,tz:target.z,hit:true,head:false});
    }
    function skill(p,t) {
        switch (p.role) {
            case 0: break;
            case 1: {
                let helped = false;
                for (const mate of v.players) {
                    if (mate.down > 0) {
                        s.revive(mate,45);
                        p.saves++;
                    } else if (mate.hp > 0 && mate.hp < 100) {
                        mate.hp = Math.min(100,mate.hp+55);
                        s.emit({type:'heal',pid:mate.id,x:mate.x,y:mate.y,z:mate.z});
                    } else continue;
                    helped = true;
                }
                if (!helped) return note(p,'队伍无人受伤');
                break;
            }
            case 2: {
                let helped = false;
                for (const mate of v.players) if ((mate.hp || mate.down) && refill(mate)) helped = true;
                if (!helped) return note(p,'全队弹药已满');
                break;
            }
            case 3: {
                let repaired = v.gate < 100;
                v.gate = Math.min(100,v.gate+20);
                for (const obj of v.items) {
                    if (obj.hp > 0 && obj.hp < obj.maxHp) {
                        obj.hp = Math.min(obj.maxHp,obj.hp+.5*obj.maxHp);
                        repaired = true;
                    }
                }
                if (!repaired) return note(p,'防线完好');
                break;
            }
            case 4:
            case 6:
                if (!shock(p)) return note(p,p.role === 4 ? '瞄准尸群或附近地面' : '周围没有感染者');
                break;
            case 5:
                if (p.shield >= 100) return note(p,'护盾已满');
                p.shield = 100;
                break;
            case 7:
                p.buff = 20;
                t.drone = 0;
                break;
        }
        s.emit({type:'skill',pid:p.id,role:p.role,x:p.x,y:p.y,z:p.z});
        return true;
    }

    function tick(p,input,dt) {
        const t = state(p), actions = input.actions || [];
        t.drone = Math.max(0,t.drone-dt);
        t.notice = Math.max(0,t.notice-dt);
        const bloom = settledBloom(p,dt);
        const fired = predictTrigger(p,input,dt,effect);
        if (p.role === 7 && p.buff && !t.drone) drone(p,t);
        if (actions.includes('med')) {
            if (!p.med) note(p,'没有医疗包');
            else if (p.hp >= 100) note(p,'生命值已满');
            else {
                p.med--;
                p.hp = Math.min(100,p.hp+75);
                s.emit({type:'heal',pid:p.id,x:p.x,y:p.y,z:p.z});
            }
        }
        if (fired) shoot(p,t,GUNS[p.gun],input.seq ?? p.seq,bloom);
    }
    return {tick,refill,equip};
}
