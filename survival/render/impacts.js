// Instanced in the existing depth-tested prop pass. Liquid has a rounded
// leading bead, a tapered tail, and a short, broken veil at the contact.
const bloodShader=`
fn blood(a:Sprite,uv:vec2f,kind:f32)->vec4f{
    let k=a.material;
    let fade=a.tint.w*exp2(-.005/a.clip.w);
    if(kind==4.){
        let s=uv.x;
        let width=.23+.62*smoothstep(-.92,.52,s);
        let r=vec2f(s,uv.y/width);
        let d=dot(r,r);
        let shine=saturate(1.-length((r-vec2f(.36,.32))*vec2f(3.8,5.)));
        let col=a.tint.rgb*(1.07-.43*d)+vec3f(.28,.12,.08)*shine;
        return vec4f(col,(1.-smoothstep(.42,1.,d))*fade);
    }
    let q=dot(uv,uv);
    if(q>1.){discard;}
    let p=uv+vec2f(k.x,k.x*.781);
    if(kind==5.){
        // Two scales drift relative to one another as the mist expands.
        let n=grain(p*4.1+vec2f(0.,k.y))*.63+grain(p*10.3-k.y)*.37;
        let w=saturate((1.-q)*1.42-.68+n*.9);
        let opacity=w*w*smoothstep(.21,.65,n-.13*q)*(1.-smoothstep(.59,1.,q));
        return vec4f(a.tint.rgb*(.65+.61*n),opacity*fade);
    }
    // Stain: eaten-away edges, splash fingers and separate satellite drops.
    let r=sqrt(q);
    let noise=grain(p*8.5)*.64+grain(p*23.)*.36;
    let ray=grain(uv*8./max(.05,r)+k.x);
    let radius=.084+.27*noise+.4*ray*ray*ray;
    let core=1.-smoothstep(radius-.04,radius+.035,r);
    let scale=p*10.;
    let i=floor(scale);
    let v=fract(scale)-.15-.7*vec2f(speck(i),speck(i+13.2));
    let dots=(1.-smoothstep(.04,.115,length(v)*(.62+r)))*smoothstep(.58,.78,speck(i-1.24));
    let opacity=max(core,dots)*(1.-smoothstep(.77,1.,r));
    return vec4f(a.tint.rgb*(.67+.81*noise+.26*dots),opacity*fade);
}`;

