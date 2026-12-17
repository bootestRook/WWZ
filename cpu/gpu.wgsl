// All positions are Y up. Use an infinite reversed depth projection: the sky
// clears to zero and the nearest point has depth one.
struct View {
    eye:vec4f, right:vec4f, up:vec4f, front:vec4f,
    screen:vec4f, sunBox:vec4f, mirror:vec4f,
    oldEye:vec4f, oldRight:vec4f, oldUp:vec4f, oldFront:vec4f,
}
struct Item {
    x:vec4f,y:vec4f,z:vec4f,center:vec4f,size:vec4f
}
@group(0) @binding(0) var<uniform> view:View;
@group(0) @binding(1) var<storage,read> items:array<Item>;
@group(0) @binding(2) var<storage,read> faces:array<vec4f>;
@group(0) @binding(3) var atlas:texture_2d_array<f32>;
@group(0) @binding(4) var linearRepeat:sampler;
@group(0) @binding(5) var cityShadow:texture_depth_2d;
@group(0) @binding(6) var looseShadow:texture_depth_2d;
@group(0) @binding(7) var compareSun:sampler_comparison;
@group(0) @binding(8) var mirrors:texture_2d_array<f32>;
@group(0) @binding(9) var linearClamp:sampler;
@group(0) @binding(10) var keys:texture_2d<u32>;
@group(0) @binding(11) var depthMap:texture_depth_2d;
@group(0) @binding(12) var<storage,read_write> reticle:vec2u;
@group(0) @binding(20) var<storage,read> strikes:array<vec4f>;
@group(0) @binding(22) var<uniform> fires:array<vec4f,12>;

const LIGHT = vec3f(-.64,1.,.49);
const SUN = normalize(LIGHT);
const NEAR = .085;
fn basis(o:Item)->mat3x3f{return mat3x3f(o.x.xyz,o.y.xyz,o.z.xyz);}
fn project(point:vec3f,shift:vec2f)->vec4f {
    let delta=point-view.eye.xyz;
    let d=dot(delta,view.front.xyz);
    return vec4f(dot(delta,view.right.xyz)/view.right.w + shift.x*d,
                 dot(delta,view.up.xyz)/view.up.w + shift.y*d,NEAR,d);
}
fn sunPosition(p:vec3f)->vec3f {
    return vec3f((p.xz-LIGHT.xz*p.y-view.sunBox.xy)*view.sunBox.z+.5,(180.-p.y)/256.);
}
struct Model {
    @location(0) vertex:vec4f,
    @location(1) id:u32,
    @builtin(vertex_index) index:u32,
}
struct Corners {
    @builtin(position) pos:vec4f,
    @location(0) @interpolate(flat) key:u32,
    @location(1) @interpolate(flat) rgb:u32,
    @location(2) uv:vec2f,
    @location(3) @interpolate(flat) blade:u32,
    @location(4) point:vec3f,
    @location(5) curved:vec3f,
}
fn corner(a:Model)->Corners {
    var v:Corners;
    let o=items[a.id];
    let face=a.index/3u;
    let scale=select(vec3f(1.),o.size.xyz,o.center.w==0.);
    v.point=basis(o)*(a.vertex.xyz*scale)+o.center.xyz;
    // The high byte of RGB is free. Keep 24 face bits without increasing
    // visibility bandwidth or changing the 16-bit instance ID used by picking.
    v.key=((a.id+1u)<<16u)|(face&65535u);
    let mat=(u32(o.x.w)>>10u)&15u;
    let rgb=select(faces[face].w,a.vertex.w,mat==9u);
    v.rgb=select(u32(rgb),u32(o.y.w),o.y.w>0.)|((face>>16u)<<24u);
    v.blade=select(0u,1u,mat==9u);
    if(mat==14u && o.center.w>0.){v.curved=unpack4x8unorm(u32(a.vertex.w)).xyz;}
    if(v.blade!=0u){
        let cornerIndex=a.index%3u;
        let second=faces[face].w;
        let uv=select(vec2f(1.-second,1.),vec2f(1.,second),cornerIndex==1u);
        let offset=vec2f(f32(v.rgb&1u),f32((v.rgb>>1u)&1u));
        v.uv=(offset+select(uv,vec2f(0.),cornerIndex==0u)*.996+.002)*.5;
    }
    return v;
}
@vertex fn cityVertex(a:Model)->Corners {
    var v=corner(a);
    v.pos=project(v.point,view.screen.zw);
    return v;
}
@vertex fn shadowVertex(a:Model)->Corners {
    var v=corner(a);
    let pt=sunPosition(v.point);
    v.pos=vec4f(pt.x*2.-1.,1.-pt.y*2.,pt.z,1.);
    return v;
}
fn leafMask(v:Corners,mip:f32)->vec3f {
    let texel=textureSampleLevel(atlas,linearRepeat,v.uv,10,mip);
    if(texel.a<.44){discard;}
    return min(vec3f(1.),texel.rgb/max(.56,texel.a))*unpack4x8unorm(v.rgb).g;
}
@fragment fn castShadow(v:Corners) {
    if(v.blade!=0u){_ = leafMask(v,2.);}
}
fn faceIndex(key:u32,rgb:u32)->u32 {
    return (key&65535u)|((rgb>>24u)<<16u);
}
@fragment fn opaque(v:Corners)->@location(0) vec2u {
    let rgb=select(v.rgb,pack4x8unorm(vec4f(v.curved,0.))|(v.rgb&0xff000000u),any(v.curved>vec3f(0.)));
    return vec2u(v.key,rgb);
}
@fragment fn foliage(v:Corners)->@location(0) vec2u {
    let texelSpan=max(length(dpdx(v.uv)),length(dpdy(v.uv)))*512.;
    let rgb=pack4x8unorm(vec4f(leafMask(v,log2(max(1.,texelSpan))),0.))|(v.rgb&0xff000000u);
    return vec2u(v.key,rgb);
}

