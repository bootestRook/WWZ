// Surface impacts use the same reversed depth and transparent batch as the
// team. Kinds 10–14 lie in the contact plane. Fragments tumble independently.
const scarShader=`
fn scar(a:Sprite,uv:vec2f,kind:f32)->vec4f {
    let k=a.material;
    let opacity=a.tint.w*exp2(-.006/a.clip.w);
    let base=a.tint.rgb;
    let q=dot(uv,uv);
    if(q>1.){discard;}
    let p=uv+vec2f(k.x*.37,k.x);
    if(kind==10.&&k.z<0.){ // Settled fragments on a checked floor patch.
        let glass=k.z< -1.5;
        let cells=uv*select(3.6,4.6,glass);
        let key=floor(cells)+k.x;
        let size=speck(key);
        if(size<.22+.48*q){discard;}
        let axis=normalize(vec2f(.02+speck(key+5.7),speck(key-2.4)-.5));
        let delta=fract(cells)-.24-.52*vec2f(speck(key+.4),speck(key+11.7));
        let v=vec2f(dot(delta,axis),dot(delta,vec2f(-axis.y,axis.x)))/size;
        let edge=max(abs(v.x+.23*v.y)-.31,max(abs(v.y-.24*v.x)-.17+select(.0,.47,glass)*v.x,.49*v.x+v.y-.21));
        if(edge>.115){discard;}
        let shadow=.7*(1.-smoothstep(-.06,.10,edge));
        let crest=step(v.x*.31,v.y);
        let chip=1.-smoothstep(-.03,.02,edge);
        let ridge=smoothstep(-.087,-.02,edge);
        let albedo=base*(.32+.61*size+.48*crest)+ridge*select(.17,.51,glass);
        let color=mix(vec3f(.043,.04,.035),albedo,chip);
        return vec4f(color,opacity*max(shadow,chip));
    }
    if(kind==15.){ // Mineral dust, curling away from the impact.
        let air=grain(p*4.-vec2f(k.y,k.y*1.6))*.66+grain(p*12.+k.y)*.34;
        let cloud=smoothstep(.15,.69,air+.13-.51*q)*(1.-q);
        return vec4f(base*(.8+.36*air),opacity*cloud);
    }
    if(kind>=16.){ // Angular chips, folded paper and slivers of safety glass.
        let skew=fract(k.x*3.19)-.5;
        let u=vec2f(k.y*uv.x+k.z*uv.y,k.y*uv.y-k.z*uv.x);
        let v=u*vec2f(1.,1.+2.5*abs(k.z*skew));
        let corner=max(v.x*.53+v.y-.54-skew*.24,-v.x*.51-v.y-.64);
        let block=max(abs(v.y+skew*v.x)-.47,abs(v.x+.13*v.y)-.71);
        let sliver=max(abs(v.y+.24*v.x)-.37+(.29+.36*skew)*v.x,-.52-v.x+.52*v.y);
        let edge=max(corner,select(block,sliver,kind==17.));
        if(edge>0.){discard;}
        let fold=select(.68,1.08,v.y>.23*v.x+.06);
        if(kind==17.){
            let gleam=smoothstep(.82,.99,k.z)+smoothstep(-.064,-.01,edge);
            return vec4f(mix(base*fold,vec3f(.96,.995,1.),saturate(gleam)),opacity*(.62+.37*saturate(gleam)));
        }
        return vec4f(base*(fold+.19*k.z+.28*smoothstep(-.16,-.03,edge)+.29*(grain(p*12.)-.5)),opacity);
    }
    let r=sqrt(q);
    let grainy=.6*grain(p*10.)+.4*grain(p*29.);
    let d=r+.21*(grainy-.5);
    let aa=clamp(.00068/(a.clip.w*k.y),.006,.10);
    if(kind==11.){ // Paired light and dark edges read on tinted glass and sky.
        let sector=fract(atan2(uv.y,uv.x+.00001)*.159155+k.x)*13.;
        let salt=speck(vec2f(floor(sector),k.x));
        let turn=(grain(vec2f(salt*8.,r*11.))-.5)*.29+.35*(salt-.5);
        let axis=(fract(sector)-.5+turn)*r*.4833;
        let branch=r-.16-.24*fract(salt*71.);
        let fork=abs(axis+branch*select(.35,-.35,salt>.5))+.06*(1.-smoothstep(0.,.04,branch));
        let line=min(abs(axis),fork);
        let ring=abs(fract(r*5.+turn*.52)-.5)*.2+.018*smoothstep(.32,.78,r);
        let gap=min(line,ring+.002);
        let fade=1.-smoothstep(.37+.45*salt,.58+.4*salt,r);
        let web=1.-smoothstep(.005,.011+aa,gap);
        let pit=1.-smoothstep(.036,.067+aa*.39,d);
        let powder=1.-smoothstep(.077,.157+aa,d);
        let color=mix(mix(vec3f(.06,.14,.16),base,max(powder,1.-smoothstep(.002,.005+aa*.42,gap))),vec3f(.02,.04,.05),pit);
        return vec4f(color,opacity*max(max(powder,pit),web*fade*(.98-aa*6.)));
    }
    if(kind==14.){ // Char, radial soot streaks and a fresh, chipped centre.
        let jet=grain(uv*9./max(.04,r)+k.x);
        let grit=grain(p*64.)*.41+grain(p*218.)*.24+grain(p*33.)*.35;
        let reach=.34+.25*jet*jet+.34*grainy;
        let soot=1.-smoothstep(.09,reach,d+.19*(grit-.5));
        let edge=r+.083*(grit-.52)+.101*(grainy-.47)-.069*jet;
        let chip=1.-smoothstep(.137-aa,.148+aa,edge);
        let lip=1.-smoothstep(.001,.032+aa,abs(edge-.13));
        let ash=mix(vec3f(.052,.047,.042),base,.19+.38*grainy)*(.49+grit);
        let stone=mix(vec3f(.055,.043,.036),vec3f(.45,.402,.31),smoothstep(.032,.176,edge));
        let relief=clamp(.64+grit-.5*uv.y/max(r,.025),.21,1.64);
        let hot=vec3f(1.,.34,.066)*k.z*smoothstep(.62,.78,grit);
        return vec4f(mix(ash,stone*relief,chip)+.17*lip*relief+hot,opacity*max(soot,chip));
    }
    // A dark entry point sits below a lit bevel. Metal loses paint around
    // the hole, concrete sheds an irregular plug, wood splits along its grain.
    let metal=kind==12.;
    let wood=kind==13.;
    let jitter=grain(p*vec2f(23.,4.));
    let rim=select(d,length(uv*vec2f(1.93,.71))+.29*(jitter-.5),wood);
    let edge=select(.49,.37,metal)+.31*(grain(p*6.)-.5);
    let flake=1.-smoothstep(edge-aa,edge+aa+.033,rim);
    let pit=1.-smoothstep(.11-aa*.44,.19+aa*.62,d);
    let lip=1.-smoothstep(.025,.11+aa,abs(d-.218));
    let bevel=clamp(.66-.36*uv.y/max(.02,r)+.61*(grainy-.5),.2,1.);
    let flecks=smoothstep(.72,.97,grain(p*24.))*(1.-smoothstep(.53,.86,r));
    let bare=base*bevel+lip*select(.19,.49,metal)*bevel;
    let stain=1.-smoothstep(.23,.83,rim);
    var color=mix(vec3f(.095,.073,.059),bare,max(flake,flecks));
    color=mix(color,vec3f(.027,.024,.026),pit);
    return vec4f(color,max(max(pit,flake),max(.49*stain,flecks))*opacity);
}`;

