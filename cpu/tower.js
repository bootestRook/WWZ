// The east annex is a 4x4 lattice on each of five floors. Only its exported
// parts participate. Original transforms stay immutable so reset is exact.
function createTower(list,R,renderer,motion,dust,remove,fragment,fracture){
    const cells=Array.from({length:80},(_,i)=>({i,ids:[],loose:false}));
    const fixed=new Map(), moving=new Set(), bodies=new Map();
    let sim,events,elapsed=0,rumble=0,impact=false,settled=false;
    const rubbleStart=21000;
    let nextPiece=rubbleStart;
    const live=id=>list[id].active!==false;
    const core=o=>o.part==='post'||o.part==='deck';
    for(let i=0;i<list.length;i++){
        const o=list[i];
        if(o.target?.kind!=='tower')continue;
        const c=cells[o.cell];
        c.ids.push(i);
        if(core(o))c[o.part]=i;
    }
    function box(size){
        return R.ColliderDesc.cuboid(...size.map(n=>n*.5-.012)).setFriction(.77);
    }
    function unpin(id){
        const colliders=fixed.get(id);
        if(!colliders)return;
        for(const col of colliders)sim.removeCollider(col,true);
        fixed.delete(id);
    }
    function refresh(id){
        if(!sim||!core(list[id]))return;
        unpin(id);
        if(!live(id))return;
        const pieces=fracture?.has(id)?fracture.solid(id).slice(0,16):[list[id]];
        const colliders=[];
        for(const {size,m} of pieces){
            if(Math.min(...size)>.025)colliders.push(sim.createCollider(box(size).setTranslation(...m.slice(9))));
        }
        fixed.set(id,colliders);
    }
    function setup(){
        sim=new R.World({x:0,y:-13,z:0});
        events=new R.EventQueue(true);
        sim.createCollider(R.ColliderDesc.cuboid(100,20,100).setTranslation(436,-20,-265));
        for(const c of cells){refresh(c.deck);refresh(c.post);}
        // Collide with nearby city boxes, but never send a damage event to them.
        for(const o of list){
            if(o.target||!o.shapes?.length)continue;
            for(const {m,size} of o.shapes){
                if(!size||m[10]<.1||m[4]!==1)continue;
                const [x,y,z]=m.slice(9),[w,h,d]=size;
                if(Math.abs(x-436)>33+w/2||Math.abs(z+265)>33+d/2||Math.min(w,h,d)<.12)continue;
                const angle=Math.atan2(m[2],m[0])*.5;
                sim.createCollider(box(size).setTranslation(x,y,z)
                    .setRotation({x:0,y:Math.sin(angle),z:0,w:Math.cos(angle)}));
            }
        }
    }
    function cut(id){
        unpin(id);
        remove(id);
    }
    function fractureFacade(hit,origin){
        // Use the closest point on each panel. A second hit can pass through
        // the opening. Never follow the ray into a neighbouring building.
        const signs=new Set();
        const glass=origin.part==='glass';
        const radius=fracture?(glass ? .95:core(origin)?1.32:1.16):(glass?1.55:2.15);
        const centre=[hit.x,hit.y,hit.z];
        for(const c of cells)for(const id of c.ids){
            const o=list[id];
            if(!live(id)||core(o))continue;
            const dx=Math.max(0,Math.abs(o.m[9]-hit.x)-o.size[0]*.5);
            const dy=Math.max(0,Math.abs(o.m[10]-hit.y)-o.size[1]*.5);
            const dz=Math.max(0,Math.abs(o.m[11]-hit.z)-o.size[2]*.5);
            const limit=radius*radius+(fracture?0:.3*Math.sin(13*id));
            if(dx*dx+dy*dy+dz*dz>limit&&id!==hit.id)continue;
            if(fracture){
                // Keep the rest of the window, including the lettering on a
                // sign. Tiny hardware wholly inside the cut needs no grid.
                const enclosed=o.size.every((w,j)=>Math.abs(o.m[9+j]-centre[j])+w*.5<radius*.57);
                if(enclosed||fracture.carve(id,hit,radius))cut(id);
                continue;
            }
            if(o.sign)signs.add(c);
            cut(id);
        }
        for(const c of signs)for(const id of c.ids)if(live(id)&&list[id].sign)cut(id);
    }
    function neighbors(i){
        const peers=[];
        if(i%4)peers.push(i-1);
        if(i%4<3)peers.push(i+1);
        if(i%16>=4)peers.push(i-4);
        if(i%16<12)peers.push(i+4);
        return peers;
    }
    function failure(origin){
        const base=origin.cell&~15,layer=cells.slice(base,base+16);
        // Redistribute the unsupported bay's live storeys through surviving
        // lateral links. Weaker links on a previously cut edge carry less.
        const broken=new Set([origin.cell]);
        const ties=neighbors(origin.cell).filter(i=>!cells[i].loose&&live(cells[i].post));
        let weight=1;
        for(let i=origin.cell+16;i<80&&!cells[i].loose;i+=16)weight++;
        for(const i of ties){
            const lost=neighbors(i).filter(n=>cells[n].loose).length;
            if(weight/ties.length>2-.38*lost)broken.add(i);
        }
        // A fragmented floor can no longer brace the upper frame against
        // overturning. Measure eccentricity about the original floor centre.
        let x=0,z=0,n=0;
        for(const c of layer)if(!c.loose&&!broken.has(c.i)){
            x+=(c.i%4)-1.5;z+=((c.i>>2)%4)-1.5;n++;
        }
        // Losing upper floors reduces the weight, but cannot restore the
        // lateral support of a ground-level edge with a lone surviving pier.
        const exposed=fracture&&base===0&&[[0,1,2,3],[12,13,14,15],[0,4,8,12],[3,7,11,15]]
            .some(edge=>edge.filter(i=>cells[i].loose||broken.has(i)).length>=3);
        const topple=exposed||n<9||Math.hypot(x,z)>.59*n;
        const group=[];
        for(const c of layer)if(!c.loose&&(topple||broken.has(c.i))){
            if(live(c.post))cut(c.post);
            for(let i=c.i;i<80;i+=16)if(!cells[i].loose)group.push(cells[i]);
        }
        return {group,topple};
    }
    function matrix({x,y,z,w}){
        return [1-2*(y*y+z*z),2*(x*y-z*w),2*(x*z+y*w),
                2*(x*y+z*w),1-2*(x*x+z*z),2*(y*z-x*w),
                2*(x*z-y*w),2*(y*z+x*w),1-2*(x*x+y*y)];
    }
    function transform(out,m,p,x,y,z){
        for(let i=0;i<9;i++)out[i]=m[i];
        out[9]=p.x+m[0]*x+m[1]*y+m[2]*z;
        out[10]=p.y+m[3]*x+m[4]*y+m[5]*z;
        out[11]=p.z+m[6]*x+m[7]*y+m[8]*z;
    }
    function part(id,size,offset,solid){
        const o=list[id],item={id:o.id,moving:true,m:new Array(12),mat:o.mat,color:o.color,mesh:'',size,shapes:[]};
        if(solid)item.shapes.push({size});
        return {id,offset,item};
    }
    function noise(i){
        const r=Math.sin((i+.3)*17.71)*37131.7;
        return r-Math.floor(r);
    }
    // Only the 80 original slabs and posts can produce these extra instances.
    // At most 25 runs per slab and 10 per post fit the 3000 reserved slots.
    function piece(id,size,offset,color,solid=false){
        const a=part(id,size,offset,solid);
        a.id=nextPiece++;
        a.item.id+='/'+a.id;
        a.item.fractured=true;
        a.item.color=color;
        return a;
    }
    function column(id,height,side){
        const o=list[id],s=o.size[0],half=s*.5;
        const parts=[piece(id,[s,height,s],[0,0,0],o.color,true)];
        const bar=Math.floor(noise(id+side)*4);
        for(let k=0;k<4;k++){
            const h=k===bar ? .21+.28*noise(id+3):.06+.14*noise(id+k);
            const w=k===bar ? .055:half;
            const x=k%2?half*.5:-half*.5,z=k<2?half*.5:-half*.5;
            const cap=piece(id,[w,h,w],[x,side*(height+h)*.5,z],
                k===bar?'#644839':k===1?'#b49c7e':'#c7b190');
            if(k===bar)cap.item.mat='metal';
            parts.push(cap);
        }
        return parts;
    }
    function body(desc,parts,whole,hull){
        const rb=sim.createRigidBody(desc.setLinearDamping(.19).setAngularDamping(.55));
        const b={rb,parts,whole};
        if(hull){
            sim.createCollider(box(hull),rb);
            if(!parts[0].item.shapes.length&&hull[1]>.2){
                const o=parts[0].item;
                b.proxy={...o,size:hull,m:new Array(12),shapes:[{size:hull}]};
            }
        }
        else for(const a of parts)if(a.item.shapes.length){
            const shape=box(a.item.size).setTranslation(...a.offset);
            if(whole)shape.setActiveEvents(R.ActiveEvents.COLLISION_EVENTS);
            const collider=sim.createCollider(shape,rb);
            if(whole&&fracture)collider.partId=a.id;
        }
        moving.add(b);bodies.set(rb.handle,b);
        sync(b);
    }
    function detach(group,hit){
        if(!sim)setup();
        // A full-width floor opens at its two expansion joints. Neighbouring
        // frames start flush but rotate about their own lost supports.
        if(fracture&&group.length>16){
            for(const corner of [0,2,8,10]){
                const frame=group.filter(c=>(c.i&10)===corner);
                if(frame.length)drop(frame,hit);
            }
        }else drop(group,hit);
        elapsed=0;settled=false;
    }
    function releaseCut(id){
        // A previously notched core can no longer carry its bay as one box.
        // Retain its largest actual runs on either side of the opening.
        const o=list[id],post=o.part==='post',axis=post?1:0;
        const runs=fracture.solid(id).slice(0,post?10:25);
        for(const side of [-1,1]){
            const pieces=[];
            for(const {m,size} of runs){
                const offset=m.slice(9).map((v,j)=>v-o.m[9+j]);
                if((offset[axis]<0?-1:1)!==side||Math.min(...size)<=.025)continue;
                pieces.push(piece(id,size,offset,o.color,true));
            }
            if(pieces.length)body(R.RigidBodyDesc.dynamic().setTranslation(...o.m.slice(9))
                .setLinvel(.74*side,-.6,.32).setAngvel({x:side*.48,y:0,z:-side*.74}),pieces,false);
        }
    }
    function drop(group,hit){
        const centre=[0,0,0];
        for(const c of group){
            const m=list[c.deck].m;
            for(let j=0;j<3;j++)centre[j]+=m[9+j]/group.length;
        }
        const pieces=[];
        let shards=0;
        for(const c of group){
            c.loose=true;
            const unbraced=!live(c.post);
            if(fracture&&unbraced&&c.post!==hit.id){
                // Expose the sheared foot and the crushed aggregate around it.
                const o=list[c.post],h=.42+.38*noise(c.i),[x,y,z]=o.m.slice(9);
                const parts=column(c.post,h,1);
                body(R.RigidBodyDesc.dynamic().setTranslation(x,y-o.size[1]*.5+h*.5,z),
                    parts,false,parts[0].item.size);
            }
            for(const id of c.ids){
                if(!live(id))continue;
                const o=list[id],offset=o.m.slice(9).map((v,i)=>v-centre[i]);
                const torn=fracture&&fracture.has(id);
                if(torn&&core(o))releaseCut(id);
                cut(id);
                if(torn)continue;
                // Non-structural infill below the first unsupported slab is
                // crushed in place. It cannot descend through the floor.
                if(unbraced&&!core(o)&&o.m[10]<list[c.deck].m[10]-1){
                    if(fracture&&o.shapes.length&&o.part==='trim'&&!o.sign){
                        const span=o.size[0]>o.size[2]?0:2,size=o.size.slice();
                        size[span]*=.42+.36*noise(id);
                        const p=part(id,size,[0,0,0],true);
                        p.item.fractured=true;
                        body(R.RigidBodyDesc.dynamic().setTranslation(...o.m.slice(9))
                            .setLinvel(Math.sin(id)*2,1,Math.cos(id)*2)
                            .setAngvel({x:Math.cos(id)*2,y:1,z:Math.sin(id)*2}),[p],false);
                    }
                    if(o.part==='glass'&&shards++<20){
                        fragment(...o.m.slice(9),o.color,o.size.map(n=>n*.38),
                            [Math.sin(id)*3,2,Math.cos(id)*3],2.2,0,!!fracture);
                    }
                    continue;
                }
                pieces.push(part(id,o.size,offset,core(o)));
            }
        }
        if(!pieces.some(a=>a.item.shapes.length))return;
        // Rotation depends on where support was lost. Gravity and contacts
        // determine how far the section turns before hitting another surface.
        const dx=(centre[0]+hit.x)*.5-436,dz=(centre[2]+hit.z)*.5+265;
        const r=Math.max(3,Math.hypot(dx,dz)),spin=group.length>16 ? .43 : .74;
        body(R.RigidBodyDesc.dynamic().setTranslation(...centre)
            .setLinvel(dx/r*1.65,-.3,dz/r*1.65)
            .setAngvel({x:spin*dz/r,y:0,z:-spin*dx/r}),pieces,true);
    }
    function sync(b){
        const m=matrix(b.rb.rotation()),p=b.rb.translation();
        if(b.proxy){
            const o=b.proxy;
            transform(o.m,m,p,0,0,0);o.shapes[0].m=o.m;
            motion.update(o);
        }
        for(const a of b.parts){
            const o=a.item;
            transform(o.m,m,p,...a.offset);
            if(a.turn){
                const [c,s]=a.turn;
                for(let i=0;i<9;i+=3){
                    o.m[i]=c*m[i]+s*m[i+2];
                    o.m[i+2]=c*m[i+2]-s*m[i];
                }
            }
            renderer.put(a.id,o);
            if(o.shapes.length){o.shapes[0].m=o.m;motion.update(o);}
        }
    }
    function erase(b){
        if(b.proxy){b.proxy.active=false;motion.update(b.proxy);}
        for(const a of b.parts){
            renderer.hide(a.id);
            if(a.item.shapes.length){a.item.active=false;motion.update(a.item);}
        }
    }
    // In the slab's own coordinates the crack follows the loaded edge. A
    // width changes in 1/8 m steps. Adjacent runs share a rigid body and
    // one average-width contact box shared by Rapier and the player.
    function shear(a,point,launch){
        const {id,item:o}=a,m=o.m,[w,h]=o.size,seed=list[id].cell*37;
        const dx=point.x-m[9],dy=point.y-m[10],dz=point.z-m[11];
        const u=dx*m[0]+dy*m[3]+dz*m[6],v=dx*m[2]+dy*m[5]+dz*m[8];
        const alongX=Math.abs(u)+noise(seed)>.5+Math.abs(v);
        const axis=(x,y,z)=>alongX?[x,y,z]:[z,y,x];
        const bias=Math.max(-.68,Math.min(.68,(alongX?u:v)*.32));
        const slope=(noise(seed+1)-.5)*.54,step=w/8;
        const cuts=Array.from({length:8},(_,j)=>{
            const mid=bias+(j-3.5)*step*slope+.64*(noise(seed+j+2)-.5);
            return Math.round(mid*8)*.125;
        });
        const third=point.speed>6||Math.hypot(u,v)<4;
        for(const side of [-1,1]){
            const branch=third&&side===(noise(seed+10)>.5?1:-1);
            const joint=branch?3+Math.floor(noise(seed+11)*3):8;
            for(let first=0;first<8;){
                const end=first===0?joint:8;
                let width=0;
                for(let j=first;j<end;j++)width+=w*.5-side*cuts[j]-.12;
                width/=end-first;
                const x=side*(w-width)*.5,z=((first+end)*.5-4)*step;
                const color=['#c5b496','#d2c1a0','#cdbc9e','#c3b499'][Math.floor(noise(seed+first+side+16)*4)];
                const parts=[];
                for(let j=first;j<end;j++){
                    const length=w*.5-side*cuts[j]-.06-.125*noise(seed+19+j+side);
                    const row=(j+.5-4)*step-z;
                    parts.push(piece(id,axis(length,h,step),axis(side*(w-length)*.5-x,0,row),color));
                    if(j===first||j===end-1){
                        parts.push(piece(id,axis(.16,h*.64,step*.66),
                            axis(side*(w*.5-length-.07)-x,-.041,row),'#a38e74'));
                    }
                    if(j===((first+end)>>1)){
                        const rod=piece(id,axis(.46,.047,.047),
                            axis(side*(w*.5-length-.19)-x,.036,row),'#69483a');
                        rod.item.mat='metal';parts.push(rod);
                    }
                }
                launch(a,parts,axis(x,0,z),axis(width,h,(end-first)*step),branch?1.8:1.24);
                first=end;
            }
        }
    }
    function panelling(panels,launch){
        // Retain the parts bolted to one spandrel in each bay. A sill carries
        // broken glass and frame stubs. Sign lettering follows its backing.
        const anchor=panels.find(a=>list[a.id].sign&&a.item.size[2]>.5&&list[a.id].shapes.length)
            ||panels.find(a=>list[a.id].mat==='wall'&&list[a.id].shapes.length)
            ||panels.find(a=>a.item.size[1]>.28&&Math.max(...a.item.size)>2.6);
        if(!anchor)return;
        const src=list[anchor.id],axis=src.size[0]>src.size[2]?0:2;
        const parts=[];
        for(const a of panels){
            const o=list[a.id],size=o.size.slice();
            const offset=a.offset.map((n,i)=>n-anchor.offset[i]);
            if(a!==anchor){
                if(src.sign){if(!o.sign)continue;}
                else{
                    if(o.sign||Math.abs(offset[axis])>.14||Math.abs(offset[2-axis])>.36)continue;
                    if(size[1]>1&&src.mat==='wall'){
                        const old=size[1];
                        size[1]*=.15+.53*noise(a.id);
                        offset[1]-=(old-size[1])*.5;
                    }else if(Math.abs(offset[1])>src.size[1]*.5+.18)continue;
                }
            }
            const p=part(a.id,size,offset,a===anchor);
            p.item.fractured=true;
            if(o.mat==='glow'){p.item.mat='metal';p.item.color='#c7b086';}
            parts.push(p);
        }
        launch(anchor,parts,[0,0,0],src.size,2.55);
        // Reuse retired infill IDs for a small loose clump. The chips move
        // together on one contact hull and remain after the dust clears.
        const gravel=[];
        for(const a of panels){
            if(parts.some(p=>p.id===a.id))continue;
            const id=a.id,r=.13+.37*noise(id),glass=list[id].mat==='glass';
            const angle=gravel.length*2.4+.41*noise(id-1);
            const d=(.16+.19*noise(id+4))*Math.sqrt(gravel.length);
            const h=r*(glass ? .12:.36+.48*noise(id+1));
            const chip=part(id,[r,h,(.4+.49*noise(id+2))*r],
                [Math.cos(angle)*d,(h-.16)*.5,Math.sin(angle)*d],false);
            chip.turn=[Math.cos(id),Math.sin(id)];
            chip.item.fractured=true;
            if(!glass&&id%4){
                chip.item.mat='concrete';
                chip.item.color=['#ac9b82','#cabb9d','#857665'][id%3];
            }
            gravel.push(chip);
            if(gravel.length===12)break;
        }
        if(gravel.length>=3){
            const dx=src.m[9]-436,dz=src.m[11]+265,r=Math.hypot(dx,dz)||1;
            const side=[dx/r,0,dz/r];
            launch(anchor,gravel,[side[0]*1.5,.45,side[2]*1.5],[1.08,.16,.94],2.4,side);
        }
    }
    function crush(b,parts,point){
        const q=b.rb.rotation(),spin=b.rb.angvel();
        const panels=new Map();
        let chips=0;
        function launch(a,bits,centre,hull,k,out){
            const m=a.item.m,p=[];
            transform(p,m,{x:m[9],y:m[10],z:m[11]},...centre);
            const [x,y,z]=p.slice(9),v=b.rb.velocityAtPoint({x,y,z});
            const rx=x-point.x,rz=z-point.z,r=Math.max(1,Math.hypot(rx,rz));
            const seed=a.id+centre[0]*9+centre[1]*11+centre[2]*7;
            const kick=k*(.6+noise(seed))*Math.min(1.9,point.speed*.22);
            const eject=out?4+noise(seed+3)*4:0;
            const desc=R.RigidBodyDesc.dynamic().setTranslation(x,y,z).setRotation(q)
                .setLinvel(v.x*.72+kick*rx/r+(out?eject*out[0]:0),Math.min(1.2,v.y*.5)+noise(seed+1)*k,
                           v.z*.72+kick*rz/r+(out?eject*out[2]:0))
                .setAngvel({x:spin.x*.64+Math.cos(seed)*k,y:Math.sin(seed*2)*.93,
                            z:spin.z*.64+Math.sin(seed)*k});
            body(desc,bits,false,hull);
        }
        for(const a of parts){
            const o=a.item,src=list[a.id],m=o.m;
            if(src.part==='deck')shear(a,point,launch);
            else if(src.part==='post'){
                const h=o.size[1],cut=h*(.31+.38*noise(a.id));
                for(const side of [-1,1]){
                    const height=(side>0?cut:h-cut)*.74-.25;
                    launch(a,column(a.id,height,side),[0,-side*(h*.74-height)*.5,0],
                        [o.size[0],height,o.size[2]],2.34);
                }
            }else{
                if(!panels.has(src.cell))panels.set(src.cell,[]);
                panels.get(src.cell).push(a);
            }
            if(chips>=36||(!core(src)&&src.part!=='glass'))continue;
            const [x,y,z]=m.slice(9),v=b.rb.velocityAtPoint({x,y,z});
            for(let j=0;j<3;j++){
                const d=.11+.27*noise(a.id+j);
                fragment(x,y,z,src.part==='glass'?'#7eafae':src.color,
                    [d,src.part==='glass'?d*.15:d*.73,d*.8],
                    [v.x+Math.sin(a.id+j*2)*4.6,1.3+3*noise(a.id-j),v.z+Math.cos(a.id+j*2)*4.6],2.36,0,src.part==='glass');
                chips++;
            }
        }
        for(const group of panels.values())panelling(group,launch);
    }
    function tier(src){
        const below=!src.sign&&src.m[10]<list[cells[src.cell].deck].m[10]-1;
        return (src.cell>>4)-(below?1:0);
    }
    function split(b,point){
        // Release each slab and column at its actual pose with inherited
        // velocity. Fine glazing and cladding become short-lived fragments.
        const q=b.rb.rotation(),spin=b.rb.angvel();
        erase(b);
        const bottom=fracture?point.level:Math.min(...b.parts.map(a=>list[a.id].cell>>4));
        const upper=[],lower=[],broken=[];
        let chips=0;
        const panels=new Set();
        let rim;
        for(const a of b.parts){
            const o=a.item,src=list[a.id];
            const [x,y,z]=o.m.slice(9);
            if(fracture){
                const floor=tier(src);
                if(floor===bottom){
                    broken.push(a);
                    if(src.part==='deck'&&(!rim||rim[10]>y))rim=o.m;
                }else (floor>bottom?upper:lower).push(part(a.id,o.size,a.offset,core(src)));
                continue;
            }
            // The impacted storey gives way first. Preserve the pose and
            // downward momentum of the upper section until its next contact.
            const above=(src.cell>>4)-bottom;
            if(above>=2||above===1&&src.m[10]>list[cells[src.cell].deck].m[10]-1){
                upper.push(part(a.id,o.size,a.offset,core(src)));
                continue;
            }
            const vel=b.rb.velocityAtPoint({x,y,z});
            // One exterior panel per bay can survive with the rubble.
            const panel=src.part==='trim'&&src.shapes.length&&
                (src.sign||!panels.has(src.cell))&&Math.max(...o.size)>2;
            if(panel)panels.add(src.cell);
            if(!core(src)&&!panel){
                if(chips<40&&Math.max(...o.size)>.8&&a.id%3===0){
                    const size=o.size.map(n=>Math.min(1.65,n));
                    fragment(x,y,z,o.color,size,[vel.x+(a.id%7)-3,vel.y,vel.z+(a.id%5)-2],3.2);
                    chips++;
                }
                continue;
            }
            const away=Math.max(1,Math.hypot(x-point.x,z-point.z));
            const post=src.part==='post',seed=src.cell*2.39;
            const s=post?2.6:panel?2.2:1;
            if(src.part==='deck'&&(!rim||rim[10]>y))rim=o.m;
            const spread=.85+s*(1.3+Math.sin(seed));
            const desc=R.RigidBodyDesc.dynamic().setTranslation(x,y,z).setRotation(q)
                .setLinvel(vel.x*.62+spread*(x-point.x)/away,Math.min(1,vel.y*.55),
                           vel.z*.62+spread*(z-point.z)/away)
                .setAngvel({x:spin.x+Math.cos(seed)*s,y:Math.sin(seed*2)*.6,z:spin.z+Math.sin(seed)*s});
            const size=post?[o.size[0],1.45+.45*Math.sin(seed),o.size[2]]:o.size;
            body(desc,[part(a.id,size,[0,0,0],true)],false);
        }
        if(fracture)crush(b,broken,point);
        for(const section of [upper,lower])if(section.some(a=>a.item.shapes.length)){
            const p=b.rb.translation(),v=b.rb.linvel();
            let rotation=spin;
            if(fracture){
                const torque=section===upper ? .051:-.044;
                const dx=p.x-point.x,dz=p.z-point.z;
                rotation={x:spin.x*.72-torque*dz,y:spin.y*.64,z:spin.z*.72+torque*dx};
            }
            body(R.RigidBodyDesc.dynamic().setTranslation(p.x,p.y,p.z).setRotation(q)
                .setLinvel(v.x,b.speed*.67,v.z).setAngvel(rotation),section,true);
        }
        bodies.delete(b.rb.handle);moving.delete(b);sim.removeRigidBody(b.rb);
        dust.emit(point.x,point.y,point.z,1.85);
        if(rim){
            const dx=rim[9]-436,dz=rim[11]+265,len=Math.max(1,Math.hypot(dx,dz));
            dust.emit(rim[9]+dx/len*3.3,rim[10],rim[11]+dz/len*3.3,1.95);
        }
        if(!rumble){impact=true;rumble=.35;}
    }
    function step(dt){
        if(!moving.size)return;
        elapsed+=dt;rumble=Math.max(0,rumble-dt);
        for(const b of moving)if(b.whole)b.speed=b.rb.linvel().y;
        sim.step(events);
        const breaks=new Map();
        events.drainCollisionEvents((one,two,began)=>{
            if(!began)return;
            for(const handle of [one,two]){
                const col=sim.getCollider(handle),b=bodies.get(col?.parent()?.handle);
                if(!b?.whole)continue;
                if(!fracture){
                    if(b.speed<=-3.1&&!breaks.has(b))breaks.set(b,col.translation());
                    continue;
                }
                if(b.speed> -2.5)continue;
                const other=sim.getCollider(handle===one?two:one);
                if(!other)continue;
                sim.contactPair(col,other,(manifold,flipped)=>{
                    if(!manifold.numSolverContacts())return;
                    const p=manifold.solverContactPoint(0),n=manifold.normal();
                    if((flipped?n.y:-n.y)<.3)return;
                    const v=b.rb.velocityAtPoint(p);
                    const speed=Math.abs(n.x*v.x+n.y*Math.min(v.y,b.speed)+n.z*v.z);
                    if(speed<2.65||speed<=(breaks.get(b)?.speed||0))return;
                    breaks.set(b,{x:p.x,y:p.y,z:p.z,speed,level:tier(list[col.partId])});
                });
            }
        });
        let done=true;
        for(const b of moving){
            if(!b.rb.isSleeping()){sync(b);done=false;}
        }
        for(const [b,point] of breaks)split(b,point);
        if(Math.floor(elapsed*15)!==Math.floor((elapsed-dt)*15))renderer.dirty();
        // Dense stacks can keep wobbling after visual rest. Freeze the pile,
        // but allow a later fall to wake it and push it again.
        if((done||elapsed>8)&&!breaks.size){
            for(const b of moving){sync(b);b.rb.sleep();}
            renderer.dirty();settled=true;elapsed=-1;
        }
    }
    function strike(hit){
        const o=list[hit.id];
        fractureFacade(hit,o);
        dust.emit(hit.x,hit.y,hit.z,core(o) ? .95 : .47);
        if(!core(o))return o.target.name+'　/　局部破损';
        cut(hit.id);
        const {group,topple}=failure(o);
        detach(group,hit);
        return o.target.name+'　/　'+(topple?'楼体失稳':'局部坍塌');
    }
    function restore(){
        for(const b of moving)erase(b);
        moving.clear();bodies.clear();fixed.clear();
        if(sim){sim.free();events.free();sim=null;}
        for(const c of cells)c.loose=false;
        elapsed=rumble=0;impact=settled=false;nextPiece=rubbleStart;
    }
    function rubble(){
        const result=[];
        for(const b of moving){
            if(b.proxy)result.push(b.proxy);
            for(const a of b.parts)if(a.item.shapes.length&&a.item.m)result.push(a.item);
        }
        return result;
    }
    return {strike,restore,rubble,refresh,step(dt){if(elapsed>=0)step(dt);},
        get moving(){return moving.size>0&&elapsed>=0;},
        get settled(){const v=settled;settled=false;return v;},
        get impact(){const v=impact;impact=false;return v;}};
}
