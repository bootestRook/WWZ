// The inspection build reserves 20,000+ for debris. Larger street scenes
// start their surviving panel runs immediately after the last static ID.
const voxelStart=24000,voxelEnd=64000;

function createFracture(list,renderer,motion,changed,stonePitch=.02){
    const first=Math.max(voxelStart,list.length);
    const roots=new Map(),owners=new Int32Array(voxelEnd-first).fill(-1);
    const free=[];
    let next=first,limited=false;
    const available=()=>voxelEnd-next+free.length;

    // All breakable wall and annex boxes in the exported level are axis-aligned.
    // Scan the broad face in centimetres. Across the thickness, preserve
    // independent layers so a grazing strike can chip only the front skin.
    function panel(o,point){
        const s=o.size;
        let w=s.indexOf(Math.min(...s));
        if(o.part==='post')w=Math.abs(point[0])>Math.abs(point[2])?0:2;
        const v=w===1?2:1,u=3-w-v,glass=o.mat==='glass';
        const pitch=(glass?.0125:stonePitch)*(available()<6000?2:1);
        const width=Math.ceil(s[u]/pitch),height=Math.ceil(s[v]/pitch);
        const depth=Math.min(10,Math.ceil(s[w]/(glass?.12:.085)));
        return {u,v,w,glass,width,height,depth,dx:s[u]/width,dy:s[v]/height,dz:s[w]/depth,
            rows:Array(height*depth).fill([0,width]),ids:[],map:[],count:width*height*depth};
    }
    // A deterministic angular profile gives glazing long radial splinters,
    // while aggregate spalling has shorter, more irregular breaks.
    function carveRows(a,point,r,seed){
        const {u,v,w,width,height,depth,dx,dy,dz,glass}=a;
        const x=point[u]+width*dx*.5,y=point[v]+height*dy*.5,z=point[w]+depth*dz*.5;
        const i0=Math.max(0,Math.floor((x-1.5*r)/dx)),i1=Math.min(width,Math.ceil((x+1.5*r)/dx));
        const j0=Math.max(0,Math.floor((y-1.5*r)/dy)),j1=Math.min(height,Math.ceil((y+1.5*r)/dy));
        if(i0>=i1||j0>=j1)return;
        const n=glass?32:48,edge=new Float32Array(n+1);
        for(let i=0;i<n;i++){
            seed=(Math.imul(seed,1664525)+1013904223)>>>0;
            edge[i]=glass?.72+(i%3===0?.68:.27)*seed/4294967296:.87+.22*seed/4294967296;
        }
        edge[n]=edge[0];
        const distance=new Float32Array((i1-i0)*(j1-j0));
        for(let j=j0,k=0;j<j1;j++){
            const b=(j+.5)*dy-y;
            for(let i=i0;i<i1;i++,k++){
                const f=(i+.5)*dx-x;
                const angle=(Math.atan2(b,f)+Math.PI)*(n/(2*Math.PI)),s=Math.min(n-1,angle|0);
                const wave=edge[s]+(angle-s)*(edge[s+1]-edge[s]);
                // Two scales of stone grain, locked to the panel.
                const grain=glass?0:.036*Math.sin(i*.77+j*.45)+.028*Math.cos(j*1.97-i*1.73);
                const t=r*wave+grain*Math.min(1,r*3);
                distance[k]=(f*f+b*b)/(t*t);
            }
        }
        for(let layer=0;layer<depth;layer++){
            const d=((layer+.5)*dz-z)/r;
            const threshold=1-d*d*(glass?.28:.77)+.023*Math.sin(layer*5.14);
            if(threshold<=0)continue;
            for(let j=j0;j<j1;j++){
                const row=layer*height+j,old=a.rows[row],line=(j-j0)*(i1-i0)-i0;
                let out;
                for(let k=0;k<old.length;k+=2){
                    let start=old[k];
                    const end=old[k+1];
                    for(let i=Math.max(start,i0);i<Math.min(end,i1);i++){
                        if(distance[line+i]>=threshold)continue;
                        if(!out)out=old.slice(0,k);
                        if(start<i)out.push(start,i);
                        start=i+1;
                    }
                    if(out&&start<end)out.push(start,end);
                }
                if(out)a.rows[row]=out;
            }
        }
    }

    // Nodes are maximal occupied horizontal intervals. Touching intervals
    // in adjacent rows or depth layers belong to one solid. Diagonal contact
    // alone is not support. The bottom and the frame anchor the surviving rim.
    function connected(a,post){
        const {width,height,rows}=a;
        const offset=new Int32Array(rows.length);
        let n=1;
        for(let j=0;j<rows.length;j++){offset[j]=n;n+=rows[j].length/2;}
        const parent=Int32Array.from({length:n},(_,i)=>i);
        function find(i){
            while(i!==parent[i]){parent[i]=parent[parent[i]];i=parent[i];}
            return i;
        }
        function join(i,j){
            const l=rows[i],r=rows[j];
            for(let x=0,y=0;x<l.length&&y<r.length;){
                if(l[x]<r[y+1]&&l[x+1]>r[y]){
                    const b=find(offset[i]+(x>>1)),c=find(offset[j]+(y>>1));
                    parent[Math.max(b,c)]=Math.min(b,c);
                }
                if(l[x+1]<r[y+1])x+=2;else y+=2;
            }
        }
        for(let j=0;j<rows.length;j++){
            const row=rows[j],y=j%height;
            for(let k=0;k<row.length;k+=2){
                if(y===0||y===height-1||(!post&&(row[k]===0||row[k+1]===width)))parent[offset[j]+(k>>1)]=0;
            }
            if(y)join(j,j-1);
            if(j>=height)join(j,j-height);
        }
        const section=new Int32Array(height);
        a.count=0;
        for(let j=0;j<rows.length;j++){
            const row=rows[j];
            let keep;
            for(let k=0;k<row.length;k+=2){
                if(find(offset[j]+(k>>1))!==0){
                    if(!keep)keep=row.slice(0,k);
                    continue;
                }
                if(keep)keep.push(row[k],row[k+1]);
                const length=row[k+1]-row[k];
                section[j%height]+=length;
                a.count+=length;
            }
            if(keep)rows[j]=keep;
        }
        return post&&section.some(x=>x<width*a.depth*.25);
    }
    // Merge equal spans along Y then across layers. An untouched section of
    // wall takes one box, regardless of its area. Adjacent boxes share planes.
    function mesh(a){
        const boxes=[],{width,height,depth,rows}=a;
        let last=new Map();
        for(let z=0;z<depth;z++){
            const strips=[],current=new Map();
            let prev=new Map();
            for(let y=0;y<height;y++){
                const row=rows[z*height+y],line=new Map();
                for(let k=0;k<row.length;k+=2){
                    const key=row[k]*(width+1)+row[k+1];
                    let box=prev.get(key);
                    if(box)box[4]++;
                    else{
                        box=[row[k],y,z,row[k+1],y+1,z+1];
                        strips.push(box);
                    }
                    line.set(key,box);
                }
                prev=line;
            }
            for(const box of strips){
                const key=((box[0]*(width+1)+box[3])*(height+1)+box[1])*(height+1)+box[4];
                const back=last.get(key);
                if(back)back[5]++;
                else boxes.push(box);
                current.set(key,back||box);
            }
            last=current;
        }
        return boxes;
    }
    function release(a){
        for(const id of a.ids){
            renderer?.hide(id);owners[id-first]=-1;free.push(id);
        }
        a.ids.length=0;
    }
    function clearRoot(id){
        const a=roots.get(id);
        if(!a)return;
        release(a);roots.delete(id);
    }
    function carve(id,hit,r){
        const o=list[id],s=o.size,m=o.m;
        const point=[hit.x-m[9],hit.y-m[10],hit.z-m[11]];
        const prev=roots.get(id);
        const a=prev?{...prev,rows:prev.rows.slice()}:panel(o,point);
        const before=a.count;
        carveRows(a,point,r,id*1171+before);
        const severed=connected(a,o.part==='post');
        if(before===a.count)return false;
        if(severed||a.count<Math.max(2,a.width*a.height*a.depth*.012))return true;
        const boxes=mesh(a);
        if(boxes.length>available()+a.ids.length){limited=true;return false;}
        if(prev)release(prev);
        const {u,v,w,dx,dy,dz}=a;
        const shapes=[];
        a.map=[];
        // Keep the outer stress lines when deepening the same crater.
        if(!prev||Math.hypot(point[u]-a.impact[u],point[v]-a.impact[v])>r*.55||
                Math.abs(point[w])>s[w]*.5-.025||a.radius!==r){
            a.impact=point;a.radius=r;
            renderer?.strike(id,point,r);
        }
        renderer?.hide(id);changed.add(id);
        for(const b of boxes){
            const slot=free.pop()??next++,p=m.slice(),size=[0,0,0];
            p[9+u]+=(b[0]+b[3])*dx*.5-s[u]*.5;
            p[9+v]+=(b[1]+b[4])*dy*.5-s[v]*.5;
            p[9+w]+=(b[2]+b[5])*dz*.5-s[w]*.5;
            size[u]=(b[3]-b[0])*dx;size[v]=(b[4]-b[1])*dy;size[w]=(b[5]-b[2])*dz;
            a.ids.push(slot);owners[slot-first]=id;
            renderer?.parent(slot,id);
            renderer?.put(slot,{...o,m:p,size});
            if(o.shapes.length){
                shapes.push({m:p,size});
                if(p[10]-size[1]*.5<1.5&&p[10]+size[1]*.5>1.5&&Math.max(size[0],size[2])>.08)
                    a.map.push({id:o.id,mat:o.mat,layer:o.layer,m:p,size});
            }
        }
        // Keep the root's exported shape immutable for reset. The motion
        // index keys by object identity and snapshots each local shape.
        motion?.update(o,shapes);
        const volume=b=>b.size[0]*b.size[1]*b.size[2];
        a.shapes=shapes.sort((l,r)=>volume(r)-volume(l));
        roots.set(id,a);
        return false;
    }
    function clear(){
        for(const id of roots.keys())clearRoot(id);
        next=first;free.length=0;limited=false;
    }
    function owner(id){return id>=first?owners[id-first]:id;}
    return {carve,clear,clearRoot,owner,has:id=>roots.has(id),solid:id=>roots.get(id).shapes,
        get limited(){const result=limited;limited=false;return result;},
        plan:()=>Array.from(roots.values()).flatMap(a=>a.map)};
}
