// Permission belongs to a specific exported instance, never to its material or mesh.
function createBreakage(world, renderer, motion, rapier, dust) {
    const list=world.objects;
    const allowed=new Map();
    const fx=[], changed=new Set(), blocks=new Map();
    const originalCount=list.length, limit=renderer.gpu?256:64, fxStart=20000;
    const fracture=renderer.gpu?createFracture(list,renderer,motion,changed):null;
    const free=Array.from({length:limit},(_,i)=>fxStart+i);
    for(let i=0;i<originalCount;i++) if(list[i].target)allowed.set(i,i);
    const jitter=()=>Math.random()*2-1;
    function hide(i){
        fracture?.clearRoot(i);
        const o=list[i];
        o.active=false;
        renderer.hide(i);
        motion.update(o);
    }
    const tower=createTower(list,rapier,renderer,motion,dust,i=>{
        hide(i);
        changed.add(i);
    },fragment,fracture);
    // Debris is visual-only. Resting pieces flatten into a short-lived rubble
    // layer, so they cannot permanently block a route or trigger another break.
    function fragment(x,y,z,color,size,velocity,life,wait=0,glass=false){
        const slot=free.length?free.pop():fx.shift().slot;
        fx.push({slot,x,y,z,color,size,velocity,life,glass,t:-wait,a:jitter(),spin:3*jitter()});
    }
    function chips(hit,color,glass,n,fine){
        for(let j=0;j<n;j++){
            const s=(.025+Math.random()**2*.21)*(fine?.56:1),spread=fine?.17:.45;
            const c=glass?(j%2?'#bcf4f4':'#68b3bd'):(j%3?color:'#978c78');
            fragment(hit.x+jitter()*spread,hit.y+jitter()*spread,hit.z+jitter()*spread,c,
                [s,glass?s*.14:s*.63,s*.68],[jitter()*5,1+Math.random()*4,jitter()*5],1.35+Math.random()*1.5,0,glass);
        }
    }
    function step(dt) {
        tower.step(dt);
        dust.step(dt);
        for(let j=fx.length-1;j>=0;j--){
            const b=fx[j],v=b.velocity;
            b.t+=dt;
            if(b.t<0){
                renderer.put(b.slot,{color:b.color,size:b.size,m:[1,0,0,0,1,0,0,0,1,b.x,b.y,b.z]},true);
                continue;
            }
            if(b.t>=b.life){
                renderer.hide(b.slot);
                free.push(b.slot);
                fx.splice(j,1);continue;
            }
            const k=Math.min(1,(b.life-b.t)*2.5);
            v[1]-=18*dt;
            b.x+=v[0]*dt;b.y+=v[1]*dt;b.z+=v[2]*dt;
            b.a+=b.spin*dt;
            const floor=.026+b.size[1]*.5*k;
            if(b.y<=floor){
                b.y=floor;v[1]=Math.abs(v[1])*.24;
                v[0]*=.61;v[2]*=.61;b.spin*=.55;
            }
            const c=Math.cos(b.a),s=Math.sin(b.a),r=Math.min(1,Math.max(0,b.y-floor));
            const q=Math.sin(b.a*r),t=Math.cos(b.a*r);
            renderer.put(b.slot,{color:b.color,size:b.size.map(x=>x*k),fractured:!!fracture,mat:b.glass?'glass':'',
                m:[c,s*q,s*t,0,t,-q,-s,c*q,c*t,b.x,b.y,b.z]},true);
        }
    }
    function divide(root) {
        const o=list[root], size=o.size;
        const axis=size[0]>size[2]?0:2;
        const nx=Math.ceil(size[axis]/.52),ny=Math.ceil(size[1]/.5);
        const w=size[axis]/nx,h=size[1]/ny;
        const ids=[];
        hide(root);
        for(let r=0;r<ny;r++)for(let col=0;col<nx;col++){
            const m=o.m.slice(),dims=o.size.slice();
            dims[axis]=w;dims[1]=h;
            m[9+axis]+=(col+.5-nx*.5)*w;m[10]+=(r+.5-ny*.5)*h;
            const item={...o,id:o.id+'/'+r+'_'+col,m,size:dims,active:true,shapes:[{m,size:dims}]};
            const i=list.length;
            ids.push(i);list.push(item);allowed.set(i,root);
            renderer.put(i,item);motion.update(item);
        }
        const grid={axis,nx,ny,ids};
        blocks.set(root,grid);
        return grid;
    }
    function breach(root,hit,glass){
        const {axis,nx,ny,ids}=blocks.get(root)||divide(root);
        const u=axis===0?hit.x:hit.z;
        // Cut a continuous opening all the way through the slab. Follow-up
        // impacts can widen it. A fragment must still connect to the frame.
        const supported=new Set(),queue=[];
        for(let j=0;j<ids.length;j++){
            const i=ids[j],o=list[i];
            if(o.active===false)continue;
            const a=o.m[9+axis]-u, b=o.m[10]-Math.max(1.26,hit.y-.27);
            const radius=glass?2:1.67;
            if(a*a*1.44+b*b<radius*radius+.21*Math.sin(j*13.7)){
                hide(i);
            }else if(j<nx || j%nx===0 || j%nx===nx-1){
                queue.push(j);supported.add(j);
            }
        }
        for(let k=0;k<queue.length;k++){
            const j=queue[k];
            for(const z of [j-nx,j+nx,j-1,j+1]){
                if(z<0||z>=nx*ny||supported.has(z)||list[ids[z]].active===false)continue;
                if(Math.abs(j-z)===1&&Math.floor(j/nx)!==Math.floor(z/nx))continue;
                supported.add(z);queue.push(z);
            }
        }
        for(let j=0;j<ids.length;j++){
            const i=ids[j],o=list[i];
            if(o.active!==false&&!supported.has(j)){
                hide(i);
                fragment(...o.m.slice(9),o.color,o.size,[jitter(),0,jitter()],2.7);
            }
        }
    }
    function collapse(root) {
        const group=list[root].target.group;
        for(const [index,parent] of allowed){
            const o=list[index];
            if(index!==parent||o.active===false||o.target.group!==group)continue;
            if(o.size[1]<1) {
                const [w,h,d]=o.size;
                for(let ix=0;ix<9;ix++)for(let iz=0;iz<3;iz++){
                    const x=(ix-4)*w/9,z=(iz-1)*d/3;
                    fragment(o.m[9]+x,o.m[10],o.m[11]+z,o.color,[w/9,h,d/3],
                        [x*.17,0,z*.35],4.6+Math.random(),.08+.034*Math.abs(x));
                    const piece=fx.at(-1);
                    piece.a=0;piece.spin=jitter()*.82;
                }
            }else if(o.mat!=='glass'){
                for(let j=0;j<4;j++)fragment(o.m[9],j+1,o.m[11],o.color,[1.35,1,1.6],[jitter(),0,jitter()],4);
            }
            hide(index);changed.add(index);
        }
    }
    function aim(hit){
        if(!hit)return null;
        const id=fracture?fracture.owner(hit.id):hit.id;
        if(!allowed.has(id)||list[id].active===false)return null;
        const target=list[allowed.get(id)].target;
        return hit.d<=(target.kind==='tower'?55:14)?target:null;
    }
    function strike(hit,fine=false) {
        const target=aim(hit);
        if(!target)return;
        if(fracture)hit={...hit,id:fracture.owner(hit.id)};
        const root=allowed.get(hit.id),o=list[root],glass=o.mat==='glass';
        let message;
        if(fine){
            if(!fracture||!(target.kind==='wall'||target.kind==='tower'))return;
            const gone=fracture.carve(root,hit,glass?.39:.325);
            if(gone&&(o.part==='post'||o.part==='deck'))message=tower.strike(hit);
            else{
                if(gone)hide(root);
                else if(o.part==='post'||o.part==='deck')tower.refresh(root);
                if(!glass)dust.emit(hit.x,hit.y,hit.z,.27);
                message=target.name+(gone?'　/　断裂':'　/　局部开凿');
            }
        }else if(target.kind==='tower')message=tower.strike(hit);
        else if(fracture&&target.kind==='wall'){
            const center={...hit,y:Math.max(1.24,hit.y-.25)};
            if(fracture.carve(root,center,glass?2.10:1.93))hide(root);
            else message=target.name+'　/　开口';
            if(!glass)dust.emit(hit.x,hit.y,hit.z,.85);
        }
        else if(target.kind==='wall')breach(root,hit,glass);
        else if(target.kind==='shed'&&(glass||o.size[1]<1))collapse(root);
        else hide(root);
        if(fracture?.limited){
            message='断面数量已达上限　/　X 复原';
            if(o.active!==false&&!fracture.has(root))return {kind:target.kind,glass,name:target.name,message};
        }
        if(!fracture||o.active===false)changed.add(root);
        chips(hit,o.color||'#a9947a',glass,fine?24:target.kind==='shed'?21:fracture?88:32,fine);
        renderer.dirty();
        return {kind:target.kind,glass,name:target.name,message};
    }
    function restore(){
        tower.restore();dust.clear();fracture?.clear();
        for(const b of fx){renderer.hide(b.slot);free.push(b.slot);}
        fx.length=0;
        for(let i=originalCount;i<list.length;i++){
            hide(i);allowed.delete(i);
        }
        list.length=originalCount;
        for(const i of changed){
            list[i].active=true;renderer.put(i,list[i]);motion.update(list[i]);
        }
        renderer.dirty();blocks.clear();changed.clear();
    }
    function changes(){
        // Send only non-original geometry and the few touched IDs to the plan.
        const extra=fracture?fracture.plan():list.slice(originalCount).filter(o=>o.active!==false);
        return {hidden:Array.from(changed),extra:extra.concat(tower.rubble())};
    }
    return {step,aim,strike,restore,changes,get moving(){return fx.length>0||tower.moving||dust.moving;},
            get impact(){return tower.impact;},get settled(){return tower.settled;}};
}
