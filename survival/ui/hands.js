// The inspection turntable and first-person view share meshes and materials.
// Coordinates live in the character's local space, +Z toward the street.
function createWeaponRenderer(canvas,inspect) {
    const gl=canvas.getContext('webgl2',{alpha:true,depth:true,antialias:true});
    if (!gl) throw Error('无法创建 WebGL 2 持械画面，请启用浏览器硬件加速');
    const header='#version 300 es\n'+(inspect?'#define INSPECT\n':'');
    const vertex=header+`
    layout(location=0) in vec3 pos;
    layout(location=1) in vec3 normal;
    layout(location=2) in vec3 dye;
    layout(location=3) in vec3 attr;
    uniform vec3 offset, angles, hand, cell;
    uniform vec4 pulse,plume;
    uniform vec2 projection;
    uniform float center,chain;
    out vec3 color, n, local, eye;
    flat out int surface;

    mat2 turn(float a){float s=sin(a),c=cos(a);return mat2(c,s,-s,c);}
    vec3 tilt(vec3 p){
        #ifdef INSPECT
        p.zx=turn(angles.x)*p.zx;
        p.zy=turn(angles.y)*p.zy;
        p.xy=turn(angles.z)*p.xy;
        #else
        p.xy=turn(angles.z)*p.xy;
        p.zy=turn(angles.y)*p.zy;
        p.zx=turn(angles.x)*p.zx;
        #endif
        return p;
    }
    void main(){
        surface=int(attr.x);
        color=dye;
        local=pos;
        vec3 axis=normal;
        // Each tooth follows both straight runs and both sprockets. Its
        // phase shares the elbow weight slot, unused by rigid links.
        if(attr.y==4.){
            float s=mod(attr.z+chain,132.);
            float t=mod(s,66.),d=min(t,50.);
            mat2 spin=turn(-3.14159265*(step(66.,s)+(t-d)/16.));
            local.zy=spin*pos.zy+vec2(s<66.?60.+d:110.-d,0.);
            axis.zy=spin*axis.zy;
        }
        n=tilt(axis);
        #ifdef INSPECT
        eye=tilt(local-vec3(0.,0.,center))+offset;
        #else
        vec3 pivot=vec3(0.,0.,38.);
        vec3 v=local-pivot;
        if(attr.y==1.)v+=hand;
        if(attr.y==2.)v+=cell;
        if(attr.y==3.)v.z-=plume.w;
        eye=tilt(v)+pivot+offset;
        // Leave the elbows outside the picture while the wrists follow the prop.
        if(attr.y!=4.)eye=mix(eye,pos+vec3(16.,-16.,0.),attr.z);
        if(surface==7){
            // A spark billboard shares the projection of its animated emitter.
            local.xy=normal.xy;
            eye.xy+=normal.xy*plume.xy*(.46+.54*pulse.x);
        }
        #endif
        gl_Position=vec4(projection*eye.xy,eye.z-2.,eye.z);
    }`;
    const fragment=header+`
    precision highp float;
    in vec3 color,n,local,eye;
    flat in int surface;
    uniform vec4 pulse,plume;
    uniform vec3 accent,flameTint;
    uniform float charge;
    out vec4 pixel;
    float grain(vec3 p) {
        p=fract(p*vec3(.1031,.1030,.0973));
        p+=dot(p,p.yzx+33.33);
        return fract((p.x+p.y)*p.z);
    }
    void main(){
        if(surface==7){
            if(pulse.x<=.001)discard;
            vec2 uv=local.xy;
            float r=length(uv),a=atan(uv.y,uv.x+.00001)+pulse.y;
            float lobe=cos(a*plume.z+r*.83)+.24*cos(11.*a+.85);
            float flare=pow(clamp(lobe,0.,1.),4.);
            float glow=max(0.,1.-r)*(.51+.86*flare);
            float heat=1.-smoothstep(.06,.37+.63*flare,r);
            vec3 flame=mix(flameTint,vec3(1.,1.,.87),heat);
            float clearReticle=smoothstep(.034,.067,length(eye.xy)/eye.z);
            pixel=vec4(flame,pulse.x*min(1.,glow+heat)*clearReticle);
            return;
        }
        vec3 base=color;
        if(surface==4)base=accent;
        if(surface==5){
            vec3 lcd=mix(vec3(1.,.28,.09),vec3(.54,1.,.91),step(.2,charge));
            pixel=vec4(mix(vec3(.05,.10,.11),lcd,step(color.r,charge)*step(.0001,charge)),1.);
            return;
        }
        if(surface==6){
            pixel=vec4(mix(color,mix(accent,vec3(.25,1.,.62),pulse.z),max(pulse.z,pulse.w)),1.);
            return;
        }
        vec3 N=normalize(n), V=normalize(-eye);
        vec3 L=normalize(vec3(-.62,.76,-.28));
        float sun=max(0.,dot(N,L)),sky=.5+.5*N.y;
        float facing=clamp(dot(N,V),0.,1.);
        bool cloth=surface==2 || surface==3;
        float metal=surface==0 ? 1. : .0;
        float occlusion=1.-.44*(1.-smoothstep(.0,6.,abs(local.z-38.)))*(1.-smoothstep(3.,9.,local.y));
        occlusion*=.72+.28*smoothstep(2.,18.,abs(local.z-39.));
        vec3 light=mix(vec3(.32,.29,.29),vec3(.72,.83,.91),sky)+vec3(.62,.53,.41)*sun;
        float shine=pow(max(0.,dot(N,normalize(L+V))),mix(9.,27.,metal));
        float rim=pow(1.-facing,3.);
        float dust=grain(floor(local*4.));
        float grit=grain(floor(local*17.));
        // Painted enamel, textured grips, and woven cloth have different highlights.
        if(cloth){
            float weave=sin((local.x+local.z)*34.)*sin((local.z-local.x+local.y)*25.);
            base*=.96+.06*weave+.19*(grit-.5);
        } else {
            base*=.90+.12*dust+.08*grit;
            float wear=grain(floor(local*vec3(2.5,6.,.91)));
            if(wear>.975 && dust>.63)base+=vec3(.08,.075,.06);
        }
        vec3 rgb=(base*light+(shine*(.052+.22*metal)+rim*(.07+.11*metal))*vec3(.84,.94,1.))*occlusion;
        #ifdef INSPECT
        // Broad frontal softbox and a cool strip along the far bevels.
        float strip=pow(max(0.,dot(N,normalize(vec3(.44,.87,-.21)))),6.);
        rgb+=base*vec3(.48,.58,.64)*(.38+.62*facing)+vec3(.37,.65,.72)*strip*(.24+.44*metal);
        #endif
        rgb+=pulse.x*flameTint*.81*(.08+.82*smoothstep(30.,74.,local.z))*(.45+.55*sky);
        rgb+=vec3(.12,.48,.31)*pulse.z*max(0.,N.y);
        rgb+=accent*pulse.w*(.16+.4*rim);
        pixel=vec4(rgb,1.);
    }`;

    function program() {
        const p=gl.createProgram();
        for(const [type,src] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]){
            const sh=gl.createShader(type);
            gl.shaderSource(sh,src);
            gl.compileShader(sh);
            if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(sh));
            gl.attachShader(p,sh);
            gl.deleteShader(sh);
        }
        gl.linkProgram(p);
        if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p));
        return p;
    }

    const {PI,max,min}=Math;
    const paint=[0xe4a441,0x61b5ab,0xd45d3e,0xc4c6bb,0xd49632,0x9bb183];
    const palmZ=[55,50,51,57,53,40];
    const charcoal=0x202934, navy=0x313e49, steel=0x647580, silver=0x95a5a9, voids=0x0b1218;
    const amber=0xffb745, lamp=0xb0ffeb;
    function mesh(gun){
        const data=[],points=[];
        let joint=0;
        function face(a,b,c,d,col,surface){
            const ux=b[0]-a[0],uy=b[1]-a[1],uz=b[2]-a[2];
            const vx=c[0]-a[0],vy=c[1]-a[1],vz=c[2]-a[2];
            const nx=uy*vz-uz*vy,ny=uz*vx-ux*vz,nz=ux*vy-uy*vx;
            const len=Math.hypot(nx,ny,nz);
            if(len<1e-6)return;
            const r=(col>>16)/255,g=((col>>8)&255)/255,bl=(col&255)/255;
            const point=p=>data.push(...p.slice(0,3),nx/len,ny/len,nz/len,r,g,bl,surface,joint,p[3]||0);
            point(a);point(b);point(c);
            if(d){point(a);point(c);point(d);}
        }
        // Sections are bevelled octagons, from the near end to the far end.
        function loft(rows,col,surface=0,vertical=false){
            const rings=rows.map(([z,x,y,width,height,cut=1,anchor=0])=>{
                const w=width*.5,h=height*.5,k=min(w*.95,h*.95,cut);
                return [[-w+k,-h],[w-k,-h],[w,-h+k],[w,h-k],[w-k,h],[-w+k,h],[-w,h-k],[-w,-h+k]]
                    .map(([u,v])=>vertical?[x+u,-z,y+v,anchor]:[x+u,y+v,z,anchor]);
            });
            if(inspect&&joint!==4)for(const ring of rings)for(const [x,y,z] of ring)points.push(x,y,z);
            const first=rings[0],last=rings.at(-1);
            for(let i=1;i<7;i++){
                face(first[0],first[i+1],first[i],null,col,surface);
                face(last[0],last[i],last[i+1],null,col,surface);
            }
            for(let k=1;k<rings.length;k++){
                const a=rings[k-1],b=rings[k];
                for(let j=0;j<8;j++){
                    const m=(j+1)%8;
                    face(a[j],a[m],b[m],b[j],col,surface);
                }
            }
        }
        function block(x,y,z,w,h,d,col,cut=.14,mat=0){
            loft([[z-d/2,x,y,w,h,cut],[z+d/2,x,y,w,h,cut]],col,mat);
        }
        if(gun===CLUB){
            // Salvaged steel bar with a ribbed grip, a ferrule at each end
            // and two bands of rescue paint above the hand.
            const band=(z,d,w,col,mat=0)=>block(0,0,z,w,w,d,col,w*.29,mat);
            band(64,75,4.26,silver);
            band(37,21,4.9,charcoal,1);
            for(let i=0;i<13;i++)band(27.4+1.55*i,1.25,5.17,navy,3);
            for(const z of [26.5,47.4]){
                band(z,1.82,5.74,steel);
                band(z,.83,5.86,voids,1);
            }
            band(52.1,7.3,4.38,0xe99729);
            band(57.6,1.51,4.38,amber);
            band(49,.82,4.47,charcoal);
            band(53,1.45,4.48,charcoal);
            band(95,1.9,4.58,steel);
            band(99.1,6.1,5.84,navy);
            band(96.32,1.21,6.12,silver);
            band(102,1.55,6.32,steel);
            for(let i=0;i<4;i++)band(97.3+i,.42,5.99,steel);
            if(!inspect)arm(1,37,3.6,-3.69);
            return upload(25,99);
        }
        if(gun===SAW){
            const orange=0xf37224,red=0xb83e14;
            // Rear trigger loop, motor housing and wrap-around front grip.
            block(0,0,31,4,4.3,23,charcoal,1.23,1);
            block(0,2.26,32,2.9,.88,10,red);
            block(0,-2.21,37,2.4,1.9,4.1,steel);
            loft([[18,0,-4.6,4.6,9.8],[21,0,-5,6,13],[24,0,-5.8,5.2,11.6]],orange);
            block(0,-10.26,31,8.4,2,23.1,navy,.63);
            loft([[39,0,-1,11,13,2],[43,0,0,17,17,3],[59,0,0,17.4,17,3],[65,0,0,14,14,2]],red);
            block(0,-7,52,17.84,5.2,24,navy,1.8);
            loft([[39,0,2,13,9.5,2],[42,0,2,18,14,3],[55,0,2,18.35,14,3],[58,0,2,17,13,2]],orange);
            block(0,9,47,11.6,1.13,11,navy,.54);
            for(let i=0;i<6;i++)block(0,9.65,42.65+1.7*i,11.1,.79,.8,steel);
            for(const s of [-1,1]){
                block(s*8.41,0,50,3.6,10.4,15.7,charcoal,1.55);
                for(let i=0;i<7;i++)block(s*10.18,0,44+i*1.92,.68,7.8,.79,steel,.25);
                for(const z of [42,58])block(s*8.84,3.6,z,.8,1.33,1.4,silver);
                block(s*6,5,42,2.8,1.2,6.4,amber);
            }
            block(0,2,38.9,10.65,5.32,1.12,navy,.86);
            for(let i=0;i<4;i++)block(-3.24+i*2.16,2.48,38.22,1.52,.74,.36,i?lamp:amber,.16,6);
            for(const s of [-1,1]){
                loft([[-14,s*10,56,4,4,1.1],[-10,s*12.5,55,3.5,3.7,1.1],
                    [4,s*12.5,55,3.5,3.7,1.1],[6,s*8,56,4.5,4.8,1.2]],charcoal,1,true);
                block(s*12.5,8,55,3.65,1.46,3.84,amber,.91);
            }
            block(0,12.58,56,22.5,3.57,3.64,charcoal,1.48,1);
            block(0,10,62,15.9,5.7,1.71,navy,.83);
            block(0,12.46,62,14,1.2,1.93,amber,.23);
            // Guide plate, oiler slot and rounded nose, then the moving chain.
            const plate=[[59,0,0,1.1,9.96],[110,0,0,1.1,9.96]];
            for(let i=1;i<=6;i++)plate.push([110+4.98*Math.sin(i*PI/12),0,0,1.1,max(.1,9.96*Math.cos(i*PI/12))]);
            loft(plate,silver);
            for(const s of [-1,1]){
                block(s*.56,0,86,.23,4.9,35,steel);
                block(s*.7,0,86,.15,1.35,32,navy);
                block(s*.59,0,109,.22,4.5,4.5,navy);
                block(s*.76,0,109,.23,2.19,2.19,silver);
            }
            joint=4;
            for(let i=0;i<60;i++){
                const row=(z,y,w,h)=>[z,0,y,w,h,.16,i*2.2];
                loft([row(-1,5,1.64,.98),row(1,5,1.64,.98)],charcoal);
                if(i%2===0)loft([row(-.93,5.38,1.6,.64),row(.8,5.98,2.05,1.58)],steel);
            }
            if(inspect){
                // Tooth positions are computed on the GPU. Fit the outer
                // sweep as well as the guide plate for steep viewing angles.
                for(const x of [-1.1,1.1])for(const y of [-7,7])points.push(x,y,60,x,y,117);
            }else{
                arm(1,30,3.53,-3.47);
                arm(-1,55,-15.5,-.1);
            }
            return upload(18,113);
        }
        const color=paint[gun],short=gun===5,heavy=gun===4,scope=gun===3;
        const tip=[78,69,73,88,82,58][gun],start=short?29:18;
        const w=[8.1,7.2,9.8,7,10,6][gun],d=w*.5;
        // Split shell, ceramic spine and colour-coded side cheeks.
        loft([[start,0,-.75,w*.86,7.8],[30,0,0,w,8.7],[44,0,0,w,8.7],[tip-8,0,.4,.78*w,6.3]],charcoal);
        if(!short) {
            loft([[start-3,0,-.75,w*.96,8.3],[21,0,-.2,w,9.1],[25,0,-.1,w,8.8]],navy,1);
            for(let i=0;i<4;i++)block(0,4.31,20.15+i*1.3,w*.73,.61,.76,charcoal,.25,1);
        }
        block(0,0,32,w+.25,9.2,short?2:7,navy,1);
        block(0,4.38,37,w*.73,1.1,9.8,steel);
        for(let s of [-1,1]){
            const x=s*d;
            block(x,-.58,36.6,.67,5.6,short?10:14,voids,.24,1);
            loft([[short?32:27,x,1.1,.74,2.1],[35,x,1,1.05,4],[43,x,.4,.8,3.4]],color);
            block(x*1.06,1,37,.47,.54,5.3,charcoal);
            for(let z of [34.5,40.7])block(x*1.105,1,z,.42,.71,.64,silver);
            block(x*.94,-2.7,36,.9,1.1,8.1,steel);
        }
        const sleeve=tip-(scope?21:10);
        loft([[41,0,.15,w+.4,8.5],[45,0,0,w+.75,9.4],[sleeve,0,.23,w*.88,7.4]],navy);
        block(0,3.85,(44+sleeve)/2,w*.69,.82,sleeve-44,color,.25);
        for(let z=45;z<sleeve-1;z+=2.2){
            block(0,4.24,z,w*.49,.27,1.15,voids,.11,1);
            block(-d,1.4,z,.86,1.7,.9,voids,.25);
        }
        if(scope||heavy){
            for(let i=0;i<2;i++){
                const x=i?1.3:-1.3;
                block(x,.5,(tip+sleeve)*.5,2.5,3.6,tip-sleeve,steel,.89);
                block(x,2.3,(tip+sleeve)*.5,.93,.31,tip-sleeve,lamp,.1,6);
            }
        }
        if(gun===2)joint=3;
        if(gun===2 || heavy)for(let s of [-1,1]){
            const x=(d+.3)*s;
            block(x,-.38,54,3.0,6.4,18,charcoal,1.23);
            for(let i=0;i<4;i++)block(x,-.38,46+i*3.8,3.25,6.8,1.86,color,1.28);
        }
        joint=0;
        if(heavy){
            // Ceramic reservoir on the heavy model.
            loft([[30,-5,-1.8,4,6],[32,-6,-1.8,7,9,2.3],[43,-6,-1.8,6,8,2.3]],navy);
            for(let i=0;i<3;i++)block(-6.3,1.8,34+3*i,4,1.3,.9,amber,.4);
        }
        // Oscillator bands pulse with every discharge.
        const collar=gun===2?1.05:short?.59:.78;
        for(let i=0;i<4;i++){
            const k=i===2?.88:1;
            block(0,.1,tip-7.5+2*i,w*collar*k,7.6*collar*k,i===2?1.25:2.05,
                [steel,charcoal,amber,navy][i],1.55,i===2?6:0);
        }
        if(gun===2 || gun===1){
            block(0,4.35,sleeve-2,2,.96,4.2,charcoal);
            block(0,4.65,sleeve-4.11,.72,.32,.13,amber,.06,6);
        }
        // The optical bridge frames the reticle when the shoulder is raised.
        const span=[3.44,3.12,4.56,4.5,4.16,2.53][gun];
        const edge=short?40:38.3, h=short?9.95:11.85;
        block(0,4.86,edge,span*2+.9,1.6,short?4.2:8.4,charcoal,.4);
        block(0,5.67,edge,span*2+.36,.29,4,steel);
        for(const s of [-1,1]){
            const x=span*s;
            const rise=scope?2.32:heavy?.7:gun===1?-.9:.25;
            const above=h+rise;
            block(x,(above+5.15)*.5,edge,.74,above-4.53,2.78,navy,.24);
            block(x,above,edge,.94,1.02,3.12,charcoal,.32);
            block(x,h+(scope?0:rise),edge-1.61,.36,.46,.1,lamp,.11,6);
            block(x,6.8,edge,1.4,2.39,4.3,charcoal,.37);
            block(x,6.74,edge-2.21,1.01,1.51,.51,steel,.24);
            block(x,6.74,edge-2.5,.54,.66,.14,voids,.24);
            block(x,6.74,edge-2.6,.25,.12,.08,silver);
            block(x*1.1,7.28,edge-.21,.5,.12,2.81,color);
            if(gun===2||gun===1)block(x,8.73,edge,1.13,1.29,2.77,color,.32);
            if(scope){
                block(x-s*.5,above+.21,edge,1.97,.75,3.62,navy,.24);
                block(x-s*.74,above+.28,edge-1.89,.62,.21,.18,lamp,.06,6);
                block(x+s*.62,9.2,edge,1.04,2.45,2.7,charcoal,.49);
            }
        }
        // Rear status display. Ten live segments show the magazine at a glance.
        const panel=short?32:30;
        const radius=short?2.4:3.05;
        block(0,4.91,panel,2*radius+1.14,2.1,3.6,navy,.43);
        for(const s of [-1,1]){
            block(s*(radius+.36),5.02,panel,.42,1.99,2.36,steel);
            for(let i=0;i<3;i++)block(s*(radius+.16),5.58,panel-1.01+i*.71,.85,.93,.25,charcoal);
        }
        block(0,5.97,panel,radius*1.55,.11,1.32,charcoal);
        for(let i=0;i<3;i++)block((i-1)*.88,6.04,panel,.64,.08,.18,silver);
        block(0,5.15,panel-1.81,radius*2+.4,1.47,.24,voids,.31);
        for(let i=0;i<10;i++){
            const gray=Math.round(i*25.5);
            block((i-4.5)*radius*.18,5.09,panel-1.95,radius*.12,.8,.12,gray<<16,.06,5);
        }
        if(!short){
            for(let i=0;i<2;i++){
                const x=(i?1:-1)*w*.375;
                block(x,4.35,26,.45,.32,4.26,color);
            }
            block(0,4.42,26.6,3.86,.17,2.1,voids);
            // Stencilled terminal number, 07.
            for(let s of [-1,1]){
                block(-.75+s*.42,4.57,26.6,.21,.1,1.49,silver);
                block(-.75,4.57,26.6+s*.64,.94,.1,.21,silver);
            }
            block(.71,4.57,27.24,1.21,.1,.21,silver);
            block(1.21,4.57,26.6,.21,.1,1.49,silver);
        }
        joint=2;
        block(-d-.23,-.81,44,1.92,5.68,4.25,steel,.49);
        block(-d-.28,-.64,44.48,2.1,5.18,3.25,color,.49);
        for(let i=0;i<3;i++)block(-d-1.32,.55-i*.83,44.48,.11,.37,1.81,voids);
        joint=0;

        function arm(side,z,x,y){
            const left=side<0;
            joint=left?1:0;
            const cloth=0x374953, leather=0x26313a, trim=0x53646c;
            // Armoured sleeve following the diagonal line from elbow to palm.
            function cuff(t,size,over=0){
                return [z-t,x+side*t*(left?.71:.58),y-t*(left?.46:.31),
                    size*1.12+over,size+over,size*.32,max(0,min(1,(t-10)/(z-12)))];
            }
            loft([cuff(z,18),cuff(z-7,17),cuff(23,16),cuff(21,14),cuff(18,15.5),cuff(15,13),cuff(11,12)],cloth,2);
            loft([cuff(19.1,15.3),cuff(17.3,15.3)],0x9b8f6e,2);
            loft([cuff(16.9,14.7),cuff(15.7,14.6)],amber,4);
            loft([cuff(14,13),cuff(12.9,14),cuff(10,13),cuff(9.7,11)],navy,1);
            loft([cuff(12.66,14.12),cuff(11.99,14.1)],steel);
            loft([cuff(12,10.8),cuff(8.3,10),cuff(5.5,9.6),cuff(1,9.4)],leather,3);
            loft([cuff(8.85,10.4),cuff(7.44,10.29)],trim,3);
            if(left){
                block(x-8.65,y+.83,z-11.3,8.28,3.87,4.8,voids,.71);
                block(x-8.65,y+2.49,z-11.3,7.91,2.43,4.84,trim,.72);
                block(x-8.65,y+3.71,z-11.3,6.91,.34,4.21,voids);
                block(x-8.65,y+3.91,z-11.3,1,.21,3.2,lamp,.06,6);
                block(x-8.65,y+3.91,z-11.3,3.12,.21,.91,lamp,.06,6);
                for(let i=0;i<3;i++)block(x-11+i*2.3,y+2.64,z-13.78,1.32,.41,.15,i===1?amber:lamp,.08,6);
            }
            loft([cuff(6,9.4),[z-1.7,x+side*1.5,y,9.8,9,2.9],[z+2.6,x,y,10.5,8.44,2.9],
                [z+6.4,x-side*1.5,y+.61,7.1,6.36,2.1]],leather,3);
            if(gun===CLUB||gun===SAW){
                if(left){
                    // Fingers around the saw's upright handle, thumb on the
                    // near side. Leave the yellow stop above the index finger.
                    for(let i=0;i<4;i++){
                        const h=y+5.4-2.18*i;
                        block(x+2,h,z+3.2,8,2.17,2.85,leather,1,3);
                        block(x+5.88,h,z,2.87,2.08,6.39,charcoal,.84,3);
                        block(x-1.8,h,z+2.31,3.98,2.03,3.52,trim,.84,3);
                    }
                    loft([[z-6,x,y+2.1,4.7,5.1,1.54],[z-4,x+1.3,y+4,6.9,4.22,1.81],
                        [z-2,x+4.42,y+4.1,3.7,3.87,1.71]],leather,3);
                    block(x+2.6,y+5.6,z-3.67,3.83,1.6,2.41,trim,.66,3);
                }else{
                    // A closed fist wraps the bar or rear trigger grip.
                    for(let i=0;i<4;i++){
                        const b=z-3.35+i*2.34;
                        const tip=-2.07+.94*Math.sin((i+.5)*PI*.25);
                        block(0,-3.83,b,8.27,3.3,2.35,leather,1.58,3);
                        block(-3.54,-.54,b,3.64,6.46,2.34,charcoal,1.58,3);
                        block(tip,2.85,b,5.89,2.87,2.29,leather,1.1,3);
                        block(-3.43,2.44,b,2.51,2.5,2.09,trim,.76,3);
                    }
                    loft([[z-4.91,5.45,-.66,4.98,4.7,1.8],[z-.91,4.27,2.13,4.5,5.21,1.89],
                        [z+1.67,2.1,4.34,4.83,3.72,1.47],[z+3.01,-.93,5.11,3.15,2.87,1.2]],leather,3);
                    block(2.17,5.36,z+1.41,3.13,1.87,2.68,trim,.78,3);
                }
                return;
            }
            // Knuckle panels follow the curve of the supporting palm.
            for(let i=0;i<4;i++){
                const reach=Math.sin((i+.5)*PI*.25);
                const b=z-2.16+i*2.14;
                const px=x-side*(2.84+.56*reach);
                block(px,y-.46,b,8.8+reach,4.2,2,leather,1.6,3);
                block(px-side*4.4,y+1.43,b,2.75,4.12+reach,1.98,charcoal,.87,3);
                block(x+side*(3.61-i*.61),y+2.1,b,2.46,2.71,1.94,trim,.79,3);
            }
            const u=x+side*1.67;
            loft([[z-4,u+side*1.4,y+1.86,4.94,4.4,1.45],[z-.7,u,y+4.5,4.26,4.8,1.3],
                [z+4.5,u-side*1.17,y+5.65,3.52,3.28,1.3],[z+7,u-side*1.34,y+5.91,2.05,2.5,.95]],leather,3);
            block(u-side*.35,y+6.57,z+2,2.6,1.7,3.19,trim,.67,3);
            for(let i=0;i<3;i++)block(u,y+6.38-i*.31,z-.06-i*.67,2.8,.51,.42,trim,.22,3);
        }
        // Finish the rear and underside hidden by the shooter's hands and camera.
        const butt=short?24:gun===1?0:gun===2?-5:scope?-12:-8;
        if(inspect){
            const compact=gun===1,scatter=gun===2;
            if(short){
                loft([[24,0,-1,5,6],[27,0,-.75,5.7,8],[31,0,-.5,5.9,8.4]],navy);
                for(let i=0;i<3;i++)block(0,3,27+i*1.25,5.6,.62,.65,steel);
            }else{
                loft([[butt,0,-3,5.5,13],[butt+2,0,-3,6,13],[butt+6,0,-1,6,9],
                    [10,0,.2,4.5,4],[17,0,.2,4.5,4]],navy,1);
                block(0,-3,butt,5.9,13,1.8,charcoal,.85,1);
                block(0,-3,butt+1.2,6.2,12,.7,color);
                block(0,.25,13,4.8,3.2,5.4,steel);
                if(!compact){
                    block(0,3,2,6.3,2.6,14,charcoal,.8,1);
                    block(0,-4.67,6,3,1.5,20,steel);
                }
            }
            // Pistol grip, trigger and guard.
            loft([[3,0,27,5.4,9],[6,0,26,5,6],[15,0,22,5,6.2],[17,0,22,5.6,7]],charcoal,1,true);
            block(0,-16.95,22,5.85,.9,7.4,steel);
            for(let i=0;i<5;i++)block(0,-8.2-i*1.44,25-i*.61,5.1,.51,5,navy);
            block(0,-8.75,32.1,1.5,1,11,navy);
            block(0,-6.25,37.35,2.1,5.4,1.4,navy);
            loft([[4,0,32,1.3,1.5],[6,0,31.5,1.2,1],[7.6,0,32.5,1,1]],steel,0,true);
            if(scatter){
                block(0,-4.6,54,5.9,4.9,34,navy,1.9);
                block(0,-4.6,70.7,6,5,2,steel,1.9);
            }else if(!short){
                const len=scope?11:compact?18:16,depth=compact?4.9:8.1;
                const tipZ=compact?43:scope?42.5:46;
                loft([[3,0,42,5,depth],[8,0,42,5,depth],[len,0,tipZ,5,depth]],navy,0,true);
                block(0,-len,tipZ,5.6,1.4,depth+1.3,charcoal);
                block(0,1.4-len,tipZ,5.3,.6,depth,color);
                for(const s of [-1,1]){
                    block(2.5*s,-7.2,42,.3,3.4,depth*.68,steel);
                    for(const k of [-.2,.2]){
                        const z=42+k*depth;
                        loft([[8,2.52*s,z,.24,.68],[len-1,2.52*s,tipZ+k*depth,.24,.68]],charcoal,0,true);
                    }
                }
            }
            const bore=scatter?6.8:compact?3.8:4.5;
            block(0,.1,tip+1,bore,bore,5,charcoal,bore*.36);
            block(0,.1,tip+3.5,bore*1.15,bore*1.15,1.5,steel,bore*.36);
            block(0,.1,tip+4.28,bore*.83,bore*.83,.16,voids,bore*.25);
        }else{
            arm(1,29,3.3,-8.51);
            arm(-1,palmZ[gun],-d-.81,short?-7.8:-5.85);
        }
        return upload(butt,tip);
        function upload(butt,tip){
            const solid=data.length/12;
            if(!inspect&&!GUNS[gun].melee){
                for(const [x,y] of [[-1,-1],[1,-1],[1,1],[1,1],[-1,1],[-1,-1]])
                    data.push(0,.1,tip,x,y,0,1,1,1,7,0,0);
            }
            const vao=gl.createVertexArray(),buf=gl.createBuffer();
            gl.bindVertexArray(vao);
            gl.bindBuffer(gl.ARRAY_BUFFER,buf);
            gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(data),gl.STATIC_DRAW);
            for(let i=0;i<4;i++){
                gl.enableVertexAttribArray(i);
                gl.vertexAttribPointer(i,3,gl.FLOAT,false,48,i*12);
            }
            return {vao,solid,tip,butt,points};
        }
    }
    const uniforms={},models=[];
    function setup(){
        const prog=program();
        gl.useProgram(prog);
        for(const key of ['projection','offset','angles','hand','cell','pulse','plume','flameTint','charge','accent','center','chain'])
            uniforms[key]=gl.getUniformLocation(prog,key);
        GUNS.forEach((_,gun)=>models[gun]=mesh(gun));
        gl.disable(gl.DITHER);
        gl.enable(gl.DEPTH_TEST);
        gl.enable(gl.BLEND);
        gl.blendFuncSeparate(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA,gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
        gl.clearColor(0,0,0,0);
    }
    setup();
    canvas.addEventListener('webglcontextlost',e=>e.preventDefault());
    canvas.addEventListener('webglcontextrestored',()=>{models.length=0;setup();});
    return {gl,models,uniforms,palmZ};
}