// The movement slab under a street has flat, non-solid paving, paint and lane
// meshes above it. Reproject the shot onto the highest crossed layer so the
// decal neither disappears under a stripe nor floats above bare concrete.
function streetCoatings(objects,meshes){
    const faces=[];
    for(const {mat,mesh,m} of objects){
        if(!mesh||!['asphalt','marking','paving'].includes(mat))continue;
        if(m[9]||m[10]||m[11]||m[0]!==1||m[4]!==1||m[8]!==1)continue;
        const {v,i}=meshes[mesh];
        for(let j=0;j<i.length;j+=3){
            const a=i[j]*3,b=i[j+1]*3,c=i[j+2]*3,h=v[a+1];
            if(h!==v[b+1]||h!==v[c+1])continue;
            const x=v[a],z=v[a+2],u=v[b]-x,w=v[b+2]-z,d=v[c]-x,f=v[c+2]-z;
            const area=u*f-d*w;
            if(Math.abs(area)>1e-8)faces.push({h,x,z,u:u/area,w:w/area,d:d/area,f:f/area});
        }
    }
    faces.sort((a,b)=>b.h-a.h);
    return (e,x,y,z)=>{
        if(e.y<=y)return 0;
        const dx=(e.x-x)/(e.y-y),dz=(e.z-z)/(e.y-y);
        for(const p of faces){
            const lift=p.h-y;
            if(lift<=0)break;
            if(lift>.1||p.h>=e.y)continue;
            const a=x+dx*lift-p.x,b=z+dz*lift-p.z;
            const u=a*p.f-b*p.d,w=b*p.u-a*p.w;
            if(u>=0&&w>=0&&u+w<=1)return lift;
        }
        return 0;
    };
}

