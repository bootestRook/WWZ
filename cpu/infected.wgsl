struct View {eye:vec4f,right:vec4f,up:vec4f,front:vec4f,screen:vec4f,sunBox:vec4f}
struct Pose {p:vec3f,n:u32}
@group(0) @binding(0) var<uniform> camera:View;
@group(0) @binding(1) var<storage,read> poses:array<Pose>;
@group(0) @binding(2) var cityShadow:texture_depth_2d;
@group(0) @binding(3) var compareSun:sampler_comparison;
@group(0) @binding(4) var grit:texture_2d_array<f32>;
@group(0) @binding(5) var repeatUV:sampler;
@group(0) @binding(6) var<uniform> fires:array<vec4f,12>;
struct Instance {
    @location(0) base:vec4f, @location(1) motion:vec4f,
    @location(2) frames:vec4f, @location(3) blend:vec4f,
    @builtin(vertex_index) i:u32,
}
struct Surface {
    @builtin(position) pos:vec4f,
    @location(0) world:vec3f,
    @location(1) tint:vec3f,
    @location(2) flash:f32,
    @location(3) normal:vec3f,
    @location(4) bind:vec3f,
    @location(5) @interpolate(flat) kind:u32,
    @location(6) @interpolate(flat) seed:f32,
    @location(7) face:vec3f,
    @location(8) @interpolate(flat) stain:vec3f,
}
fn project(p:vec3f)->vec4f {
    let q=p-camera.eye.xyz;
    let z=dot(q,camera.front.xyz);
    let nd=vec2f(dot(q,camera.right.xyz)/camera.right.w,dot(q,camera.up.xyz)/camera.up.w);
    return vec4f(nd+z*camera.screen.zw,.085,z);
}
fn rise(base:vec4f,dz:f32)->f32 {
    // Sample both ends of the foot on the clamped ramp. At either landing
    // the front foot and the rear foot can be on different planes.
    if(abs(abs(base.x)-72.)>3.5 || abs(base.z+38.5)>10.){return 0.;}
    let z=base.z+30.;
    let h=clamp(z,-17.,0.);
    if(abs(base.y-h*(6./17.))>.25){return 0.;}
    return (clamp(z+dz*base.w,-17.,0.)-h)*(6./17.)/base.w;
}
// Small-angle rotation about a joint. Apply the same rotation to its normal
// so the chest and shoulders roll through light instead of sliding in it.
fn swing(v:vec3f,omega:vec3f)->vec3f {
    let tangent=cross(omega,v);
    return v+tangent+.5*cross(omega,tangent);
}
@vertex fn vs(a:Instance,@location(4) link:vec3u)->Surface {
    let j=vec4u(a.frames)+vec4u(link.x);
    let f=poses[j.x];
    let g=poses[j.y];
    var p=mix(f.p,g.p,a.blend.x);
    var n=mix(unpack4x8snorm(f.n),unpack4x8snorm(g.n),a.blend.x);
    var fraction=a.blend.y;
    var stain=vec3f(0.);
    if(fraction>1.){
        // Exact 24-bit integer: intensity, height, lateral offset, pose mix.
        let data=u32(fraction);
        fraction=f32(data&1023u)/1023.;
        stain=vec3f((f32((data>>10u)&31u)-16.)/64.,f32((data>>15u)&63u)/32.,f32(data>>21u)*.018+.064);
    }
    if(a.blend.z>0.){
        let u=poses[j.z];
        let v=poses[j.w];
        p=mix(p,mix(u.p,v.p,fraction),a.blend.z);
        n=mix(n,mix(unpack4x8snorm(u.n),unpack4x8snorm(v.n),fraction),a.blend.z);
    }
    let arm=f32((link.y>>24u)&31u)/31.;
    var flash=a.motion.z;
    if(flash>1.){
        let code=u32(flash);
        let zone=(code>>21u)&3u;
        let packed=vec3u(code,code>>7u,code>>14u)&vec3u(127u);
        let angle=(vec3f(packed)-64.)/128.;
        let strength=min(1.,length(angle)*3.);
        let spine=max(smoothstep(.72,1.03,p.y),arm);
        let omega=angle*spine*(1.-arm*.25);
        let h=p.y;
        if(zone==3u){
            // A separate neck pivot lets the face snap up before the torso.
            let neck=vec3f(0.,1.34,-.209);
            let tilt=angle*vec3f(1.52,.84,1.1)*smoothstep(1.29,1.44,h)*(1.-arm);
            p=neck+swing(p-neck,tilt);
            n=vec4f(swing(n.xyz,tilt),n.w);
        }
        let pivot=vec3f(0.,.815,0.);
        p=pivot+swing(p-pivot,omega);
        p.y-=spine*strength*select(.075,.033,zone==3u);
        n=vec4f(swing(n.xyz,omega),n.w);
        let band=.39+.38*f32(zone);
        flash=.26*strength*(1.-smoothstep(.075,.34,abs(h-band)));
    }else if(flash>0.){
        p+=vec3f(-.043,-.046,.176)*flash*saturate((p.y-.63)*1.65);
        flash*=.28;
    }
    let material=unpack4x8unorm(link.y);
    let tuck=arm*max(0.,a.motion.w-1.);
    let dye=unpack4x8unorm(u32(a.blend.w)).rgb*1.22;
    let seed=fract(dot(dye,vec3f(12.7,5.38,9.28))+a.base.w*37.15);
    let build=fract(42.32*seed);
    let heft=mix(.92,1.09,build);
    p.x*=heft*(1.-.22*tuck);
    p.z=mix(p.z,-.21,.32*tuck);
    let d=a.motion.xy;
    let dz=d.y*p.z-d.x*p.x;
    let lift=rise(a.base,dz)*select(1.-smoothstep(.08,.58,p.y),1.,a.motion.w<0.);
    let world=a.base.xyz+a.base.w*vec3f(dot(d.yx,p.xz),p.y+lift,dz);
    let fabric=material.xyz;
    let rotated=vec3f(dot(d.yx,n.xz),n.y,d.y*n.z-d.x*n.x);
    let kind=link.y>>29u;
    let tone=select(vec3f(1.),vec3f(.766,.744,.739)+seed*vec3f(.35,.32,.27),kind==1u);
    let hair=mix(vec3f(.64,.62,.68),vec3f(1.84,1.78,1.65),pow(build,3.));
    let color=fabric*select(select(tone,dye,kind==0u),hair,kind==2u);
    let coords=vec3u(link.z,link.z>>10u,link.z>>20u)&vec3u(1023u);
    let face=(vec3f(coords)-vec3f(420,256,420))*.5;
    return Surface(project(world),world,color,flash,rotated,poses[link.x].p,kind,seed,face,stain);
}
@fragment fn fs(a:Surface)->@location(0) vec4f {
    let face=normalize(cross(dpdy(a.world),dpdx(a.world)));
    let aligned=select(-a.normal,a.normal,dot(face,a.normal)>=0.);
    let n=normalize(.048*face+.952*aligned);
    let V=normalize(camera.eye.xyz-a.world);
    let L=vec3f(-.498,.779,.382);
    let distance=1./a.pos.w;
    let shadowUV=(a.world.xz-vec2f(-.64,.49)*a.world.y-camera.sunBox.xy)*camera.sunBox.z+.5;
    let shadow=textureSampleCompareLevel(cityShadow,compareSun,shadowUV,(179.94-a.world.y)/256.);
    let sunshine=select(1.,shadow,all(abs(shadowUV-.5)<vec2f(.499)));
    let wrap=saturate(dot(n,L)*.86+.14)*sunshine;
    let rim=pow(1.-saturate(dot(n,V)),3.);
    var glow=vec3f(0.);
    var gloss=.023;
    var exponent=14.;
    var paint=a.tint;
    if(distance<21.){
        // Rest-pose projection keeps fabric, ash and dried stains attached
        // through locomotion, climbing and blending into a different pose.
        let uv=a.bind.xy+vec2f(.61,-.42)*a.bind.z+vec2f(a.seed,.21*a.seed);
        let mip=clamp(log2(distance*.63),0.,3.);
        let dust=textureSampleLevel(grit,repeatUV,uv*1.24,11,mip);
        let grain=textureSampleLevel(grit,repeatUV,uv*4.6,11,mip+1.);
        let streak=textureSampleLevel(grit,repeatUV,uv*vec2f(2.9,.82),11,mip);
        let detail=1.-smoothstep(11.,21.,distance);
        let fleck=grain.r-.5;
        let wash=dust.r-.5;
        var albedo=paint*(1.+.29*wash+.23*fleck+.13*(dust.g-.5));
        if(a.kind==0u){
            let seam=sin(uv.y*127.+dust.r*7.+sin(uv.x*23.)*2.);
            albedo*=1.-.16*pow(.5+.5*seam,7.)*(1.-smoothstep(2.,8.,distance));
            albedo*=.89+.14*streak.g+.15*grain.a;
            // Light cloth picks up the strongest stains at the collar and cuffs.
            let neck=1.-smoothstep(.045,.265,length(vec2f(a.bind.x,a.bind.y-1.39)));
            let stain=smoothstep(.57,.72,.46*dust.r+.29*streak.g+.17*grain.r+.24*neck);
            albedo=mix(albedo,vec3f(.254,.083,.066)*(.68+grain.a),stain*.86);
        }else if(a.kind==1u){
            let veins=textureSampleLevel(grit,repeatUV,uv*vec2f(3.57,1.47),11,mip+.47);
            let bruise=smoothstep(.49,.68,dust.r*.65+streak.r*.35+.18*fleck);
            albedo*=mix(vec3f(1.03,1.012,.96),vec3f(.65,.58,.69),bruise*.75);
            let dry=smoothstep(.62,.746,.35*streak.r+.32*dust.r+.28*grain.a+.18*fleck);
            albedo=mix(albedo,vec3f(.29,.105,.088),dry*.82);
            if(a.face.y> -65.){
                let uvf=a.face.xy;
                let absXY=vec2f(abs(uvf.x),uvf.y);
                let mask=1.-smoothstep(-96.,-42.,a.face.z);
                let cheek=smoothstep(16.,41.,absXY.x)*(1.-smoothstep(68.,80.,absXY.x));
                let eye=length((absXY-vec2f(31.5,119.))*vec2f(.80,1.));
                let lip=length((absXY-vec2f(0.,49.))*vec2f(.77,1.));
                let orbit=1.-smoothstep(13.,35.,eye+2.2*wash+fleck);
                let mouth=1.-smoothstep(12.,39.,lip+wash*7.+2.*fleck);
                let hollow=cheek*(1.-smoothstep(0.,27.,abs(uvf.y-79.+.32*(absXY.x-43.))));
                let crease=1.-smoothstep(.3,3.9,abs(absXY.x-18.-(84.-uvf.y)*.48+wash));
                var skinTone=albedo*vec3f(1.,.971,.94);
                skinTone*=1.-.28*hollow-.21*crease*(1.-smoothstep(8.,25.,abs(uvf.y-69.)));
                skinTone*=1.-orbit*vec3f(.36,.505,.46)-mouth*vec3f(.17,.41,.39);
                let scars=textureSampleLevel(grit,repeatUV,uvf*vec2f(.008,.004)+a.seed,11,mip);
                let cheekSide=select(1.,-1.,a.seed>.48)*uvf.x;
                let trail=abs(cheekSide-(30.+7.*wash+6.*(scars.g-.4)+.15*(86.-uvf.y)));
                let sick=smoothstep(.71,.91,.52*scars.a+.51*grain.r+.26*streak.g);
                let split=(1.-smoothstep(1.,8.+scars.a*5.,trail))*(1.-smoothstep(10.,60.,abs(uvf.y-57.)));
                let crust=saturate(.82*split+.7*sick*(.32+hollow+orbit+mouth));
                skinTone=mix(skinTone,vec3f(.302,.104,.077)*(.46+grain.g),crust);
                albedo=mix(albedo,skinTone,mask);
            }
            let veinsMask=smoothstep(.43,.72,veins.b+.21*fleck);
            albedo*=1.-vec3f(.32,.44,.36)*veinsMask;
            if(a.face.y< -65.){
                let stain=smoothstep(.59,.77,.54*streak.r+.37*dust.a+.18*veins.r+.18*fleck);
                albedo=mix(albedo,vec3f(.273,.092,.08)*(.62+grain.r),stain);
            }
            gloss=.049+.073*dry;exponent=25.;
        }else if(a.kind==2u){
            albedo*=.66+.55*streak.g+.35*fleck;
            gloss=.038;exponent=9.;
        }else if(a.kind==3u){
            albedo=paint*.91;
            gloss=.37;exponent=82.;
            glow+=vec3f(.21,.24,.25)*pow(saturate(dot(n,normalize(V+.24*camera.up.xyz-.29*camera.right.xyz))),88.);
        }else if(a.kind==4u){
            albedo*=.84;gloss=.073;exponent=32.;
        }else if(a.kind==5u){
            gloss=.08;exponent=16.;
        }
        if(a.stain.z>0. && a.kind<=2u){
            let dp=a.bind.xy-a.stain.xy;
            let spread=length(dp*vec2f(1.,select(.68,1.,dp.y>0.)));
            let radius=a.stain.z*(.97+.88*wash+.54*fleck+.46*(streak.r-.5));
            let wet=1.-smoothstep(radius*.58,radius+.018,spread);
            let tone=mix(vec3f(.134,.008,.014),vec3f(.52,.027,.032),saturate(.52+fleck+wash));
            albedo=mix(albedo,tone,wet*.96);
            gloss+=wet*.11;
        }
        paint=mix(paint,albedo,detail);
        for(var j=0;j<6;j++){
            let r=fires[j].xyz-a.world;
            let reach=saturate(1.-dot(r,r)*.036);
            let incidence=.27+.73*saturate(dot(r,n)*inverseSqrt(.03+dot(r,r)));
            glow+=paint*vec3f(1.,.329,.064)*reach*reach*incidence*fires[j].w;
        }
    }
    let reflected=pow(saturate(dot(n,normalize(L+V))),exponent);
    let key=vec3f(1.,.854,.665);
    let shade=vec3f(.484,.539,.589)+vec3f(.108,.135,.155)*n.y;
    let light=shade+key*(.59*wrap+.081*rim)+vec3f(.12,.155,.18)*rim;
    let ao=.73+.27*smoothstep(.035,.52,a.bind.y);
    let surface=(paint*light+key*reflected*gloss*sunshine+glow)*ao;
    if(a.flash<0. && fract(52.982*fract(dot(a.pos.xy,vec2f(.06711,.00584))))>1.+a.flash){discard;}
    let warm=surface+vec3f(.51,.11,.065)*max(0.,a.flash);
    return vec4f(mix(vec3f(.57,.61,.61),warm,exp2(-.007*distance)),1.);
}
@vertex fn ground(a:Instance)->Surface {
    let uv=vec2f(f32(a.i&1u),f32(a.i>>1u))*2.-1.;
    var off=vec2f(uv.x*.59+.13,uv.y*.55-.1);
    if(a.motion.w<0.){
        let d=a.motion.xy;
        let local=uv*vec2f(.48,1.14);
        off=vec2f(dot(d.yx,local),d.y*local.y-d.x*local.x);
    }
    let p=a.base.xyz+vec3f(off.x,.024+rise(a.base,off.y),off.y)*a.base.w;
    return Surface(project(p),vec3f(uv,0),vec3f(.02,.026,.032),saturate(abs(a.motion.w)),vec3f(0),vec3f(0),0u,0.,vec3f(0),vec3f(0));
}
@fragment fn contact(a:Surface)->@location(0) vec4f {
    return vec4f(a.tint,a.flash*.68*saturate(1.-dot(a.world.xy,a.world.xy)));
}