// Reuse a single canvas across menu/room redraws. Redraw only on an actual
// interaction or resize. No rendering loop is kept alive during combat.
function createWeaponPreview(){
    const canvas=document.createElement('canvas');
    const {gl,uniforms,models}=createWeaponRenderer(canvas,true);
    let gun,yaw,pitch,drag;
    function paint(w,h){
        if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}
        const {vao,solid,tip,butt,points}=models[gun];
        const center=(tip+4+butt)/2,bank=gun===CLUB?-.24:-.11,distance=230;
        const rise=GUNS[gun].melee?0:2;
        // Match the inspection shader's perspective. Fit the actual silhouette
        // so tall sights and grips stay visible during a full turn.
        const cy=Math.cos(yaw),sy=Math.sin(yaw),cp=Math.cos(pitch),sp=Math.sin(pitch);
        const cb=Math.cos(bank),sb=Math.sin(bank);
        let halfWidth=(tip+6-butt)/2,halfHeight=gun===CLUB?10:16.5;
        for(let i=0;i<points.length;i+=3){
            const x=points[i],y=points[i+1],z=points[i+2]-center;
            const u=x*cy+z*sy,d=z*cy-x*sy,v=y*cp+d*sp,k=distance/(distance+d*cp-y*sp);
            halfWidth=Math.max(halfWidth,Math.abs(u*cb-v*sb)*k);
            halfHeight=Math.max(halfHeight,Math.abs(rise+u*sb+v*cb)*k);
        }
        const scale=distance*.93*Math.min(w/halfWidth,h/halfHeight);
        gl.viewport(0,0,w,h);
        gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
        gl.uniform1f(uniforms.center,center);
        gl.uniform3f(uniforms.offset,0,rise,distance);
        gl.uniform3f(uniforms.angles,yaw,pitch,bank);
        gl.uniform2f(uniforms.projection,scale/w,scale/h);
        gl.uniform1f(uniforms.charge,1);
        gl.bindVertexArray(vao);
        gl.drawArrays(gl.TRIANGLES,0,solid);
    }
    function draw(){
        if(!canvas.clientWidth||!canvas.clientHeight||gl.isContextLost())return;
        const ratio=Math.min(2,devicePixelRatio*1.5);
        paint(Math.round(canvas.clientWidth*ratio),Math.round(canvas.clientHeight*ratio));
    }
    canvas.onpointerdown=e=>{
        if(e.button||!e.isPrimary)return;
        canvas.setPointerCapture(e.pointerId);
        drag={x:e.clientX,y:e.clientY,yaw,pitch};
    };
    canvas.onpointermove=e=>{
        if(!drag||!canvas.hasPointerCapture(e.pointerId))return;
        yaw=drag.yaw+(e.clientX-drag.x)*Math.PI*2/canvas.clientWidth;
        pitch=Math.min(.8,Math.max(-.8,drag.pitch-(e.clientY-drag.y)*.009));
        draw();
    };
    canvas.onlostpointercapture=()=>drag=null;
    canvas.addEventListener('webglcontextrestored',draw);
    new ResizeObserver(draw).observe(canvas);
    function mount(stage,id){
        if(gun!==id){gun=id;yaw=-1.89;pitch=.3;}
        stage.append(canvas);
        draw();
    }
    // Capture the same meshes once while the turntable is off screen.
    const pictures=[];
    function picture(id){
        if(!pictures[id]){
            gun=id;yaw=-1.75;pitch=.2;
            paint(512,160);
            pictures[id]=canvas.toDataURL();
        }
        return pictures[id];
    }
    return {mount,picture};
}

