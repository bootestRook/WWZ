// CPU simulation and the GPU command encoder share a dedicated Worker.
// Everything it needs, including the WGSL and mip chain, lives in the HTML.
async function createGameRenderer(canvas,world,createActors=createRush){
    const adapter=await navigator.gpu?.requestAdapter();
    if(!adapter)throw Error('未找到 WebGPU 设备。请使用开启硬件加速的新版 Edge 或 Chrome。');
    const {vendor,architecture,description,isFallbackAdapter}=adapter.info;
    const device=await adapter.requestDevice(), queue=device.queue;
    postMessage({type:'adapter',name:[vendor,architecture,description].filter(Boolean).join(' ')||'WebGPU',
        fallback:isFallbackAdapter});
    let fault;
    function stop(reason){
        if(fault)return;
        fault=new Error(reason);
        postMessage({type:'error',text:reason});
    }
    device.lost.then(info=>stop('显卡连接中断，请刷新页面。'+info.message));
    device.onuncapturederror=e=>stop(e.error.message);
    const ctx=canvas.getContext('webgpu'),format=navigator.gpu.getPreferredCanvasFormat();
    ctx.configure({device,format,alphaMode:'opaque'});
    const shader=device.createShaderModule({code:cityShader,label:'North Bund'});
    const messages=(await shader.getCompilationInfo()).messages.filter(m=>m.type==='error');
    if(messages.length)throw Error(messages.map(m=>m.lineNum+': '+m.message).join('\n'));
    const scene=packScene(world);
    const geo=cityGeometry(device,scene.assets);
    const atlas=device.createTexture({size:[512,512,12],format:'rgba8unorm',mipLevelCount:4,
        usage:GPUTextureUsage.TEXTURE_BINDING|GPUTextureUsage.COPY_DST,label:'Street materials'});
    let offset=0;
    for(let z=0;z<12;z++)for(let mipLevel=0;mipLevel<4;mipLevel++){
        const size=512>>mipLevel;
        queue.writeTexture({texture:atlas,mipLevel,origin:[0,0,z]},world.materials,
            {offset,bytesPerRow:size*4},[size,size]);
        offset+=size*size*4;
    }
    const filtering={magFilter:'linear',minFilter:'linear',mipmapFilter:'linear'};
    const linear=device.createSampler(filtering);
    const repeat=device.createSampler({...filtering,addressModeU:'repeat',addressModeV:'repeat'});
    const compare=device.createSampler({...filtering,compare:'less-equal'});
    const buffer=(label,size,usage)=>device.createBuffer({label,size,usage});
    const uniform=label=>buffer(label,44*4,GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST);
    const view=uniform('Camera'), mirrorView=uniform('Side camera');
    const hit=buffer('Centre sample',8,GPUBufferUsage.STORAGE|GPUBufferUsage.COPY_SRC);
    const read=buffer('Pick readback',8,GPUBufferUsage.MAP_READ|GPUBufferUsage.COPY_DST);
    const texture=(label,format,w,h=w,layers=1)=>device.createTexture({label,format,size:[w,h,layers],
        usage:GPUTextureUsage.TEXTURE_BINDING|GPUTextureUsage.RENDER_ATTACHMENT});
    const sun=texture('Static street shadows','depth32float',4096).createView();
    const moving=texture('Falling masonry shadows','depth32float',2048).createView();
    const glass=texture('Street reflections','rgba8unorm',960,540,2);
    const glassViews=[0,1].map(baseArrayLayer=>glass.createView({dimension:'2d',baseArrayLayer,arrayLayerCount:1}));
    const mirrorZ=texture('Mirror depth','depth32float',960,540).createView();
    const layout=[
        {arrayStride:16,attributes:[{offset:0,format:'float32x4',shaderLocation:0}]},
        {arrayStride:4,stepMode:'instance',attributes:[{offset:0,format:'uint32',shaderLocation:1}]}
    ];
    function pipeline(vertex,fragment,targets,depthCompare){
        return device.createRenderPipelineAsync({label:fragment,layout:'auto',
            vertex:{module:shader,entryPoint:vertex,buffers:depthCompare?layout:[]},
            fragment:{module:shader,entryPoint:fragment,targets:targets.map(format=>({format}))},
            primitive:{frontFace:'cw',cullMode:fragment==='opaque'?'back':'none'},
            depthStencil:depthCompare?{format:'depth32float',depthCompare,depthWriteEnabled:true}:undefined});
    }
    const [visibility,foliage,shadow,reflect,light,finish,display,erase]=await Promise.all([
        pipeline('cityVertex','opaque',['rg32uint'],'greater'),
        pipeline('cityVertex','foliage',['rg32uint'],'greater'),
        pipeline('shadowVertex','castShadow',[],'less'),
        pipeline('mirrorVertex','mirrorDraw',['rgba8unorm'],'greater'),
        pipeline('screenVertex','illuminate',['rgba8unorm']),
        pipeline('screenVertex','resolve',['rgba8unorm']),
        pipeline('screenVertex','present',[format]),
        device.createRenderPipelineAsync({layout:'auto',vertex:{module:shader,entryPoint:'resetDepth'},
            depthStencil:{format:'depth32float',depthWriteEnabled:true,depthCompare:'always'}})
    ]);
    const gi=await createIndirect(device,shader,geo,view,sun,moving,compare,layout);
    const resources=[{buffer:view},{buffer:geo.objects},{buffer:geo.normal},atlas.createView(),repeat,
        sun,moving,compare,glass.createView(),linear,null,null,{buffer:hit}];
    const weather=createAtmosphere(device,world,resources);
    const rush=createActors(device,view,[sun,compare,resources[3],repeat,weather.lights]);
    resources[15]=gi.params;resources[16]=gi.light;
    resources[20]={buffer:geo.impacts};
    resources[22]={buffer:weather.lights};
    function bindings(pipeline,slots,values=resources){
        return device.createBindGroup({layout:pipeline.getBindGroupLayout(0),
            entries:slots.map(binding=>({binding,resource:values[binding]}))});
    }
    const basic=[0,1,2,3,4];
    const decals=createDecals(device,scene.assets.signs,shader,resources);
    const mainGroup=bindings(visibility,[0,1,2]),shadowGroup=bindings(shadow,basic);
    const leafGroup=bindings(foliage,basic);
    function beginLeaves(pass){
        pass.setPipeline(foliage);pass.setBindGroup(0,leafGroup);
    }
    const mirrorGroups=[view,mirrorView].map(buffer=>bindings(reflect,[...basic,5,6,7],[{buffer},...resources.slice(1)]));
    const mainList=geo.list('Visible models'),castList=geo.list('Static casters'),fallList=geo.list('Moving casters');
    const reflectionLists=[geo.list('Annex front'),geo.list('Annex side')];
    const params=new Float32Array(44);
    let lastFrame=false,images=[],targets,history=0,mirrorReady=false,cachedTriangles=0;
    function allocate(w,h){
        canvas.width=w;canvas.height=h;
        for(const image of images)image.destroy();
        images=[];
        function make(name,format='rgba8unorm'){
            const image=device.createTexture({label:name,format,size:[w,h],
                usage:GPUTextureUsage.RENDER_ATTACHMENT|GPUTextureUsage.TEXTURE_BINDING|
                      GPUTextureUsage.COPY_SRC|GPUTextureUsage.COPY_DST});
            images.push(image);
            return image;
        }
        const cityZ=make('Eye depth','depth32float'),depth=cityZ.createView();
        const liveZ=make('Crowd depth','depth32float'),keys=make('Visible IDs','rg32uint').createView();
        const frame=make('Shaded street'),color=frame.createView();
        const street=[make('History A'),make('History B')],saved=street.map(t=>t.createView());
        resources[10]=keys;resources[11]=depth;resources[13]=color;
        const shadeGroup=bindings(light,[...resources.slice(0,13).map((_,i)=>i),15,16,20,22]);
        const blend=saved.map(texture=>{
            resources[14]=texture;
            return bindings(finish,[0,9,11,13,14]);
        });
        const present=bindings(display,[0,13]);
        targets={w,h,depth,keys,color,saved,shadeGroup,blend,present,frame,street,cityZ,liveZ,liveDepth:liveZ.createView()};
        lastFrame=mirrorReady=false;
    }
    function colorTarget(view,loadOp='clear'){
        return {view,loadOp,storeOp:'store',clearValue:[0,0,0,0]};
    }
    function depthTarget(view,depthClearValue=0,depthLoadOp='clear'){
        return {view,depthLoadOp,depthStoreOp:'store',depthClearValue};
    }
    function drawPass(encoder,pipeline,group,colors,depthStencilAttachment,list){
        const pass=encoder.beginRenderPass({colorAttachments:colors.map(v=>colorTarget(v)),depthStencilAttachment});
        pass.setPipeline(pipeline);
        pass.setBindGroup(0,group);
        if(list)list.draw(pass,list===mainList?beginLeaves:null);else pass.draw(3);
        pass.end();
    }
    let aspect=16/9,pixelHeight=1080,native=true,scale=1,fast=0,slow=0;
    let sx,sz,oldCam,teleport=false;
    function updateStreetShadow(encoder,edits,relocated){
        const texel=192/4096;
        const x0=relocated?0:Math.max(0,Math.floor((edits.left-sx+96)/texel));
        const y0=relocated?0:Math.max(0,Math.floor((edits.top-sz+96)/texel));
        const x1=relocated?4096:Math.min(4096,Math.ceil((edits.right-sx+96)/texel));
        const y1=relocated?4096:Math.min(4096,Math.ceil((edits.bottom-sz+96)/texel));
        if(x0>=x1||y0>=y1)return;
        const left=x0*texel+sx-96,right=x1*texel+sx-96,top=y0*texel+sz-96,bottom=y1*texel+sz-96;
        castList.collect((x,y,z,r,flags,dynamic)=>{
            if(dynamic)return false;
            x+=.64*y;z-=.49*y;r*=1.2;
            return x+r>=left&&x-r<=right&&z+r>=top&&z-r<=bottom;
        });
        const pass=encoder.beginRenderPass({colorAttachments:[],
            depthStencilAttachment:depthTarget(sun,1,relocated?'clear':'load')});
        if(!relocated){
            pass.setScissorRect(x0,y0,x1-x0,y1-y0);
            pass.setPipeline(erase);
            pass.draw(3);
        }
        pass.setPipeline(shadow);pass.setBindGroup(0,shadowGroup);
        castList.draw(pass);pass.end();
    }
    const jitter=[[0,0],[.15,-.38],[-.15,.38],[.38,.15],[-.38,-.15],[0,0],[0,0]];
    async function draw(cam,sample,dust,time,battle){
        // A jump to another stop can arrive while a previous pick is still
        // mapping. Consume the invalidation at the next draw, after that read.
        if(teleport){oldCam=null;lastFrame=false;teleport=false;}
        if(fault)throw fault;
        const height=Math.min(pixelHeight,2560,2560/aspect,Math.sqrt(2560*1440/aspect))*(native||sample&&!battle?1:scale);
        const w=Math.max(1,Math.round(height*aspect)),h=Math.max(1,Math.round(height));
        if(w!==targets?.w||h!==targets.h)allocate(w,h);
        const {depth,keys,color,saved,shadeGroup,blend}=targets;
        const [dx,dy]=jitter[sample];
        const ty=Math.tan((cam.fov??65*Math.PI/180)*.5)*Math.max(1,1.18/aspect),tx=ty*w/h;
        const {right,up,forward,visible}=streetView(cam,tx,ty);
        const {edits,dirty}=scene.pull();
        // The colour history holds only the city. Once its five subpixels
        // settle, keep both it and the centre-sample depth, and render only
        // the changing crowd and atmosphere until the camera moves again.
        function animate(encoder){
            encoder.copyTextureToTexture({texture:targets.street[history]},{texture:targets.frame},[w,h]);
            encoder.copyTextureToTexture({texture:targets.cityZ},{texture:targets.liveZ},[w,h]);
            const overlay=encoder.beginRenderPass({colorAttachments:[colorTarget(color,'load')],
                depthStencilAttachment:depthTarget(targets.liveDepth,0,'load')});
            const count=rush(overlay,cam,time,visible,battle);
            weather.draw(overlay,cam,time,visible);
            overlay.end();
            drawPass(encoder,display,targets.present,[ctx.getCurrentTexture().createView()]);
            return count;
        }
        if(sample===6 && lastFrame && !edits.length && !dirty){
            params[23]=time;
            queue.writeBuffer(view,23*4,params,23,1);
            const encoder=device.createCommandEncoder();
            const tris=cachedTriangles+animate(encoder);
            queue.submit([encoder.finish()]);
            await queue.onSubmittedWorkDone();
            return {w,h,tris};
        }
        const changed=edits.length?geo.apply(edits):null;
        const moved=!oldCam||Math.abs(cam.x-oldCam.x)+Math.abs(cam.y-oldCam.y)+Math.abs(cam.z-oldCam.z)>1e-5||
            cam.yaw!==oldCam.yaw||cam.pitch!==oldCam.pitch;
        const relocated=!oldCam||Math.max(Math.abs(sx-cam.x),Math.abs(sz-cam.z))>22;
        if(relocated){sx=Math.round(cam.x/16)*16;sz=Math.round(cam.z/16)*16;}
        let hasGlass=false;
        const tris=mainList.collect((x,y,z,r,f)=>{
            if(!visible(x,y,z,r,f))return false;
            // Skip distant street clutter below 1/96 of the view height.
            // Keep the nearby city, buildings, and the tighter zoom view.
            if(battle && r<8 && !(f&2)){
                const d2=(x-cam.x)**2+(y-cam.y)**2+(z-cam.z)**2;
                if(d2>(200+r)**2 && d2*ty*ty>(96*r)**2)return false;
            }
            if((f&528)===528&&Math.abs(x-cam.x)<90&&Math.abs(z-cam.z)<90)hasGlass=true;
            return true;
        });
        const planeX=cam.x<436?425.55:446.45,planeZ=cam.z< -265?-275.45:-254.55;
        // Previous projection is only consumed on consecutive movement frames.
        params.copyWithin(28,0,16);
        params[31]=params[18];params[43]=params[19];
        params.set([cam.x,cam.y,cam.z,sample,...right,tx,...up,ty,...forward,+lastFrame,
            w,h,2*dx/w,-2*dy/h,sx,sz,1/192,time,planeX,planeZ,0,+hasGlass]);
        queue.writeBuffer(view,0,params);
        const encoder=device.createCommandEncoder();
        function inSun(x,y,z,r){
            return Math.abs(x+.64*y-sx)<96+r*1.2&&Math.abs(z-.49*y-sz)<96+r*1.2;
        }
        if(relocated||changed)updateStreetShadow(encoder,changed,relocated);
        if(relocated||changed?.dynamic){
            fallList.collect((x,y,z,r,flags,dynamic)=>dynamic&&!(flags&8)&&inSun(x,y,z,r));
            drawPass(encoder,shadow,shadowGroup,[],depthTarget(moving,1),fallList);
        }
        gi.update(encoder,cam,changed,dirty,relocated,sample);
        if(hasGlass&&(!mirrorReady||moved||edits.length||dirty)){
            params[26]=1;queue.writeBuffer(mirrorView,0,params);
            for(let i=0;i<2;i++){
                const plane=i?planeX:planeZ;
                const sign=Math.sign((i?cam.x:cam.z)-plane);
                reflectionLists[i].collect((x,y,z,r,f)=>{
                    if(((i?x:z)-plane)*sign < -r)return false;
                    return visible(i?2*plane-x:x,y,i?z:2*plane-z,r,f);
                });
                drawPass(encoder,reflect,mirrorGroups[i],[glassViews[i]],depthTarget(mirrorZ),reflectionLists[i]);
            }
        }
        mirrorReady=hasGlass;
        drawPass(encoder,visibility,mainGroup,[keys],depthTarget(depth),mainList);
        drawPass(encoder,light,shadeGroup,[color]);
        const overlay=encoder.beginRenderPass({colorAttachments:[colorTarget(color,'load')],
            depthStencilAttachment:depthTarget(depth,0,'load')});
        decals(overlay,dust);
        overlay.end();
        drawPass(encoder,finish,blend[history],[saved[1-history]]);
        history=1-history;
        cachedTriangles=tris;
        const actors=animate(encoder);
        // Match hit tests run in the simulation. The city inspection tool
        // still consumes the exact centre sample for its object picker.
        if(battle){
            queue.submit([encoder.finish()]);
            await queue.onSubmittedWorkDone();
            lastFrame=true;oldCam=cam;
            return {w,h,tris:tris+actors};
        }
        encoder.copyBufferToBuffer(hit,0,read,0,8);
        queue.submit([encoder.finish()]);
        // Read eight bytes, never a frame. Waiting on this submission also
        // bounds frames in flight and keeps aiming tied to the displayed view.
        await read.mapAsync(GPUMapMode.READ);
        const bytes=read.getMappedRange();
        const id=new Uint32Array(bytes)[0]-1,z=new Float32Array(bytes)[1];
        read.unmap();
        lastFrame=true;
        oldCam=cam;
        const d=.085/z;
        const u=((w>>1)+.5-w*.5-dx)*2*ty/h,v=(h*.5-(h>>1)-.5+dy)*2*ty/h;
        return {id,d,w,h,tris:tris+actors,x:cam.x+d*(forward[0]+right[0]*u+up[0]*v),
            y:cam.y+d*(forward[1]+up[1]*v),z:cam.z+d*(forward[2]+right[2]*u+up[2]*v)};
    }
    function adapt(ms){
        slow=ms>16?slow+1:Math.max(0,slow-1);
        fast=ms<10?fast+1:Math.max(0,fast-2);
        if(slow>6||fast>90){
            scale=Math.max(.5,Math.min(1,scale+(slow>6?-.125:.125)));
            slow=fast=0;
        }
    }
    return {gpu:true,draw,adapt,put:scene.put,hide:scene.hide,dirty:scene.dirty,parent:geo.parent,strike:geo.strike,
        relocate(){teleport=true;},
        quality(value){native=value;slow=fast=0;},
        resize(a,height){aspect=Math.max(.25,Math.min(5,a));pixelHeight=Math.max(16,height);}};
}
