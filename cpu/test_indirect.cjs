// Isolate the light solver from the camera and exposure on a local file origin.
// Hold shadow depths constant and sample RGB just above a simple room floor.
const fs=require('node:fs'),{pathToFileURL}=require('node:url');
const testPage=require('../tests/browser-page.cjs');
const {chromium}=require(process.argv[2]||'playwright-core');
const assert=require('node:assert/strict');
const read=name=>fs.readFileSync('cpu/'+name,'utf8');
(async()=>{
    const browser=await chromium.launch({channel:process.argv[3]||'msedge',headless:true});
    try{
        const page=await testPage(browser,{offline:true});
        page.on('console',msg=>console.log(msg.text()));
        await page.goto(pathToFileURL(process.argv[4]||'dist/七号客运站.html').href);
        const code=['gpu.wgsl','gpu-material.wgsl','gpu-resolve.wgsl','indirect.wgsl'].map(read).join('\n');
        const js=['voxels.js','scene.js','gpu-scene.js','indirect.js'].map(read).join('\n');
        const result=await page.evaluate(async ({code,js})=>{
          const {packScene,cityGeometry,createIndirect}=new Function(js+';return {packScene,cityGeometry,createIndirect};')();
          const adapter=await navigator.gpu.requestAdapter();
          const device=await adapter.requestDevice();
          const errors=[];
          console.log('GPU',adapter.info.vendor,adapter.info.architecture,adapter.info.description,adapter.info.isFallbackAdapter);
          device.onuncapturederror=e=>errors.push(e.error.message);
          const shader=device.createShaderModule({code:code+`
              @group(0) @binding(21) var<storage,read_write> debug:array<vec4f>;
              @compute @workgroup_size(1)
              fn inspect(){
                  for(var i=0u;i<8u;i++){
                      let p=vec3f(.24+.35*f32(i),.01,.14);
                      let n=vec3f(0,1,0);
                      debug[i]=vec4f(indirectLight(p,n,vec3f(.655,.712,.797)),1.);
                  }
              }
          `});
          const errs=(await shader.getCompilationInfo()).messages;
          if(errs.length)throw Error(errs.map(v=>v.lineNum+' '+v.message).join('\n'));
          const view=device.createBuffer({size:176,usage:GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST});
          device.queue.writeBuffer(view,20*4,new Float32Array([0,0,1/192,0]));
          const makeDepth=()=>device.createTexture({size:[256,256],format:'depth32float',
              usage:GPUTextureUsage.TEXTURE_BINDING|GPUTextureUsage.RENDER_ATTACHMENT}).createView();
          const sun=makeDepth(),moving=makeDepth();
          const compare=device.createSampler({compare:'less-equal'});
          const layout=[{arrayStride:16,attributes:[{offset:0,format:'float32x4',shaderLocation:0}]},
                        {arrayStride:4,stepMode:'instance',attributes:[{offset:0,format:'uint32',shaderLocation:1}]}];
          const box=(x,y,z,w,h,d,color='#bbbbbb')=>({id:'object',m:[1,0,0,0,1,0,0,0,1,x,y,z],mat:'wall',size:[w,h,d],color});
          const room=[box(0,-.11,0,18,.2,18),box(-3,2,0,.2,4,6),box(3,2,0,.2,4,6,'#ee2010'),box(0,2,-3,6,4,.2),box(0,2,3,6,4,.2),box(0,4,0,6,.2,6)];
          const scene=packScene({objects:room,meshes:{},signs:[]}),geo=cityGeometry(device,scene.assets);
          const gi=await createIndirect(device,shader,geo,view,sun,moving,compare,layout);
          const debug=await device.createComputePipelineAsync({layout:'auto',compute:{module:shader,entryPoint:'inspect'}});
          const data=device.createBuffer({size:128,usage:GPUBufferUsage.STORAGE|GPUBufferUsage.COPY_SRC});
          const host=device.createBuffer({size:128,usage:GPUBufferUsage.MAP_READ|GPUBufferUsage.COPY_DST});
          const sampler=device.createSampler({minFilter:'linear',magFilter:'linear'});
          const binds=device.createBindGroup({layout:debug.getBindGroupLayout(0),entries:[
              {binding:9,resource:sampler},{binding:15,resource:gi.params},{binding:16,resource:gi.light},{binding:21,resource:{buffer:data}}]});
          const cam={x:0,y:1.5,z:0};
          let last;
          async function test(name,lit=1,count=1,forced=true,sample=1){
              const init=device.createCommandEncoder();
              for(const v of [sun,moving])init.beginRenderPass({colorAttachments:[],depthStencilAttachment:
                {view:v,depthClearValue:v===sun?lit:1,depthLoadOp:'clear',depthStoreOp:'store'}}).end();
              device.queue.submit([init.finish()]);
              const start=performance.now();
              for(let i=0;i<count;i++){
                  const enc=device.createCommandEncoder();
                  const changed=geo.apply(scene.pull().edits);
                  gi.update(enc,cam,changed,forced,forced,sample);
                  if(i===count-1){
                      const pass=enc.beginComputePass();pass.setPipeline(debug);pass.setBindGroup(0,binds);pass.dispatchWorkgroups(1);pass.end();
                      enc.copyBufferToBuffer(data,0,host,0,128);
                  }
                  device.queue.submit([enc.finish()]);
              }
              await host.mapAsync(GPUMapMode.READ);
              const ms=(performance.now()-start)/count;
              const vals=[...new Float32Array(host.getMappedRange())].map(v=>v.toFixed(3));
              host.unmap();
              console.log(name,vals.slice(0,3).join(', '),ms.toFixed(3)+'ms');
              return vals.map(Number);
          }
          const initial=await test('sealed',0);
          scene.hide(5);
          const opened=await test('hole in roof',0);
          const red=await test('hole in sunlight',1);
          scene.put(2,{...room[2],color:'#1030fe'});
          const blue=await test('blue spill',1);
          scene.put(2,room[2]);scene.put(5,room[5]);
          const restored=await test('restored',0);
          scene.hide(5);
          const parts=[box(-1.9,4,0,2.2,.2,6),box(1.9,4,0,2.2,.2,6),box(0,4,-1.9,1.6,.2,2.2),box(0,4,1.9,1.6,.2,2.2)];
          parts.forEach((b,k)=>scene.put(24000+k,{...b,fractured:true}));
          const aperture=await test('cut 1.6m skylight',0,1,false,1);
          scene.put(24004,{...box(0,4,0,1.6,.2,1.6),moving:true});
          const delayed=await test('block in motion',0,1,false,0);
          const closed=await test('stationary sample 1',0,1,false,1);
          scene.put(24004,{...box(20,4,0,1.6,.2,1.6),moving:true});
          const reopened=await test('moved block',0,3,false,0);
          cam.x=13;
          const translated=await test('same point, grid moved',0,1,false,1);
          cam.x=81;
          await test('outside grid',0,1,false,1);
          cam.x=0;
          const back=await test('grid back',0,1,false,1);
          return {errors,initial,opened,red,blue,restored,aperture,delayed,closed,reopened,translated,back};
        },{code,js});
        const {errors,initial,opened,red,blue,restored,aperture,delayed,closed,reopened,translated,back}=result;
        assert.deepEqual(errors,[]);
        assert(opened[0]>initial[0]+.02);
        assert(red[28]>blue[28]+.025&&blue[30]>red[30]+.025,'wall color did not bounce onto the floor');
        assert.deepEqual(initial,restored);
        assert.deepEqual(aperture,delayed);
        assert(aperture[0]>closed[0]+.01);
        assert(closed.every((v,i)=>Math.abs(v-initial[i])<.003));
        for(const test of [reopened,translated,back])assert.deepEqual(test,aperture);
        console.log('Indirect lighting verified on eight floor probes');
    }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});

