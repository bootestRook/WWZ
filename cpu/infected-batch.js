// The street fly-through and playable horde share all animation buffers.
// Generate one skin at a time. Only the compact indexed poses stay on GPU.
function createInfectedBatch(device,view,lighting,series){
    const {max,min}=Math;
    // A lower LOD keeps the hips, feet, knees, elbows and fingers of the
    // original mesh. Far silhouettes don't need separate hair or shoe soles.
    function simplify(mesh,base,style,jersey,lod){
        const far=lod===3;
        const i=[],c=[],mat=[],{pairs,jacket,head,neck,hair}=base.rig;
        function tube(part,steps,rows,color,kind=0){
            const n=far?3:steps;
            const at=(r,k)=>part.start+rows[r]*part.n+Math.round((k%n)*part.n/n);
            for(let j=1;j<rows.length;j++)for(let k=0;k<n;k++){
                const a=at(j-1,k),b=at(j-1,k+1),d=at(j,k+1),e=at(j,k);
                const tint=color[j-1];
                i.push(a,b,d,a,d,e);c.push(tint,tint);mat.push(kind,kind);
            }
            const l=rows.length-1;
            for(let k=1;k<n-1;k++){
                i.push(at(0,0),at(0,k),at(0,k+1),at(l,0),at(l,k),at(l,k+1));
                c.push(color[0],color[l-1]);mat.push(kind,kind);
            }
        }
        const shirt=jersey||['#c5bba6','#578885','#b46134'][style];
        const pants=['#39383c','#324a4c','#47433e'][style],hairColor=style?'#241f21':'#332c2a';
        const cuff=style===2?'#44413f':'#939484',sleeve=style===2?cuff:shirt;
        if(lod===1){
            // At street distance keep the gaze, jaw opening and the five
            // finger silhouettes. Reuse the high-detail pose and normals.
            const skin='#939484',rig=base.rig;
            for(const [side,parts] of pairs.entries()){
                const [leg,boot,arm,palm]=parts;
                tube(leg,8,[0,2,5,7,10,13,16],Array(6).fill(pants));
                const sole=style===1?'#a8a18e':'#3b3530';
                tube(boot,6,[0,3,5,7],['#302c2a',sole,sole],5);
                const roll=[9,7,14][style];
                const sleeveRows=style===2?[0,2,5,10,12,roll]:[0,2,4,roll];
                tube(arm,8,sleeveRows,Array(sleeveRows.length-1).fill(sleeve));
                tube(arm,8,style===2?[14,16]:[roll,10,12,16],[skin,skin,skin],1);
                tube(palm,5,[0,2,3],[skin,skin],1);
                const key=side?'right':'left';
                for(let k=0;k<5;k++)tube(rig[key+k],3,[0,4,8],[skin,skin],1);
                tube(rig[key+'Lid'],7,[0,2,5],['#8a7567','#543e3b'],1);
                tube(rig[key+'Eye'],6,[0,2],['#968f84'],3);
            }
            const band=style===2?'#b5aa89':shirt;
            tube(jacket,12,[0,2,5,7,9,11,13,15],[shirt,shirt,shirt,band,shirt,shirt,shirt]);
            tube(neck,7,[0,2,4],[skin,skin],1);
            tube(head,16,[0,2,4,6,7,8,10,12,14,15],Array(9).fill('#a09a86'),1);
            if(hair)tube(hair,12,[0,1,3,4,5],Array(4).fill(hairColor),2);
            tube(rig.nose,6,[0,4,8],[skin,skin],1);
            tube(rig.lips,10,[1,3,5,7],['#714942','#53292a','#201718'],1);
            // Preserve shirt details (tie, collar, name tag or reflective
            // bands) as the actor crosses the first LOD boundary.
            for(let j=0;j<base.c.length;j++){
                const first=mesh.i[3*j];
                if(first<neck.end||first>=head.start)continue;
                i.push(first,mesh.i[3*j+1],mesh.i[3*j+2]);c.push(mesh.c[j]);mat.push(base.mat[j]);
            }
        }else{
            for(const [leg,boot,arm,palm] of pairs){
                tube(leg,5,[1,7,16],[pants,pants]);
                if(!far)tube(boot,4,[0,6],[style===1?'#a8a18e':'#28272a'],5);
                tube(arm,4,[2,10,16],[sleeve,cuff]);
                if(!far)tube(palm,3,[0,3],['#9a857b'],1);
            }
            if(style===2&&!far)tube(jacket,6,[0,7,9,13,15],[shirt,'#b2a98b',shirt,shirt]);
            else tube(jacket,6,far?[0,13,15]:[0,6,13,15],[shirt,shirt,shirt]);
            tube(head,8,[0,5,9,14],['#928878','#9f9988',hair?hairColor:'#aba491'],1);
            if(!far){
                tube(neck,4,[0,4],['#836e60'],1);
                if(hair)tube(hair,5,[0,2,4],[hairColor,hairColor],2);
            }
        }
        if(!far&&mesh.decorLod){
            i.push(...mesh.decorLod.i);c.push(...mesh.decorLod.c);
        }
        return {i,c,mat};
    }
    // Store each moving vertex once. All four LODs use one copy of each
    // frame and an immutable triangle stream with (vertex index, colour).
    const models=[],blocks=[],links=[],indices=[];
    let size=0;
    for(const {frames,base,style,shirt} of series){
        const stride=frames[0].v.length/3;
        const block=new Float32Array(4*stride*frames.length),bits=new Uint32Array(block.buffer);
        let ptr=0;
        for(const frame of frames){
            const {v}=frame,smooth=poseNormals(frame);
            for(let j=0;j<stride;j++){
                block[ptr++]=v[j*3];block[ptr++]=v[j*3+1];block[ptr++]=v[j*3+2];bits[ptr++]=smooth[j];
            }
        }
        blocks.push(block);
        const rig=base.rig,armWeight=new Uint8Array(stride);
        for(let side=0;side<2;side++){
            const arm=rig.pairs[side][2],end=side?rig.jacket.start:rig.pairs[1][0].start;
            for(let j=arm.start+3*arm.n;j<end;j++){
                const ring=Math.floor((j-arm.start)/arm.n);
                armWeight[j]=min(255,32*(ring-2));
            }
        }
        // Share vertices across triangles of the same material. Creases
        // between coat, skin, trim, etc. keep independent colour records.
        const vertices=new Map();
        for(let lod=0;lod<4;lod++){
            const geometry=lod===0?frames[0]:simplify(frames[0],base,style,shirt,lod);
            const count=geometry.i.length,first=indices.length,colors=geometry.c.map(packed);
            for(let j=0;j<count;j++){
                const face=j/3|0,at=geometry.i[j],rgb=colors[face];
                const kind=(geometry.mat||base.mat)[face]??6;
                const key=(at*8+kind)*16777216+rgb;
                let vertex=vertices.get(key);
                if(vertex===undefined){
                    vertex=links.length/3;vertices.set(key,vertex);
                    links.push(size/4+at,rgb|((armWeight[at]>>>3)<<24)|(kind<<29),base.faceUV[at]||0);
                }
                indices.push(vertex);
            }
            models.push({first,count,stride,bin:new Float32Array(16*256),fill:0});
        }
        size+=block.length;
    }
    const vertices=uploadGPU(device,new Uint32Array(links),GPUBufferUsage.VERTEX,'Horde vertices');
    const triangles=uploadGPU(device,new Uint32Array(indices),GPUBufferUsage.INDEX,'Horde silhouettes');
    const atlas=device.createBuffer({label:'Horde motion atlas',size:4*size,usage:GPUBufferUsage.STORAGE|GPUBufferUsage.COPY_DST});
    let offset=0;
    for(const data of blocks){device.queue.writeBuffer(atlas,offset,data);offset+=data.byteLength;}
    blocks.length=0;

    const module=device.createShaderModule({label:'Horde',code:infectedShader});
    function make(shadow){
        const buffers=[{arrayStride:64,stepMode:'instance',
            attributes:[0,1,2,3].map(i=>({shaderLocation:i,offset:16*i,format:'float32x4'}))}];
        if(!shadow)buffers.push({arrayStride:12,attributes:[{shaderLocation:4,offset:0,format:'uint32x3'}]});
        const pipeline=device.createRenderPipeline({layout:'auto',
            vertex:{module,entryPoint:shadow?'ground':'vs',buffers},
            fragment:{module,entryPoint:shadow?'contact':'fs',targets:[{format:'rgba8unorm',blend:shadow?{
                color:{srcFactor:'src-alpha',dstFactor:'one-minus-src-alpha'},
                alpha:{srcFactor:'one',dstFactor:'one-minus-src-alpha'}}:undefined}]},
            primitive:{topology:shadow?'triangle-strip':'triangle-list'},
            depthStencil:{format:'depth32float',depthWriteEnabled:!shadow,depthCompare:'greater'}});
        const bindings=device.createBindGroup({layout:pipeline.getBindGroupLayout(0),
            entries:(shadow?[view]:[view,atlas,...lighting]).map((item,binding)=>({
                binding,resource:binding<2||binding===6?{buffer:item}:item}))});
        return pass=>{pass.setPipeline(pipeline);pass.setBindGroup(0,bindings);};
    }
    const ground=make(true),solid=make(false);
    let instances,data=new Float32Array(0);
    function submit(pass){
        let n=0;
        for(const mesh of models)n+=mesh.fill;
        if(!n)return 0;
        if(data.length<n){
            instances?.destroy();
            data=new Float32Array(max(16384,2**Math.ceil(Math.log2(n))));
            instances=device.createBuffer({label:'Horde actors',size:data.byteLength,
                usage:GPUBufferUsage.VERTEX|GPUBufferUsage.COPY_DST});
        }
        let at=0;
        for(const {bin,fill} of models)if(fill){data.set(bin.subarray(0,fill),at);at+=fill;}
        device.queue.writeBuffer(instances,0,data,0,n);
        pass.setVertexBuffer(0,instances);
        solid(pass);pass.setVertexBuffer(1,vertices);pass.setIndexBuffer(triangles,'uint32');
        let first=0,faces=0;
        for(const mesh of models){
            const count=mesh.fill/16;
            if(!count)continue;
            pass.drawIndexed(mesh.count,count,mesh.first,0,first);
            first+=count;faces+=mesh.count*count/3;mesh.fill=0;
        }
        ground(pass);pass.draw(4,n/16);
        return faces;
    }
    return {models,submit};
}
