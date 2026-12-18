function baseReserves(p) {
    const counts = AMMO.map(()=>0);
    for (const gun of [p.primary,p.secondary]) {
        const g = GUNS[gun];
        if (g && !g.melee) counts[g.ammoType] += g.stock;
    }
    return counts;
}
function initTrigger(p) {
    p.ranks = initialRanks();
    p.skillTree = p.ultTree = 0;
    p.slot = p.level = p.otherLevel = 0;
    p.tree = p.otherTree = 0;
    p.secondary = SIDEARM;
    p.otherAmmo = GUNS[SIDEARM].mag;
    p.reserves = baseReserves(p);
    p.shotNumber = p.fireDelay = p.fireQueue = p.swing = p.bloom = 0;
    p.fireHeld = p.drawing = false;
}
function startDraw(p) {
    p.reload = p.bloom = p.fireQueue = p.swing = 0;
    p.fireDelay = Math.max(p.fireDelay,.21);
    p.drawing = p.gun>=0;
    p.aim = false;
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
    p.swing = p.swing > dt+1e-7 ? p.swing-dt : 0;
    p.fireQueue = Math.max(0,p.fireQueue-dt);
    p.bloom = settledBloom(p,dt);
    p.skill = Math.max(0,p.skill-dt);
    p.buff = Math.max(0,p.buff-dt);
    let reloadRate = 1+trainingValue(p,'reload')/100;
    if (p.role===0 && p.buff) reloadRate *= 1.7*(1+(abilityBonus(p,'skill').reload??0)/100);
    if (p.reload > 0) {
        p.reload -= dt*reloadRate;
        if (p.reload <= 1e-7) {
            p.reload = 0;
            const g = GUNS[p.gun];
            const moved = Math.min(g.mag-p.ammo,reserve(p));
            p.ammo += moved;
            p.reserves[g.ammoType] -= moved;
        }
    }
    const tapped = (input.fire && !p.fireHeld) || actions.includes('fire');
    p.fireHeld = !!input.fire;
    if (!p.skill && actions.includes('skill')) {
        // Only this role changes timing on the prediction client.
        if (p.role === 0) p.buff = skillPower(p);
        if (effect?.(p,'skill') || p.role === 0) p.skill = skillCooldown(p);
    }
    const other = p.slot ? p.primary : p.secondary;
    if (other>=0 && (actions.includes('swap') || actions.includes(p.slot ? 'primary' : 'secondary'))) {
        [p.otherAmmo,p.ammo] = [p.ammo,p.otherAmmo];
        [p.otherLevel,p.level] = [p.level,p.otherLevel];
        [p.otherTree,p.tree] = [p.tree,p.otherTree];
        p.slot = 1-p.slot;
        p.gun = other;
        startDraw(p);
        effect?.(p,'swap');
    }
    const g = weaponConfig(p);
    const using = input.use && p.progress > 0;
    const bash = actions.includes('melee');
    if (g?.melee) {
        p.aim = false;
        if (using) { p.fireQueue = 0; return false; }
        if (tapped || bash) p.fireQueue = p.drawing ? p.fireDelay+dt : .12;
        if (!p.fireDelay && (p.fireQueue > 1e-7 || (input.fire && (g.auto || p.bot)))) {
            p.fireQueue = 0;
            p.fireDelay = delay+g.interval;
            p.swing = g.interval;
            effect?.(p,'melee');
        }
        return false;
    }
    if (!p.swing && !p.drawing && !using && bash) {
        p.swing = p.role === 6 ? .42 : .62;
        p.fireDelay = Math.max(p.fireDelay,.29,p.swing-.27);
        p.reload = p.fireQueue = 0;
        effect?.(p,'melee');
    }
    if (!g) return false;
    const busy = p.swing > .27 || using;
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
    const stock = reserve(p);
    const manual = !tapped && actions.includes('reload') && p.ammo < g.mag && stock;
    if (!manual && !p.fireDelay && p.ammo && (p.fireQueue > 1e-7 || (input.fire && (g.auto || p.bot)))) {
        p.ammo--;
        p.shotNumber++;
        p.fireQueue = 0;
        const rapid = p.role === 0 && p.buff > 0;
        p.bloom = Math.min(1,p.bloom+(rapid ? .14 : .31));
        // A single-shot weapon cycles by loading its next round. A second
        // cooldown would double its cycle and prevent drawing the sidearm.
        if (g.mag===1) {
            if (stock) {
                p.reload = g.reload;
                effect?.(p,'reload');
            }
        } else {
            // Carry sub-frame remainder across shots, never across idle time.
            const rate = rapid ? .62/(1+(abilityBonus(p,'skill').rate??0)/100) : 1;
            p.fireDelay = delay + g.interval*rate;
        }
        return true;
    }
    if (manual || (!p.ammo && !p.fireDelay && stock)) {
        p.fireQueue = 0;
        p.reload = g.reload;
        p.aim = false;
        effect?.(p,'reload');
    } else if (tapped && !p.ammo && !stock) effect?.(p,'empty');
    return false;
}

