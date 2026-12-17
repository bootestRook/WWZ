// Smoke layers use the same depth test and camera as the street. Sources
// are in world metres, with radius measured at the base of the flame.
function createAtmosphere(device,world,resources){
    const fires=world.fires;
    const lamps=world.objects.filter(o=>o.mat==='beacon').map(o=>o.m.slice(9));
    const fixtures=world.objects.filter(o=>o.mat==='glow'&&!o.target&&o.size)
        .map(o=>[...o.m.slice(9),o.color.slice(1,3)<o.color.slice(3,5)?-1:1]);
    const lights=device.createBuffer({label:'Local lighting',size:12*16,usage:GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST});
    const sources=new Float32Array(48);
    const capacity=fires.length*(22+4+18)+lamps.length;
    const buffer=device.createBuffer({label:'Embers and smoke',size:capacity*32,usage:GPUBufferUsage.VERTEX|GPUBufferUsage.COPY_DST});
    const data=new Float32Array(capacity*8);
    const module=device.createShaderModule({label:'Wind and fire',code:`
struct View {eye:vec4f,right:vec4f,up:vec4f,front:vec4f,screen:vec4f,sunBox:vec4f}
@group(0) @binding(0) var<uniform> view:View;
@group(0) @binding(1) var masks:texture_2d_array<f32>;
@group(0) @binding(2) var linearRepeat:sampler;
struct Flare {
    @builtin(position) pos:vec4f,
    @location(0) uv:vec2f,
    @location(1) @interpolate(flat) params:vec4f,
}
@vertex fn project(@builtin(vertex_index) i:u32,@location(0) center:vec4f,@location(1) detail:vec4f)->Flare {
    let uv=vec2f(f32(i&1u),f32(i>>1u))*2.-1.;
    let delta=center.xyz-view.eye.xyz;
    let d=dot(view.front.xyz,delta);
    let p=vec2f(dot(delta,view.right.xyz),dot(delta,view.up.xyz))+uv*vec2f(center.w,detail.x);
    let clip=p/vec2f(view.right.w,view.up.w)+view.screen.zw*d;
    return Flare(vec4f(clip,.085,d),uv,vec4f(detail.yzw,d));
}
fn noise(uv:vec2f)->vec4f {
    return textureSampleLevel(masks,linearRepeat,uv,11,1.);
}
@fragment fn paint(a:Flare)->@location(0) vec4f {
    let time=view.sunBox.w;
    let k=a.params.x;
    let seed=a.params.y;
    let alpha=a.params.z;
    let d=a.params.w;
    let uv=a.uv;
    let fade=smoothstep(.28,1.64,d)*exp2(-d*.009);
    let r=dot(uv,uv);
    if(k==0.){
        let q=uv*.33+vec2f(seed*.283,seed*.572-time*.025);
        let soft=noise(q*.53);
        let billow=noise(q+soft.ra*.108);
        let edge=(billow.r-.5)*.44+(.5-soft.a)*.41;
        let mask=smoothstep(.0,.59,1.-r+edge)*saturate((1.-r)*2.);
        let v=.061+.144*billow.a+.066*soft.r+.049*uv.y;
        let haze=mix(vec3f(v,v*.981,v*.947),vec3f(.51,.54,.553),1.-fade);
        return vec4f(haze,mask*alpha*(.71+.27*billow.a));
    }
    if(k==1.){
        let v=(uv.y+1.)*.5;
        let q=vec2f(uv.x*.35+seed,v*.54-time*.41);
        let drift=noise(q*.65);
        let flame=noise(q+drift.ra*.09);
        let body=1.-abs(uv.x+(drift.a-.5)*.57*v)-v*.95;
        let fuel=body+(flame.r-.5)*.63+(flame.a-.5)*.34;
        let core=smoothstep(.16,.85,fuel);
        let opacity=smoothstep(.03,.29,fuel)*smoothstep(0.,.22,v)*(1.-smoothstep(.68,.98,v));
        let color=mix(vec3f(1.,.138,.017),vec3f(1.36,.96,.37),core);
        return vec4f(color,fade*opacity*alpha*(1.-smoothstep(.57,1.,r)));
    }
    let halo=max(0.,exp2(-r*6.9)-.009);
    return vec4f(1.,.158+.47*halo*halo,.019,fade*halo*alpha);
}`});
    const pipeline=device.createRenderPipeline({layout:'auto',primitive:{topology:'triangle-strip'},
        vertex:{module,entryPoint:'project',buffers:[{arrayStride:32,stepMode:'instance',attributes:[
            {shaderLocation:0,offset:0,format:'float32x4'},{shaderLocation:1,offset:16,format:'float32x4'}]}]},
        fragment:{module,entryPoint:'paint',targets:[{format:'rgba8unorm',blend:{
            color:{srcFactor:'src-alpha',dstFactor:'one-minus-src-alpha'},alpha:{srcFactor:'one',dstFactor:'one-minus-src-alpha'}}}]},
        depthStencil:{format:'depth32float',depthWriteEnabled:false,depthCompare:'greater-equal'}});
    const group=device.createBindGroup({layout:pipeline.getBindGroupLayout(0),entries:[0,3,4].map((k,binding)=>({binding,resource:resources[k]}))});
    function draw(pass,cam,t,visible){
        let n=0,l=0;
        const stamp=(x,y,z,w,h,kind,seed,opacity)=>{
            data.set([x,y,z,w,h,kind,seed,opacity],n*8);
            n++;
        };
        sources.fill(0);
        for(const [x,y,z,r] of fires){
            const distance=Math.hypot(cam.x-x,cam.y-y,cam.z-z);
            if(distance>226 || !visible(x,y+15*r,z,22*r,0))continue;
            const seed=x+z*.6, intensity=.98+.111*Math.sin(t*15+seed)+.095*Math.sin(t*21.2);
            if(distance<90&&l<6)sources.set([x,y+r*.55,z,r*.81],l++*4);
            const T=t*.079;
            // Emit oldest wisps first, growing and bending with the wind.
            for(let i=21;i>=0;i--){
                const j=i+Math.floor(T*22)*-1;
                const f=(i+T*22%1)/22,h=f*r*31;
                const w=r*(.84+Math.sqrt(f)*2.35+f*4.8);
                const delta=seed+j*3.88;
                stamp(x+h*(.06+.43*f)+Math.sin(delta+f*6)*w*.32,y+.72*r+h,
                    z+Math.cos(delta)*w*.31-h*.08,w,w*1.27,0,delta,
                    Math.min(1,f*20)*(.81-.42*f)*(1-f*f));
            }
            stamp(x,y+.49*r,z,2.21*r,2.19*r,2,0,.49*intensity);
            for(let i=-1;i<2;i++){
                const H=r*(.91+.19*Math.cos(seed+t*8+i)+.42*(1-Math.abs(i)));
                stamp(x+i*.41*r,y+.51*H,z+i*.18*r,.76*r,H,1,seed+i*.73,.98);
            }
            if(distance<70)for(let j=0;j<18;j++){
                const k=(j*.61+t*.523)%1;
                stamp(x+r*(k*k+Math.sin(3.84*j+4*k)*.71),y+(.47+4*k)*r,z+Math.cos(j*5.1)*r,
                    .021*r,.074*r,2,0,1-k*k);
            }
        }
        for(const [x,y,z] of lamps){
            if(!visible(x,y,z,.5,0)||Math.hypot(cam.x-x,cam.y-y,cam.z-z)>64)continue;
            const pulse=Math.max(0,Math.sin(t*5.18+.5*Math.floor(x*.12)))**4;
            stamp(x+Math.sin(cam.yaw)*.14,y,z+Math.cos(cam.yaw)*.14,.73,.63,2,0,.27+.67*pulse);
        }
        const range=([x,y,z])=>(x-cam.x)**2+(y-cam.y)**2+(z-cam.z)**2;
        const near=fixtures.filter(p=>range(p)<43*43&&(p[1]<0)===(cam.y<0)).sort((a,b)=>range(a)-range(b));
        for(let i=0;i<Math.min(6,near.length);i++)sources.set(near[i],24+4*i);
        device.queue.writeBuffer(lights,0,sources);
        if(!n)return;
        device.queue.writeBuffer(buffer,0,data,0,n*8);
        pass.setPipeline(pipeline);pass.setBindGroup(0,group);pass.setVertexBuffer(0,buffer);pass.draw(4,n);
    }
    return {draw,lights};
}
