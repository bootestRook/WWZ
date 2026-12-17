// One depth-tested impact per explosive round. Kinds 7/8/9 are a boiling
// plume, a pressure front projected onto a surface, and tumbling fragments.
const ordnanceShader=`
fn explosion(a:Sprite,uv:vec2f,kind:f32)->vec4f{
    let q=dot(uv,uv);
    if(q>1.){discard;}
    let r=sqrt(q);
    let seed=a.material.x;
    let age=a.material.y;
    let depth=1./a.clip.w;
    let fade=a.tint.w*exp2(-.004*depth)*smoothstep(.17,.87,depth);
    if(kind==9.){
        let spin=seed+age*17.;
        let h=vec2f(cos(spin),sin(spin));
        let p=vec2f(dot(h,uv),dot(vec2f(-h.y,h.x),uv));
        if(abs(p.y)>.43+.2*p.x || abs(p.x+.35*p.y)>.79){discard;}
        return vec4f(a.tint.rgb*(.75+.57*step(.14,p.y)),fade);
    }
    if(kind==8.){
        let n=grain(uv*7.8+seed);
        let grit=grain(uv*27.3-seed);
        let d=r+.09*(n-.5)+.05*(grit-.5);
        let front=1.-smoothstep(.0,.098,abs(d-.85));
        let kick=front*(.23+.78*n)*(.35+.65*grit);
        let light=max(0.,1.-d*1.24)*max(0.,1.-age*6.);
        return vec4f(mix(a.tint.rgb,vec3f(1.,.91,.67),front),fade*(kick+.68*light));
    }
    // Curl lobes at multiple scales. Cool each lobe from the edge inward
    // and let the orange pockets die out well before the soot dissipates.
    let p=uv+vec2f(seed,seed*.61-age*1.48);
    let low=grain(p*2.86);
    let roll=grain(p*6.2+low*1.68+age*2.6);
    let grit=grain(p*16.5-roll*1.41);
    let mass=.44*low+.4*roll+.16*grit;
    let body=1.-r+.8*(mass-.55);
    let density=smoothstep(.1,.42,body)*(1.-smoothstep(.72,1.,r));
    let heat=saturate(body*.77+.63*roll+.41*grit+.36-age*5.7-a.material.z);
    let smoke=vec3f(.14,.136,.13)+vec3f(.28,.26,.23)*mass+.061*uv.y;
    var color=mix(smoke,vec3f(.77,.16,.034),smoothstep(.03,.36,heat));
    color=mix(color,vec3f(1.,.55,.036),smoothstep(.33,.74,heat));
    color=mix(color,vec3f(1.,.98,.74),smoothstep(.67,1.,heat));
    return vec4f(color,fade*density*(.55+.45*smoothstep(.06,.4,heat)));
}`;

