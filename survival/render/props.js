// The emergency team, field equipment and brief battle effects share the
// city's reversed depth buffer. All coordinates below are metres, feet on Y=0.
function createPropsDraw(device,view,objects,meshes){
    const {sin,cos,hypot,min,max,abs,PI}=Math;
    const ink=0x142531, seal=0x273942, steel=0x526775, edge=0x91a8ae;
    const chalk=0xe1e0cc, amber=0xffad35, orange=0xd55b25, mint=0x52ffd6, red=0xff4531;
    const pair=[-1,1];
    const shader=device.createShaderModule({label:'Evacuation squad',code:`
struct View {eye:vec4f,right:vec4f,up:vec4f,front:vec4f,screen:vec4f}
@group(0) @binding(0) var<uniform> view:View;
struct Part {
    @location(0) origin:vec4f, @location(1) x:vec4f,
    @location(2) y:vec4f, @location(3) z:vec4f,
}
struct Visual {
    @builtin(position) clip:vec4f,
    @location(0) point:vec3f,
    @location(1) @interpolate(flat) tint:vec4f,
    @location(2) local:vec3f,
    @location(3) @interpolate(flat) size:vec3f,
    @location(4) @interpolate(flat) cargo:f32,
}
fn project(d:vec3f) -> vec4f {
    let z=dot(d,view.front.xyz);
    let xy=vec2f(dot(d,view.right.xyz)/view.right.w,dot(d,view.up.xyz)/view.up.w);
    return vec4f(xy+z*view.screen.zw,.085,z);
}
fn rgb(x:f32)->vec3f{return unpack4x8unorm(u32(x)).bgr;}
@vertex fn prop(p:Part,@location(4) v:vec3f)->Visual{
    let delta=p.origin.xyz-view.eye.xyz+p.x.xyz*v.x+p.y.xyz*v.y+p.z.xyz*v.z;
    let dims=vec3f(length(p.x.xyz),length(p.y.xyz),length(p.z.xyz));
    return Visual(project(delta),delta,vec4f(rgb(p.origin.w),p.x.w),v,dims,p.y.w);
}
fn speck(q:vec2f)->f32{
    let s=fract(q.xyx*vec3f(.103,.112,.134));
    let r=s+dot(s,s.yzx+33.33);
    return fract((r.x+r.y)*r.z);
}
fn grain(p:vec2f)->f32{
    let i=floor(p);
    let t=smoothstep(vec2f(0.),vec2f(1.),fract(p));
    return mix(mix(speck(i),speck(i+vec2f(1.,0.)),t.x),
               mix(speck(i+vec2f(0.,1.)),speck(i+vec2f(1.,1.)),t.x),t.y);
}
@fragment fn matte(a:Visual)->@location(0) vec4f {
    let n=normalize(cross(dpdy(a.point),dpdx(a.point)));
    let sun=saturate(dot(n,normalize(vec3f(-.64,1.,.49))));
    let ambient=vec3f(.55,.58,.61)+sun*vec3f(.38,.32,.27)+n.y*.13;
    let rim=pow(saturate(1.-abs(dot(n,normalize(a.point)))),3.)*.062;
    let haze=exp2(-.009/a.clip.w);
    let q=a.local*a.size;
    let uv=vec2f(q.x-.62*q.z,q.y+.73*q.z);
    let pixel=length(fwidth(uv));
    let grain1=(grain(uv*16.)-.5)*(1.-smoothstep(.012,.055,pixel));
    let grain2=(grain(uv*153.)-.5)*(1.-smoothstep(.002,.009,pixel));
    // Faded paint, darkened hems and abraded corners, in each part's own space.
    let d=(.5-abs(a.local))*a.size;
    let bevel=max(min(d.x,d.y),min(max(d.x,d.y),d.z));
    let worn=(1.-smoothstep(.0001,.005,bevel))*(1.-smoothstep(.005,.024,pixel));
    let wear=mix(.94+.22*grain1+.2*grain2+.12*a.local.y,1.,max(0.,-a.tint.w));
    var reflectance=a.tint.rgb*(ambient*wear+max(0.,a.tint.w))+rim+worn*(.109+.21*grain2);
    if(a.cargo>0. && a.tint.w<=0.){
        // Low sun, oxidised edges, vertical rain streaks and a muddy waterline.
        let base=uv+vec2f(a.cargo*2.1,a.cargo*.57);
        let wash=grain(base*vec2f(56.,6.));
        let dirt=smoothstep(.05,.54,-a.local.y+.27*(wash-.46)+.23*grain1);
        let chip=smoothstep(.12,.38,grain2+.48*grain1+.18*worn);
        reflectance=mix(reflectance,vec3f(.19,.167,.124),chip*.72);
        reflectance*=.65+.19*wash+.11*grain1-.38*dirt;
    }
    // Teammates and interactables never occlude the camera at point-blank range.
    let coverage=smoothstep(.18,.57,length(a.point));
    let noise=fract(52.982*fract(dot(a.clip.xy,vec2f(.06711,.00583))));
    if(noise>coverage){discard;}
    return vec4f(mix(vec3f(.57,.61,.61),reflectance,haze),1.);
}
struct Sprite {
    @builtin(position) clip:vec4f,
    @location(0) position:vec3f,
    @location(1) @interpolate(flat) tint:vec4f,
    @location(2) @interpolate(linear) linearUV:vec2f,
    @location(3) @interpolate(flat) material:vec3f,
}
@vertex fn sprite(p:Part,@builtin(vertex_index) i:u32)->Sprite {
    let uv=vec2f(f32(i&1u),f32(i>>1u))*2.-1.;
    let kind=p.y.w;
    let center=p.origin.xyz-view.eye.xyz;
    var d=center;
    if(kind==-3. || kind==1. || kind==3. || kind==6. || kind==8. || (kind>=10. && kind<=14.)){
        d+=uv.x*p.x.xyz+uv.y*p.y.xyz;
    }else if(kind==2. || kind==-2.){ // World-space trail with constant minimum screen width.
        let axis=p.x.xyz;
        let side=cross(center,axis);
        let right=side/max(.000001,length(side));
        d+=axis*uv.x;
        let pixel=abs(dot(d,view.front.xyz))*2.*view.up.w/view.screen.y;
        let width=select(vec2f(1.1,4.5),vec2f(2.2,18.),kind==-2.);
        d+=right*uv.y*clamp(p.y.x,width.x*pixel,width.y*pixel);
    }else if(kind==-1.){ // Acid film, oriented on the ground.
        d+=uv.x*p.x.xyz+uv.y*p.y.xyz;
    }else if(kind==-4.){ // Keep nearby medical crosses clear of the sight.
        let radius=min(p.x.x,abs(dot(d,view.front.xyz))*view.up.w*.102);
        d+=(view.right.xyz*uv.x+view.up.xyz*uv.y)*radius;
    }else if(kind==4.){ // Drops stretch along their projected velocity.
        let axis=p.x.xyz;
        let along=vec2f(dot(axis,view.right.xyz),dot(axis,view.up.xyz));
        let length2=dot(along,along);
        let unit=select(vec2f(0.,1.),along*inverseSqrt(max(.00000001,length2)),length2>.00000001);
        let pixel=abs(dot(d,view.front.xyz))*2.*view.up.w/view.screen.y;
        let radius=max(p.y.x,pixel*.94);
        let offset=unit*uv.x*(radius+sqrt(length2))+vec2f(-unit.y,unit.x)*uv.y*radius;
        d+=view.right.xyz*offset.x+view.up.xyz*offset.y;
    }else{
        d+=view.right.xyz*uv.x*p.x.x+view.up.xyz*uv.y*p.x.y;
    }
    return Sprite(project(d),vec3f(uv,kind),vec4f(rgb(p.origin.w),p.x.w),uv,p.z.xyz);
}
// Keep the toxic edge close to the actual contact radius. Only the inside
// swirls, so a stationary player can read the boundary even as it evaporates.
fn acidFilm(a:Sprite,uv:vec2f)->vec4f{
    let radius=length(uv);
    if(radius>1.){discard;}
    let p=uv*6.+a.material.x;
    let age=a.material.y;
    let crust=grain(p*2.7);
    let gap=1.-radius-.075*crust;
    let rim=1.-smoothstep(.0,.065,abs(gap-.023));
    let wave=grain(p+vec2f(crust*.78,age*.64));
    let foam=smoothstep(.53,.92,.59*wave+.41*crust);
    let dye=mix(vec3f(.084,.22,.039),a.tint.rgb,saturate(.36*wave+.71*foam+.82*rim));
    let opacity=(.72+.23*rim)*smoothstep(-.019,.015,gap);
    return vec4f(dye,opacity*a.tint.w*exp2(-.008/a.clip.w));
}
${bloodShader}
${ordnanceShader}
${scarShader}
${abilityShader}
@fragment fn fade(a:Sprite)->@location(0) vec4f {
    let kind=round(a.position.z);
    if(kind<=-2.){return abilityLight(a,kind);}
    if(kind==-1.){return acidFilm(a,a.position.xy);}
    let uv=select(a.position.xy,a.linearUV,kind==2.);
    let q=dot(uv,uv);
    if(kind>=10.){return scar(a,uv,kind);}
    if(kind>=7.){return explosion(a,uv,kind);}
    if(kind>=4.){return blood(a,uv,kind);}
    var opacity=exp2(-6.8*q);
    if(kind==1.){opacity=saturate(1.-q);}
    if(kind==2.){opacity=(1.-uv.y*uv.y)*(1.-uv.x*uv.x);}
    if(kind==3.){opacity=saturate(1.-abs(q-.89)*10.);}
    return vec4f(a.tint.rgb,opacity*a.tint.w*exp2(-.008/a.clip.w));
}`});
    const layout=device.createBindGroupLayout({entries:[
        {binding:0,visibility:GPUShaderStage.VERTEX,buffer:{type:'uniform'}}
    ]});
    const group=device.createBindGroup({layout,entries:[{binding:0,resource:{buffer:view}}]});
    const pipe=device.createPipelineLayout({bindGroupLayouts:[layout]});
    function pipeline(blended){
        const buffers=[{arrayStride:64,stepMode:'instance',attributes:
            [0,1,2,3].map(shaderLocation=>({shaderLocation,offset:16*shaderLocation,format:'float32x4'}))}];
        if(!blended)buffers.push({arrayStride:12,attributes:[{shaderLocation:4,offset:0,format:'float32x3'}]});
        return device.createRenderPipeline({layout:pipe,vertex:{module:shader,entryPoint:blended?'sprite':'prop',buffers},
            fragment:{module:shader,entryPoint:blended?'fade':'matte',targets:[{format:'rgba8unorm',
                blend:blended?{color:{srcFactor:'src-alpha',dstFactor:'one-minus-src-alpha'},
                    alpha:{srcFactor:'one',dstFactor:'one-minus-src-alpha'}}:undefined}]},
            primitive:{topology:blended?'triangle-strip':'triangle-list'},
            depthStencil:{format:'depth32float',depthWriteEnabled:!blended,depthCompare:'greater'}});
    }
    const solid=pipeline(false),translucent=pipeline(true);

    // Shared unit lofts, drawn once per shape regardless of the number of props.
    const mesh=[],batches=[];
    function batch(first,count,limit){
        const data=new Float32Array(limit*16);
        const buffer=device.createBuffer({size:data.byteLength,label:'Rescue kit',
            usage:GPUBufferUsage.VERTEX|GPUBufferUsage.COPY_DST});
        const b={first,count,data,buffer,n:0};batches.push(b);return b;
    }
    function loft(n,profile,limit){
        const first=mesh.length/3;
        const rings=profile.map(([h,w])=>Array.from({length:n},(_,i)=>{
            const a=PI*(i*2+1)/n;
            return [w*cos(a),h,w*sin(a)];
        }));
        for(let l=1;l<rings.length;l++){
            const a=rings[l-1],b=rings[l];
            for(let i=0;i<n;i++){
                const j=(i+1)%n;
                mesh.push(...a[i],...a[j],...b[i],...b[i],...a[j],...b[j]);
            }
        }
        const a=rings[0],b=rings[rings.length-1];
        for(let i=2;i<n;i++)mesh.push(...a[0],...a[i],...a[i-1],...b[0],...b[i-1],...b[i]);
        return batch(first,mesh.length/3-first,limit);
    }
    const block=loft(4,[[-.5,Math.SQRT1_2],[.5,Math.SQRT1_2]],4096);
    const tube=loft(8,[[-.5,.54],[.5,.54]],768);
    const form=loft(8,[[-.5,.34],[-.37,.47],[.21,.54],[.43,.48],[.5,.29]],512);
    const lens=loft(10,[[-.5,.21],[-.31,.44],[.06,.52],[.34,.42],[.5,.22]],256);
    const head=loft(12,[[-.5,.225],[-.377,.407],[-.159,.48],[.176,.519],[.382,.451],[.5,.19]],16);
    const fx=batch(0,4,4096);
    const shape=uploadGPU(device,new Float32Array(mesh),GPUBufferUsage.VERTEX,'Squad silhouettes');
    const heroColor=HEROES.map(x=>parseInt(x.color.slice(1),16));
    const roleColor=ROLES.map(x=>parseInt(x.color.slice(1),16));
    const gait=new Map(),muzzles=new Map(),particles=[];
    const sprite=emit.bind(null,fx);
    const impacts=createImpactEffects(defenceObjects(objects),sprite);
    const rounds=createOrdnance(sprite,stamp,trail,impacts.patch);
    const abilities=createAbilityEffects(sprite,stamp,trail,roleColor);
    const scars=createScars(objects,sprite,meshes,impacts.patch);
    let eventCursor=0,lastTime=0,match;
    let X,Y,Z,C,S,cargo=0;
    function base(x,y,z,yaw=0){X=x;Y=y;Z=z;C=cos(yaw);S=sin(yaw);}
    function at(x,y,z){return [X+C*x+S*z,Y+y,Z+C*z-S*x];}
    function emit(b,x,y,z,color,ax,ay,az,k,bx,by,bz,mode,cx=0,cy=0,cz=0){
        const i=b.n*16,d=b.data;
        if(i>=d.length)return;
        b.n++;
        d[i]=x;d[i+1]=y;d[i+2]=z;d[i+3]=color;
        d[i+4]=ax;d[i+5]=ay;d[i+6]=az;d[i+7]=k;
        d[i+8]=bx;d[i+9]=by;d[i+10]=bz;d[i+11]=mode;
        d[i+12]=cx;d[i+13]=cy;d[i+14]=cz;
    }
    function box(x,y,z,w,h,d,color,glow=0,pitch=0,b=block){
        const c=cos(pitch),s=sin(pitch);
        emit(b,X+C*x+S*z,Y+y,Z+C*z-S*x,color,C*w,0,-S*w,glow,
            S*s*h,c*h,C*s*h,cargo,S*c*d,-s*d,C*c*d);
    }
    // Local +Y stretches from A to B for bones, rails and warning stripes.
    function link(a,b,w,color,d=w,glow=0,model=tube){
        const x=b[0]-a[0],y=b[1]-a[1],z=b[2]-a[2],l=hypot(x,y,z);
        if(l<.0001)return;
        const ux=x/l,uy=y/l,uz=z/l;
        const c=hypot(uy,uz),rx=c,ry=c>0?-ux*uy/c:1,rz=c>0?-ux*uz/c:0;
        const fx=ry*uz-rz*uy,fy=rz*ux-rx*uz,fz=rx*uy-ry*ux;
        const center=at(a[0]+x*.5,a[1]+y*.5,a[2]+z*.5);
        emit(model,...center,color,(C*rx+S*rz)*w,ry*w,(C*rz-S*rx)*w,glow,
            C*x+S*z,y,C*z-S*x,0,(C*fx+S*fz)*d,fy*d,(C*fz-S*fx)*d);
    }
    function stamp(x,y,z,r,color,k,h=r){emit(fx,x,y,z,color,r,h,0,k,0,0,0,0);}
    function floor(w,d,k=.63,ripple=0){
        emit(fx,X,Y+(ripple?.094:.051),Z,ripple||0x07131e,C*w,0,-S*w,k,S*d,0,C*d,ripple?3:1);
    }
    function trail(a,b,w,color,k){
        emit(fx,(a[0]+b[0])*.5,(a[1]+b[1])*.5,(a[2]+b[2])*.5,color,
            (b[0]-a[0])*.5,(b[1]-a[1])*.5,(b[2]-a[2])*.5,k,w,0,0,2);
    }
    function cross(x,y,z,size,color,glow=.37){
        box(x,y,z,size*.32,size,.013,color,glow);
        box(x,y,z,size,size*.32,.014,color,glow);
    }
    // Distinct proportions, hair, uniform and badge. The class colour stays
    // legible on the shoulders and pack even when everyone's facing the horde.
    function survivor(p,t,events,near){
        const hero=p.hero,woman=hero===1||hero===3,down=p.down>0;
        const cloth=heroColor[hero],mark=roleColor[p.role],hair=[0x23202a,0x20202a,0x433532,0x202237][hero];
        const skin=[0xc38b69,0xf3bb94,0xb57f5f,0xe9b292][hero];
        const pants=[0x303c4b,0x2a474e,0x56514c,0x373a52][hero];
        const speed=hypot(p.vx,p.vz),stride=down?0:min(1,speed/5);
        let cycle=gait.get(p.id);
        if(!cycle||cycle.time>t)cycle={time:t,phase:p.id};
        cycle.phase+=min(.1,t-cycle.time)*min(22,speed*2.28);
        cycle.time=t;gait.set(p.id,cycle);
        const a=cycle.phase,travel=max(speed,.01);
        const vx=(C*p.vx-S*p.vz)/travel,vz=(S*p.vx+C*p.vz)/travel;
        const squat=down?.54:0;
        const hip=(woman?.895:.935)-squat-.035*stride*cos(2*a)+.007*sin(t*3+p.id);
        const chest=hip+(woman?.395:.42),lean=down?-.21:-.05-.065*stride;
        const width=[.453,.383,.49,.385][hero];
        floor(down?.62:.48,down?.7:.38);
        // A translating foot and bent knee preserve stance on strafe and retreat.
        for(const side of pair){
            const reach=sin(a)*side*.31*stride;
            const lift=max(0,side*cos(a))*stride*.23;
            const x=side*width*.255;
            const foot=[x*1.24+vx*reach,.10+lift,down?(side<0?.4:-.26):vz*reach+side*.055];
            const knee=[(foot[0]+x)*.5,(hip+foot[1])*.5+.05*stride,foot[2]*.55-.085-.14*lift];
            if(down){knee[1]=side<0?.105:.4;knee[2]=side<0?-.035:-.33;}
            link([x,hip+.04,.02],knee,.185,pants,.2,0,form);
            link(knee,foot,.143,pants,.145,0,form);
            box(foot[0],foot[1]-.025,foot[2]-.036,.15,.14,.264,ink,0,lift,form);
            if(near){
                box(knee[0],knee[1],knee[2]-.066,.135,.164,.078,seal,0,.17,form);
                box(foot[0],foot[1]-.077,foot[2]-.043,.153,.046,.273,0x14191d,0,lift);
                box(foot[0],foot[1]+.043,foot[2],.155,.105,.161,0x3a3836,0,.08,form);
                box(x*1.53,hip-.128,knee[2]*.25,.074,.175,.145,steel);
            }
        }
        box(0,hip+.045,0,width*.84,.23,.26,pants,0,0,form);
        link([0,hip+.054,.01],[0,chest+.125,lean],width,cloth,.295,0,form);
        box(0,hip+.128,lean*.22,width*.86,.086,.307,ink,0,0,tube);
        box(0,chest-.027,lean-.115,width*.70,.259,.121,seal,0,down?-.48:-.14,form);
        box(0,chest-.062,lean+.165,width*.8,.372,.185,seal,0,down?-.4:-.12,form);
        box(0,chest-.067,lean+.258,width*.49,.243,.075,mark,0,down?-.4:-.12,form);
        if(p.role===1)cross(0,chest-.07,lean+.309,.128,chalk);
        else box(0,chest-.028,lean+.293,.177,.033,.016,chalk,.28);
        if(p.shield>0)stamp(...at(0,chest,lean+.301),.38,mint,.43);
        if(near){
            for(const side of pair){
                box(side*width*.29,chest+.002,lean-.126,.056,.23,.056,pants,0,-.24);
                box(side*width*.29,chest+.022,lean-.157,.062,.049,.018,chalk,.14,-.24);
                box(side*.088,hip+.114,-.147,.092,.119,.103,steel,0,-.06);
                box(side*.088,hip+.133,-.201,.096,.03,.015,ink);
                box(side*width*.335,chest-.147,lean+.171,.102,.143,.105,pants);
            }
            for(let i=-1;i<=1;i++)box(.057*i,chest-.035,lean-.18,.048,.111,.068,steel,0,-.17);
            box(.113,chest+.086,lean+.187,.046,.12,.077,ink);
            box(.113,chest+.198,lean+.187,.01,.145,.01,ink);
        }
        const face=chest+.245-(down?.076:0),z=lean-(down?.155:.057);
        link([0,chest,lean],[0,face,z],.14,skin);
        box(0,chest+.099,lean,.259,.094,.264,hero===0?orange:pants,0,-.12,tube);
        box(0,face,z,.19,.231,.209,skin,-.84,0,head);
        box(0,face+.088,z+.018,.213,.133,.238,hair,0,.17,lens);
        box(0,face+.029,z+.064,.204,.167,.143,hair,0,.1,form);
        if(hero===1){
            box(0,face+.089,z+.145,.087,.079,.081,mint,0,0,tube);
            link([0,face+.081,z+.141],[.041,face-.137,z+.194+.03*cos(2*a)],.083,hair,.085,0,form);
        }
        if(hero===2){
            box(0,face-.076,z-.022,.18,.097,.184,hair,0,-.19,form);
            box(0,face+.112,z,.247,.156,.25,0xeaaa31,0,0,lens);
            box(0,face+.065,z-.031,.246,.028,.316,amber,0,0,tube);
        }
        if(hero===3)box(0,face+.012,z+.071,.221,.229,.193,hair,0,.12,form);
        if(near){
            for(const side of pair){
                box(side*.093,face+.009,z,.031,.062,.046,skin,0,0,lens);
                // Place small features against the curved cheek and brow.
                const brow=woman?.029:.023;
                link([side*.015,face+brow,z-.104],[side*.059,face+brow+.009,z-.087],woman?.006:.011,hair,.01);
                link([side*.018,face+.006,z-.102],[side*.057,face+.008,z-.086],.011,chalk,.007);
                box(side*.036,face+.007,z-.099,.015,.015,.014,hair,0,0,lens);
                link([side*.017,face+.011,z-.106],[side*.058,face+.015,z-.087],.005,hair);
                link([side*.054,face+.087,z-.069],[side*.083,face+(woman?-.035:.01),z-.047],
                    woman?.043:.031,hair,.041,0,form);
                if(hero===3){
                    box(side*.112,face+.013,z,.058,.107,.102,ink,0,0,form);
                    box(side*.135,face+.013,z,.024,.065,.067,cloth,.1,0,form);
                }
            }
            if(hero===3)link([.142,face+.01,z],[.055,face-.048,z-.128],.014,ink);
            box(0,face-.019,z-.1,.024,.047,.026,skin,0,.31,form);
            box(0,face-.052,z-.094,.045,.007,.012,0x864c40,0,0,lens);
            if(hero===3||hero===0)for(let j=-1;j<=1;j++){
                link([.039*j,face+.092,z-.065],[.04*j+.025,face+.04+.012*j,z-.111],
                    .061,hair,.03,0,form);
            }
        }
        function arm(side,hand,elbow,pitch){
            const shoulder=[side*width*.49,chest+.024,lean];
            link(shoulder,elbow,.156,cloth,.163,0,form);
            link(elbow,hand,.113,pants,.126,0,form);
            box(...shoulder,.174,.157,.179,mark,0,0,lens);
            box(...hand,.099,.122,.107,ink,0,pitch,form);
            if(near){
                box(...elbow,.129,.123,.13,steel,0,0,lens);
                box(shoulder[0]*1.19,chest-.073,lean-.03,.149,.04,.163,chalk,.1,.32,tube);
            }
        }
        const config=weaponConfig(p);
        let kick=0,swing=0;
        for(const ev of events)if(ev.pid===p.id&&t-ev.t<.35){
            const age=t-ev.t;
            if(ev.type==='shot'&&!ev.drone)kick=max(kick,1-age*8);
            if(ev.type!=='melee'||down)continue;
            if(ev.quick){
                if(!config?.melee)swing=max(swing,sin(age*PI/.32));
            }else if(p.gun===CLUB&&ev.gun===CLUB){
                const phase=age*GUNS[CLUB].interval/(.35*config.interval);
                if(phase<1)swing=max(swing,sin(phase*PI));
            }
        }
        if(p.gun<0){
            for(const side of pair){
                const reach=side>0?swing:0;
                arm(side,[side*.158,chest-.058,lean-.283-.31*reach],
                    [side*.277,chest-.278+.213*reach,lean-.089-.215*reach],.6);
            }
            return;
        }
        if(p.gun===CLUB){
            // The wrist leads the sweep, carrying the whole rod across the chest.
            const pitch=down?-.37:.99-.99*swing+.33*p.pitch,yaw=.42-1.63*swing;
            const x=.267-.381*swing,y=chest-.157+.087*swing,z=lean-.309-.151*swing;
            const rod=f=>[x+f*sin(yaw)*cos(pitch),y+f*sin(pitch),z-f*cos(yaw)*cos(pitch)];
            arm(1,rod(0),[.309-.156*swing,chest-.268+.113*swing,lean-.111-.17*swing],pitch);
            arm(-1,[-.207,chest-.084,lean-.297],[-.304,chest-.26,lean-.107],.5);
            link(rod(-.10),rod(.112),.046,ink);
            link(rod(.109),rod(.661),.041,edge);
            link(rod(.551),rod(.666),.062,steel);
            link(rod(.634),rod(.676),.065,edge);
            link(rod(.083),rod(.126),.055,amber);
            if(near)link(rod(-.113),rod(-.082),.054,steel);
            return;
        }
        if(p.gun===SAW){
            const spin=!down&&!p.drawing&&p.swing>0;
            const pitch=down?-.41:min(.65,max(-.87,.52*p.pitch+(spin?.009*sin(117*t):-.14)));
            const cp=cos(pitch),sp=sin(pitch);
            const x=.092,y=chest-.169+(spin?.005*cos(127*t):0),z=lean-(spin?.301:.226);
            const saw=(f,h=0,u=0)=>[x+u,y+sp*f+cp*h,z-cp*f+sp*h];
            arm(1,saw(0),[.29,chest-.247,lean-.056],pitch);
            arm(-1,saw(.24,.166,-.094),[-.235,chest-.212+.096*sp,lean-.223],pitch);
            link(saw(-.052),saw(.116),.041,ink);
            box(...saw(.212),.178,.17,.255,orange,0,pitch);
            box(...saw(.23,-.072),.188,.066,.262,ink,0,pitch);
            for(const s of pair)link(saw(.23,-.038,.084*s),saw(.24,.166,.112*s),.034,ink);
            link(saw(.24,.166,-.112),saw(.24,.166,.112),.035,ink);
            box(...saw(.57),.026,.119,.474,ink,0,pitch);
            box(...saw(.57),.034,.086,.474,edge,0,pitch);
            link(saw(.807,0,-.013),saw(.807,0,.013),.118,ink);
            if(near){
                link(saw(.807,0,-.017),saw(.807,0,.017),.084,edge);
                link(saw(.807,0,-.019),saw(.807,0,.019),.026,steel);
                box(...saw(.433),.036,.026,.121,amber,0,pitch);
                box(...saw(.34,.104),.205,.074,.02,seal,0,pitch);
                for(let i=0;i<4;i++)box(...saw(.16+.026*i,.026),.182,.063,.012,ink,0,pitch);
                const chain=spin?t*.86*GUNS[SAW].interval/config.interval%.048-.024:0;
                for(const s of pair)for(let i=0;i<9;i++){
                    const f=.377+.048*i+s*chain;
                    box(...saw(f,.063*s),.036,.017,.022,steel,0,pitch);
                }
            }
            return;
        }
        // The short reload dip, recoil and reach all move both hand targets.
        const reload=p.reload>0?sin(PI*min(1,p.reload/config.reload)):0;
        const pitch=down?-1:min(1.05,max(-1.12,p.pitch*.81-(p.aim?0:.19)-reload*.72+kick*.084));
        const cp=cos(pitch),sp=sin(pitch),length=[.65,.5,.61,.72,.69,.27][p.gun];
        const gx=.103-.19*swing,gy=chest+.045+(p.aim?.08:0)-reload*.076-.15*swing;
        const gz=lean-.23+.069*kick-.195*swing;
        const grip=f=>[gx,gy+sp*f,gz-cp*f];
        const end=grip(length);
        muzzles.set(p.id,at(...end));
        for(const side of pair){
            const upper=side>0,hand=grip(upper?.096:length*.57);
            hand[1]-=upper?.089:.051;hand[0]+=side*.025;
            const elbow=[side*width*.69,chest-.226+.17*sp,lean-(upper?.04:.158)];
            arm(side,hand,elbow,pitch);
        }
        box(...grip(length*.38),.072,.112,length*.83,ink,0,pitch);
        box(...grip(length*.65),.089,.081,length*.30,steel,0,pitch);
        link(grip(length*.72),end,.044,seal);
        if(near){
            const top=grip(length*.3);top[1]+=.084*cp;top[2]+=.084*sp;
            box(...top,.052,.061,.107,ink,0,pitch);
            box(...grip(length*.68),.093,.022,.034,mark,.1,pitch);
        }
    }
    // Rest on one side, muzzle along local +X. Stamped bands mark the tier.
    const paint=[0xe4a441,0x61b5ab,0xd45d3e,0xc4c6bb,0xd49632,0x9bb183];
    // One to three stripes per colour keeps all marks on the pistol slide.
    // Level 10 has a gold plate. Specialised weapons add a bright centre.
    const grades=[0xb4f3eb,0x53bcff,0xbd89ff,amber];
    function droppedWeapon({gun,level,tree},distance){
        const tint=tree?0xff699e:grades[Math.floor(level/3)],pistol=gun===SIDEARM;
        const half=[.43,.32,.39,.52,.48,.16,.4,.46][gun];
        const y=gun===SAW?.119:gun===4?.084:.066;
        floor(half*1.22,gun===CLUB?.11:.253,.71);
        stamp(...at(0,y+.042,0),.36,tint,tree?.48:.29,.22);
        if(distance>14){
            box(0,y,0,half*2,.068,.087,steel);
            box(0,y,0,.13,.081,.096,tint,.5);
            return;
        }
        let band=0,top=y+.045;
        if(gun===CLUB){
            link([-.4,y,0],[-.17,y,0],.053,ink);
            link([-.17,y,0],[.4,y,0],.043,edge);
            link([.27,y,0],[.39,y,0],.064,steel);
            link([.36,y,0],[.406,y,0],.071,edge);
            band=-.177;top=y+.025;
        }else if(gun===SAW){
            box(-.193,y,0,.259,.178,.189,orange);
            box(-.193,y,.079,.27,.19,.052,seal);
            for(const s of pair)box(-.373,y,s*.052,.156,.043,.032,ink);
            box(-.439,y,0,.035,.044,.114,ink);
            box(-.164,y,-.125,.034,.042,.092,ink);
            box(-.164,y,-.166,.041,.224,.036,ink);
            box(.162,y,0,.464,.026,.119,ink);
            box(.162,y,0,.464,.034,.087,edge);
            box(.393,y,0,.119,.027,.119,ink,0,0,tube);
            box(.393,y,0,.087,.035,.087,edge,0,0,tube);
            for(const s of pair)for(let i=0;i<9;i++)box(.008+i*.045,y,s*.062,.021,.032,.016,steel);
            band=-.186;top=y+.091;
        }else{
            const heavy=gun===4,compact=gun===1,scope=gun===3,scatter=gun===2;
            const grip=pistol?-.072:compact?-.087:-.123;
            const front=pistol?.13:compact?.198:scatter?.293:.257;
            const depth=heavy||scatter?.124:pistol?.073:.095;
            box((grip+front)/2,y,0,front-grip+.08,.077,depth,seal);
            box(front-.057,y,0,.14,.084,depth+.008,paint[gun]);
            link([grip,y,.027],[grip-.044,y,.169],.067,ink,.057,0,block);
            link([front,y,0],[half,y,0],scatter?.071:.037,steel);
            box(half-.029,y,0,.06,.054,scatter?.088:.063,ink);
            if(!pistol){
                box((grip-half)/2,y,.018,grip+half,.06,compact?.043:.082,steel);
                box(-half+.032,y,.041,.067,.084,.147,ink);
                if(scope){
                    box(-.045,y,-.071,.12,.052,.065,seal);
                    link([-.184,y,-.117],[.116,y,-.117],.065,ink);
                    link([.054,y,-.117],[.123,y,-.117],.091,steel);
                }else box(-.073,y,-.075,.064,.048,.061,ink);
                if(heavy)box(.028,y,.122,.158,.147,.149,steel);
                else if(scatter)box(.275,y,.047,.177,.065,.056,ink);
                else link([.023,y,.043],[.052,y,compact?.211:.173],compact?.05:.079,steel,.06,0,block);
                for(let i=0;i<3;i++)box(front-.095+i*.037,y+.041,0,.021,.008,.05,ink);
            }
            band=grip+.039;
        }
        if(level===LEVEL_CAP-1){
            box(band,top,0,.078,.016,.062,amber,.62);
            if(tree)box(band,top+.005,0,.04,.017,.064,tint,.93);
        }else{
            const n=level%3;
            for(let i=0;i<=n;i++)box(band+(i-n*.5)*.028,top,0,.017,.016,.062,tint,.58);
        }
    }
    function supply(kind,distance,t){
        const shop=kind==='shop',med=kind==='med',ammo=kind==='ammo';
        const color=shop?mint:med?0xff6448:ammo?0x7ccaff:amber;
        const panel=shop?0x246060:med?0xa83931:ammo?0x365c77:0xaf6228;
        const w=shop?1.9:med?.55:.85,h=shop?.89:med?.34:.54,d=shop?.88:med?.36:.55;
        const near=distance<22,fade=min(1,max(0,(30-distance)/10));
        const glow=fade*fade*(3-2*fade)*(.84+.16*sin(3*t+X+Z));
        floor(w*.91,d*1.13);
        if(!shop)cargo=1+abs(X*.31+Z*.13)%17;
        box(0,h*.46,0,w,h*.87,d,seal);
        box(0,h*.48,0,w+.006,h*.65,d+.006,panel);
        box(0,h*.925,0,w+.026,h*.15,d+.034,steel);
        box(0,h+.014,0,w-.11,.027,d*.64,panel);
        for(const s of pair){
            box(s*w*.386,h*.5,0,w*.091,h,d+.029,ink);
            box(s*w*.386,h*.95,0,w*.097,.09,d+.048,edge);
            box(0,h*.68,s*(d*.5+.008),w*.21,.04,.019,ink);
            box(0,h*.685,s*(d*.5+.021),w*.13,.021,.02,color,.75*glow);
            if(med)cross(0,h*.389,s*(d*.5+.013),h*.38,chalk,.48*glow);
            if(ammo)for(let j=-1;j<=1;j++)box(.058*j,h*.39,s*(d*.5+.009),.036,.123,.02,color,.38*glow);
            if(kind==='cache')for(const j of pair)link([j*.1,.253,s*.285],[0,.177,s*.285],.03,color,.018,.46*glow,block);
            if(near)for(const b of pair)box(s*(w*.5-.05),.093,b*d*.46,.102,.128,.088,ink);
            if(near&&!shop){
                box(s*w*.5,h*.57,0,.026,h*.23,d*.46,ink);
                box(s*(w*.5+.016),h*.582,0,.033,h*.069,d*.41,steel);
                for(const r of pair){
                    box(s*(w*.5+.004),h*.46,r*d*.36,.024,h*.74,.035,seal);
                    box(s*w*.386,h*.72,r*(d*.5+.028),w*.072,.073,.032,steel);
                    box(s*w*.386,h*.743,r*(d*.5+.049),w*.046,.015,.011,ink);
                }
                box(s*w*.268,h*.49,0,.028,h*.59,d+.026,panel);
            }
        }
        if(!shop&&near){
            // Carry handle and torn consignment label on the lid.
            box(0,h+.034,0,w*.34,.019,d*.186,ink);
            box(0,h+.051,0,w*.257,.022,d*.1,steel);
            box(-w*.237,h+.032,d*.169,w*.134,.011,d*.197,0xd2c6a7);
            for(let j=0;j<5;j++)box(-w*.237,h+.039,d*(.095+.025*j),w*(j%2?.113:.075),.005,.005,ink);
        }
        cargo=0;
        if(shop){
            // Service console with an illuminated raised shutter and a stock display.
            for(const s of pair){
                for(let i=0;i<3;i++)box(s*.465,.239+.058*i,-.455,.269,.024,.037,ink);
                for(let i=0;i<4;i++)box(s*.779,.097+.18*i,-.463,.054,.112,.037,steel);
                box(s*.231,.68,-.468,.107,.145,.049,edge);
                box(s*.231,.684,-.495,.068,.079,.017,ink);
            }
            box(0,.39,-.452,.36,.19,.05,seal);
            cross(0,.39,-.485,.131,chalk,.48*glow);
            box(0,1.185,.383,1.87,.65,.15,ink);
            box(0,1.194,.39,1.687,.5,.169,0x0e4242);
            for(const j of pair){
                const z=.39+j*.092;
                box(0,1.36,z,1.403,.038,.028,mint,.65*glow);
                cross(-.563,1.16,z+j*.019,.199,mint,.48*glow);
                for(let i=0;i<8;i++)box(.043*i+.297,1.126,z,.023,.123+(i%3)*.024,.017,amber,.4*glow);
                box(-.124,1.19,z,.478,.044,.019,mint,.3*glow);
                box(-.21,1.112,z,.31,.022,.019,edge,.3*glow);
                box(j*.932,1.188,.39,.084,.623,.174,steel);
                box(j*.861,.93,0,.12,.064,.84,amber);
            }
            box(0,1.52,.38,1.895,.076,.2,steel);
            box(0,1.573,.38,1.655,.033,.101,mint,.93*glow);
            box(.156,.953,-.043,.637,.071,.393,seal);
            for(let i=0;i<4;i++)box(.156,.992,-.16+i*.08,.473,.018,.043,edge);
            for(let i=0;i<3;i++)box(-.42-i*.088,1,-.057,.07,.22,.304,orange);
        }
        // Luminous seals sit on the box itself, with the same depth test as the city.
        if(glow>0){
            const r=(shop?.032:.021)*glow;
            box(0,h*.925,0,w+.026+2*r,2*r,d+.034+2*r,color,glow);
            box(0,.049,0,w+2*r,1.4*r,d+.038+2*r,color,.78*glow);
            for(const x of pair)for(const z of pair){
                const u=x*(w*.5+.013),v=z*(d*.5+.017);
                box(u,h*.46,v,1.3*r,h*.89,1.3*r,color,.92*glow);
                stamp(...at(u,h*.925,v),.32,color,.43*glow,.2);
            }
            stamp(...at(0,shop?1.61:h+.06,shop?.38:0),w*.93,color,.42*glow,.32);
        }
    }
    function powerCore(item,t,v,near){
        const charge=v.gate*.01,age=t-v.coreHit;
        const flash=max(0,1-age/.36);
        const light=charge<=0?ink:flash>.45||charge<.3?red:charge<.6?amber:mint;
        const led=charge>0?.64+.18*sin(t*(charge<.3?9:3))+flash:0;
        // Square crash frame surrounding an octagonal energy stack. The steel
        // plinth and the tops of the four guards match the collision volume.
        floor(2.27,2.27,.91);
        cargo=2.4;
        box(0,.104,0,2.5,.208,2.5,ink);
        box(0,.241,0,2.42,.102,2.42,steel);
        box(0,.379,0,2.27,.196,2.27,seal);
        box(0,1.35,0,1.51,1.92,1.51,0x102330,0,0,tube);
        for(const s of pair){
            box(0,1.35+s*.87,0,2.07,.226,2.07,ink,0,0,tube);
            box(0,1.35+s*.79,0,2.10,.053,2.10,orange,0,0,tube);
            box(0,1.35+s*.704,0,1.85,.116,1.85,steel,0,0,tube);
            box(0,1.35+s*.601,0,1.77,.065,1.77,light,led,0,tube);
        }
        for(let i=-3;i<=3;i++){
            const pulse=led*(.58+.34*cos(i*1.1-t*4));
            box(0,1.35+i*.15,0,1.59,.116,1.59,light,pulse,0,tube);
            box(0,1.425+i*.15,0,1.65,.035,1.65,seal,0,0,tube);
        }
        box(0,2.313,0,2.33,.146,2.33,seal);
        box(0,2.396,0,2.25,.102,2.25,steel);
        box(0,2.473,0,1.75,.095,1.75,ink,0,0,tube);
        box(0,2.55,0,1.54,.066,1.54,light,led,0,tube);
        box(0,2.57,0,1.29,.12,1.29,seal,0,0,tube);
        if(near)for(let i=-4;i<=4;i++){
            const width=1.06-.14*max(0,abs(i)-2);
            box(0,2.631,i*.109,width,.019,.079,ink);
            box(0,2.64,i*.109+.037,width,.02,.023,steel);
        }
        for(let i=0;i<4;i++){
            base(item.x,item.y,item.z,item.yaw+i*PI*.5);
            // One reinforced corner, fascia and inspection port per face.
            box(.984,1.33,.984,.39,2.44,.39,ink);
            box(.984,1.32,.984,.403,1.66,.403,seal);
            for(const s of pair){
                const y=1.32+s*.927;
                box(.984,y,.984,.514,.498,.514,steel);
                box(.984,y+s*.11,.984,.528,.112,.528,ink);
                box(.984,y-s*.048,.984,.531,.08,.531,amber);
                box(s*.97,1.326,1.166,.208,1.24,.105,chalk);
                box(s*.97,1.34,1.222,.092,.679,.029,ink);
                box(s*.97,1.34,1.24,.046,.582,.011,light,led);
                box(s*.426,1.36,.851,.058,1.53,.095,edge);
            }
            box(0,2.241,1.162,1.55,.317,.145,ink);
            box(0,2.435,1.147,1.62,.082,.169,orange);
            for(let j=0;j<10;j++){
                const on=j<charge*10;
                box((j-4.5)*.135,2.25,1.233,.103,.137,.023,on?light:seal,on?led:0);
            }
            box(0,1.35,.829,.788,.13,.788,ink,0,PI*.5,tube);
            box(0,1.35,.91,.72,.048,.72,amber,.11*led,PI*.5,tube);
            box(0,1.35,.935,.638,.027,.638,seal,0,PI*.5,tube);
            for(const s of pair)
                link([-s*.105,1.35,.968],[s*.066,1.35+s*.221,.968],.088,amber,.026,.64*led,block);
            box(0,1.35,.968,.256,.066,.028,amber,.64*led);
            stamp(...at(0,1.35,1.009),1.12,light,.26*led,.95);
            if(near){
                box(0,.376,1.15,1.38,.18,.032,ink);
                for(let j=-4;j<=4;j++)
                    link([j*.144-.053,.305,1.169],[j*.144+.053,.444,1.169],.075,amber,.013,0,block);
                for(const s of pair){
                    box(.984+s*.115,2.556,.984,.069,.037,.069,edge,0,0,tube);
                    for(let j=0;j<4;j++)box(s*.97,.816+.057*j,1.223,.144,.026,.018,seal);
                    for(const y of [.753,1.911])box(s*.97,y,1.219,.058,.051,.058,steel,0,PI*.5,tube);
                    link([s*.607,.611,.827],[s*.607,2.09,.827],.123,ink);
                    link([s*.607,.751,.827],[s*.607,1.95,.827],.126,steel);
                }
            }
        }
        cargo=0;
    }
    function defence(item,t,v,near){
        const w=item.width||6.4,f=item.type;
        const health=item.hp/item.maxHp;
        const light=health<.23?red:health<.51?amber:mint;
        if(f==='socket'){
            for(const i of pair)for(const j of pair){
                box(i*.419,.036,j*.5,.235,.032,.067,amber,.29);
                box(i*.5,.036,j*.386,.067,.032,.218,amber,.29);
            }
        }else if(f==='turret'){
            floor(.82,.82);
            // Fixed round pedestal avoids swivelling feet while tracking.
            box(0,.108,0,.988,.178,.988,seal,0,0,tube);
            box(0,.223,0,.791,.076,.791,orange,0,0,tube);
            box(0,.583,0,.355,.735,.355,steel,0,0,tube);
            box(0,.859,0,.531,.114,.531,ink,0,0,tube);
            box(0,1.037,0,.736,.314,.68,amber,0,0,form);
            for(const s of pair){
                box(s*.297,1.072,0,.165,.349,.751,seal);
                box(s*.297,1.119,-.384,.083,.034,.037,light,.4);
                link([s*.089,1.086,-.259],[s*.089,1.086,-.762],.096,steel);
            }
            box(0,1.286,-.092,.23,.181,.207,ink,0,0,form);
            box(0,1.299,-.204,.166,.049,.05,red,.84);
            box(0,.739,0,.402,.08,.402,orange,0,0,tube);
            for(const s of pair){
                for(let i=0;i<3;i++)box(s*.385,1.027,.081*i,.032,.163,.039,steel);
                box(s*.397,1.027,-.176,.032,.123,.178,orange);
            }
            muzzles.set(~item.id,at(0,1.086,-.76));
        }else if(f==='wall'){
            const count=Math.ceil(w/1.75);
            for(let i=0;i<=count;i++){
                const x=w*(i/count-.5);
                box(x,.042,0,.225,.082,.733,seal);
                box(x,.539,0,.113,1.08,.112,steel);
                box(x,1.013,0,.141,.082,.152,light,.4);
                if(i===count||!near)continue;
                for(const s of pair)link([x,.115,s*.12],[x,.65,0],.033,steel);
                for(let j=1;j<6;j++)box(x+j*w/count/6,.501,0,.026,.671,.026,steel);
            }
            for(const y of [.183,.832])box(0,y,0,w,.124,.102,ink);
            for(let j=0;j<Math.floor(w/.35);j++){
                const x=-w*.5+.158+.35*j;
                link([x-.049,.786,0],[x+.049,.874,0],.094,amber,.118,.21,block);
            }
        }else if(f==='grid'){
            box(0,.029,0,w,.038,4.52,seal);
            for(const s of pair){
                box(s*w*.49,.069,0,.134,.126,4.49,ink);
                box(0,.059,s*2.21,w,.064,.08,light,.36);
                box(s*w*.48,.251,-2.16,.222,.514,.33,orange);
            }
            for(let j=0;j<10;j++)box(0,.057,.43*(j-4.5),w-.269,.021,.063,0x62d9ff,.39);
            if(near){
                for(let j=0;j<12;j++)box((w-.29)*(j/11-.5),.054,0,.076,.018,4.28,edge);
                for(let i=0;i<2;i++){
                    const z=1.7*sin(t*8+i*41);
                    let p=at(-w*.47,.15,z);
                    for(let j=1;j<=16;j++){
                        const step=j*1.21+i+Math.floor(22*t);
                        const q=at(w*.94*(j/16-.5),.14+.15*abs(sin(step*3.73)),z+.09*cos(step));
                        trail(p,q,.031,0x99edff,.89);p=q;
                    }
                }
            }
        }
    }
    // Reconstruct the whole shot from authoritative timestamps. An impact
    // remains visible if the spitter dies or a client misses the sound event.
    function acid(a,t,cam,visible){
        if(t<a.fired||t>=a.end)return;
        const {x,y,z,r}=a,age=t-a.land,lime=0xc5ff37;
        if(age<0){
            const u=(t-a.fired)/(a.land-a.fired),dx=x-a.sx,dz=z-a.sz;
            const dy=y-a.sy+3.2*(1-u);
            const px=a.sx+dx*u,py=a.sy+dy*u,pz=a.sz+dz*u;
            if(!visible(px,py,pz,1.4,0))return;
            stamp(px,py,pz,.4,0xabe522,.49);
            // Short pieces of the same parabola follow the leading glob.
            for(let i=4;i>=0;i--){
                const v=u-.019*i;
                if(v<0)continue;
                const h=y-a.sy+3.2*(1-v);
                emit(fx,a.sx+dx*v,a.sy+h*v,a.sz+dz*v,i?0x9ace1b:0xe8ff83,
                    dx*.012,(h-3.2*v)*.012,dz*.012,1-i*.15,.128-.021*i,0,0,4);
            }
            return;
        }
        if(!visible(x,y+.3,z,r+.4,0))return;
        const seed=a.fired*1.37,fade=min(1,(a.end-t)/.52);
        emit(fx,x,y+.034,z,lime,r,r*a.gx,0,fade,0,r*a.gz,r,-1,seed,age);
        if((x-cam.x)**2+(z-cam.z)**2>42**2)return;
        for(let i=0;i<14;i++){
            const angle=seed+2.4*i,dx=cos(angle),dz=sin(angle);
            const h=3.3+1.6*sin(angle*7),lift=age*(h-9*age);
            if(lift>0){
                const speed=r*(1.5+.31*cos(i*15));
                emit(fx,x+dx*speed*age,y+.035+lift+speed*age*(dx*a.gx+dz*a.gz),z+dz*speed*age,lime,
                    dx*speed*.021,(h-18*age)*.021,dz*speed*.021,.96,.045,0,0,4);
            }
            if(i<7){
                const d=r*(.54+.34*sin(angle*5)),life=(age*1.54+i*.382)%1;
                const w=sin(PI*life);
                emit(fx,x+dx*d,y+.04+life*.43+d*(dx*a.gx+dz*a.gz),z+dz*d,0xb8e842,.28,.28,0,
                    .52*w*fade,0,0,0,5,i,life);
            }
        }
    }
    function drone(t){
        const y=2.14+.068*cos(t*5);
        box(0,y,0,.235,.145,.292,seal,0,0,form);
        box(0,y,-.128,.103,.077,.061,mint,.72);
        for(const i of pair)for(const j of pair){
            link([0,y,0],[i*.21,y,j*.19],.038,steel);
            box(i*.21,y+.028,j*.19,.198,.034,.198,ink,0,0,tube);
            box(i*.21,y+.057,j*.19,.046,.045,.046,amber);
        }
    }
    function effects(e,age,cam,self,visible){
        const {x,y,z}=e;
        if(age<0||age>.65)return;
        if(e.type==='shot'||e.blast){
            rounds.draw(e,age,cam,self,muzzles,visible);
        }else if(e.type==='pulse'&&age<.29){
            const k=1-age/.29,origin=[x,y+1,z],light=0x63ecff;
            base(x,y,z);floor(6*(1-k*k),6*(1-k*k),.76*k,light);
            stamp(x,y+1,z,1.4,light,k*k);
            for(let i=0;i<e.hits.length;i+=3){
                const end=[e.hits[i]/10,e.hits[i+1]/10,e.hits[i+2]/10];
                const mid=[(x+end[0])*.5,(y+1+end[1])*.5+.38*sin(i+age*50),(z+end[2])*.5];
                trail(origin,mid,.033,light,k);trail(mid,end,.026,0xcbfdff,k);
                stamp(...end,.47,light,k);
            }
        }else if(e.type==='crash'){
            if(age>.55||!visible(x,y,z,2,0))return;
            for(let i=0;i<13;i++){
                const a=i*2.4+e.id,travel=.11+age*(1.8+.8*sin(i*11));
                const lift=.21*sin(i*3)+age*(1.1+2.3*cos(i*7)-9.8*age);
                if(lift< -1)continue;
                base(x+cos(a)*travel,y+lift,z+sin(a)*travel,a+age*12);
                box(0,0,0,.048,.08+.09*(i%3),.028,i%3?0x72949d:0xc4d4cb,.06,a+age*17);
            }
        }else if(e.type==='blast'){
            const k=1-age/.65,r=(e.radius||6)*(1-k*k);
            base(x,y,z);floor(r,r,k*.86,amber);
            stamp(x,y+.19,z,r*1.8,0xff8621,k*k*1.6);
            for(let i=0;i<26;i++){
                const a=i*2.4+e.id;
                const lift=age*(4+3*sin(i*83)-4*age),d=r*(.51+.29*sin(3*a));
                stamp(x+cos(a)*d,y+lift,z+sin(a)*d,.88+.53*lift,
                    i%3===0?0x373330:amber,k*.78);
            }
        }else if(e.type==='heal'||e.type==='loot'){
            const tint=e.type==='loot'?amber:mint,k=1-age/.65;
            base(x,y,z);floor(.45+age*3,.45+age*3,k*.85,tint);
            for(let j=0;j<9;j++){
                const a=j*PI*2/9+age;
                stamp(x+.4*cos(a),y+.3+age*1.68+.19*sin(j*4),z+.4*sin(a),.102,tint,k,.241);
            }
        }
    }
    return function draw(pass,cam,time,visible,battle){
        if(!battle)return 0;
        const {v,self}=battle,t=v.time;
        if(t<lastTime||match!==v.match){
            particles.length=0;eventCursor=0;gait.clear();impacts.reset();scars.reset();abilities.reset();
            match=v.match;
        }
        lastTime=t;
        for(const e of v.events)if(e.id>eventCursor){
            eventCursor=e.id;
            if(e.acid)continue;
            if(e.type==='crash'&&e.kind===7)particles.push(e);
            scars.add(e,t,cam,self);
            if(e.type==='shot'){
                if(e.hit)impacts.add(e,t,cam,self);
                particles.push(rounds.prepare(e,t));
            }else if(e.type==='melee'&&e.hit){
                impacts.add(e,t,cam,self);
            }else if(e.type==='blast'){
                if(e.role===4)particles.push(rounds.prepare({...e,blast:[e.x,e.y,e.z,e.radius]},t));
                else particles.push(e);
                if(e.role===4||e.role===6)abilities.add(e);
            }else if(e.type==='ult'||e.type==='skill'&&e.role!==6)abilities.add(e);
            else if(e.type==='pulse'||e.type==='heal'||e.type==='loot')particles.push(e);
        }
        while(particles.length&&t-particles[0].t>.65)particles.shift();
        muzzles.clear();
        if(v.acid)for(const a of v.acid)acid(a,t,cam,visible);
        for(const o of v.items){
            const {type,x,y,z}=o;
            const radius=type==='grid'?4:3;
            if(!visible(x,y+1,z,radius,0))continue;
            const d=hypot(cam.x-x,cam.y-y,cam.z-z);
            if(d>(type==='weapon'?26:140))continue;
            base(x,y,z,o.yaw);
            if(type==='shop'||type==='cache'||type==='med'||type==='ammo'){
                Y+=o.lift||0;
                supply(type,d,t);
            }
            else if(type==='weapon')droppedWeapon(o,d);
            else if(type==='core')powerCore(o,t,v,d<35);
            else defence(o,t,v,d<35);
        }
        for(const p of v.players){
            if((p.hp<=0&&!p.down)||!visible(p.x,p.y+1,p.z,1.7,0))continue;
            base(p.x,p.y,p.z,p.yaw);
            if(p.id!==self)survivor(p,t,v.events,hypot(cam.x-p.x,cam.z-p.z)<18);
            if(p.role===7&&p.buff>0)drone(t);
        }
        abilities.draw(v,cam,self,visible);
        scars.draw(t,cam,visible,v.broken);
        impacts.draw(t,cam,visible);
        for(const e of particles)effects(e,t-e.t,cam,self,visible);
        let tris=0;
        pass.setVertexBuffer(1,shape);pass.setPipeline(solid);pass.setBindGroup(0,group);
        for(const b of batches){
            if(!b.n)continue;
            if(b===fx)pass.setPipeline(translucent);
            device.queue.writeBuffer(b.buffer,0,b.data,0,b.n*16);
            pass.setVertexBuffer(0,b.buffer);
            pass.draw(b.count,b.n,b.first);
            tris+=b.n*(b===fx?2:b.count/3);b.n=0;
        }
        return tris;
    };
}

