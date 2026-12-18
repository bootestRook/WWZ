// Additive-looking light with a narrow hot core, drawn in the same depth-tested
// sprite batch as weapon tracers. Negative IDs leave the impact materials alone.
const abilityShader=`
fn abilityLight(a:Sprite,kind:f32)->vec4f {
    let uv=a.position.xy;
    let depth=1./a.clip.w;
    let fade=a.tint.w*exp2(-.005*depth)*smoothstep(.1,.42,depth);
    var light=0.;
    var hot=0.;
    if(kind==-2.){ // Cable or beam. Unlike a tracer, the ends must join.
        let y=abs(a.linearUV.y);
        let pulse=fract((uv.x+1.)*a.material.x+a.material.y);
        let flash=(1.-smoothstep(.0,.17,abs(pulse-.5)))*a.material.z;
        hot=(1.-smoothstep(.04,.24,y))*(.52+.47*flash);
        light=.85*exp2(-20.*y*y)+.34*(1.-y)+flash*.52*(1.-y*y);
    }else if(kind==-3.){ // Two moving arcs, with an unbroken radius line.
        let r=length(uv);
        if(r<.62 || r>1.){discard;}
        let phase=atan2(uv.y,uv.x)*.159154943+a.material.x;
        let tick=fract(phase*24.);
        let arc=fract(phase*4.);
        let edge=abs(r-.94);
        let tooth=(1.-smoothstep(.02,.04,abs(r-.833)))*step(.68,tick);
        let sweep=(1.-smoothstep(.01,.042,abs(r-.733)))*smoothstep(.34,.98,arc);
        hot=1.-smoothstep(.004,.016,edge);
        light=.77*(1.-smoothstep(.01,.06,edge))+.81*tooth+sweep+.12*hot;
    }else if(kind==-4.){ // Medical cross.
        let d=abs(uv);
        let edge=max(min(d.x,d.y)-.17,max(d.x,d.y)-.54);
        hot=1.-smoothstep(-.1,.0,edge);
        light=1.-smoothstep(.0,.25,edge);
    }else{ // Four-point flare at a lock or electrical contact.
        let d=abs(uv);
        hot=exp2(-62.*dot(d,d));
        light=exp2(-35.*d.x*d.y-3.*dot(d,d))+.55*hot;
    }
    return vec4f(mix(a.tint.rgb,vec3f(1.),hot*.84),saturate(light*fade));
}`;