function createHands(canvas){
    const {gl,models,uniforms,palmZ}=createWeaponRenderer(canvas,false);
    const {sin,cos,PI,max,min,exp}=Math;
    let time=0,step=0,speed=0,run=0,swayX=0,swayY=0,lift=0;
    let owner=-1,lastGun=-1,oldGun,oldCharge,charge=0,drawTime=1;
    let shot=1,seed=0,melee=1,heal=1,skill=1,work=0,chain=0,rev=0;
    let kick=0,momentum=0,burst=0,grasp=0,rotate=0,pull=0;
    const clamp=x=>max(0,min(1,x));
    const bump=(a,b,t)=>sin(PI*clamp((t-a)/(b-a)));
    function ramp(a,b,t){
        const x=clamp((t-a)/(b-a));
        return x*x*(3-2*x);
    }
    const ease=(x,to,k,dt)=>to+(x-to)*exp(-dt*k);
    // View-model motion only. Leave the input camera and aim ray untouched.
    // Return rate, damping, depth, upward arc, roll in catalogue order.
    const motion=[
        [34,.64,1,.94,.018],[45,.73,.91,.82,.026],[19,.56,1.23,1.19,.025],
        [28,.74,1.18,.85,.009],[26,.66,1.11,.94,.03],[32,.58,.91,1.29,.037]
    ];
    // Width, height, lobe count, decay, and reflected colour.
    const flashes=[
        [12,12,5,.059,1,.47,.12],[8,10,3,.041,.47,1,.78],
        [19,15,7,.083,1,.27,.044],[17,7,4,.072,.55,.81,1],
        [17,13,6,.063,1,.36,.064],[8,9,4,.053,1,.66,.26]
    ];
    return function draw(p,dt,events,ads,lookX=0,lookY=0){
        const ratio=min(devicePixelRatio,2560/innerWidth,1440/innerHeight);
        const width=Math.round(innerWidth*ratio),height=Math.round(innerHeight*ratio);
        if(canvas.width!==width||canvas.height!==height){
            canvas.width=width;canvas.height=height;
        }
        gl.viewport(0,0,width,height);
        gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
        if(p.hp<=0||p.gun<0){owner=-1;return;}
        dt=min(.1,dt);
        time+=dt;shot+=dt;drawTime+=dt;melee+=dt;heal+=dt;skill+=dt;
        if(owner!==p.id){
            owner=p.id;
            speed=run=swayX=swayY=lift=work=0;
            melee=heal=skill=1;lastGun=-1;
        }
        if(lastGun!==p.gun){
            drawTime=lastGun<0?1:0;
            oldGun=lastGun;oldCharge=charge;lastGun=p.gun;
            kick=momentum=burst=grasp=rotate=pull=rev=0;shot=melee=1;
        }
        const config=weaponConfig(p);
        charge=config.melee?0:p.ammo/config.mag;
        let shots=0;
        for(const ev of events){
            if(ev.pid!==p.id)continue;
            if(ev.type==='shot'&&!ev.drone&&!ev.confirmed&&ev.gun===p.gun)shots++;
            if(ev.type==='melee'&&ev.quick&&!config.melee)melee=.013;
            if(ev.type==='heal')heal=0;
            if(ev.type==='skill'||ev.type==='ult')skill=0;
        }
        // Stow the previous model, then present the new one within the
        // simulation's switch delay. The outgoing display keeps its own charge.
        const stow=drawTime<.061&&!shots;
        const gun=stow?oldGun:p.gun,model=models[gun];
        const raise=shots?0:stow?ramp(-.007,.061,drawTime):1-ramp(.061,.207,drawTime);
        const v=Math.hypot(p.vx,p.vz);
        speed=ease(speed,p.grounded?min(v/7,1):0,13,dt);
        const running=v>7.5&&p.grounded&&shot>.19&&melee>.3&&!p.reload&&!shots&&!p.swing;
        run=ease(run,running?1:0,running?10:32,dt);
        lift=ease(lift,max(-1,min(1,p.vy*.11)),11,dt);
        step+=dt*(7+v*.88);
        swayX=ease(swayX,0,10,dt)+max(-.16,min(.16,lookX));
        swayY=ease(swayY,0,12,dt)+max(-.13,min(.13,lookY));
        const aspect=width/height,zoom=max(.78,min(1,aspect/1.32));
        const wide=min(1,aspect/(1.69*zoom));
        const glow=bump(0,.68,heal),cast=bump(0,.42,skill),breath=sin(time*2.4);
        work=ease(work,p.progress>0?1:0,12,dt);
        gl.uniform2f(uniforms.projection,1.68*zoom/aspect,1.68*zoom);
        const tint=parseInt(ROLES[p.role].color.slice(1),16);
        gl.uniform3f(uniforms.accent,(tint>>16)/255,((tint>>8)&255)/255,(tint&255)/255);
        gl.bindVertexArray(model.vao);
        if(GUNS[gun].melee){
            const rate=stow?1:GUNS[gun].interval/config.interval;
            const lateral=sin(step)*speed+.63*max(-1,min(1,swayX*4));
            const bob=.2*breath-.62*speed*cos(step*2)-1.65*lift+.64*max(-1,min(1,swayY*4));
            const lower=3*run+31*raise+5*max(work,glow,cast);
            if(gun===CLUB){
                // Cross the aim point on the way out, recover below it.
                const elapsed=GUNS[CLUB].interval-p.swing*rate+.013;
                const sweep=ramp(0,.15,elapsed)*(1-ramp(.17,.36,elapsed));
                const back=bump(.16,.36,elapsed);
                gl.uniform3f(uniforms.offset,wide*(18+lateral-24*sweep),-15+bob-lower-4*back,9*sweep);
                gl.uniform3f(uniforms.angles,wide*(.84-2.22*sweep-.14*run),
                    .68-.59*sweep-.39*back-.12*run-.99*raise,-.24+.97*sweep+.035*lateral);
            }else{
                // Spin the links down after release instead of freezing them
                // between authoritative contact ticks.
                rev=ease(rev,!stow&&p.swing>0?1:0,24,dt);
                chain=(chain+dt*rev*153*rate) % 132;
                gl.uniform1f(uniforms.chain,chain);
                const buzz=sin(time*147)*rev;
                gl.uniform3f(uniforms.offset,wide*(29+.68*lateral-4*rev)+6*(1-wide),-29+bob-lower+.24*buzz,4+9*rev);
                gl.uniform3f(uniforms.angles,wide*(-.22+.02*rev+.03*run),
                    .65-.16*rev-.08*run-.88*raise+.006*buzz,-.32-.03*rev+.02*lateral);
            }
            gl.uniform3f(uniforms.hand,0,0,0);
            gl.uniform4f(uniforms.pulse,0,0,glow,cast);
            gl.drawArrays(gl.TRIANGLES,0,model.solid);
            return;
        }
        // Exact damped rotation, independent of frame rate. Keep momentum
        // between shots so bursts build pressure and release into a short return.
        const [rate,damping,depth,arc,roll]=motion[gun];
        const a=dt*rate,damp=exp(-a*damping),prev=kick;
        kick=damp*(prev*cos(a)+momentum*sin(a));
        momentum=damp*(momentum*cos(a)-prev*sin(a));
        burst*=exp(-dt*6.4);
        if(shots){
            shot=0;seed=(seed+2.716*shots)%(2*PI);
            drawTime=1;melee=1;
            // A single display frame may carry multiple simulation ticks.
            // Show an immediate impulse, but avoid stacking flashes together.
            const force=(.46+config.kick*24)*(1+.12*burst+.09*min(2,shots-1));
            // At low frame rates the peak can fall between two display frames.
            kick=min(1.42,kick+(.54+.18*ramp(.04,.08,dt))*force);
            momentum=min(2.12,momentum+1.16*force);
            burst=min(1,burst+.32*shots);
        }
        const impact=min(1.65,kick+.18*burst);
        const [fx,fy,lobes,duration,r,g,b]=flashes[gun];
        const flash=(1-ramp(.002,duration,shot))*(1-.34*ramp(.025,.08,dt));
        const swing=ramp(-.009,.074,melee)*(1-ramp(.082,.318,melee));
        // Follow the simulation's progress, including buffs. Ease the left hand
        // and cell home if an attack interrupts the action.
        const loading=p.reload>0?clamp(1-p.reload/config.reload):0;
        rotate=ease(rotate,ramp(0,.23,loading)*(1-ramp(.69,.988,loading)),33,dt);
        grasp=ease(grasp,ramp(.02,.16,loading)*(1-ramp(.78,.93,loading)),35,dt);
        pull=ease(pull,ramp(.17,.36,loading)*(1-ramp(.46,.72,loading)),38,dt);
        const snap=bump(.69,.81,loading);
        const aim=clamp(ads)*(1-swing)*(1-rotate),free=1-aim;
        const sprint=run*free;
        const move=speed*(.18+.82*free)*(1-.53*burst);
        const bob=sin(step)*move;
        const reach=max(work,glow,cast)*(1-grasp)*(1-swing);
        const pump=gun===2?4.4*ramp(.73,.84,loading)*(1-ramp(.87,.968,loading))*(1-swing):0;
        // Move in before lifting, keeping the top of the sight out of the
        // crosshair as the model travels across the centre of the screen.
        const x=wide*((gun===5?13.6:15.75)*free*free-6*sprint+.83*bob-4.3*rotate-9*swing);
        const y=-17.8+(gun===5?7.85:5.95)*aim*aim-2*raise-1.75*lift*free*(1-swing)-3.52*sprint-16*raise*raise-.86*reach
            +(.16*breath-.61*move*cos(step*2))*(1-.52*aim)-(gun===3?1.65*sin(aim*PI):0);
        const twist=max(-1,min(1,swayX*4))*(1-.81*aim);
        const nod=max(-1,min(1,swayY*4))*(1-.78*aim);
        const ox=x+twist,oy=y+nod-.5*rotate+.69*swing+.37*impact;
        const oz=-2*aim+1.8*sprint-(1.65+1.03*free)*impact*depth-3.8*rotate+9*swing+1.2*snap;
        const yaw=wide*(-.105*free-.32*sprint-.24*swing+.11*rotate)-.042*twist;
        const pitch=.08*free-.09*sprint+impact*arc*(.035+.034*free)-.105*rotate-.18*raise+.055*swing+.026*nod;
        const bank=free*(-.057+.031*bob-.15*reach)-.32*sprint+.46*rotate-.31*raise+.17*swing+.073*twist+impact*roll*sin(seed);
        gl.uniform3f(uniforms.offset,ox,oy,oz);
        gl.uniform3f(uniforms.angles,yaw,pitch,bank);
        gl.uniform3f(uniforms.hand,-8*pull-5*reach,-14*pull+8*reach+1.6*snap+grasp*2,
            (44-palmZ[gun])*grasp-4*pull-5*reach-pump);
        gl.uniform3f(uniforms.cell,-8*pull,-14*pull,-4*pull);
        gl.uniform4f(uniforms.pulse,flash,seed,glow,cast);
        gl.uniform4f(uniforms.plume,fx,fy,lobes,pump);
        gl.uniform3f(uniforms.flameTint,r,g,b);
        gl.uniform1f(uniforms.charge,stow?oldCharge:charge);
        gl.drawArrays(gl.TRIANGLES,0,model.solid);
        if(flash>0)gl.drawArrays(gl.TRIANGLES,model.solid,6);
        // Mirror the vertex shader at the muzzle centre. Return the projected
        // offset in half-screen heights, including sight lift and recoil.
        const mx=-.1*sin(bank),my=.1*cos(bank),mz=model.tip-38;
        const z=mz*cos(pitch)-my*sin(pitch);
        const k=1.68*zoom*Math.max(1,1.18/aspect)/(38+oz+z*cos(yaw)-mx*sin(yaw));
        return [k*(ox+mx*cos(yaw)+z*sin(yaw)),k*(oy+my*cos(pitch)+mz*sin(pitch))];
    };
}

