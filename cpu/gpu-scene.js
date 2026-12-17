// Immutable geometry is shared by every instance. The instance index is also
// the ID used by break.js, including after parts start moving or are restored.
function uploadGPU(device, data, usage, label) {
    const buffer=device.createBuffer({size:data.byteLength,usage:usage|GPUBufferUsage.COPY_DST,label});
    device.queue.writeBuffer(buffer,0,data);
    return buffer;
}
function cityGeometry(device,{geometry,initial}) {
    const maxObjects=voxelEnd, stride=20;
    const faceCount=geometry.reduce((n,g)=>n+g.f,0);
    if(faceCount>1<<24)throw Error('场景模型面数超出可见面编号范围');
    const vertices=new Float32Array(faceCount*3*4);
    const normals=new Float32Array(faceCount*4);
    const curved=new Set();
    for(let i=0;i<initial.length;i+=19){
        if(((initial[i+2]>>10)&15)===14 && initial[i+1]>0)curved.add(initial[i+1]);
    }
    let face=0;
    const meshes=geometry.map(({n,f,stage,name},meshIndex)=>{
        const first=face*3;
        let lx=Infinity,ly=Infinity,lz=Infinity,hx=-Infinity,hy=-Infinity,hz=-Infinity;
        for(let i=0;i<3*n;i+=3){
            lx=Math.min(lx,stage[i]);hx=Math.max(hx,stage[i]);
            ly=Math.min(ly,stage[i+1]);hy=Math.max(hy,stage[i+1]);
            lz=Math.min(lz,stage[i+2]);hz=Math.max(hz,stage[i+2]);
        }
        for(let t=0;t<f;t++,face++){
            const j=3*n+t*4;
            for(let k=0;k<3;k++){
                const p=stage[j+k]*3,b=face*12+k*4;
                vertices[b]=stage[p];vertices[b+1]=stage[p+1];vertices[b+2]=stage[p+2];
                vertices[b+3]=stage[j+3];
            }
            // Clockwise model winding, with one flat normal per triangle.
            const i=face*12;
            const x=vertices[i+8]-vertices[i],y=vertices[i+9]-vertices[i+1],z=vertices[i+10]-vertices[i+2];
            const a=vertices[i+4]-vertices[i],b=vertices[i+5]-vertices[i+1],c=vertices[i+6]-vertices[i+2];
            const nx=y*c-z*b,ny=z*a-x*c,nz=x*b-y*a,l=Math.hypot(nx,ny,nz)||1;
            normals[face*4]=nx/l;normals[face*4+1]=ny/l;normals[face*4+2]=nz/l;
            normals[face*4+3]=name.startsWith('Leaves')?t%2:stage[j+3];
        }
        // The spare float in the face table holds paint colour. Use the
        // former vertex colour for a smooth normal, with hard panel breaks.
        if(curved.has(meshIndex)){
            const joins=Array.from({length:n},()=>[]);
            for(let t=0;t<f;t++)for(let k=0;k<3;k++)
                joins[stage[3*n+4*t+k]].push((first/3+t)*4);
            const oct=v=>Math.round(127.5*(v+1));
            for(let t=0;t<f;t++){
                const j=3*n+t*4,i=4*(first/3+t);
                const nx=normals[i],ny=normals[i+1],nz=normals[i+2];
                for(let k=0;k<3;k++){
                    let x=nx,y=ny,z=nz;
                    for(const h of joins[stage[j+k]]){
                        if(h===i || normals[h+3]!==normals[i+3])continue;
                        if(nx*normals[h]+ny*normals[h+1]+nz*normals[h+2]<.68)continue;
                        x+=normals[h];y+=normals[h+1];z+=normals[h+2];
                    }
                    const il=1/(Math.hypot(x,y,z)||1);
                    vertices[4*(first+3*t+k)+3]=oct(x*il)|(oct(y*il)<<8)|(oct(z*il)<<16);
                }
            }
        }
        return {first,count:f*3,leaf:name.startsWith('Leaves'),x:(lx+hx)*.5,y:(ly+hy)*.5,z:(lz+hz)*.5,
            w:hx-lx,h:hy-ly,d:hz-lz,bin:[]};
    });
    // Keep opaque models first. The city depth buffer can reject concealed
    // leaves before the cutout pass samples their textures.
    const drawOrder=meshes.slice().sort((a,b)=>a.leaf-b.leaf);
    const vertex=uploadGPU(device,vertices,GPUBufferUsage.VERTEX,'Shared model vertices');
    const normal=uploadGPU(device,normals,GPUBufferUsage.STORAGE,'Local normals');
    const data=new Float32Array(maxObjects*stride);
    const objects=device.createBuffer({size:data.byteLength,usage:GPUBufferUsage.STORAGE|GPUBufferUsage.COPY_DST,label:'City transforms'});
    const impacts=device.createBuffer({size:initial.length/19*16,usage:GPUBufferUsage.STORAGE|GPUBufferUsage.COPY_DST,label:'Panel strikes'});
    const model=new Int32Array(maxObjects).fill(-1), sphere=new Float32Array(maxObjects*4);
    const dirty=new Uint8Array(Math.ceil(maxObjects/32));
    let end=0;
    // Only the projections of newly placed and retired solids can change
    // the static shadow map. Express the bounds in sun-space metres.
    function apply(edits){
        let left=Infinity,right=-Infinity,top=Infinity,bottom=-Infinity,dynamic=false;
        function changed(id){
            const off=id*stride,i=id*4;
            if(data[off+11]){
                if(!(data[off+3]&8))dynamic=true;
                return;
            }
            const x=sphere[i]+.64*sphere[i+1],z=sphere[i+2]-.49*sphere[i+1];
            const r=sphere[i+3]*1.20+.12;
            left=Math.min(left,x-r);right=Math.max(right,x+r);
            top=Math.min(top,z-r);bottom=Math.max(bottom,z+r);
        }
        for(let i=0;i<edits.length;i+=19){
            const id=edits[i], key=edits[i+1], off=id*stride;
            if(id>=maxObjects)throw Error('场景对象超出容量');
            if(model[id]>=0)changed(id);
            model[id]=key;
            if(key<0)continue;
            const m=meshes[key],flags=edits[i+2]|0;
            const moving=flags&(32768|8);
            const x=edits[i+13],y=edits[i+14],z=edits[i+15];
            const w=edits[i+16],h=edits[i+17],d=edits[i+18];
            const b=id*4;
            for(let j=0;j<3;j++){
                const a=edits[i+4+j*3],v=edits[i+5+j*3],c=edits[i+6+j*3];
                data[off+j]=a;data[off+4+j]=v;data[off+8+j]=c;
                sphere[b+j]=edits[i+13+j]+a*m.x*w+v*m.y*h+c*m.z*d;
            }
            let bits=flags&(32767|(1<<17));
            if(!key&&bits===2&&h>10&&w>6&&d>6&&edits[i+8]>.998){
                bits|=32|((1+Math.abs((Math.floor(x)*13+Math.floor(z)*19)%7))<<6);
            }
            data[off+3]=bits;data[off+7]=edits[i+3];data[off+11]=moving;
            data[off+12]=x;data[off+13]=y;data[off+14]=z;data[off+15]=key;
            data[off+16]=m.w*w;data[off+17]=m.h*h;data[off+18]=m.d*d;
            sphere[b+3]=.5*Math.hypot(m.w*w,m.h*h,m.d*d);
            changed(id);
            end=Math.max(end,id+1);
            dirty[id>>5]=1;
        }
        // Coalesce adjacent blocks before queueing writes. Removed IDs simply
        // stop appearing in draw lists. Slices still reference the hidden
        // source item's basis, dimensions and position for surface mapping.
        while(end&&model[end-1]<0)end--;
        for(let k=0;k<dirty.length;){
            if(!dirty[k]){k++;continue;}
            const first=k;
            do{dirty[k++]=0;}while(dirty[k]);
            device.queue.writeBuffer(objects,first*32*stride*4,data,first*32*stride,(k-first)*32*stride);
        }
        return {left,right,top,bottom,dynamic};
    }
    apply(initial);
    // One packed list per view. Reuse the static lists across all physics
    // steps until an edit changes the underlying geometry or light region.
    function list(label){
        const ids=new Uint32Array(maxObjects);
        const instances=device.createBuffer({size:ids.byteLength,usage:GPUBufferUsage.VERTEX|GPUBufferUsage.COPY_DST,label});
        const ranges=[];
        let tris=0,leafStart;
        function collect(accept){
            for(let i=0;i<end;i++){
                if(model[i]<0)continue;
                const b=i*4,off=i*stride;
                if(accept(sphere[b],sphere[b+1],sphere[b+2],sphere[b+3],data[off+3],data[off+11]))meshes[model[i]].bin.push(i);
            }
            ranges.length=0;tris=0;leafStart=-1;
            let n=0;
            for(const m of drawOrder){
                if(!m.bin.length)continue;
                if(m.leaf&&leafStart<0)leafStart=ranges.length;
                ids.set(m.bin,n);
                ranges.push(m.count,m.bin.length,m.first,n);
                tris+=m.count/3*m.bin.length;n+=m.bin.length;
                m.bin.length=0;
            }
            if(n)device.queue.writeBuffer(instances,0,ids,0,n);
            return tris;
        }
        function draw(pass,beginLeaves){
            pass.setVertexBuffer(0,vertex);
            pass.setVertexBuffer(1,instances);
            for(let i=0;i<ranges.length;i+=4){
                if(i===leafStart&&beginLeaves)beginLeaves(pass);
                pass.draw(ranges[i],ranges[i+1],ranges[i+2],ranges[i+3]);
            }
        }
        return {collect,draw};
    }
    function parent(id,root){data[id*stride+19]=root+1;}
    function strike(root,point,r){
        device.queue.writeBuffer(impacts,root*16,new Float32Array([...point,r]));
    }
    return {list,apply,normal,objects,parent,impacts,strike};
}

function streetView(cam,tx,ty){
    const sa=Math.sin(cam.yaw),ca=Math.cos(cam.yaw),sp=Math.sin(cam.pitch),cp=Math.cos(cam.pitch);
    const right=[ca,0,-sa],up=[sa*sp,cp,ca*sp],forward=[-sa*cp,sp,-ca*cp];
    const fx=Math.sqrt(1+tx*tx),fy=Math.sqrt(1+ty*ty);
    function visible(x,y,z,r,flags){
        x-=cam.x;y-=cam.y;z-=cam.z;
        const f=-sa*x-ca*z,d=f*cp+y*sp;
        if(d+r<.085||Math.abs(ca*x-sa*z)>d*tx+r*fx||Math.abs(y*cp-f*sp)>d*ty+r*fy)return false;
        if(flags&1&&d-r>180)return false;
        if((flags>>10&15)===8&&y+cam.y>2&&x*x+y*y+z*z>21*21)return false;
        return r*2200>d;
    }
    return {right,up,forward,visible};
}
