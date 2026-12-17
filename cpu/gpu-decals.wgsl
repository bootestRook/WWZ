// Lettering and construction dust share the projection of the opaque pass.
// Paint sits on a fixed plane, including its shadow, runoff and fog.
@group(0) @binding(23) var letters:texture_2d_array<f32>;
@group(0) @binding(24) var clouds:texture_2d_array<f32>;

struct Sprite {
    @builtin(position) clip:vec4f,
    @location(0) uv:vec2f,
    @location(1) @interpolate(flat) tint:vec4f,
    @location(2) @interpolate(flat) layer:i32,
    @location(3) world:vec3f,
    @location(4) @interpolate(flat) facing:vec3f,
}
@vertex fn billboard(@builtin(vertex_index) k:u32, @location(0) pos:vec4f,
                   @location(1) extent:vec4f, @location(2) color:vec4f)->Sprite {
    let uv=vec2f(f32(k&1u),f32(k>>1u));
    let edge=uv*vec2f(2.,-2.)+vec2f(-1.,1.);
    var o:Sprite;
    o.tint=color;
    o.layer=i32(pos.w);
    o.uv=uv*vec2f(extent.w,1.);
    let q=pos.xyz-view.eye.xyz;
    let z=dot(q,view.front.xyz);
    o.clip=vec4f(0.,0.,-1.,1.);
    if(o.layer>=0){
        o.facing=normalize(vec3f(-extent.y,0.,extent.x));
        let size=extent.z*view.screen.y/(view.up.w*max(.05,z));
        if(dot(q,o.facing)>-.05 || size<4.){return o;}
        o.world=pos.xyz+vec3f(extent.x*edge.x,extent.z*edge.y,extent.y*edge.x);
        o.clip=project(o.world,view.screen.zw);
        o.clip.z*=1.00004;
        o.tint.a*=smoothstep(4.,11.,size);
    }else{
        if(z<1.2 || z>96.){return o;}
        let offset=edge*min(extent.x,.6*z*view.up.w)*vec2f(1.,extent.y);
        o.world=pos.xyz+offset.x*view.right.xyz+offset.y*view.up.xyz;
        o.clip=project(o.world,view.screen.zw);
        o.tint.a*=min(1.,(z-1.2)*.32);
    }
    return o;
}
@fragment fn paint(s:Sprite)->@location(0) vec4f {
    let du=dpdx(s.uv);
    let dv=dpdy(s.uv);
    if(s.layer<0){
        return s.tint*textureSampleLevel(clouds,linearClamp,s.uv,-s.layer-1,0.);
    }
    let p=s.world;
    let ray=p-view.eye.xyz;
    let d=length(ray);
    let uv=vec2f(dot(p.xz,s.facing.zx*vec2f(1.,-1.)),p.y);
    let footprint=2.*d*view.up.w/view.screen.y;
    let film=sheet(11,uv*vec2f(111.,37.),footprint*100.);
    let chip=sheet(11,uv*381.,footprint*381.);
    let fleck=sheet(11,uv*940.,footprint*940.);
    let wear=smoothstep(.71,.91,.46*film.a+.50*chip.a+.34*fleck.a+.19*chip.b);
    let streak=smoothstep(.35,.8,film.g+.31*(chip.r-.5));
    let alpha=textureSampleGrad(letters,linearClamp,s.uv,s.layer,du,dv).r;
    let light=sunlight(p+s.facing*.03,s.facing);
    let daylight=light*max(0.,dot(s.facing,SUN));
    let aged=mix(s.tint.rgb,s.tint.rgb*vec3f(.64,.48,.38),.49*streak+.36*chip.b);
    let reflectance=vec3f(.645,.668,.664)+vec3f(.415,.325,.205)*daylight+.13*s.tint.a;
    let ink=aged*reflectance*(.92+.24*(chip.g-.5)+.28*(fleck.r-.5));
    let face=smoothstep(.04,.38,-dot(ray/d,s.facing));
    let opacity=alpha*s.tint.a*face*(.98-(.72-.30*s.tint.a)*wear-.19*chip.b)*(1.-.28*smoothstep(30.,105.,d));
    return vec4f(airLight(ink,ray/d,d),opacity);
}