function createOrdnance(emit,stamp,trail,patch){
    const {min,max,sin,cos,hypot,exp}=Math;
    // Colour, width, trail lifetime and muzzle radius, in catalogue order.
    const profiles=[
        [0xffca65,.020,.089,.40], [0xb3ffde,.012,.055,.29],
        [0xff8033,.046,.106,.66], [0xb8edff,.014,.153,.49],
        [0xff9b40,.037,.102,.55], [0xffdfaa,.016,.067,.31]
    ];
    function prepare(e,t){
        // Preserve a visible leading edge even if one worker frame or LAN
        // snapshot covers several simulation ticks. Never touch host data.
        const shot={...e,t:max(e.t,t-.018)};
        if(!e.blast)return shot;
        const [x,y,z,r]=e.blast;
        const s=e.surface;
        if(s && !s[8] && !e.cut && s[6]==='stone'){
            const [,,,nx,ny,nz]=s;
            if(Math.abs(ny)<.05){
                shot.front=patch(x+nx,y,z+nz,-nx,0,-nz,1.2,r,e.id);
            }
        }
        if(!shot.front)shot.front=patch(x,y+.42,z,0,-1,0,r+.42,r,e.id);
        return shot;
    }
    function tracer(e,age,cam,self,muzzles){
        const [color,w,duration,r]=profiles[e.gun];
        if(age>=duration)return;
        const local=e.pid===self&&!e.drone;
        const tint=e.drone?0x52ffd6:e.pid<0?0x7ae8ff:color;
        const fade=1-age/duration;
        let from=muzzles.get(e.pid<0?~e.turretId:e.pid);
        if(local){
            if(!cam.muzzle)return;
            const u=sin(cam.yaw),v=cos(cam.yaw),h=sin(cam.pitch),c=cos(cam.pitch);
            const scale=.7*Math.tan(cam.fov*.5);
            const right=cam.muzzle[0]*scale,up=cam.muzzle[1]*scale,forward=.7*c-up*h;
            from=[cam.x+right*v-u*forward,cam.y+.7*h+up*c,cam.z-right*u-v*forward];
        }else{
            if(!from||e.drone)from=[e.x,e.y,e.z];
            stamp(...from,r,tint,.96*fade,r*.8);
        }
        const end=[e.tx,e.ty,e.tz],strength=fade*(local?.68:.93);
        trail(from,end,w,tint,strength);
        if(e.gun===2||e.gun===4){
            // White-hot core within a larger copper streak.
            trail(from,end,w*.28,0xfff6c4,strength*fade);
        }
        const a=e.impacts;
        if(a && a.length>5){
            // Extend piercing fire through the actual sequence of contacts.
            // Separate scattered hits instead fan out from the muzzle.
            let prev=from;
            for(let i=0;i<a.length;i+=5){
                const point=[a[i+1]*.01,a[i+2]*.01,a[i+3]*.01];
                if(i)trail(prev,point,w*.69,tint,strength*.71);
                if(e.gun!==2)prev=point;
            }
        }
    }
    // Dislodged masonry starts around the torn edge of an upright panel.
    // Reuse the mineral dust and angular chip sprites from scars.js.
    function breach(e,seed,age,strength){
        const [x,y,z,nx,,nz]=e.surface,r=e.blast[3];
        const drift=1-exp(-3.8*age),fall=4.905*age*age;
        for(let i=0;i<26;i++){
            const a=seed+i*2.4,j=sin(a*11.3);
            const reach=r*(.48+.094*j+.16*drift);
            const out=.091+drift*(.56+.48*sin(a*50.1));
            const right=reach*cos(a);
            const px=x+nx*out+nz*right,pz=z+nz*out-nx*right;
            const py=y+reach*sin(a);
            const turn=a+age*(12+15*j),w=.083+.041*j;
            if(i%2===0){
                const dust=r*(.17+.21*drift+.055*j);
                emit(px,py+.21*drift,pz,0xb89e7d,dust,dust,0,.8*strength,0,0,0,15,a,age*1.93);
            }
            emit(px,py-fall+.61*j*drift,pz,i%3?0x736457:0xa28b75,
                w,w*.87,0,min(1,2.6*strength),0,0,0,16,a,cos(turn),sin(turn));
        }
    }
    function draw(e,age,cam,self,muzzles,visible){
        if(e.type==='shot')tracer(e,age,cam,self,muzzles);
        if(!e.blast)return;
        const [x,y,z,r]=e.blast;
        if(!visible(x,y,z,r+1.5,0))return;
        const d=hypot(cam.x-x,cam.y-y,cam.z-z);
        if(d>120)return;
        const k=min(1,max(0,(d-.15)/(r*.89)));
        const cloud=min(r,4.6,d*.83);
        const seed=e.id%97;
        const a=age+.012;
        const strength=k*max(0,1-age/.65);
        const near=d<48;
        if(e.cut&&near&&strength>.01)breach(e,seed,a,strength);
        if(e.front && a<.32){
            const m=e.front,grow=1-(1-a/.32)**3;
            emit(m.x,m.y,m.z,0xff862d,m.ax*grow,m.ay*grow,m.az*grow,1-a/.32,
                m.bx*grow,m.by*grow,m.bz*grow,8,seed,a);
        }
        // Step away from the contact so that the flash is visible on walls.
        const s=e.surface;
        const f=.16/max(.01,hypot(e.x-x,e.y-y,e.z-z));
        const cx=x+(s?s[3]*.11:(e.x-x)*f);
        const cy=y+(s?s[4]*.11:(e.y-y)*f);
        const cz=z+(s?s[5]*.11:(e.z-z)*f);
        const travel=1-exp(-10*a);
        if(a<.17)stamp(cx,cy,cz,cloud*(.38+.52*travel),0xff8726,k*.63*(1-a/.17));
        // The cooled lobes drift apart, leaving a clear central sight line.
        const n=near?6:3;
        for(let i=n;i>=0;i--){
            const angle=seed+2.4*i;
            const offset=i?cloud*travel*(.25+.124*sin(i*12.3+seed)):0;
            const lift=i?a*(1.38+.96*cos(angle*5.2)):a*.46;
            const radius=cloud*(i?.23+.062*cos(angle):.34)*(.44+.7*travel+.53*a);
            const opacity=i?strength*.88:strength*max(0,1-a*3.47);
            if(opacity>.01)emit(cx+cos(angle)*offset,cy+lift,cz+sin(angle)*offset,
                0xffffff,radius,radius*(1.08+.26*a),0,opacity,0,0,0,7,
                seed+i*7.34,a,i?.28+.19*sin(angle):0);
        }
        if(a<.09)stamp(cx,cy,cz,cloud*.4,0xffefb2,k*(1-a/.09));
        if(!near||a>.52)return;
        const drag=exp(-5.3*a),reach=r*(1-drag);
        for(let i=0;i<38;i++){
            const angle=seed+i*2.4,up=sin(angle*21.53);
            const size=.77+.41*sin(i*6.91+seed),chip=i%4===0;
            const u=cos(angle)*size,v=sin(angle)*size,h=.36+.82*up;
            const fade=strength*min(1,max(0,(chip?.51:.29+.12*up)-a)*10);
            if(fade<.01)continue;
            const px=cx+u*reach,py=cy+h*reach-5*a*a,pz=cz+v*reach;
            if(chip){
                const l=.04*size;
                emit(px,py,pz,0x675447,l,l,0,fade,0,0,0,9,angle,a);
            }else{
                const len=.21*r*drag;
                trail([px-u*len,py-h*len+.32*a,pz-v*len],[px,py,pz],
                    .018*size,i%3?0xffab36:0xffecab,fade);
            }
        }
    }
    return {prepare,draw};
}
