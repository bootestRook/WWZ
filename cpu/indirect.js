// All voxels stay on the same world lattice when the camera moves. Rebuild
// only when matter changes or the camera needs a new part of the lattice.
async function createIndirect(device,shader,geo,view,sun,moving,compare,layout){
    const size=[128,64,128], cell=.625;
    const params={buffer:device.createBuffer({label:'Light grid',size:32,
        usage:GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST})};
    const volume=label=>device.createTexture({label,size,dimension:'3d',format:'rgba16float',
        usage:GPUTextureUsage.STORAGE_BINDING|GPUTextureUsage.TEXTURE_BINDING}).createView();
    const raw=volume('Incident samples'),light=volume('Diffuse probes');
    const surface={buffer:device.createBuffer({label:'Two-sided radiance',
        size:size[0]*size[1]*size[2]*8,usage:GPUBufferUsage.STORAGE|GPUBufferUsage.COPY_DST})};
    const target=device.createTexture({label:'Voxel coverage',size:[size[0]*2,size[2]*2],
        format:'r8unorm',usage:GPUTextureUsage.RENDER_ATTACHMENT}).createView();
    const compute=entryPoint=>device.createComputePipelineAsync({label:entryPoint,layout:'auto',compute:{module:shader,entryPoint}});
    const [raster,solve,filter]=await Promise.all([
        device.createRenderPipelineAsync({label:'Project solids',layout:'auto',
            vertex:{module:shader,entryPoint:'projectVoxel',buffers:layout},
            fragment:{module:shader,entryPoint:'injectVoxel',targets:[{format:'r8unorm',writeMask:0}]}}),
        compute('gatherProbes'),compute('filterProbes')
    ]);
    const solids=geo.list('Diffuse reflectors');
    function group(pipeline,resources){
        return device.createBindGroup({layout:pipeline.getBindGroupLayout(0),
            entries:Object.entries(resources).map(([id,resource])=>({binding:+id,resource}))});
    }
    const projectGroup=group(raster,{0:{buffer:view},1:{buffer:geo.objects},2:{buffer:geo.normal},
        5:sun,6:moving,7:compare,15:params,17:surface});
    const gatherGroup=group(solve,{15:params,18:surface,19:raw});
    const filterGroup=group(filter,{16:raw,19:light});
    let cx,cy,cz,age=0,pending=false;
    const [rx,ry,rz]=size.map(n=>n*cell*.5);
    function update(encoder,cam,changed,dirty,relocated,sample){
        const shift=cx===undefined||Math.abs(cam.x-cx)>8||Math.abs(cam.z-cz)>8||Math.abs(cam.y+7.5-cy)>6;
        if(changed&&(changed.dynamic||changed.left<Infinity))pending=true;
        // During continuous motion, budget one solve in three frames. Always
        // flush before accumulating stationary samples, even after a reset.
        age++;
        if(!shift&&!relocated&&(!pending||(!sample&&!dirty&&age<3)))return;
        if(shift||relocated){
            cx=Math.round(cam.x/10)*10;
            cy=Math.round((cam.y+7.5)/5)*5;
            cz=Math.round(cam.z/10)*10;
            device.queue.writeBuffer(params.buffer,0,new Float32Array([cx-rx,cy-ry,cz-rz,1/cell,...size,0]));
        }
        age=0;pending=false;
        // Glass transmits indirect light. Fine cutout leaves cast real shadows
        // at injection time without turning whole branches into solid walls.
        solids.collect((x,y,z,r,f)=>!(f&24)&&((f>>10)&15)!==9&&r>.085&&
            Math.abs(x-cx)<rx+r&&Math.abs(y-cy)<ry+r&&Math.abs(z-cz)<rz+r);
        encoder.clearBuffer(surface.buffer);
        const pass=encoder.beginRenderPass({colorAttachments:[{view:target,loadOp:'clear',storeOp:'discard'}]});
        pass.setPipeline(raster);pass.setBindGroup(0,projectGroup);
        solids.draw(pass);pass.end();
        const lighting=encoder.beginComputePass();
        lighting.setPipeline(solve);lighting.setBindGroup(0,gatherGroup);
        lighting.dispatchWorkgroups(size[0]/8,size[1]/4,size[2]/4);
        lighting.setPipeline(filter);lighting.setBindGroup(0,filterGroup);
        lighting.dispatchWorkgroups(size[0]/8,size[1]/4,size[2]/4);
        lighting.end();
    }
    return {params,light,update};
}
