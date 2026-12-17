// One metre world grid. Keep separate keys for decks at the same X/Z.
const chaseKey=a=>(a.x*2048+a.z)*1024+Math.round(a.y*4);
const chaseDirections=[[-1,-1],[-1,0],[-1,1],[0,-1],[0,1],[1,-1],[1,0],[1,1]];
function chaseStep(s,a,x,z) {
    // Sweep the same capsule that moves the actor. This includes the head,
    // narrow posts, sliding on corners, the step limit and snapping to slopes.
    // Never infer a diagonal connection just from two open endpoints.
    const d=Math.hypot(x-a.x,z-a.z);
    const b={x:a.x,y:a.y,z:a.z,grounded:true,vx:x-a.x,vy:-.12,vz:z-a.z};
    s.motion.integrate(b,1,false);
    if (!b.grounded || Math.abs(b.y-a.y)>.65*d+.2 ||
        Math.abs(b.x-x)+Math.abs(b.z-z)>.015) return;
    // Leave room for rounding the bend and being jostled by a pack.
    // A capsule can balance on the outer corner of a slab for one step.
    const solid=(x,y,z)=>s.trace(x,y+.35,z,0,-1,0,.7)<.66;
    if (!solid(x-.38,b.y,z) || !solid(x+.38,b.y,z) ||
        !solid(x,b.y,z-.38) || !solid(x,b.y,z+.38) ||
        !solid((x+a.x)/2,(b.y+a.y)/2,(z+a.z)/2)) return;
    return {x,y:b.y,z};
}

