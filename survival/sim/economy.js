// All purchases, consumables, defences and shared pickups live on the host.
function createEconomy(s) {
    const v = s.v, holds = new Map(), cells = new Map();
    const shops = [], loot = [], fixtures = [];
    let nextId = 1;
    // Plan points are [x,z,floor]. Defence pairs cover two stages of one lane,
    // except below the terminal, where the lanes emerge from opposite ramps.
    const stations = [
        [[-.6,-85.5],[0,-9], [5,-75],[-5,-69], [-.44,-77],[0,-15]],
        [[-86,-8],[-66,-6.85], [-81,-12],[-60,-1.5], [-80,-7.7],[-60,-6.3]],
        [[86,-24],[65,-24], [78,-20],[60,-19], [80,-24],[59,-24]],
        [[-71.4,-28],[71.4,-28], [-76,-24],[76,-24], [-62.5,-21.9],[62.5,-21.9]]
    ];
    const pools = Map.groupBy(s.world.salvage || [], a => a.district);
    let previous = new Set();
    const facing = [0,Math.PI/2,-Math.PI/2,0];
    function item(type,name,[x,z,y=0],yaw=0) {
        const a = {id:nextId++,type,name,x,y,z,yaw};
        v.items.push(a);
        return a;
    }
    item('core','供能核心',[CORE.x,CORE.z,CORE.y]);
    for (const [x,z,yaw] of [
        [-5.7,-21,-Math.PI/2],[-6.5,-77,-Math.PI/2],[-68,-13,Math.PI],
        [67,-18,0],[-76.5,-28.5,-Math.PI/2],[76.5,-28.5,Math.PI/2]
    ]) shops.push(item('shop','物资站',[x,z],yaw));

    function remove(a) {
        v.items.splice(v.items.indexOf(a),1);
    }
    function supply(type,site,value) {
        const {x,y,z,yaw,lift,district}=site;
        const name = type==='ammo' ? '弹药箱' : type==='med' ? '医疗箱' :
            district==='relief' ? '分诊楼救援箱' : value>50 ? '救援物资箱' : '物资箱';
        const box=item(type,name,[x,z,y],yaw);
        box.lift=lift;
        if (type==='cache') box.value=value;
        if (district==='relief') box.med=1;
        loot.push(box);
    }

    function refresh() {
        for (const box of loot) remove(box);
        loot.length = 0;
        holds.clear();
        const stocked = new Set();
        // A district always has stock. Depleted sites rest for a cycle when
        // space allows. A small sector can reuse a site only after all the
        // alternatives have been drawn. Never place a new case underfoot.
        function stock(district, types, value) {
            const pool = pools.get(district).slice();
            for (const type of types) {
                const clear = pool.filter(a=>!v.players.some(p=>Math.abs(p.y-a.y)<2 &&
                    (p.x-a.x)**2+(p.z-a.z)**2<3.5**2));
                const fresh = clear.filter(a=>!previous.has(a));
                if (!clear.length) return false;
                let options = fresh.length ? fresh : clear;
                if (type==='med') {
                    const aid = options.filter(a=>a.scene==='aid'||a.scene==='tent');
                    if (aid.length) options = aid;
                } else if (v.wave===1 && type==='cache' && options[0].scene) {
                    // Let a survivor find a worthwhile first detour on the
                    // way inward, even if their district spans two blocks.
                    const ahead = options.filter(a=>v.players.some(p=>{
                        const dx=p.x-a.x,dz=p.z-a.z;
                        return dx*dx+dz*dz<105**2 && dx*Math.sin(p.yaw)+dz*Math.cos(p.yaw)>0;
                    }));
                    if (ahead.length) options = ahead;
                }
                const site = options[Math.floor(s.rand()*options.length)];
                pool.splice(pool.indexOf(site),1);
                stocked.add(site);
                supply(type,site,value);
            }
            return true;
        }
        for (const [district,points] of pools) {
            if (district==='hall') stock(district,['cache','cache','med','ammo'],20);
            else if (district===v.front) stock(district,['cache','ammo','med','cache'],25);
            else if (typeof district==='number') stock(district,['cache'],40);
            else if (district==='remote') stock(district,['cache','cache','cache'],75);
            else if (district==='relief') {
                if (v.wave>1 && v.left>=110 && stock(district,['cache'],150)) {
                    s.emit({type:'note',text:'分诊楼发现救援箱　物资 +150 · 医疗包 +1'});
                }
            } else {
                // Medical districts have several triage sites. The second
                // drop should still be searchable if one is already empty.
                const medical = points.filter(a=>a.scene==='aid'||a.scene==='tent').length>=2;
                stock(district,['cache',medical?'med':'ammo'],medical?90:65);
            }
        }
        // The longer routes always have supplies, including during prep.
        // Keep the large rewards at the original crash and evacuation sites.
        for (const a of s.world.outposts||[]) {
            if (v.players.some(p=>Math.abs(p.y-a.y)<2 && (p.x-a.x)**2+(p.z-a.z)**2<3.5**2)) continue;
            const roll=s.rand();
            supply(roll<.58?'cache':roll<.82?'ammo':'med',a,a.y< -2.5?45:30);
        }
        previous = stocked;
    }

    function note(p,text) {
        s.emit({type:'note',pid:p.id,text});
    }
    function search(p,input,dt) {
        let target, best = 3*3;
        for (const box of loot) {
            const d = (p.x-box.x)**2 + (p.z-box.z)**2 + (p.y-box.y)**2;
            if (d<=best && Math.abs(p.y-box.y)<1.8 && s.clear(p,box)) {
                target = box;
                best = d;
            }
        }
        if (target) p.interact = '按住 F　搜索'+target.name;
        if (!target || !input.use) {
            holds.delete(p.id);
            return;
        }
        let hold = holds.get(p.id);
        if (hold?.target!==target) {
            hold = {target,seconds:0};
            holds.set(p.id,hold);
        }
        if (hold.seconds>=.8) return;
        hold.seconds += dt;
        p.progress = Math.min(1,hold.seconds/.8);
        if (p.progress<1) return;
        let text;
        if (target.type==='cache') {
            p.cash += target.value;
            text = '物资 +'+target.value;
            if (target.med && p.med<3) {
                p.med++;
                text += ' · 医疗包 +1';
            }
        } else if (target.type==='med') {
            if (p.med>=3) return note(p,'医疗包已满');
            p.med++;
            text = '医疗包 +1';
        } else {
            if (!s.combat.refill(p)) return note(p,'弹药已满');
            text = '主副武器弹药已补满';
        }
        remove(target);
        loot.splice(loot.indexOf(target),1);
        holds.delete(p.id);
        p.interact = '';
        const {x,y,z} = target;
        s.emit({type:'loot',pid:p.id,x,y,z,text});
    }

    function deploy(p,index) {
        const front = v.front;
        let slot = (index-3)*2;
        const occupied = i=>fixtures.some(f=>f.a.front===front && f.slot===i);
        if (occupied(slot)) {
            slot++;
            if (occupied(slot)) return false;
        }
        const a = item(['grid','turret','wall'][index-3],SHOP[index].name,
            stations[front][slot],facing[front]);
        a.front = front;
        a.maxHp = a.hp = [135,90,125][index-3];
        const f = {a,slot,owner:p.id,next:0};
        fixtures.push(f);
        if (a.type==='turret') return true;
        if (front===3 && a.type==='wall') a.yaw = Math.sign(-a.x)*Math.PI/2;
        a.width = front===3 ? 4 : front===0 && slot===1 ? 3.25 : 6.4;
        const w=a.width/2+.25, d=a.type==='grid' ? 2.25 : .65;
        f.rx = a.yaw ? d : w;
        f.rz = a.yaw ? w : d;
        // Static bins for the per-infected hot path. Only rebuild a few
        // entries on construction and removal, never once per tick.
        for (let x=Math.floor((a.x-f.rx)/8);x<=Math.floor((a.x+f.rx)/8);x++) {
            for (let z=Math.floor((a.z-f.rz)/8);z<=Math.floor((a.z+f.rz)/8);z++) {
                const key=x*65536+z;
                if (!cells.has(key)) cells.set(key,[]);
                cells.get(key).push(f);
            }
        }
        return true;
    }
    function buy(p,index) {
        const offer = SHOP[index];
        if (!offer) return;
        if (offer.equip!==undefined && GUNS[offer.equip].melee && ROLES[p.role].weapon!==offer.equip) return;
        if (offer.gun!==undefined &&
            (p.primary!==offer.gun || p.upgrades[offer.gun]!==offer.from)) return;
        if (p.cash<offer.cost) return note(p,'物资不足 · 还需 '+(offer.cost-p.cash));
        let text = offer.name;
        if (index===0) {
            const fighting=v.phase==='wave';
            if (!s.combat.refill(p,fighting)) return note(p,fighting?'备弹已满':'弹药已满');
            if (fighting) text='已补充主副武器备弹';
        } else if (index===1) {
            if (p.med>=3) return note(p,'医疗包已满');
            p.med++;
        } else if (index===2) {
            if (v.gate>=100) return note(p,'核心完好');
            if (coreUnderAttack(v)) return note(p,'核心受袭，脱离攻击 5 秒后可维修');
            v.gate = Math.min(100,v.gate+25);
        } else if (index<=5) {
            if (!deploy(p,index)) return note(p,'该防区的'+offer.name+'已满');
            text = FRONTS[v.front]+' · '+offer.name+'已部署';
        } else if (offer.equip!==undefined) {
            if (p.primary===offer.equip) return note(p,'已携带此武器');
            s.combat.equip(p,offer.equip);
        } else if (index===11) {
            if (v.bank>=100) return note(p,'应急蓄能已满');
            v.bank = Math.min(100,v.bank+25);
        } else {
            p.upgrades[offer.gun]++;
            text=gunName(p,offer.gun);
        }
        p.cash -= offer.cost;
        note(p,text+'　−'+offer.cost);
    }
    function owner(f) {
        return v.players.find(p=>p.id===f.owner) || null;
    }
    function block(e,dt) {
        if (!cells.size) return 1;
        const group = cells.get(Math.floor(e.x/8)*65536+Math.floor(e.z/8));
        if (!group) return 1;
        let speed=1;
        for (const f of group) {
            const a=f.a;
            if (a.hp<=0 || Math.abs(e.y-a.y)>1.25 || Math.abs(e.x-a.x)>f.rx || Math.abs(e.z-a.z)>f.rz) continue;
            if (a.type==='wall') {
                a.hp = Math.max(0,a.hp-dt*(e.kind===3 ? 4 : 1));
                if (e.kind===5 && e.lastWall!==a.id) {
                    e.vault = .55;
                    e.lastWall = a.id;
                }
                speed = Math.min(speed,e.kind===5 ? .8 : .16);
            } else {
                speed = Math.min(speed,.39);
                if (v.time >= (e.nextShock || 0)) {
                    e.nextShock = v.time+.42;
                    a.hp = Math.max(0,a.hp-1);
                    if (s.horde.damage(e,32,owner(f))) break;
                }
            }
        }
        return speed;
    }
    function fire(f) {
        const a=f.a;
        let target, best=32*32;
        for (const e of s.horde.near(a.x,a.z,32)) {
            const d = (e.x-a.x)**2+(e.y-a.y)**2+(e.z-a.z)**2;
            if (e.hp>0 && d<best && s.clear(a,e)) {
                target = e;
                best = d;
            }
        }
        f.next = v.time+.18;
        if (!target) return;
        a.hp--;
        a.yaw = Math.atan2(a.x-target.x,a.z-target.z);
        s.horde.damage(target,54,owner(f));
        s.emit({type:'shot',pid:-1,gun:0,turretId:a.id,x:a.x,y:a.y+1.16,z:a.z,
            tx:target.x,ty:target.y+1,tz:target.z,hit:true,head:false});
    }
    function tick(dt,inputs) {
        if (v.phase==='over') return;
        for (let i=fixtures.length-1;i>=0;i--) {
            const f=fixtures[i], a=f.a;
            if (a.type==='turret' && a.hp>0 && v.phase==='wave' && v.time>=f.next) fire(f);
            if (a.hp>0) continue;
            remove(a);
            fixtures.splice(i,1);
            for (const [key,list] of cells) {
                const j=list.indexOf(f);
                if (j!==-1) list.splice(j,1);
                if (!list.length) cells.delete(key);
            }
            s.emit({type:'note',text:FRONTS[a.front]+' · '+a.name+'已耗尽'});
        }
        for (const p of v.players) {
            const input=inputs[p.id];
            if (p.hp<=0 || p.bot || !input) {
                holds.delete(p.id);
                continue;
            }
            p.shop = shops.some(a=>Math.abs(p.y-a.y)<1.9 && (p.x-a.x)**2+(p.z-a.z)**2+(p.y-a.y)**2<=9*9 && s.clear(p,a));
            // A held interaction cannot also submit a purchase.
            if (p.shop && !input.use && input.actions) for (const action of input.actions) {
                if (/^buy:\d{1,2}$/.test(action)) {
                    buy(p,Number(action.slice(4)));
                    break;
                }
            }
            if (p.interact) holds.delete(p.id);
            else search(p,input,dt);
        }
    }
    return {refresh,tick,block};
}