function createScars(objects,emit,meshes,patch){
    const {min,max,abs,hypot,sin,cos,exp}=Math;
    const coating=streetCoatings(objects,meshes);
    const marks=[],bursts=[],rubble=[],removed=new Set();
    let seen=0;
    // Decal kind, radius, exposed material, debris colours, dust colour.
    const finish={
        stone:[10,.097,0xd0bfa8,[0x695e53,0xa59882,0xd7c7b5],0xcfc2ae],
        ground:[10,.107,0x857b71,[0x494139,0x64584c,0x958770],0xab957b],
        glass:[11,.174,0xd6f6f7,[0xb2dbdf,0x779ead,0xe1f7fa],0],
        metal:[12,.069,0xc2cdd4,[0x384653,0xb4baba,0x8b775d],0],
        wood:[13,.118,0xd4a56f,[0x975837,0xb67744,0xe9c698],0xc3a182],
        trash:[13,.078,0xab987e,[0xdfd1ae,0x282729,0x8f432e,0x676c60,0x92bdb4],0x998c75]
    };
    function radiusAt(o,x,y,z,nx,ny,nz,ax,az,bx,by,bz,r){
        // Avoid hanging a whole scorch over the edge of a narrow column.
        if(!o)return r;
        const {size,m,mesh}=o;
        if(mesh){
            if(o.fragile!=='glass')return r;
            // Windows are individually centred convex inserts. Measure the
            // distance to their rim in the tangent plane of the actual hit,
            // rather than using the box of the car or assuming upright glass.
            const {v}=meshes[mesh];
            for(let j=0;j<16;j++){
                const c=cos(j*Math.PI/8),s=sin(j*Math.PI/8);
                const u=c*ax+s*bx,w=s*by,h=c*az+s*bz;
                const dx=u*m[0]+w*m[3]+h*m[6],dy=u*m[1]+w*m[4]+h*m[7],dz=u*m[2]+w*m[5]+h*m[8];
                const offset=u*(m[9]-x)+w*(m[10]-y)+h*(m[11]-z);
                let reach=0;
                for(let i=0;i<v.length&&reach<r;i+=3)
                    reach=max(reach,offset+v[i]*dx+v[i+1]*dy+v[i+2]*dz);
                r=min(r,reach);
            }
            return r;
        }
        if(!size)return r;
        for(let i=0;i<3;i++){
            if(abs(nx*m[i]+ny*m[i+3]+nz*m[i+6])>.98)continue;
            const delta=(x-m[9])*m[i]+(y-m[10])*m[i+3]+(z-m[11])*m[i+6];
            r=min(r,.5*size[i]-abs(delta));
        }
        return r;
    }
    function strike(e,t,cam,self,x,y,z,nx,ny,nz,type,index,broken,secondary){
        if(broken)removed.add(index);
        const distance=hypot(x-cam.x,y-cam.y,z-cam.z);
        if(distance>(e.pid===self?130:67))return;
        const [kind,radius,ink,palette,dust]=finish[type];
        const blast=e.blast||e.type==='blast',glass=type==='glass',metal=type==='metal';
        if(!secondary&&type==='ground'&&ny>.999){
            const h=coating(e,x,y,z);
            if(h){
                x+=(e.x-x)*h/(e.y-y);z+=(e.z-z)*h/(e.y-y);y+=h;
            }
        }
        // Orthonormal frame at the actual triangle, including sloped screens.
        const length=hypot(nx,nz);
        const ax=length>1e-6?nz/length:1,az=length>1e-6?-nx/length:0;
        const bx=ny*az,by=nz*ax-nx*az,bz=-ny*ax;
        let state=(Math.imul(index,65497)^Math.imul(e.id,2246822519))>>>0;
        const rand=()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296);
        const seed=rand()*17,heavy=e.gun===3||e.gun===4;
        const power=blast?1.85:heavy?1.27:e.gun===1?.85:1;
        if(distance<42&&((e.cut&&blast)||(glass&&broken))){
            // Probe away from the original collision shell. Reject a drop
            // with no floor or with a ledge higher than the broken section.
            const count=glass?1:3;
            for(let i=0;i<count;i++){
                const shift=glass?0:(i-1)*blast[3]*.36;
                const reach=glass?.43:.62+.4*rand();
                const radius=glass?.37:.54+.13*rand();
                const hit=patch(x+nx*reach+ax*shift,y+.26,z+nz*reach+az*shift,0,-1,0,4.6,radius,seed+i);
                if(!hit||hit.y>y+.04)continue;
                const drop=max(.14,Math.sqrt(max(0,y-hit.y)/4.905));
                const h=coating({x:hit.x,y,z:hit.z},hit.x,hit.y-.014,hit.z);
                hit.y+=max(0,h-.009);
                rubble.push({...hit,t:e.t+drop*.69,r:radius,glass});
                if(rubble.length>24)rubble.shift();
            }
        }
        const bias=.0035;
        x+=nx*bias;y+=ny*bias;z+=nz*bias;
        if(!broken&&!e.cut&&!removed.has(index)){
            const char=blast&&!glass;
            const size=char?(metal?.228:.32+.17*(e.blast?.[3]||2)):radius*power;
            const r=radiusAt(objects[index],x,y,z,nx,ny,nz,ax,az,bx,by,bz,size*(.87+rand()*.22));
            if(r>.012){
                for(let j=marks.length-1;j>=0;j--){
                    const m=marks[j];
                    if(m.index===index&&m.r<=r*1.3&&hypot(x-m.x,y-m.y,z-m.z)<r*.19)marks.splice(j,1);
                }
                marks.push({t:e.t,x,y,z,index,seed,kind:char?14:kind,ink:char?0x564134:ink,r,
                    ax:ax*r,az:az*r,bx:bx*r,by:by*r,bz:bz*r});
                if(marks.length>128)marks.shift();
            }
        }
        if(distance>79||t-e.t>.65)return;
        const n=Math.ceil((secondary?10:broken?25:blast?21:metal?12:9)*(distance>35?.48:1));
        const pieces=[];
        for(let i=0;i<n;i++){
            const spark=metal&&i%3!==2;
            const angle=seed+i*2.4;
            const speed=(spark?7.3:3.25)*(.29+rand()*.93)*power;
            const u=cos(angle)*speed,v=sin(angle)*speed;
            // The front skin comes back towards the shooter. Once a pane is
            // gone, some of its chips continue through the newly open space.
            const out=(broken&&i%3===2?-.82:.24+rand()*.7)*speed;
            const size=(broken?.031:.012)*(.65+1.2*rand())*(blast?1.26:1);
            pieces.push({vx:ax*u+bx*v+nx*out,vy:by*v+ny*out+rand()*1.6,vz:az*u+bz*v+nz*out,
                size,aspect:type==='wood'?.32:.59+rand()*.51,angle,spin:(rand()-.5)*47,
                life:(spark?.16:broken?.71:.41)*(.65+rand()*.6),
                mode:spark?2:glass?17:16,color:spark?(i%2?0xffc357:0xfff2ae):palette[i%palette.length]});
        }
        bursts.push({t:max(e.t,t-.033),x,y,z,nx,ny,nz,seed,dust,pieces,
            floor:ny>.97,drag:type==='trash'?3.2:1.34,smoke:blast?.25:.65,power});
        if(bursts.length>22)bursts.shift();
    }
    function add(e,t,cam,self){
        if(e.cut&&e.surface){
            // Carved walls carry the cracks on the exposed voxel faces.
            // The old parent quad would bridge the new opening.
            for(let i=marks.length-1;i>=0;i--)if(marks[i].index===e.surface[7])marks.splice(i,1);
        }
        if(e.surface)strike(e,t,cam,self,...e.surface,false);
        if(e.shards)for(const [x,y,z,type,index] of e.shards){
            if(e.surface?.[7]===index)continue;
            const dx=x-(e.blast?.[0]??e.x),dy=y-(e.blast?.[1]??e.y),dz=z-(e.blast?.[2]??e.z);
            const l=hypot(dx,dy,dz);
            strike(e,t,cam,self,x,y,z,l?dx/l:0,l?dy/l:1,l?dz/l:0,type,index,true,true);
        }
    }
    function draw(t,cam,visible,broken=[]){
        // The snapshot is authoritative even if a peer skipped a burst event.
        while(seen<broken.length)removed.add(broken[seen++]);
        let n=0;
        for(const m of rubble){
            const age=t-m.t;
            if(age<=0||!visible(m.x,m.y,m.z,m.r,0)||hypot(m.x-cam.x,m.y-cam.y,m.z-cam.z)>36)continue;
            emit(m.x,m.y,m.z,m.glass?0x91b7c1:0x8b8275,m.ax,m.ay,m.az,min(1,age*7),
                m.bx,m.by,m.bz,10,m.seed,m.r,m.glass?-2:-1);
        }
        for(const m of marks){
            const age=t-m.t;
            if(removed.has(m.index))continue;
            marks[n++]=m;
            if(age<0||!visible(m.x,m.y,m.z,m.r,0))continue;
            const d=hypot(m.x-cam.x,m.y-cam.y,m.z-cam.z);
            const fade=min(1,3.8-d/(m.r*107));
            if(fade>0)emit(m.x,m.y,m.z,m.ink,m.ax,0,m.az,fade,m.bx,m.by,m.bz,m.kind,m.seed,m.r,max(0,1-age*1.68));
        }
        marks.length=n;n=0;
        for(const b of bursts){
            const age=t-b.t+.012;
            if(age>.9)continue;
            bursts[n++]=b;
            const {x,y,z,nx,ny,nz,power,seed,drag}=b;
            if(age<0||!visible(x,y,z,4,0))continue;
            const near=min(1,max(0,(hypot(x-cam.x,y-cam.y,z-cam.z)-.18)*2));
            if(!near)continue;
            const travel=(1-exp(-drag*age))/drag;
            if(b.dust&&age<.53){
                const spread=(.084+.31*(1-exp(-age*7)))*power;
                const k=(1-age/.53)**1.5*near*b.smoke;
                emit(x+nx*travel,y+ny*travel+.39*age,z+nz*travel,b.dust,
                    spread,spread*.83,0,k,0,0,0,15,seed,age*1.64);
            }
            for(const p of b.pieces){
                const fade=min(1,(1-age/p.life)*3)*near;
                if(fade<=0)continue;
                const px=x+p.vx*travel,pz=z+p.vz*travel;
                const py=y+p.vy*travel-4.905*age*age;
                if(b.floor&&py<y)continue;
                if(p.mode===2){
                    const length=.010*(1-travel*drag);
                    emit(px,py,pz,p.color,p.vx*length,p.vy*length-.098*age,p.vz*length,fade,.008,0,0,2);
                }else{
                    const turn=p.angle+p.spin*age;
                    emit(px,py,pz,p.color,p.size,p.size*p.aspect,0,fade,0,0,0,p.mode,p.angle,cos(turn),sin(turn));
                }
            }
        }
        bursts.length=n;
    }
    return {add,draw,reset(){seen=marks.length=bursts.length=rubble.length=0;removed.clear();}};
}