// Low eight bits are walking directions. An isolated patrol or exit can
// seed a perfectly walkable roof without connecting it to the street.
const isolatedDeck=256;
const bakedGrids=new WeakMap();
function bakedGrid(rows) {
    if (!rows) return new Map();
    if (bakedGrids.has(rows)) return bakedGrids.get(rows);
    const map=new Map();
    for (let i=0;i<rows.length;i+=5) {
        const id=chaseKey({x:rows[i],y:rows[i+1],z:rows[i+2]});
        for (let j=0;j<rows[i+3];j++) map.set(id+j*1024,rows[i+4]);
    }
    bakedGrids.set(rows,map);
    return map;
}
function createChaseGrid(s) {
    const flat=bakedGrid(s.world?.navigation), cells=new Map(), dirty=new Set(), jobs=[];
    const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
    const roofs=new WeakMap();
    let revision=0,cuts=0,broken=0;
    function invalidate(i) {
        const {shapes}=s.world.objects[i];
        if (!shapes.length) return;
        for (const {m,size} of shapes) {
            const r=Math.hypot(...size)/2+2;
            for (let x=Math.ceil(m[9]-r);x<=m[9]+r;x++)
                for (let z=Math.ceil(m[11]-r);z<=m[11]+r;z++) dirty.add(x*2048+z);
        }
        cells.clear();
        revision++;
    }

    function onStreetGrid(p) {
        const x=Math.round(p.x),z=Math.round(p.z),y=p.y;
        if (flat.get(chaseKey({x,y,z}))<isolatedDeck) return true;
        // Close to the lip the last full-width cell can be one step away.
        return chaseDirections.some(([u,w])=>{
            const a={x:x+u,y,z:z+w};
            return flat.get(chaseKey(a))<isolatedDeck && pursuitPassage(s,p,a);
        });
    }

    // Test both footholds and all three legs of the actual mantle.
    // Use the lowest clear arc over a parapet, never a taller wall.
    function checkClimb(base) {
        const {landing}=base;
        const body={x:base.x,y:base.y+.04,z:base.z,grounded:false};
        function sweep(to,y,land=false) {
            body.vx=to.x-body.x; body.vy=y-body.y-(land ? .06 : 0); body.vz=to.z-body.z;
            s.motion.integrate(body,1,false);
            return (!land || body.grounded) && Math.abs(body.y-y)<.015 &&
                Math.abs(body.x-to.x)+Math.abs(body.z-to.z)<.005;
        }
        if (!sweep(base,base.y,true)) return false;
        for (let lift=.12;lift<1.4;lift+=.25) {
            base.top=landing.y+lift;
            if (!sweep(base,base.top)) return false;
            if (sweep(landing,base.top)) return sweep(landing,landing.y,true);
            body.x=base.x; body.y=base.top; body.z=base.z;
        }
        return false;
    }
    // Work backwards from a disconnected roof. Looking down outside its
    // rim finds the actual next terrace, even when several share one X/Z.
    function climbEdges(p) {
        const links=[];
        function add(x,z,nx,nz) {
            const base={x:x+nx*.5,z:z+nz*.5};
            const landing={x:x-nx*.62,z:z-nz*.62};
            // The player can stand on a low step inside the roof.
            landing.y=p.y+.45-s.trace(landing.x,p.y+.45,landing.z,0,-1,0,1)+.00001;
            if (Math.abs(landing.y-p.y)>.4 || !pursuitPassage(s,landing,p)) return;
            const depth=s.trace(base.x,p.y+.25,base.z,0,-1,0,p.y+10);
            if (depth>=p.y+10) return;
            base.y=p.y+.25-depth+.00001;
            if (landing.y-base.y<.45 || links.some(q=>distance(q,base)<.7)) return;
            base.landing=landing;
            if (checkClimb(base)) links.push(base);
        }
        for (let i=0;i<16;i++) {
            const dx=Math.cos(i*Math.PI/8),dz=Math.sin(i*Math.PI/8);
            for (let r=.4;r<=64;r+=.5) {
                const x=p.x+dx*r,z=p.z+dz*r;
                const floor=s.trace(x,p.y+.25,z,0,-1,0,1);
                if (floor<.66) continue;
                const face=s.trace.contact(x,p.y-.08,z,-dx,0,-dz,1,false);
                if (!face || Math.abs(face.normal[1])>.1) break;
                const [nx,,nz]=face.normal,[lx,,lz]=face.point;
                add(lx,lz,nx,nz);
                if (Math.hypot(lx-p.x,lz-p.z)<1.3) {
                    add(lx+nz,lz-nx,nx,nz);
                    add(lx-nz,lz+nx,nx,nz);
                }
                break;
            }
        }
        return links;
    }

    // Share tested edges across the pack. A player moving along the same
    // terrace should not make runners change walls every few frames.
    function climbBase(p,from) {
        if (p.y<.45 || p.y-from.y<.65 || p.grounded===false || onStreetGrid(p)) return;
        let q=p;
        while (q.y-from.y>.45 && q.y>.45) {
            let roof=roofs.get(q);
            if (!roof || roof.version!==revision || Math.abs(roof.y-q.y)>.1 ||
                distance(roof,q)>3 || !pursuitPassage(s,roof,q)) {
                roof={x:q.x,y:q.y,z:q.z,version:revision,links:climbEdges(q)};
                roofs.set(q,roof);
            }
            let best,score=Infinity;
            for (const link of roof.links) {
                // Leave space beside a player guarding the lip.
                const cost=distance(from,link)+distance(q,link.landing)+
                    (q===p && distance(q,link.landing)<.8 ? 30 : 0);
                if (cost<score) {score=cost;best=link;}
            }
            if (!best) break;
            q=best;
        }
        if (q!==p) return q;
    }
    function crossing(e,p) {
        // Once the player has left, a hunter on an isolated roof also
        // needs a way out. Reverse one checked link to the next ledge.
        if (!e.nav.path && !e.nav.pending && p.grounded!==false &&
            e.y>p.y+1.6 && e.y>.45 && !onStreetGrid(e)) {
            let best,score=Infinity;
            for (const link of climbEdges(e)) {
                const cost=distance(e,link.landing)+distance(link,p);
                if (cost<score) {score=cost;best=link;}
            }
            if (best) return {...best.landing,top:best.top,landing:best};
        }
        return climbBase(p,e);
    }
    function neighbours(a) {
        const id=chaseKey(a);
        let edges=cells.get(id);
        if (edges) return edges;
        edges=[];
        const mask=dirty.has(a.x*2048+a.z) ? undefined : flat.get(id);
        for (let i=0;i<8;i++) {
            const [u,w]=chaseDirections[i],x=a.x+u,z=a.z+w;
            if (mask!==undefined) {
                if (mask & (1<<i)) edges.push({x,y:a.y,z});
            } else {
                const b=chaseStep(s,a,x,z);
                if (b) edges.push(b);
            }
        }
        if (mask===undefined) cells.set(id,edges);
        return edges;
    }

    // A* starts at the real feet, not a rounded cell on the other side of
    // a wall. Yield between expansions so a long detour cannot stall a tick.
    function* search(start,goal) {
        const open=[], cost=new Map();
        function push(a,prev) {
            const g=(prev?.g||0)+distance(prev?.a||start,a), id=chaseKey(a);
            if (cost.has(id) && cost.get(id)<=g) return;
            cost.set(id,g);
            const h=distance(a,goal), node={a,prev,g,h,f:g+h};
            let i=open.length;
            while (i && open[(i-1)>>1].f>node.f) {
                open[i]=open[(i-1)>>1];
                i=(i-1)>>1;
            }
            open[i]=node;
        }
        for (let x=Math.round(start.x)-1;x<=Math.round(start.x)+1;x++)
            for (let z=Math.round(start.z)-1;z<=Math.round(start.z)+1;z++) {
                const a=chaseStep(s,start,x,z);
                if (a) push(a,null);
            }
        while (open.length) {
            const n=open[0], tail=open.pop();
            if (open.length) {
                let i=0;
                while (2*i+1<open.length) {
                    let j=2*i+1;
                    if (j+1<open.length && open[j+1].f<open[j].f) j++;
                    if (open[j].f>=tail.f) break;
                    open[i]=open[j];
                    i=j;
                }
                open[i]=tail;
            }
            if (n.g>cost.get(chaseKey(n.a))) continue;
            if (n.h<4 && pursuitPassage(s,n.a,goal)) {
                const path=[goal];
                for (let q=n;q;q=q.prev) path.push(q.a);
                return path;
            }
            const id=chaseKey(n.a);
            yield cells.has(id) || flat.has(id) && !dirty.has(n.a.x*2048+n.a.z) ? 1 : 18;
            for (const b of neighbours(n.a)) push(b,n);
        }
        return null;
    }

    function sharePath(e,path) {
        // A pack that reached the same obstacle can join the first runner's
        // route, but only via a checked leg on its own floor.
        for (const job of jobs) {
            const q=job.e;
            if (q.target!==e.target || job.nav!==q.nav || job.nav.direct || q.nav.climb!==e.nav.climb) continue;
            for (let i=Math.max(1,path.length-5);i<path.length;i++) {
                if (distance(q,path[i])>5 || !pursuitPassage(s,q,path[i])) continue;
                job.nav.path=path.slice(0,i+1);
                break;
            }
        }
    }
    function tick() {
        while (cuts<s.v.cuts?.length) { invalidate(s.v.cuts[cuts]); cuts+=5; }
        while (broken<s.v.broken?.length) invalidate(s.v.broken[broken++]);
        // Limit simultaneous A* frontiers as well as the work per tick.
        // A pack on the far side of the city can otherwise hold dozens of
        // copies of the same search before its first member finds the route.
        let budget=600,index=0;
        while (jobs.length && budget>0) {
            if (index>=4 || index>=jobs.length) index=0;
            const {e,nav,steps}=jobs[index];
            if (e.hp<=0 || !e.target || e.nav!==nav || nav.direct || nav.path) {
                jobs.splice(index,1);
                nav.pending=false;
                continue;
            }
            const result=steps.next();
            if (result.done) {
                jobs.splice(index,1);
                nav.path=result.value;
                nav.pending=false;
                if (nav.path) sharePath(e,nav.path);
            } else {
                budget-=result.value;
                index++;
            }
        }
    }

    function canApproach(e,goal) {
        const d=Math.hypot(e.x-goal.x,e.z-goal.z);
        const top=Math.max(e.y,goal.y)+.4, depth=top-Math.min(e.y,goal.y)+.45;
        for (let i=.45;i<d;i+=.65) {
            if (s.trace(e.x+(goal.x-e.x)*i/d,top,e.z+(goal.z-e.z)*i/d,0,-1,0,depth)>=depth) return false;
        }
        return true;
    }
    // Return the next waypoint, the live player for a direct run, or null
    // to wait on solid ground while searching. A jump does not move the goal
    // to an imaginary floor above the player.
    function steer(e,p,frame,canSeeOver) {
        if (!e.grounded) return p;
        let nav=e.nav;
        if (!nav || nav.version!==revision && nav.climb) nav=e.nav={version:revision,check:0};
        if (nav.version!==revision) {
            // Destruction only opens space. Keep valid detours while
            // looking for a new shortcut instead of restarting every search.
            nav.version=revision;
            nav.check=nav.retry=0;
        }
        if (frame>=nav.check) {
            const climb=nav.climb && (p.grounded===false ||
                distance(nav.origin,p)<3 && Math.abs(nav.origin.y-p.y)<.45) ? nav.climb : crossing(e,p);
            if (climb!==nav.climb) nav=e.nav={version:revision,climb,origin:{x:p.x,y:p.y,z:p.z}};
            nav.check=frame+12;
            const drop=p.grounded===false ? s.trace(p.x,p.y+.1,p.z,0,-1,0,48)-.1 : 0;
            const goal=climb || {x:p.x,y:p.y-drop,z:p.z};
            const stuck=nav.moving && distance(e,nav.last)<.13;
            nav.last={x:e.x,y:e.y,z:e.z};
            if (stuck && !nav.pending) nav.path=null;
            nav.direct=!stuck && (pursuitPassage(s,e,goal) ||
                // Approach a visible vaultable obstacle at foot level, but
                // never treat a clear view across a void as a walkable floor.
                !climb && !nav.path && !nav.pending && canSeeOver(e,goal) &&
                    (!s.clear(e,goal) || s.trace.crossesBar(e,goal) || goal.y-e.y>.45) &&
                    canApproach(e,goal));
            if (nav.direct) {
                nav.path=null;
                nav.retry=0;
            } else if (drop<47.9 && !nav.pending && !nav.path && (!nav.retry || frame>=nav.retry)) {
                nav.pending=true;
                nav.retry=frame+60;
                jobs.push({e,nav,steps:search(nav.last,goal)});
            }
            nav.moving=!!(nav.direct || nav.path);
        }
        if (nav.direct) return nav.climb || p;
        const path=nav.path;
        if (!path) return null;
        while (path.length && !path.at(-1).landing && distance(e,path.at(-1))<.23) path.pop();
        if (!path.length) {
            nav.path=null;
            nav.check=nav.retry=0;
            return null;
        }
        return path.at(-1);
    }
    return {tick,steer,climbBase};
}
