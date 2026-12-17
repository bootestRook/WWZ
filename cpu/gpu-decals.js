// Road names stay on their world planes. Dust faces the camera. Both share
// the street depth test, including at the edge of a moving column.
function createDecals(device,signs,module,resources){
    const {queue}=device;
    const {limit,stamps,texture}=createDust();
    const usage=GPUTextureUsage.COPY_DST|GPUTextureUsage.TEXTURE_BINDING;
    const width=Math.max(...signs.map(s=>s.width));
    const glyphs=device.createTexture({size:[width,64,signs.length],mipLevelCount:4,format:'r8unorm',usage});
    const smoke=device.createTexture({size:[96,96,stamps],format:'rgba8unorm',usage});
    const stride=12, data=new Float32Array((signs.length+limit)*stride);
    signs.forEach(({m,masks,scale,width:w,ink,paint},i)=>{
        masks.forEach((mask,mipLevel)=>{
            const columns=w>>mipLevel;
            queue.writeTexture({texture:glyphs,mipLevel,origin:[0,0,i]},mask,
                {bytesPerRow:columns},[columns,64>>mipLevel]);
        });
        const r=w*scale*.5;
        data.set([m[9],m[10],m[11],i, m[0]*r,m[6]*r,32*scale,w/width,
            ink[0]/255,ink[1]/255,ink[2]/255,paint],i*stride);
    });
    for(let i=0;i<stamps;i++){
        const pixels=texture().getContext('2d').getImageData(0,0,96,96).data;
        queue.writeTexture({texture:smoke,origin:[0,0,i]},pixels,{bytesPerRow:384},[96,96]);
    }
    const instances=device.createBuffer({size:data.byteLength,usage:GPUBufferUsage.VERTEX|GPUBufferUsage.COPY_DST});
    queue.writeBuffer(instances,0,data,0,signs.length*stride);
    const pipeline=device.createRenderPipeline({
        layout:'auto',primitive:{topology:'triangle-strip'},
        vertex:{module,entryPoint:'billboard',buffers:[{arrayStride:stride*4,stepMode:'instance',
            attributes:[0,1,2].map(i=>({shaderLocation:i,offset:16*i,format:'float32x4'}))}]},
        fragment:{module,entryPoint:'paint',targets:[{format:'rgba8unorm',blend:{
            color:{srcFactor:'src-alpha',dstFactor:'one-minus-src-alpha'},
            alpha:{srcFactor:'one',dstFactor:'one-minus-src-alpha'}}}]},
        depthStencil:{format:'depth32float',depthWriteEnabled:false,depthCompare:'greater-equal'}
    });
    const group=device.createBindGroup({layout:pipeline.getBindGroupLayout(0),entries:[
        ...[0,3,4,5,6,7,9].map(binding=>({binding,resource:resources[binding]})),
        {binding:23,resource:glyphs.createView({dimension:'2d-array'})},
        {binding:24,resource:smoke.createView({dimension:'2d-array'})}
    ]});
    return function drawDecals(pass,dust){
        // Signs are immutable. Stream just the live billboards after them.
        let i=signs.length;
        for(const p of dust.puffs){
            const r=p.size*(.56+1.8*p.t/(.65+p.t));
            const alpha=.46*Math.min(1,p.t*14)*(1-p.t/p.life)**1.5;
            data.set([p.x,p.y,p.z,-1-p.stamp, r,p.low?.5:1,0,1, 1,1,1,alpha],i++*stride);
        }
        if(dust.moving)queue.writeBuffer(instances,signs.length*stride*4,data,
            signs.length*stride,dust.puffs.length*stride);
        pass.setPipeline(pipeline);
        pass.setBindGroup(0,group);
        pass.setVertexBuffer(0,instances);
        pass.draw(4,i);
    };
}
