// Probe with the actual player capsule. A clear eye ray alone can cross
// railings, atrium voids and gaps between two disconnected roofs.
function respawnPoint(s,p,random){
    const base=inStronghold(p), angle=random()*Math.PI*2;
    const threats=s.horde.near(p.x,p.z,30).concat(s.v.acid);
    const floor=s.trace(p.x,p.y+.12,p.z,0,-1,0,48);
    // A player can die during a jump. Start at the surface below their feet.
    const start={x:p.x,y:floor<48?p.y+.12-floor:p.y,z:p.z};
    let best=start,score=-Infinity;
    for(let i=0;i<24;i++){
        const probe={...start,yaw:angle+i*2.4,grounded:true};
        // Sprint for 11–34 steps of 1/15 s, about 6–22 metres. The motion
        // controller subdivides each step and handles stairs and slopes.
        const steps=11+Math.floor(random()*24);
        let x=start.x,y=start.y,z=start.z;
        for(let j=0;j<steps;j++){
            s.motion.step(probe,1/15,1,0,true,false);
            if(!probe.grounded || inStronghold(probe)!==base || Math.abs(probe.y-start.y)>1.8 ||
                Math.hypot(probe.x-x,probe.z-z)<.01)break;
            ({x,y,z}=probe);
        }
        const d=Math.hypot(x-p.x,z-p.z);
        if(d<.1 || d>22 || s.trace(x,y+.2,z,0,-1,0,.5)>.3)continue;
        if(s.v.players.some(q=>q!==p && q.hp>0 && Math.abs(q.y-y)<2 && Math.hypot(q.x-x,q.z-z)<2))continue;
        // A running capsule can brush two adjacent props. Require it to
        // remain grounded and stationary with the respawn velocity of zero.
        const check={x,y,z,yaw:0,grounded:true};
        s.motion.step(check,1/60,0,0,false,false);
        if(!check.grounded || Math.hypot(check.x-x,check.y-y,check.z-z)>.005)continue;
        let space=8;
        for(const e of threats)if(Math.abs(e.y-y)<2)
            space=Math.min(space,Math.hypot(e.x-x,e.z-z)-(e.r||0));
        if(d>=6 && space===8)return {x,y,z};
        // In a tight room or a surrounded street prefer the safest reachable
        // landing, even if it is only a few steps from the body.
        const rating=space+Math.min(d,6)*.25;
        if(rating>score){best={x,y,z};score=rating;}
    }
    return best;
}
