// Host, movement prediction and the render worker reconstruct the same
// 4 cm masonry cuts. The journal stores only accepted strikes, in cm.
function panelCutter(objects,renderer,motion,trace) {
    let fracture;
    const changed=new Set();
    function cut(id,x,y,z,r) {
        fracture??=createFracture(objects,renderer,motion,changed,.04);
        changed.clear();
        if (fracture.carve(id,{x:x/100,y:y/100,z:z/100},r/100)) {
            fracture.clearRoot(id);
            renderer?.hide(id);
            motion?.update(objects[id],[]);
            trace?.replace(id,[]);
        } else {
            if (!changed.has(id)) return false;
            trace?.replace(id,fracture.solid(id));
        }
        return true;
    }
    return {cut,clear(){fracture?.clear();}};
}

function createBreach(s) {
    const {objects}=s.world;
    const panels=panelCutter(objects,null,s.motion,s.trace);
    const cuts=s.v.cuts=[];
    function hit(id,[x,y,z],shot) {
        const o=objects[id];
        // The whitelist contains upright partitions only. Glass uses the
        // separate shatter path and the tower retains its full supports.
        if (o?.target?.kind!=='wall'||o.mat==='glass'||shot.cut||cuts.length>=128*5) return;
        // Do not turn peripheral pellets into extra explosions. The rear
        // skin of a thick wall can still block a low-tier breach.
        let radius=[8,7,7,12,10,8][shot.gun];
        if (shot.blast) {
            const [bx,by,bz,r]=shot.blast;
            if (Math.hypot(bx-x,by-y,bz-z)>.03) return;
            radius=Math.round(r*62);
        }
        const record=[id,Math.round(x*100),Math.round(y*100),Math.round(z*100),radius];
        if (panels.cut(...record)) {
            cuts.push(...record);
            shot.cut=true;
        }
    }
    return {hit};
}

// A complete snapshot repairs a skipped frame or a reconnect. Only new
// records trigger remeshing. Reusing the worker across games restores roots.
function createBreachReplay(objects,renderer,motion,trace) {
    const panels=panelCutter(objects,renderer,motion,trace);
    let applied=[];
    return function replay(cuts=[]) {
        if (applied.length>cuts.length||applied.some((n,j)=>n!==cuts[j])) {
            panels.clear();
            const roots=new Set();
            for (let i=0;i<applied.length;i+=5) roots.add(applied[i]);
            for (const id of roots) {
                renderer?.put(id,objects[id]);
                motion?.update(objects[id]);
                trace?.replace(id,objects[id].shapes);
            }
            applied=[];
        }
        if (cuts.length>applied.length) {
            for (let i=applied.length;i<cuts.length;i+=5)
                panels.cut(cuts[i],cuts[i+1],cuts[i+2],cuts[i+3],cuts[i+4]);
            applied=cuts.slice();
        }
    };
}
