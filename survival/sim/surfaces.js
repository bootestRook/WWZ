// Only the authority removes geometry. Shot decals are transient, the list of
// missing objects belongs to the match and is included in every LAN snapshot.
function createSurfaces(s) {
    const {objects}=s.world, damage=new Map();
    const resistance={trash:1,glass:2,wood:3,metal:4};
    const metal=new Set(['metal','rust','wreckage','enamel']);
    function material(o,normal) {
        if (o.fragile) return o.fragile;
        if (o.surface) return o.surface;
        if (o.target?.kind==='wall' && o.mat!=='glass') return 'stone';
        if (o.bodywork || metal.has(o.mat)) return 'metal';
        if (o.mat==='glass') return 'glass';
        return normal[1]>.68?'ground':'stone';
    }
    function strike(i,force) {
        const o=objects[i];
        if (!o?.fragile) return false;
        const wear=force+(damage.get(i)||0);
        if (wear<resistance[o.fragile]) {
            damage.set(i,wear);
            return false;
        }
        damage.delete(i);
        s.v.broken.push(i);
        s.trace.remove(i);
        if (o.shapes.length) s.motion.update(o,[]);
        return true;
    }
    function burst(e,x,y,z,r) {
        // Resolve cover against one snapshot. Breaking a window must not
        // expose a second row of objects to the very same pressure wave.
        const changes=[];
        for (const [i,p] of s.trace.nearby(x,y,z,r)) {
            if (e.surface?.[7]===i) continue;
            const dx=p[0]-x,dy=p[1]-y,dz=p[2]-z,d=Math.hypot(dx,dy,dz);
            if (d>.02) {
                const cover=s.trace.pick(x,y,z,dx/d,dy/d,dz/d,d,true);
                if (cover && cover.index!==i && cover.distance<d-.01) continue;
            }
            changes.push({i,p,force:1+Math.floor(5*(1-d/r))});
        }
        for (const {i,p,force} of changes) {
            if (strike(i,force) && (e.shards?.length||0)<20) {
                (e.shards??=[]).push([...p.map(x=>Math.round(x*100)/100),objects[i].fragile,i]);
            }
        }
    }
    function shot(e,rays,pellets) {
        // The explosion belongs to the centre pellet (or first outer contact
        // for a skyward shot). Direct hits on actors can stop before a wall.
        let j=0;
        while (j<4*pellets && rays[j+3]>=180) j+=4;
        if (j===4*pellets) return;
        const hit=s.trace.contact(e.x,e.y,e.z,rays[j],rays[j+1],rays[j+2],rays[j+3]+.001);
        if (hit && objects[hit.index]) {
            const {index:i,point,normal}=hit;
            e.surface=[...point,...normal,material(objects[i],normal),i,0];
        }
        if (e.blast) {
            const [x,y,z,r]=e.blast;
            burst(e,x-rays[j]*.035,y-rays[j+1]*.035,z-rays[j+2]*.035,r);
        }
        if (e.surface) {
            const {index:i,point}=hit;
            e.surface[8]=+strike(i,e.blast?6:e.gun===3?3:e.gun===4?2:1);
            if (objects[i].target?.kind==='wall') s.breach.hit(i,point,e);
        }
    }
    return {shot,burst};
}