fn sunlight(p:vec3f,n:vec3f)->f32 {
    let coord=sunPosition(p+n*.025);
    let edge=max(abs(coord.x-.5),abs(coord.y-.5));
    if(edge>.5){return 1.;}
    let uv=coord.xy;
    let z=coord.z-(.027+.05*(1.-abs(dot(n,SUN))))/256.;
    let texel=.75/vec2f(textureDimensions(cityShadow));
    let a=textureSampleCompareLevel(cityShadow,compareSun,uv+texel*vec2f(.6,.9),z);
    let b=textureSampleCompareLevel(cityShadow,compareSun,uv+texel*vec2f(-.9,.6),z);
    let c=textureSampleCompareLevel(cityShadow,compareSun,uv+texel*vec2f(.9,-.6),z);
    let d=textureSampleCompareLevel(cityShadow,compareSun,uv+texel*vec2f(-.6,-.9),z);
    let debris=textureSampleCompareLevel(looseShadow,compareSun,uv,z-.00024);
    return mix(min((a+b+c+d)*.25,debris),1.,smoothstep(.415,.498,edge));
}

// One mirrored view for each of the two exposed directions of the annex.
// Mirror the geometry instead of reflecting the view matrix: the visible
// pixel in the main view and the glass lookup share screen coordinates.
@vertex fn mirrorVertex(a:Model)->Corners {
    var v=corner(a);
    var q=v.point;
    if(view.mirror.z==0.){q.z=2.*view.mirror.y-q.z;}
    else{q.x=2.*view.mirror.x-q.x;}
    v.pos=project(q,vec2f(0.));
    return v;
}
@fragment fn mirrorDraw(v:Corners)->@location(0) vec4f {
    let side=select(2u,0u,view.mirror.z==1.);
    let plane=select(view.mirror.y,view.mirror.x,side==0u);
    if((v.point[side]-plane)*(view.eye[side]-plane)<0.){discard;}
    let item=items[(v.key>>16u)-1u];
    let n=basis(item)*faces[faceIndex(v.key,v.rgb)].xyz;
    var color=unpack4x8unorm(v.rgb).rgb;
    if(v.blade!=0u){color=leafMask(v,3.);}
    let lit=sunlight(v.point,n);
    let k=vec3f(.57,.66,.76)+.09*n.y+vec3f(.55,.42,.28)*lit*saturate(dot(SUN,n)*1.6);
    let dist=1./v.pos.w;
    return vec4f(mix(color*k,vec3f(.73,.81,.88),saturate((dist-20.)/(dist+154.))),1.);
}
fn mirrorColor(p:vec3f,n:vec3f,dir:vec3f)->vec4f {
    let side=abs(n.x)>.9;
    let diff=select(p.z-view.mirror.y,p.x-view.mirror.x,side);
    if(view.mirror.w==0. || abs(diff)>2.1){return vec4f(0.);}
    let pos=project(p,vec2f(0.));
    let uv=pos.xy/pos.w*vec2f(.5,-.5)+.5;
    let rgba=textureSampleLevel(mirrors,linearClamp,uv,select(0,1,side),0.);
    let sky=skyColor(reflect(dir,n));
    return vec4f(mix(sky,rgba.rgb,rgba.a),.96);
}
@vertex fn screenVertex(@builtin(vertex_index) id:u32)->@builtin(position) vec4f {
    return vec4f(f32((id<<1u)&2u)*2.-1.,f32(id&2u)*2.-1.,0.,1.);
}
// WebGPU loadOp clears a whole attachment. A depth-only triangle honours
// the scissor and resets just the silhouette touched by a structural edit.
@vertex fn resetDepth(@builtin(vertex_index) id:u32)->@builtin(position) vec4f {
    return vec4f(f32((id<<1u)&2u)*2.-1.,f32(id&2u)*2.-1.,1.,1.);
}
fn sight(px:vec2f)->vec3f {
    let ndc=(px/view.screen.xy-.5)*vec2f(2.,-2.)-view.screen.zw;
    return view.front.xyz+view.right.xyz*(ndc.x*view.right.w)+view.up.xyz*(ndc.y*view.up.w);
}
// Horizon-based contact darkening in world units, bounded to a small
// neighbourhood. Reconstruct only the points with a valid nearby depth.
fn contactLight(px:vec2i,p:vec3f,n:vec3f,d:f32)->f32 {
    if(d>78.){return 1.;}
    let radius=clamp(view.screen.y*.25/(view.up.w*d),2.,42.);
    var ao=0.;
    for(var i=0u;i<10u;i++){
        let angle=2.4*f32(i);
        let offset=vec2i(round(vec2f(cos(angle),sin(angle))*radius*(.11+.092*f32(i))));
        let q=px+offset;
        let z=textureLoad(depthMap,q,0);
        if(z>0.){
            let delta=sight(vec2f(q)+.5)*(NEAR/z)-p;
            let length2=max(.000001,dot(delta,delta));
            ao+=saturate(dot(delta,n)*inverseSqrt(length2)-.09)*saturate(1.-length2*1.65);
        }
    }
    return 1.-min(.31,.091*ao);
}
@fragment fn illuminate(@builtin(position) xy:vec4f)->@location(0) vec4f {
    let px=vec2i(xy.xy);
    let info=textureLoad(keys,px,0);
    let z=textureLoad(depthMap,px,0);
    if(all(px==vec2i(view.screen.xy*.5))){reticle=vec2u(info.x>>16u,bitcast<u32>(z));}
    let ray=sight(xy.xy);
    let dir=normalize(ray);
    if(info.x==0u){return vec4f(skyColor(dir),1.);}
    let o=items[(info.x>>16u)-1u];
    let face=faces[faceIndex(info.x,info.y)];
    let ln=face.xyz;
    var n=basis(o)*ln;
    let d=NEAR/z;
    let rel=ray*d;
    let p=view.eye.xyz+rel;
    var flags=u32(o.x.w);
    var base=o;
    var impact=vec4f(0.);
    // A partial cut should neither re-tile the old glass nor move its frame.
    // Only faces inside the original bounds expose fracture material.
    if(o.size.w>0.){
        flags|=65536u;
        impact=strikes[u32(o.size.w)-1u];
        base=items[u32(o.size.w)-1u];
        let plane=transpose(basis(base))*(o.center.xyz-base.center.xyz);
        if(dot(ln,plane)+.5*dot(abs(ln),o.size.xyz-base.size.xyz)<-.0005){flags|=16384u;}
    }
    let q=transpose(basis(base))*(p-base.center.xyz);
    var albedo=unpack4x8unorm(info.y).rgb;
    if(((flags>>10u)&15u)==14u && o.center.w>0.){
        n=basis(o)*normalize(albedo*2.-1.);
        albedo=unpack4x8unorm(u32(select(face.w,o.y.w,o.y.w>0.))).rgb;
    }
    let color=surface(p,q,n,ln,albedo,base.size.xyz,base.center.xyz,flags,dir,d,sunlight(p,n),impact);
    var ao=1.;
    let mat=(flags>>10u)&15u;
    if(mat!=9u && mat!=5u){ao=contactLight(px,rel,n,d);}
    var glow=vec3f(0.);
    if(d<95.){
        for(var i=0;i<6;i++){
            let rayToLight=fires[i].xyz-p;
            let reach=saturate(1.-dot(rayToLight,rayToLight)*.036);
            let incidence=.27+.73*saturate(dot(rayToLight,n)*inverseSqrt(.03+dot(rayToLight,rayToLight)));
            glow+=vec3f(1.,.329,.064)*reach*reach*incidence*fires[i].w;
        }
    }
    if(d<45.){
        for(var i=6;i<12;i++){
            let rayToLight=fires[i].xyz-p;
            let r2=dot(rayToLight,rayToLight);
            if(r2>56. || fires[i].w==0. || rayToLight.y<0.){continue;}
            let cone=saturate((rayToLight.y+.29)*inverseSqrt(.12+r2));
            let incidence=saturate(dot(n,rayToLight)*inverseSqrt(.08+r2));
            let radiance=select(vec3f(1.,.651,.366),vec3f(.487,.892,.873),fires[i].w<0.);
            glow+=radiance*albedo*cone*(.15+.85*incidence)*pow(1.-r2/56.,2.)*1.28;
        }
    }
    // The street target's spare channel carries a puddle mask until resolve.
    var wet=0.;
    if(n.y>.98 && d<32. && (mat==1u || mat==2u || mat==3u || mat==12u)){
        let basin=sheet(11,p.xz*45.,d*.067);
        let grit=sheet(11,p.xz*211.,d*.296);
        let level=.66*basin.a+.21*basin.r+.185*grit.r+.21*basin.b;
        wet=(1.-smoothstep(.372,.454,level))*(1.-smoothstep(16.,32.,d));
    }
    return vec4f((color+glow)*ao,1.-wet);
}
