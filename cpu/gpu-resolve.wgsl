// Keep colour history on the GPU. Alpha encodes logarithmic eye depth so
// disoccluded pixels can reject the last frame without another depth copy.
@group(0) @binding(13) var currentImage:texture_2d<f32>;
@group(0) @binding(14) var previousImage:texture_2d<f32>;
// March a short reflected ray through the street depth. Missing reflections
// keep the diffuse sky tint, e.g. at screen edges or behind a parked bus.
fn puddle(base:vec3f,uv:vec2f,d:f32,wet:f32)->vec3f {
    let delta=sight(uv)*d;
    let dir=normalize(delta)*vec3f(1.,-1.,1.);
    let fresnel=pow(1.-saturate(dir.y),3.);
    let t=dot(dir,view.front.xyz);
    let plane=vec2f(dot(dir,view.right.xyz)/view.right.w,dot(dir,view.up.xyz)/view.up.w);
    let ndc=uv/view.screen.xy*vec2f(2.,-2.)+vec2f(-1.,1.);
    let stepDir=plane-ndc*t;
    let damp=base*vec3f(.77,.824,.855);
    var distance=.22;
    var old=0.;
    for(var step=0;step<18;step++){
        let dist=d+distance*t;
        let xy=uv/view.screen.xy+stepDir*(distance/dist)*vec2f(.5,-.5);
        if(dist<.1 || any(xy<=vec2f(0.)) || any(xy>=vec2f(1.))){break;}
        let z=textureLoad(depthMap,vec2i(xy*view.screen.xy),0);
        let gap=dist-NEAR/max(.00001,z);
        if(gap>=0. && gap<(distance-old)*1.3+.085){
            let bounce=textureSampleLevel(currentImage,linearClamp,xy,0.).rgb;
            let edge=min(xy,1.-xy);
            let fade=smoothstep(.0,.065,min(edge.x,edge.y))*(1.-smoothstep(12.,39.,distance));
            return mix(base,mix(damp,bounce,fade*(.31+.56*fresnel)),wet);
        }
        old=distance;
        distance=distance*1.24+.105;
    }
    return mix(base,damp,wet);
}
@fragment fn resolve(@builtin(position) coord:vec4f)->@location(0) vec4f {
    let px=vec2i(coord.xy);
    let street=textureLoad(currentImage,px,0);
    var rgb=street.rgb;
    let z=textureLoad(depthMap,px,0);
    let d=NEAR/max(z,.00001);
    if(street.a<.98){rgb=puddle(rgb,coord.xy,d,1.-street.a);}
    let enc=saturate(log2(d+1.)/12.);
    let sampleIndex=view.eye.w;
    if(sampleIndex>1.){
        rgb=mix(textureLoad(previousImage,px,0).rgb,rgb,1./sampleIndex);
    }else if(sampleIndex==0. && view.front.w>0.){
        let delta=view.eye.xyz-view.oldEye.xyz+sight(coord.xy)*d;
        let front=dot(view.oldFront.xyz,delta);
        let old=vec2f(dot(view.oldRight.xyz,delta)/view.oldRight.w,
                      dot(view.oldUp.xyz,delta)/view.oldUp.w)/max(.001,front);
        let uv=(old+vec2f(view.oldEye.w,view.oldFront.w))*vec2f(.5,-.5)+.5;
        let prev=textureSampleLevel(previousImage,linearClamp,uv,0.);
        let err=abs(prev.a-saturate(log2(1.+max(0.,front))/12.));
        if(front>.085 && all(uv>vec2f(0.)) && all(uv<vec2f(1.)) && err<.005){
            let a=textureLoad(currentImage,px+vec2i(1,0),0).rgb;
            let b=textureLoad(currentImage,px+vec2i(-1,0),0).rgb;
            let c=textureLoad(currentImage,px+vec2i(0,1),0).rgb;
            let e=textureLoad(currentImage,px+vec2i(0,-1),0).rgb;
            let lo=min(min(a,b),min(c,e));
            let hi=max(max(a,b),max(c,e));
            let motion=length(uv*view.screen.xy-coord.xy);
            let weight=mix(.62,.24,smoothstep(1.,28.,motion));
            rgb=mix(rgb,clamp(prev.rgb,min(lo,rgb),max(hi,rgb)),weight);
        }
    }
    return vec4f(rgb,enc);
}
@fragment fn present(@builtin(position) coord:vec4f)->@location(0) vec4f {
    let rgb=textureLoad(currentImage,vec2i(coord.xy),0).rgb;
    let ndc = 2.*coord.xy/view.screen.xy-1.;
    let luma = dot(rgb,vec3f(.24,.66,.10));
    let film = mix(vec3f(luma),rgb,.81)+vec3f(-.012,.012,.023)*(1.-luma);
    let vignette = 1.-.164*smoothstep(.22,1.9,dot(ndc,ndc));
    let grade = (film*1.102-.027)*vignette;
    return vec4f(grade,1.);
}