function createAbilityEffects(emit,stamp,trail,roles){
    const {sin,cos,min,max,PI,hypot,tan}=Math;
    const casts=[],tau=PI*2;
    const mint=0x22ffbb,amber=0xffab25,violet=0xab64ff,ice=0x32dcff;
    const axisX=[1,0,0],axisZ=[0,0,1];
    function spark(p,r,color,k,kind=-5){
        emit(...p,color,r,r,0,k,0,0,0,kind);
    }
    function ring(x,y,z,r,color,k,angle,u=axisX,w=axisZ){
        emit(x,y,z,color,r*u[0],r*u[1],r*u[2],k,r*w[0],r*w[1],r*w[2],-3,angle);
    }
    function beam(a,b,width,color,k,flow=null){
        const x=(b[0]-a[0])*.5,y=(b[1]-a[1])*.5,z=(b[2]-a[2])*.5;
        emit(a[0]+x,a[1]+y,a[2]+z,color,x,y,z,k,width,0,0,-2,
            flow===null?0:hypot(x,y,z)/3,flow||0,flow===null?0:1);
    }
    // Offset camera-space points away from the sights. The tether is mounted
    // below the left edge of the first-person view, opposite the weapon.
    function project(p,right,up,forward){
        const c=cos(p.yaw),s=sin(p.yaw),h=sin(p.pitch),v=cos(p.pitch);
        const f=forward*v-up*h;
        return [p.x+right*c-f*s,p.y+up*v+forward*h,p.z-right*s-f*c];
    }
    function cable(p,cam,self){
        const {x,y,z}=p.hook||p.hookMiss,age=p.hookAge;
        const a=p.id===self?project(cam,-.63*tan(cam.fov*.5),-.61*tan(cam.fov*.5),.55):
            [p.x-.2*cos(p.yaw),p.y+1.31,p.z+.2*sin(p.yaw)];
        const dx=x-a[0],dy=y-a[1],dz=z-a[2],dist=hypot(dx,dy,dz);
        if(dist<.15)return;
        const lead=p.hookMiss?min(1,(age+.01)/.12,max(0,(HOOK.missTime-age)/.16)):min(1,(.4+age*550)/dist);
        const b=[a[0]+lead*dx,a[1]+lead*dy,a[2]+lead*dz];
        if(p.hookMiss){
            beam(a,b,.021,ice,.72,age<.12?-age*6:age*6);
            spark(b,min(.46,.05+lead*dist*.02),amber,.84);
            return;
        }
        beam(a,b,.026,ice,.95,age*6);
        // Bias the contact out of the wall so its light survives the depth test.
        const d=min(.12/dist,lead);
        b[0]-=d*dx;b[1]-=d*dy;b[2]-=d*dz;
        const radius=min(1.24,.07+lead*dist*.026);
        spark(b,radius,0x5eeeff,.91);
        if(lead===1){
            const s=sin(cam.yaw),c=cos(cam.yaw),h=sin(cam.pitch);
            ring(...b,radius*.64,ice,.87,age*.65,[c,0,-s],[s*h,cos(cam.pitch),c*h]);
        }
        if(lead===1&&age<.41){
            const k=1-age/.41;
            stamp(...b,.32+dist*.024,ice,.56*k);
            for(let i=0;i<10;i++){
                const angle=tau*i/10;
                const end=[b[0]+.91*cos(angle)*(1-k)-dx*d,b[1]+.78*sin(angle)*(1-k)-dy*d,
                    b[2]+.69*sin(angle*3)*(1-k)-dz*d];
                trail(b,end,.034,ice,k);
            }
        }
    }
    function rescue(p,age,k,ultimate){
        const {x,y,z}=p,r=ultimate?2.85:1.7,n=ultimate?10:8;
        ring(x,y+.09,z,r,mint,k,age*.33);
        for(let i=0;i<n;i++){
            const a=tau*i/n+age*.68;
            const u=(age*(ultimate?.69:1.07)+i*.382)%1;
            const dx=x+cos(a)*r*.83,dz=z+sin(a)*r*.83;
            spark([dx,y+.18+u*(ultimate?3.2:2.14),dz],ultimate?.32:.22,mint,
                k*.85*sin(u*PI),-4);
            if(ultimate){
                const h=2.6+.99*sin(6*age+i*7);
                beam([dx,y+.07,dz],[dx,y+h,dz],.048,mint,.37*k);
                stamp(dx,y+.34,dz,.25,mint,.47*k,1.45);
            }
        }
        if(ultimate){
            ring(x,y+.19+age*1.8,z,r*.91,mint,.65*k,-age*.25);
            ring(x,y+.13,z,r*(1+2*age),0xabffec,.66*k,-age*.47);
        }
    }
    function supply(p,age,k){
        // Ammunition travels inward in groups of three.
        const {x,y,z}=p;
        for(let i=0;i<8;i++){
            const u=(age*1.47+i*.382)%1,a=i*tau/8+age*.37;
            const r=2.76-1.55*u,px=x+cos(a)*r,pz=z+sin(a)*r;
            const h=y+2.43-1.79*u;
            const fade=k*sin(u*PI);
            for(let j=-1;j<=1;j++){
                const dx=px+j*.085*sin(a),dz=pz-j*.085*cos(a);
                beam([dx,h,dz],[dx,h+.19,dz],.04,ice,fade);
                trail([dx,h+.18,dz],[dx,h+.26,dz],.025,0xffe2a0,fade);
            }
            stamp(px,h+.14,pz,.36,ice,fade*.41,.59);
        }
    }
    function repair(p,age,k,r){
        const {x,y,z}=p;
        const h=y+.15+r*((age*1.3)%1);
        ring(x,h,z,r,amber,k,age*.35);
        for(let i=0;i<12;i++){
            const a=tau*i/12,rim=r*.94,px=x+rim*cos(a),pz=z+rim*sin(a);
            const step=j=>[px+j*.13*sin(a),h-.19,pz-j*.13*cos(a)];
            beam(step(-1),[px,h,pz],.025,amber,k);
            beam(step(1),[px,h,pz],.025,amber,k);
            spark([px,h+.2+.23*sin(13*age+i*7),pz],.27,amber,k);
        }
    }
    function shield(p,age,k){
        const {x,y,z}=p;
        for(let i=0;i<9;i++){
            const a=i*tau/9+.15*age,h=y+1.16+.34*sin(age*4+i*7);
            const side=j=>{
                const x0=.36*sin(j*tau/6);
                return [x+1.07*cos(a)-x0*sin(a),h+.42*cos(j*tau/6),z+1.07*sin(a)+x0*cos(a)];
            };
            let prev=side(0);
            for(let j=1;j<=6;j++){
                const next=side(j);
                beam(prev,next,.025,0x459eff,.83*k);
                stamp(...next,.045,0x90ceff,.72*k);
                prev=next;
            }
            stamp(x+1.07*cos(a),h,z+1.07*sin(a),.66,0x408bff,.37*k);
        }
    }
    function gust(p,age,k){
        for(let i=0;i<24;i++){
            const a=tau*i/24+age*.29,u=(i*.382+age*2.5)%1;
            const d=1.25+.33*sin(i*7),f=.28+u*3.32;
            const start=project(p,d*cos(a),d*sin(a),f);
            const end=project(p,1.16*d*cos(a-.057),1.16*d*sin(a-.057),f+1.66);
            trail(start,end,.045,i%3?amber:0xffeda1,k*sin(PI*u));
            spark(end,.085,0xffda7b,.8*k*sin(PI*u));
        }
    }
    function burst(e,age,k){
        // Repulse is centred a metre above the caster's feet.
        const {x,z}=e,y=e.y-1,r=e.radius*(1-(1-min(1,age*1.96))**3);
        ring(x,y+.12,z,r,violet,k,age*.63);
        ring(x,y+.73,z,r*.91,0xe3b6ff,.57*k,-age*.53);
        for(let i=0;i<24;i++){
            const a=tau*i/24,h=y+.4+.38*sin(i*7);
            const tip=[x+r*cos(a),h+.75,z+r*sin(a)];
            beam([x+.85*r*cos(a),h,z+.85*r*sin(a)],tip,.082,violet,.71*k);
            stamp(...tip,.42,violet,.48*k);
        }
    }
    function scout(p,age,k){
        const {x,y,z}=p;
        const r=1.4+age*5;
        ring(x,y+.18,z,r,0x97c2ff,k,age);
        for(let i=0;i<10;i++){
            const a=age*7+i*.063;
            for(const s of [-r,r]){
                const end=[x+cos(a)*s,y+.18,z+sin(a)*s];
                beam([x,y+2.14,z],end,.036,0xb1bdff,k*(i+1)*.068);
                if(i===9)spark(end,.47,0xd6e2ff,k);
            }
        }
    }
    function skill(e,v,age,k,cam,self,visible){
        if(e.role===1||e.role===2){
            for(const q of v.players){
                if(q.hp<=0||!visible(q.x,q.y+1,q.z,3,0))continue;
                if(e.role===1)rescue(q,age,k,false);else supply(q,age,k);
            }
            return;
        }
        if(e.role===3){
            for(const item of v.items){
                if((item.type==='core'||item.hp>0)&&visible(item.x,item.y+1,item.z,3,0))
                    repair(item,age,k,item.type==='core'?2.36:1.44);
            }
        }
        const q=v.players.find(p=>p.id===e.pid);
        if(!q||!visible(q.x,q.y+1,q.z,7,0))return;
        ring(q.x,q.y+.12,q.z,1+age*2,roles[e.role],k,age*.45);
        const eye=q.id===self?cam:{...q,y:q.y+1.66};
        if(e.role===0)gust(eye,age,k);
        if(e.role===3)repair(q,age,k,1.83);
        if(e.role===5)shield(q,age,k);
        if(e.role===7)scout(q,age,k);
    }
    function rocket(e,v,age,k,cam,self){
        const q=v.players.find(p=>p.id===e.pid);
        if(!q)return;
        const a=q.id===self?project(cam,-.41,-.54,.46):[q.x,q.y+1.42,q.z];
        const end=[e.x,e.y,e.z];
        beam(a,end,.13,0xff5835,k*k);
        stamp(...end,2.8,0xff5424,.52*k);
        ring(e.x,e.y+.12,e.z,e.radius*(1-k*k),0xff6942,k,age*.54);
    }
    function lance(e,age,k,self){
        const {x,y,z,tx,ty,tz,radius}=e;
        const d=hypot(tx-x,ty-y,tz-z);
        if(d<.1)return;
        const point={x,y,z,yaw:Math.atan2(x-tx,z-tz),pitch:Math.asin((ty-y)/d)};
        const s=sin(point.yaw),c=cos(point.yaw),h=sin(point.pitch);
        const right=[c,0,-s],up=[s*h,cos(point.pitch),c*h];
        const fired=e.pid===self?project(point,-.41,-.54,.46):[x,y,z];
        const end=[tx,ty,tz];
        beam(fired,end,radius*.156,0xff6225,.96*k,-age*9);
        beam(fired,end,.086,0xffdd65,.93*k);
        // Travel perpendicular to the actual aim vector, even on steep shots.
        const pulse=age*1.53;
        for(let i=0;i<4;i++){
            const f=(pulse+i*.25)%1;
            const r=min(radius,d*.62)*(.46+.54*sin(f*PI));
            ring(...project(point,0,0,d*f),r,i%2?0xff812a:0xffd156,
                k*.87*sin(f*PI),age*.82+i*.073,right,up);
        }
        for(let i=0;i<3;i++){
            let last=fired;
            for(let j=1;j<=24;j++){
                const f=j/24;
                const a=tau*(i/3+1.6*f-age*.97);
                const r=min(d*.32,radius*.55)*(.2+.8*sin(PI*f));
                const p=project(point,r*cos(a),r*sin(a),.63+f*(d-.63));
                beam(last,p,.113,i===1?0xffb82e:0xff6433,.69*k);
                if((j+i)%4===0)stamp(...p,.41,amber,.42*k);
                last=p;
            }
        }
        for(let i=0;i<28;i++){
            const f=(i*.382+age*1.42)%1,a=2.4*i;
            const r=min(radius,d*.44)*(.71+.23*sin(79*i)),u=r*cos(a),w=r*sin(a);
            trail(project(point,u*.81,w*.81,d*f),project(point,u,w,d*(.05+.95*f)),
                .049,0xffe870,k*sin(PI*f));
        }
        const hit=project(point,0,0,d-.09);
        spark(hit,min(d*.39,4.8),amber,k);
        stamp(...hit,min(d*.4,3.68),0xff732a,k*.83);
    }
    function storm(field,t,visible){
        const {x,y,z,radius:r,start,end}=field;
        if(t<start||t>=end||!visible(x,y+1,z,r+2,0))return;
        const age=t-start,seed=Math.floor(age*12)+field.pid,phase=age*2%1;
        const k=min(1,(end-t)*2),shock=(1-phase)**2;
        const h=y+.12;
        ring(x,h,z,r/.94,0xffce3c,k*.88,age*.075);
        ring(x,h+.12,z,r*(1-shock),0xffec99,k*(1-phase),-age*.24);
        const core=[x,h+1.45+.25*sin(4*age),z];
        spark(core,2.58,amber,k);
        stamp(...core,2.2,amber,k*(.23+shock*.5));
        const peak=[x,h+5.6,z];
        let bolt=core;
        for(let i=1;i<=9;i++){
            const a=seed*27.7+i*2.4;
            const next=i===9?peak:[x+.32*cos(a),h+1.5+i*.46,z+.32*sin(a)];
            beam(bolt,next,.18,0xffb62b,k*shock);
            bolt=next;
        }
        // Fixed time slices make a steady rhythm regardless of worker FPS.
        for(let i=0;i<9;i++){
            const a=tau*i/9+age*.17;
            const contact=[x+r*cos(a),h,z+r*sin(a)];
            spark(contact,.85,amber,k);
            beam(contact,[contact[0],h+.58+1.53*shock,contact[2]],.065,0xffbd27,k*.78);
            if(i%3===seed%3&&phase>.39)continue;
            let prev=core;
            const n=10;
            for(let j=1;j<=n;j++){
                const u=j/n,noise=seed*17.234+j*5+i*13;
                const side=.68*sin(noise*3.12)*sin(u*PI),reach=r*u;
                const p=j===n?contact:[x+reach*cos(a)-side*sin(a),
                    h+.95*(1-u)+(.69+.54*sin(noise*9))*sin(PI*u),z+reach*sin(a)+side*cos(a)];
                beam(prev,p,.06+shock*.091,0xffd035,k*(.45+shock*.54));
                prev=p;
            }
        }
    }
    function volley(e,age,k,self){
        const {x,y,z,hits}=e;
        for(let i=0;i<hits.length;i+=3){
            const tx=hits[i],ty=hits[i+1],tz=hits[i+2];
            const d=hypot(tx-x,ty-y,tz-z),offset=i*2.4;
            const lead=min(1,max(0,(age-(i%7)*.023)*3.82));
            if(!lead||d<.01)continue;
            const side=i%2?1:-1;
            const aim={x,y,z,yaw:Math.atan2(x-tx,z-tz),pitch:Math.asin((ty-y)/d)};
            const launch=e.pid===self?project(aim,side*(.61+.18*sin(offset)),.44+.16*cos(offset),.91):
                project(aim,side*.34,.31,.18);
            const spread=min(4.2,d*.31)*side*(.73+.23*sin(offset));
            const rise=min(6,d*.24)*(.71+.37*cos(offset));
            const flat=max(.01,hypot(tz-z,tx-x));
            let prev=launch;
            for(let j=1;j<=8;j++){
                const u=j*lead/8,arch=4*u*(1-u);
                const p=[launch[0]*(1-u)+tx*u+(z-tz)*arch*spread/flat,
                    launch[1]*(1-u)+ty*u+rise*arch,launch[2]*(1-u)+tz*u+(tx-x)*arch*spread/flat];
                beam(prev,p,.067,i%4?violet:0x775dff,k*(.29+.66*u));
                prev=p;
            }
            spark(prev,min(1.37,d*lead*.19),0xb882ff,k);
            if(lead===1){
                stamp(tx,ty,tz,.82,violet,k*.84,1.65);
                spark([tx,ty,tz],.54,0xe8ceff,k);
            }
        }
    }
    function draw(v,cam,self,visible){
        const t=v.time;
        for(const p of v.players)if((p.hook||p.hookMiss)&&p.hp>0)cable(p,cam,self);
        for(const f of v.fields)storm(f,t,visible);
        for(let i=casts.length-1;i>=0;i--){
            const e=casts[i],age=t-e.t;
            const life=e.type==='ult'?(e.hero===1?1.48:1.08):(e.type==='blast'&&e.role===4 ? .43 : .88);
            if(age>=life){casts.splice(i,1);continue;}
            if(age<0)continue;
            const k=min(1,(1-age/life)*1.65);
            if(e.type==='skill')skill(e,v,age,k,cam,self,visible);
            else if(e.type==='blast'){
                if(e.role===6)burst(e,age,k);
                else rocket(e,v,age,k,cam,self);
            }
            else if(e.hero===0)lance(e,age,k,self);
            else if(e.hero===1){
                for(const q of v.players)if((q.hp||q.down)&&visible(q.x,q.y+1,q.z,4,0))
                    rescue(q,age,k,true);
            }else if(e.hero===3)volley(e,age,k,self);
        }
    }
    return {add:e=>casts.push(e),draw,reset:()=>{casts.length=0;}};
}