// Sideways reach, forward reach, upward lift, veil radius, drop count, lifetime.
// Values are visual scales only. The simulation and its RNG are never touched.
const sprayProfiles=[
    [3.7,3.9,2.9,.38,24,.32], // 潮声
    [2.9,2.3,1.8,.29,15,.21], // 飞鱼
    [5.7,4.1,3.3,.49,33,.39], // 碎浪
    [3.2,8.2,4.6,.42,31,.42], // 长昼
    [4.4,5.1,2.1,.43,28,.34], // 风暴
    [2.5,3.1,3.4,.32,18,.29], // 微光
    [4.1,1.7,2.4,.26,13,.24], // 铁棍
    [1.9,1.3,2.7,.19,11,.18]  // 电锯
];
function createImpactEffects(objects,emit){
    const {min,max,hypot,sin,cos,sqrt,exp}=Math;
    const trace=createTrace(objects.filter(o=>o.mat!=='glass'&&!o.fragile));
    const sprays=[],marks=[];
    // Probe a small patch before laying a quad. Skip broken edges, wire,
    // unsupported space and sharp corners rather than hanging a stain in air.
    function patch(x,y,z,nx,ny,nz,limit,r,seed){
        const dist=trace.shot(x,y,z,nx,ny,nz,limit);
        if(dist>=limit || dist<.015)return;
        const ax=ny===-1?cos(seed):-nz, az=ny===-1?sin(seed):nx;
        const bx=ny*az,by=nz*ax-nx*az,bz=-ny*ax;
        const s=r*.69;
        const edge=(u,v)=>trace.shot(x+s*(ax*u+bx*v),y+s*by*v,z+s*(az*u+bz*v),nx,ny,nz,limit+r)-dist;
        const a=edge(1,0),b=edge(0,1);
        if(absMax(a,b)>s*.95 || absMax(edge(-1,0)+a,edge(0,-1)+b)>.026)return;
        const h=dist-.014;
        return {x:x+nx*h,y:y+ny*h,z:z+nz*h,seed,
            ax:r*ax+a*nx/.69,ay:a*ny/.69,az:r*az+a*nz/.69,
            bx:r*bx+b*nx/.69,by:r*by+b*ny/.69,bz:r*bz+b*nz/.69};
    }
    function stain(x,y,z,nx,ny,nz,limit,r,start,seed){
        const m=patch(x,y,z,nx,ny,nz,limit,r,seed);
        if(!m)return;
        m.t=start;
        marks.push(m);
        if(marks.length>128)marks.shift();
    }
    function absMax(a,b){return max(Math.abs(a),Math.abs(b));}
    function add(e,t,cam,self){
        const points=e.impacts;
        const own=e.pid===self&&!e.drone;
        const [fan,push,lift,radius,n,duration]=sprayProfiles[e.gun];
        for(let i=0;i<(points?points.length:5);i+=5){
            const x=points?points[i+1]*.01:e.tx,y=points?points[i+2]*.01:e.ty,z=points?points[i+3]*.01:e.tz;
            const d=hypot(cam.x-x,cam.y-y,cam.z-z);
            if(d>(own?182:86)||d<.27)continue;
            const bits=points?points[i+4]:4,head=bits&1,kill=bits&2;
            let seed=(e.id*16777619+(points?points[i]:0)*97)>>>0;
            const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
            const dx=x-e.x,dz=z-e.z,len=hypot(dx,dz);
            const u=len>.01?dx/len:0,w=len>.01?dz/len:1;
            const extra=min(3,(bits>>2)-1);
            const power=(head?1.2:1)*(kill?1.14:1)*(1+.087*extra);
            const size=power*(points?1:.68)*(i>0?.84:1)*min(1.55,1+d*.006);
            const count=Math.round(n*min(1.42,power)*(own&&i===0?1.38:points?.66:.36)*(d>48?.48:1));
            const start=max(t-.035,e.t);
            const spray={x,y,z,t:start,u,w,seed:rand()*93,head,r:radius*size,
                mist:e.blast?.28:1,
                life:duration*(kill?1.16:1),drops:[]};
            const lean=(rand()-.5)*fan*1.46;
            // Spawn in loose jets instead of a uniform ring. Mist and the first
            // few drops break toward the viewer, the rest follow through.
            for(let j=0;j<count;j++){
                const jet=j%5, side=jet===0?-1:jet===1?1:(rand()-.5)*1.2;
                const speed=(.43+.83*rand())*sqrt(size);
                const across=(side*fan+lean*.81)*speed;
                const forward=push*(jet===2?-.57:.07+rand())*speed;
                const up=(lift*(rand()*1.68-.57)+(head?.84:0))*speed;
                const large=rand()**2;
                spray.drops.push({vx:w*across+u*forward,vy:up,vz:-u*across+w*forward,
                    length:(.0016+rand()**3*.013)*(jet===2?.48:1),
                    radius:(.006+large*.017)*size,life:.49+rand()*.7,
                    color:[0x590709,0xad1115,0x78070b,0x40070b,0xcc2520][j%5]});
            }
            sprays.push(spray);
            if(sprays.length>72)sprays.shift();
            if(d<45&&points&&(own||kill)){
                const r=(.24+radius*.52)*size,offset=.31+rand()*.52;
                const side=(rand()-.5)*.61;
                stain(x+u*offset+w*side,y,z+w*offset-u*side,0,-1,0,2.8,r,start+.16+rand()*.14,rand()*54);
                if(len>.1)stain(x,y,z,u,0,w,1.25+push*.37,r*1.18,start+.085,rand()*54);
            }
        }
    }
    function draw(t,cam,visible){
        let n=0;
        for(const m of marks){
            const age=t-m.t;
            if(age>=12)continue;
            marks[n++]=m;
            if(age<0||!visible(m.x,m.y,m.z,1.4,0))continue;
            const k=min(1,age*15,(12-age)*.3);
            if(k*.86<.01)continue;
            emit(m.x,m.y,m.z,0x580609,m.ax,m.ay,m.az,k*.86,m.bx,m.by,m.bz,6,m.seed);
        }
        marks.length=n;n=0;
        for(const a of sprays){
            const {x,y,z,u,w,life,r,head,seed}=a;
            const age=t-a.t+.012;
            if(age>=life*1.23)continue;
            sprays[n++]=a;
            if(age<0||!visible(x,y,z,3.1,0))continue;
            const k=age/life;
            const near=min(1,max(0,(hypot(x-cam.x,y-cam.y,z-cam.z)-.24)*1.5));
            if(near<.01)continue;
            const travel=(1-exp(-3.7*age))/3.7;
            const alpha=max(0,1-k)**1.4*near*a.mist;
            if(alpha>=.01){
                const width=r*(.43+1.06*(1-exp(-age*14)));
                // The point on the collision shell may be inside a loose jacket.
                const front=.105+.63*travel;
                emit(x-u*front,y+(head?.94:.38)*travel,z-w*front,0x86060c,width,width*.91,0,
                    .91*alpha,0,0,0,5,seed,k);
                const center=travel*1.77;
                emit(x+u*center,y+.95*travel,z+w*center,0xb21819,width*1.42,width*1.24,0,
                    .55*alpha,0,0,0,5,seed+6.7,k);
            }
            const drag=1-3.7*travel;
            for(const b of a.drops){
                const fade=min(1,(b.life-k)*2.65);
                if(fade*near<.01)continue;
                const l=b.length*(.44+.56*drag),vy=b.vy*drag-10.6*age;
                emit(x+b.vx*travel-.09*u,y+b.vy*travel-5.3*age*age,z+b.vz*travel-.09*w,b.color,
                    b.vx*l*drag,vy*l,b.vz*l*drag,.98*fade*near,b.radius*sqrt(fade),0,0,4);
            }
        }
        sprays.length=n;
    }
    return {add,draw,patch,reset(){sprays.length=marks.length=0;}};
}