function createCombat(s) {
    const v = s.v, eye = 1.66;
    const timers = new WeakMap();
    v.fields = [];
    for (const p of v.players) {
        p.charge = 0;
        initTrigger(p);
    }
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
    // The magazine, level and talents travel with the weapon. Reserves stay with the player.
    function equip(p,slot,weapon) {
        const other = weaponSlot(p,1-slot);
        const active = weapon ?? other;
        p[slot ? 'secondary' : 'primary'] = weapon?.gun ?? -1;
        p.slot = weapon ? slot : other.gun>=0 ? 1-slot : 0;
        p.gun = active.gun;
        p.ammo = active.ammo;
        p.level = active.level;
        p.tree = active.tree;
        p.otherAmmo = weapon ? other.ammo : 0;
        p.otherLevel = weapon ? other.level : 0;
        p.otherTree = weapon ? other.tree : 0;
        startDraw(p);
        effect(p,'swap');
    }
    function refill(p,percent=100) {
        let needed = false;
        for (const [type,base] of baseReserves(p).entries()) {
            const amount = Math.ceil(base*percent/100);
            if (p.reserves[type]>=amount) continue;
            p.reserves[type] = amount;
            needed = true;
        }
        const a = GUNS[p.gun], b = GUNS[p.slot ? p.primary : p.secondary];
        // Refills can supply shells but never chamber one, even while stowed.
        if (a?.mag>1 && p.ammo<a.mag) {
            p.ammo = a.mag;
            p.reload = 0;
            needed = true;
        }
        if (b?.mag>1 && p.otherAmmo<b.mag) {
            p.otherAmmo = b.mag;
            needed = true;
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
        // Include the full reach of a leaning boss at slice boundaries.
        const margin=v.boss ? 3 : 2;
        for (let from=-1;from<limit+margin;from+=span) {
            const to = Math.min(from+span,limit+margin), mid = (to+from)*.5;
            const targets = indexed ?
                s.horde.near(ox+dx*mid,oz+dz*mid,(to-mid)*flat+margin+to*spread) : s.enemies;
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
    // Pose landmarks in unscaled actor space: phase, head height, forward
    // reach, sole height. The host never loads the vertex animation atlas.
    const landmarks = [
        null,
        [[0,1.52,.21,.045]],
        [[0,1.52,.21,.045],[.45,1.46,.34,.08],[.88,1.15,.48,.045],[1,1.50,.25,.045]],
        [[0,1.50,.25,.045],[.30,1.27,.43,.045],[.65,1.55,-.13,.045]],
        [[0,1.50,.25,.045],[.28,1,.54,.045],[.44,1.20,.61,.17],[.74,1.20,.61,.17],[.90,1.15,.48,.045],[1,1.50,.25,.045]],
        [[0,1.50,.25,.045],[.20,1.20,.50,.045],[.25,1.37,.49,.045]],
        [[0,1.50,.25,.045],[.35,1.55,-.02,.045],[.90,1.30,.50,.045]],
        [[0,1.45,.03,.045],[1,1.50,.25,.045]],
        [[0,1.05,.54,.045]]
    ];
    // Clip 4 is a low crawl for street runners and a leap for ambushers.
    const crawl = [[0,.50,.72,.045],[.65,.50,.72,.045],[.74,.67,.696,.045],
        [.83,.865,.63,.045],[.91,1.154,.48,.045],[1,1.49,.345,.045]];
    const slam = [[0,1.50,.25,.045],[.30,1.305,.39,.045],[.65,1.55,-.13,.045],
        [.76,1.55,-.13,.045],[.9375,.785,.638,.045]];
    // Intersect a local, non-uniformly scaled sphere. Only bulky anatomy
    // adds a volume; expanding the whole cylinder also widens the ankles.
    function ellipsoid(x,y,z,dx,dy,dz,w,h,d) {
        x/=w; y/=h; z/=d;
        dx/=w; dy/=h; dz/=d;
        const a=dx*dx+dy*dy+dz*dz, b=x*dx+y*dy+z*dz;
        const disc=b*b-a*(x*x+y*y+z*z-1);
        if (disc<0) return Infinity;
        const r=Math.sqrt(disc);
        return b+r<0 ? Infinity : Math.max(0,(b-r)/a);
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
            const sin=Math.sin(e.yaw), cos=Math.cos(e.yaw);
            const leanX = -sin*k, leanZ = -cos*k;
            let height=1.49, reach=.345, sole=.045;
            const action=e.action|0, crawling=e.kind===0 && action===4;
            const smashing=action===3 && (e.kind===17 || e.kind===24);
            const keys=crawling ? crawl : smashing ? slam : landmarks[action];
            if (keys) {
                let phase=e.action-action;
                if (action===7) phase*=phase;
                let j=0;
                while (j+1<keys.length && keys[j+1][0]<=phase) j++;
                const a=keys[j], b=keys[j+1]||a;
                const u=a===b ? 0 : (phase-a[0])/(b[0]-a[0]);
                const t=u*u*(3-2*u);
                height=a[1]+t*(b[1]-a[1]);
                reach=a[2]+t*(b[2]-a[2]);
                sole=a[3]+t*(b[3]-a[3]);
            }
            const flinch = e.hit/.18, face = reach-.176*flinch;
            const side = .043*flinch-(action===5 ? .08 : 0);
            const hx = x+face*leanX+side*leanZ, hy = y+(height-.046*flinch)*k;
            const hz = z+face*leanZ-side*leanX;
            const h = hx*dx+hy*dy+hz*dz;
            const margin = Math.min(.085,along*.001);
            const headRadius = .218*k+margin;
            const disc = headRadius*headRadius - (hx*hx+hy*hy+hz*hz-h*h);
            const ht = disc >= 0 && h >= 0 ? Math.max(0,h-Math.sqrt(disc)) : Infinity;

            const torso=keys ? .36*reach : .09;
            const cx = x+torso*leanX, cz = z+torso*leanZ;
            const radius = (INFECTED[e.kind].skill===2 ? .285 : e.kind===5 ? .30 : .32)*k+margin;
            const hor = cx*dx+cz*dz;
            const radial = cx*cx+cz*cz-radius*radius;
            const d = hor*hor-flat*radial;
            let bt = Infinity;
            if (flat > 1e-8 ? d >= 0 : radial <= 0) {
                const root = Math.sqrt(Math.max(0,d));
                const enter = flat > 1e-8 ? (hor-root)/flat : -Infinity;
                const leave = flat > 1e-8 ? (hor+root)/flat : Infinity;
                const feet = y+sole*k, upper = y+(height-.095)*k;
                if (Math.abs(dy) < 1e-8) {
                    if (feet <= 0 && upper >= 0 && leave >= 0) bt = Math.max(0,enter);
                } else {
                    const top = upper/dy, bottom = feet/dy;
                    const first = Math.max(0,enter,Math.min(top,bottom));
                    if (first <= Math.min(leave,Math.max(top,bottom))) bt = first;
                }
            }
            const prone=crawling && e.action<4.83;
            const broad=e.kind===3 || e.kind===20 || e.kind===24;
            if (prone || broad || e.kind===6 || e.kind===7 && e.hp>v.infectedHp[7]*.55) {
                // Local +X is the shield arm and -Z points forward. A single
                // contact wins even where armour and flesh overlap.
                const lx=x*cos-z*sin, lz=x*sin+z*cos, vx=dx*cos-dz*sin, vz=dx*sin+dz*cos;
                let extra;
                if (prone)
                    extra=ellipsoid(lx,y+.34*k,lz-.065*k,vx,dy,vz,
                        .29*k+margin,.25*k+margin,.58*k+margin);
                else if (broad)
                    extra=ellipsoid(lx-side*k,y+(height-.20)*k,lz-.61*reach*k,vx,dy,vz,
                        .44*k+margin,.20*k+margin,.29*k+margin);
                else if (e.kind===6)
                    extra=ellipsoid(lx,y+.68*height*k,lz-(.12+.36*reach)*k,vx,dy,vz,
                        .35*k+margin,.32*k+margin,.36*k+margin);
                else
                    extra=ellipsoid(lx+.12*k,y+.70*height*k,lz-(.22+.53*reach)*k,vx,dy,vz,
                        .35*k+margin,.36*k+margin,.15*k+margin);
                bt=Math.min(bt,extra);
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
    // Only wave attackers can trigger or receive the mass-wave pulse.
    // One discharge per cooldown, including multi-contact and scatter shots.
    function pulse(p,t,origin,tier) {
        const hits=[];
        for (const e of s.horde.near(origin.x,origin.z,6)) {
            // The pulse spreads out from the first contact. It must not
            // double the damage to the runner under the crosshair.
            if (e===origin || e.roamer || Math.abs(e.y-origin.y)>2.5 || !s.clear(origin,e)) continue;
            s.horde.damage(e,[48,70,112][tier],p);
            hits.push(Math.round(e.x*10),Math.round((e.y+1)*10),Math.round(e.z*10));
            if (hits.length===(p.bot ? 24 : 36)) break;
        }
        if (!hits.length) return;
        const humans=v.players.filter(q=>!q.bot).length;
        // Early pulses need repeated hits against fresh runners. Shorter
        // intervals sustain suppression during thousand-strong waves.
        t.pulse=v.time+(p.bot ? 1.5 : (tier===2 ? .38 : .19)*(1+.32*(humans-1)));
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
    const strikes = [];
    function scatterPower(distance) {
        return 1-.65*Math.min(1,Math.max(0,(distance-6)/16));
    }
    function detonate(shot,p,g,ray) {
        const {tx:x,ty:y,tz:z}=shot, {radius,power}=g.blast[p.level];
        shot.blast=[x,y,z,radius];
        // Sight lines start just off the surface on the shooter's side.
        // clear() traces from chest height, so convert the contact to feet.
        const origin={x:x-rays[ray]*.02,y:y-1.05-rays[ray+1]*.02,z:z-rays[ray+2]*.02};
        const damage=power*scatterPower(rays[ray+3]);
        for (const e of s.horde.near(x,z,radius)) {
            const d2=(e.x-x)**2+(e.y+1.05*e.scale-y)**2+(e.z-z)**2;
            if (d2>=radius*radius || !s.clear(origin,e)) continue;
            const bonus=isSpecial(e.kind) ? g.specialDamage : 1;
            const killed=s.horde.damage(e,damage*(1-d2/(radius*radius))*bonus,p);
            shot.splash=true;
            if (killed) shot.splashKill=true;
        }
    }
    function shoot(p,t,g,seq,bloom) {
        const moving = Math.min(1,Math.hypot(p.vx,p.vz)/6);
        const scatter = g.pellets > 1;
        const spread = g.spread*(scatter ? (p.aim ? .7 : 1) :
            (p.aim ? .3 : 1)*(.42 + 1.35*bloom + .48*moving + (p.grounded ? 0 : .75)));
        // Penetration falloff and surge pulses reach their cap at level 3.
        const tier=Math.min(p.level,2);
        let impacts, head = false, tx,ty,tz,origin,blastRay=-1;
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
        // Resolve every ray before applying damage. A runner killed by the
        // first pellets still stops this same shell's remaining pellets.
        strikes.length=0;
        for (let i=0;i<4*g.pellets;i+=4) {
            const dx = rays[i], dy = rays[i+1], dz = rays[i+2];
            const dist = trace(p,dx,dy,dz,rays[i+3],1+g.pierce,targets);
            if (!i || (blastRay<0 && dist<180)) {
                tx = p.x+dx*dist;
                ty = p.y+eye+dy*dist;
                tz = p.z+dz*dist;
                if (dist<180) blastRay=i;
            }
            if (contacts.length>g.pierce) rays[i+3]=contacts[g.pierce].distance;
            for (let j=0;j<contacts.length;j++) {
                const c=contacts[j];
                c.ray=i;
                c.factor=scatter ? scatterPower(c.distance) : [.68,.8,.94][tier]**j;
                strikes.push(c);
            }
        }
        for (const c of strikes) {
            if (c.e.hp<=0) continue;
            origin ??= c.e;
            head ||= c.head;
            const special=isSpecial(c.e.kind);
            const headMultiplier=scatter ? 1.6 : special ? 2.6 : 5;
            const damage=g.damage[p.level]*c.factor*(special ? g.specialDamage : 1)*
                (c.head ? headMultiplier*g.headDamage : 1);
            const killed=s.horde.damage(c.e,damage,p,c.head,true);
            impact(impacts ??= [],p,c,rays[c.ray],rays[c.ray+1],rays[c.ray+2],killed);
        }
        const shot = {type:'shot',pid:p.id,seq,shotNumber:p.shotNumber,gun:p.gun,x:p.x,y:p.y+eye,z:p.z,tx,ty,tz,hit:!!impacts,head};
        if (impacts) shot.impacts = impacts;
        if (g.blast && blastRay>=0) detonate(shot,p,g,blastRay);
        if (v.surge && v.phase==='wave' && origin && !origin.roamer &&
            (!p.bot || v.flank) && v.time>=(t.pulse||0)) pulse(p,t,origin,tier);
        s.surfaces?.shot(shot,rays,g.pellets);
        s.emit(shot);
    }

    function melee(p) {
        const held = weaponConfig(p), quick = !held?.melee;
        const gun = quick ? CLUB : p.gun, g = quick ? GUNS[CLUB] : held;
        const reach = quick ? 2.1 : g.range;
        const limit = quick ? (p.role===6 ? 3 : 2) : g.targets;
        const damage = quick ? (p.role===6 ? 116 : 58) : g.damage[p.level];
        const fx = -Math.sin(p.yaw), fz = -Math.cos(p.yaw);
        const ev = {type:'melee',pid:p.id,seq:p.seq,gun,weapon:g.melee,quick,
            x:p.x,y:p.y,z:p.z,hit:false,kill:false};
        // Resolve the front rank first, independent of the horde grid order.
        const targets = [];
        for (const e of s.horde.near(p.x,p.z,reach)) {
            const x = e.x-p.x, z = e.z-p.z, y = e.y-p.y;
            const flat = Math.hypot(x,z), dist = Math.hypot(flat,y);
            if (dist>reach || Math.abs(y)>1.5 || x*fx+z*fz<g.cosine*flat) continue;
            if (Math.abs(p.pitch-Math.atan2(y,flat))>1.12 || !s.clear(p,e)) continue;
            targets.push({e,dist});
        }
        targets.sort((a,b)=>a.dist-b.dist || a.e.id-b.e.id);
        for (const {e,dist} of targets.slice(0,limit)) {
            const special=isSpecial(e.kind);
            if (!special || gun!==SAW && !isBoss(e.kind)) e.stun=Math.max(e.stun,g.stun);
            const killed=s.horde.damage(e,damage*(!quick && special ? g.specialDamage : 1),p,false,true);
            const edge=Math.min(.7,.3*e.scale/Math.max(.01,dist));
            const x=e.x+(p.x-e.x)*edge, y=e.y+1.08*e.scale, z=e.z+(p.z-e.z)*edge;
            if (!ev.hit) Object.assign(ev,{hit:true,tx:x,ty:y,tz:z,impacts:[]});
            ev.kill ||= killed;
            ev.impacts.push(e.id,Math.round(x*100),Math.round(y*100),Math.round(z*100),killed?6:4);
        }
        s.emit(ev);
    }
    function aimPoint(p,limit) {
        const dx = -Math.sin(p.yaw)*Math.cos(p.pitch), dy = Math.sin(p.pitch);
        const dz = -Math.cos(p.yaw)*Math.cos(p.pitch);
        const wall = s.trace.shot(p.x,p.y+eye,p.z,dx,dy,dz,limit);
        const contact=trace(p,dx,dy,dz,wall,1,candidates(p,dx,dy,dz,wall));
        if (contact>=limit) return null;
        const d=Math.max(0,contact-.18);
        return {x:p.x+dx*d,y:p.y+eye+dy*d,z:p.z+dz*d};
    }
    function shock(p,power,b) {
        const close = p.role === 6;
        const point=close ? {x:p.x,y:p.y+1,z:p.z} : aimPoint(p,105);
        if (!point) return false;
        const {x,y,z}=point;
        let hit = !close;
        const radius = (close ? 6 : 8)+(b.radius??0);
        const origin = {x,y:y-1,z};
        for (const e of s.horde.near(x,z,radius)) {
            const distance = Math.hypot(e.x-x,e.y+1-y,e.z-z);
            if (distance > radius || !s.clear(origin,e)) continue;
            if (close) e.repel = .55;
            const stun = (close ? 1.25 : 0)+(isBoss(e.kind) ? 0 : b.stun??0);
            if (stun) e.stun=Math.max(e.stun,stun);
            s.horde.damage(e,close ? power : power-15*distance,p);
            hit = true;
        }
        if (hit) s.emit({type:'blast',pid:p.id,role:p.role,x,y,z,radius});
        return hit;
    }
    function drone(p,t) {
        const b=abilityBonus(p,'skill'), range=26+(b.range??0);
        t.drone = .24/(1+(b.rate??0)/100);
        const source = {x:p.x,y:p.y+1.14,z:p.z};
        let best = Infinity, target;
        for (const e of s.horde.near(p.x,p.z,range)) {
            const distance = (e.x-p.x)**2+(e.y-source.y)**2+(e.z-p.z)**2;
            if (distance < best && s.clear(source,e)) {
                best = distance;
                target = e;
            }
        }
        if (!target) return;
        s.horde.damage(target,96+(b.damage??0),p);
        s.emit({type:'shot',pid:p.id,gun:1,drone:true,x:p.x,y:p.y+2.14,z:p.z,
            tx:target.x,ty:target.y+1,tz:target.z,hit:true,head:false});
    }
    function shield(p,amount) {
        if (!amount || p.hp<=0 || p.shield>=amount) return false;
        p.shield = p.shieldMax = amount;
        return true;
    }
    function medicine(p,amount) {
        if (!amount || p.med>=3) return false;
        p.med = Math.min(3,p.med+amount);
        return true;
    }
    function heal(p,amount) {
        const maxHp=trainingValue(p,'health');
        if (!amount || p.hp<=0 || p.hp>=maxHp) return false;
        p.hp = Math.min(maxHp,p.hp+amount);
        s.emit({type:'heal',pid:p.id,x:p.x,y:p.y,z:p.z});
        return true;
    }
    function skill(p,t) {
        const power = skillPower(p), b = abilityBonus(p,'skill');
        switch (p.role) {
            case 0: break;
            case 1: {
                let helped = false;
                for (const mate of v.players) {
                    if (mate.down > 0) {
                        s.revive(mate,Math.min(trainingValue(mate,'health'),45+(b.revive??0)));
                        p.saves++;
                        helped = true;
                    } else if (heal(mate,power)) helped = true;
                    if (shield(mate,b.shield)) helped = true;
                }
                if (!helped) return note(p,'队伍无人受伤');
                break;
            }
            case 2: {
                let helped = false;
                for (const mate of v.players) {
                    if (!mate.hp && !mate.down) continue;
                    if (refill(mate,power)) helped = true;
                    if (medicine(mate,b.med)) helped = true;
                    if (shield(mate,b.shield)) helped = true;
                }
                if (!helped) return note(p,'全队弹药已满');
                break;
            }
            case 3: {
                let helped = v.gate < 100;
                v.gate = Math.min(100,v.gate+power);
                for (const obj of v.items) {
                    if (obj.hp > 0 && obj.hp < obj.maxHp) {
                        obj.hp = Math.min(obj.maxHp,obj.hp+(50+(b.repair??0))*obj.maxHp/100);
                        helped = true;
                    }
                }
                for (const mate of v.players) if (shield(mate,b.shield)) helped = true;
                if (!helped) return note(p,'防线完好');
                break;
            }
            case 4:
            case 6:
                if (!shock(p,power,b)) return note(p,p.role === 4 ? '瞄准尸群或附近地面' : '周围没有感染者');
                break;
            case 5: {
                let helped = shield(p,power);
                if (heal(p,b.heal)) helped = true;
                for (const mate of v.players) if (mate!==p && shield(mate,b.share)) helped = true;
                if (!helped) return note(p,'护盾已满');
                break;
            }
            case 7:
                p.buff = power;
                t.drone = 0;
                break;
        }
        s.emit({type:'skill',pid:p.id,role:p.role,x:p.x,y:p.y,z:p.z});
        return true;
    }

    function ultHit(p,e,power) {
        s.horde.damage(e,power,p,false,false,'ult');
    }
    // Cast from the actual eye position. Test each target as well as the
    // centre ray so neither the edges of the beam nor locks can clip cover.
    function volley(p,ev,power,bonus) {
        const beam=p.hero===0;
        const dx=-Math.sin(p.yaw)*Math.cos(p.pitch), dy=Math.sin(p.pitch);
        const dz=-Math.cos(p.yaw)*Math.cos(p.pitch);
        const {x,y,z}=ev;
        const range=(beam ? 85 : 70)+(bonus.range??0);
        const limit=beam?s.trace.shot(x,y,z,dx,dy,dz,range):range;
        const radius=beam ? 2.5+(bonus.radius??0) : 0;
        const targets=[];
        for (const e of s.horde.near(x,z,limit+radius)) {
            const a=e.x-x,b=e.y+1.05*e.scale-y,c=e.z-z;
            const u=a*dx+b*dy+c*dz, d2=a*a+b*b+c*c;
            if (u<=0 || u>limit) continue;
            if (beam ? d2-u*u>radius**2 : d2>limit**2 || u*u<.75*d2) continue;
            targets.push({e,a,b,c,d:Math.sqrt(d2)});
        }
        if (beam) Object.assign(ev,{tx:x+dx*limit,ty:y+dy*limit,tz:z+dz*limit,radius});
        else {
            targets.sort((a,b)=>a.d-b.d || a.e.id-b.e.id);
            ev.hits=[];
        }
        let count=0;
        for (const {e,a,b,c,d} of targets) {
            if (s.trace.shot(x,y,z,a/d,b/d,c/d,d)<d-.03) continue;
            ultHit(p,e,beam?power:760+(bonus.damage??0));
            count++;
            if (!beam) {
                ev.hits.push(e.x,y+b,e.z);
                if (count===power) break;
            }
        }
        return count;
    }
    function ultimate(p) {
        if (p.charge<ULT_COST) return;
        const power=ultPower(p), b=abilityBonus(p,'ult');
        const ev={type:'ult',pid:p.id,hero:p.hero,x:p.x,y:p.y+eye,z:p.z};
        if (p.hero===1) {
            ev.y=p.y;
            for (const q of v.players) {
                const maxHp=trainingValue(q,'health');
                if (q.down>0) {
                    s.revive(q,maxHp);
                    p.saves++;
                }
                if (q.hp<=0) continue;
                q.hp=maxHp;
                shield(q,power);
                medicine(q,b.med);
                q.skill=Math.max(0,q.skill-(b.haste??0));
            }
        } else if (p.hero===2) {
            const at=aimPoint(p,85);
            if (!at) return note(p,'瞄准 85 米内的地面或敌人');
            Object.assign(ev,at);
            v.fields.push({...at,pid:p.id,start:v.time,end:v.time+power,next:v.time,
                radius:11+(b.radius??0),damage:170+(b.damage??0),stun:.65+(b.stun??0)});
        } else if (!volley(p,ev,power,b)) return note(p,'准星前方没有可命中的敌人');
        p.charge=ULT_COST*(b.refund??0)/100;
        s.emit(ev);
    }
    // Fields keep their lifetime and owner even when the caster goes down.
    function tickFields() {
        for (let i=v.fields.length-1;i>=0;i--) {
            const f=v.fields[i];
            if (v.time+1e-7>=f.end) {
                v.fields.splice(i,1);
                continue;
            }
            if (v.time+1e-7<f.next) continue;
            f.next+=.5;
            const owner=v.players.find(q=>q.id===f.pid);
            const origin={x:f.x,y:f.y-1.05,z:f.z};
            for (const e of s.horde.near(f.x,f.z,f.radius)) {
                if ((e.x-f.x)**2+(e.y+1.05*e.scale-f.y)**2+(e.z-f.z)**2>f.radius**2 ||
                    !s.clear(origin,e)) continue;
                if (!isBoss(e.kind)) e.stun=Math.max(e.stun,f.stun);
                ultHit(owner,e,f.damage);
            }
        }
    }
    function tick(p,input,dt) {
        const t = state(p), actions = input.actions || [];
        t.drone = Math.max(0,t.drone-dt);
        t.notice = Math.max(0,t.notice-dt);
        const bloom = settledBloom(p,dt);
        if (actions.includes('ult') && p.hp>0) ultimate(p);
        const fired = predictTrigger(p,input,dt,effect);
        if (p.role === 7 && p.buff && !t.drone) drone(p,t);
        if (actions.includes('med')) {
            if (!p.med) note(p,'没有医疗包');
            else if (heal(p,trainingValue(p,'medicine'))) p.med--;
            else note(p,'生命值已满');
        }
        if (fired) shoot(p,t,weaponConfig(p),input.seq ?? p.seq,bloom);
    }
    return {tick,tickFields,refill,equip};
}
