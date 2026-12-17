// Shared vertex animation atlas. The LODs sample the same rings of the same
// poses, so neither foot phase nor the position of a reaching hand changes.
function createBattleDraw(device,view,lighting){
    const {sin,cos,atan2,acos,hypot,PI,min,max,abs}=Math;
    const runFrames=16, idle=16, strike=17, climb=18, vault=20, death=21, last=28;
    const base=createInfectedMeshes().map(pose=>Array.from({length:runFrames},(_,i)=>pose(i/runFrames)));
    const styles=[0,1,2,2,1,2,1,0];
    const jerseys=['','','','#dc8618','#263348','#873428','#728f44','#844163'];
    const rigs=base.map(poses=>poses[0].rig);
    function center(v,index,n){
        let x=0,y=0,z=0;
        for(let i=3*index;i<3*(index+n);i+=3){x+=v[i];y+=v[i+1];z+=v[i+2];}
        return [x/n,y/n,z/n];
    }
    function ring(v,part,row){
        return center(v,part.start+part.n*row,part.n);
    }
    function bend(v,start,end,from,to,angle,twist=0){
        const c=cos(angle),s=sin(angle),u=cos(twist),w=sin(twist);
        for(let i=start*3;i<end*3;i+=3){
            const x=v[i]-from[0],y=v[i+1]-from[1],z=v[i+2]-from[2];
            v[i]=to[0]+u*x+w*z;
            v[i+1]=to[1]+c*y-s*(u*z-w*x);
            v[i+2]=to[2]+s*y+c*(u*z-w*x);
        }
    }
    // Fit the two bones to the posed joints. Blend their relative rotation
    // over the crease so the bent knee and elbow don't hinge on a single edge.
    function limb(v,part,rootRow,midRow,endRow,limit,joint,tip){
        const root=ring(v,part,rootRow),oldJoint=ring(v,part,midRow),oldTip=ring(v,part,endRow);
        const angle=(p,q)=>atan2(q[2]-p[2],p[1]-q[1]);
        const a=angle(root,oldJoint)-angle(root,joint),b=angle(oldJoint,oldTip)-angle(joint,tip);
        const delta=atan2(sin(b-a),cos(b-a));
        for(let j=0;j<endRow;j++){
            const upper=j<midRow;
            const p=upper?root:oldJoint,q=upper?oldJoint:oldTip;
            const start=upper?root:joint,end=upper?joint:tip;
            const f=part.start+j*part.n;
            const t=max(0,min(1,(j-midRow+2)*.25));
            const pivot=center(v,f,part.n);
            const y=q[1]-p[1],z=q[2]-p[2],dy=pivot[1]-p[1],dz=pivot[2]-p[2];
            const u=(y*dy+z*dz)/(y*y+z*z);
            // Avoid carrying the exaggerated arc of a folded running knee
            // into a planted pose. Round off the apex of the joint instead.
            const curve=j===midRow?.034:abs(j-midRow)===1?.004:0;
            const target=start.map((x,k)=>x+u*(end[k]-x)+curve*(root[k]+tip[k]-2*joint[k]));
            bend(v,f,f+part.n,pivot,target,a+t*delta);
        }
        bend(v,part.start+endRow*part.n,limit,oldTip,tip,b);
    }
    // The two falls share the planted idle pose. Save the key angles of the
    // knees, hips, landing and rest in each direction in the same eight slots.
    const falls=[.34,.56,.74,.91];
    function articulate(v,frame,{pairs,jacket,head},turn,fall,direction,style){
        const ladder=frame===climb||frame===climb+1;
        const tucked=frame===vault,lunge=frame===strike;
        const drop=min(1,1.42*fall*fall),slack=drop*drop;
        const hip=ring(v,jacket,1),face=ring(v,head,8);
        const lean=atan2(hip[2]-face[2],face[1]-hip[1]);
        const crouch=lunge?.59:tucked?.51:ladder?.32:.38;
        const tilt=lean-crouch+drop*(crouch+direction*PI/2);
        const twist=turn*(lunge?.22:ladder?.105*(frame===climb?1:-1):.046);
        // Whole upper body, including attached clothing. Keep the hips at the
        // original simulation anchor as the lead shoulder reaches forwards.
        bend(v,pairs[0][2].start,pairs[1][0].start,hip,hip,tilt,twist);
        bend(v,pairs[1][2].start,v.length/3,hip,hip,tilt,twist);
        for(let s=0;s<2;s++){
            const [leg,boot,arm]=pairs[s],side=s*2-1,high=ladder&&frame===climb+s;
            const lead=side===turn,shoulder=ring(v,arm,2);
            // Angles run from down towards local +Z. Reach with one hand
            // first, lagging the opposite elbow behind the rotating chest.
            const upper=ladder?(high?-2.73:-1.04):tucked?-.51+side*.63:
                lunge?(lead?-1.42:-.91):lead?-.51:-.09;
            const fore=ladder?(high?-2.51:-2.53):tucked?-1.28+side*.53:
                lunge?(lead?-1.88:-1.59):lead?-1.32:-.79;
            const a=upper*(1-drop)+(-direction*1.44+.08*side)*drop;
            const b=fore*(1-drop)+(-direction*1.67+side*.28)*drop;
            const reach=slack*(lead?(style===2?.235:.125):.039);
            const spread=(ladder?.055:lunge?.059:tucked?.145:.077)+reach;
            const span=sqrtLength(.29,reach);
            const elbow=[shoulder[0]+side*spread,shoulder[1]-span*cos(a),shoulder[2]+span*sin(a)];
            const inward=high?.008:lunge?(lead?.083:.073):.031;
            const hand=drop*(lead?.233:style===1?-.102:.119);
            const forearm=sqrtLength(.256,hand);
            const wrist=[elbow[0]+side*(hand-inward),elbow[1]-forearm*cos(b),elbow[2]+forearm*sin(b)];
            limb(v,arm,2,10,16,s?jacket.start:pairs[1][0].start,elbow,wrist);

            // Use the same sole anchors at both ends of the lunge. During a
            // climb only the trailing foot lifts. A vault tucks both knees.
            const root=ring(v,leg,1),sole=ring(v,boot,0);
            const toe=boot.start*3,heel=toe+3*boot.n/2;
            const angle=atan2(v[heel+1]-v[toe+1],v[heel+2]-v[toe+2]);
            const h=ladder&&!high?.411:tucked?.34+side*.109:.085;
            const z=ladder?(high?-.028:-.209):tucked?side*.042:lead?-.192:.148;
            const dy=root[1]-h,dz=z-root[2],axis=atan2(dz,dy);
            const flex=acos(min(1,hypot(dy,dz)/.87))+.22*sin(PI*fall);
            const rest=-direction*(direction<0?1.447:1.509);
            const fold=direction>0&&lead?slack*(style===0?.15:style===1?.54:.32):0;
            const thigh=(axis-flex)*(1-drop)+(rest-.095)*drop-fold;
            const shin=(axis+flex)*(1-drop)+(rest+.134)*drop+fold;
            const knee=[root[0]+side*(.068+.053*slack),root[1]-.435*cos(thigh),root[2]+.435*sin(thigh)];
            const ankle=[side*(.157+(lead?.145:.012)*slack),knee[1]-.435*cos(shin),knee[2]+.435*sin(shin)];
            limb(v,leg,1,7,15,boot.start,knee,ankle);
            const foot=(direction<0?-2.35:1.32)*drop-(ladder&&!high?.57:tucked?.68:0);
            const base=[ankle[0],ankle[1]-.085*cos(foot)+.045*sin(foot),ankle[2]-.085*sin(foot)-.045*cos(foot)];
            bend(v,boot.start,arm.start,sole,base,angle+foot);
        }
    }
    function sqrtLength(length,side){return Math.sqrt(length*length-side*side);}

    // Use the animated cross-sections as local frames. A hood follows head
    // roll while a strap or growth on the chest follows torso rotation.
    function decorate(mesh,kind,{pairs,jacket,head},lod){
        const {v,i,c}=mesh;
        function anchor(part,row){
            const f=part.start+row*part.n;
            const at=t=>3*(f+Math.round(part.n*t));
            const unit=([x,y,z])=>{const l=hypot(x,y,z);return [x/l,y/l,z/l];};
            const axis=(a,b)=>unit([0,1,2].map(k=>v[at(a)+k]-v[at(b)+k]));
            const cross=([x,y,z],[a,b,c])=>unit([y*c-z*b,z*a-x*c,x*b-y*a]);
            const right=axis(.25,.75),up=cross(axis(.5,0),right),back=cross(right,up);
            const origin=ring(v,part,row);
            return (x,y,z)=>origin.map((p,k)=>p+right[k]*x+up[k]*y+back[k]*z);
        }
        const chest=anchor(jacket,12),face=anchor(head,8);
        // A varying radius along each profile gives a bevel at a strap,
        // smooth flesh under a growth or a taper towards a chipped tip.
        function shell(n,rows,point,colors,detail=false){
            const start=v.length/3;
            for(let j=0;j<rows.length;j++)for(let k=0;k<n;k++){
                const a=2*PI*k/n;
                v.push(...point(rows[j],sin(a),-cos(a),j,k));
            }
            // Reuse the same animated vertex samples for the middle LOD.
            function connect(indices,tints,width,levels){
                const at=(j,k)=>start+n*Math.round(j*(rows.length-1)/levels)+Math.round(k*n/width)%n;
                for(let j=0;j<levels;j++)for(let k=0;k<width;k++){
                    const a=at(j,k),b=at(j,k+1),d=at(j+1,k+1),e=at(j+1,k);
                    const tint=colors[Math.floor((j+.5)*colors.length/levels)];
                    indices.push(a,b,d,a,d,e);tints.push(tint,tint);
                }
                for(let k=1;k<width-1;k++){
                    indices.push(start,at(0,k+1),at(0,k),at(levels,0),at(levels,k),at(levels,k+1));
                    tints.push(colors[0],colors[colors.length-1]);
                }
            }
            connect(i,c,n,rows.length-1);
            if(lod&&!detail)connect(lod.i,lod.c,n<12?4:n<18?6:8,rows.length>8?3:2);
        }
        if(kind===1){
            // Twin weathered orange cylinders and a flared, recessed grille.
            for(const s of [-1,1]){
                shell(12,[[-.16,.046],[-.14,.069],[-.119,.077],[-.074,.077],[-.061,.079],
                    [.105,.078],[.13,.078],[.169,.077],[.196,.061],[.207,.036],[.225,.034]],
                    ([y,r],x,z)=>chest(s*(.14+.08*y)+x*r,y,.126+z*r),
                    ['#322e2b','#514039','#9a4827','#392e2d','#ad4826','#dfc183','#a44323','#79351b','#51362c','#322e2b']);
                shell(12,[[.059,.03],[.079,.044],[.101,.041],[.121,.03]],
                    ([d,r],x,z)=>face(s*.058+r*x,-.084+r*z,-d),
                    ['#685247','#b85328','#342d2b']);
            }
            shell(16,[[.037,.061],[.074,.078],[.106,.074],[.132,.052],[.164,.05],
                [.172,.063],[.184,.062],[.189,.052],[.177,.046],[.156,.03]],
                ([d,r],x,z)=>face(r*x,-.093+r*z*.83,-d-.032*max(0,z)*(d<.14?1:.13)),
                ['#564642','#322e2c','#482e27','#a14121','#482624','#d96f36','#f49c58','#6b351e','#251a19']);
            for(let b=-2;b<=2;b++){
                const l=.042-b*b*.0027;
                shell(4,[[-l,.003],[l,.003]],([y,r],x,z)=>face(.016*b+r*x,y-.093,-.175+r*z),
                    ['#815d47'],true);
            }
            shell(8,[[-.134,.021],[-.131,.029],[.131,.029],[.134,.021]],
                ([x,r],u,z)=>chest(x,.055-u*r,.16+z*r),['#5d4839','#382d27','#5d4839']);
        }else if(kind===2){
            // Loose hood. Its rolled front edge skirts the brow and dips
            // beneath the jaw, leaving the face visible inside the folds.
            shell(24,[[-.223,.046],[-.204,.093],[-.153,.111],[-.046,.119],[.056,.12],
                [.11,.117],[.138,.094],[.149,.069],[.143,.059],[.121,.061],[.088,.047]],
                ([d,r],x,z,j,k)=>{
                    const hem=max(0,-z),fold=.008*sin(k*1.8+j*.5);
                    const rim=j>=6?1:0,back=max(0,-d-.11);
                    return face((r+fold)*x,-.026+.61*back+(1.31*r+fold)*z-.045*hem-.048*hem*rim,
                        -d+.105*x*x*max(0,d/.15)+.059*hem*rim);
                },['#181d24','#262e39','#30384b','#242d40','#232b39','#293042','#313948','#596064','#151b25','#1d2231']);
            for(const s of [-1,1]){
                shell(16,[[.077,.038,.022],[.095,.044,.028],[.11,.044,.028],[.116,.043,.026],
                    [.118,.037,.021],[.115,.036,.02],[.122,.034,.017],[.126,.028,.011],[.128,.017,.003]],
                    ([d,w,h],x,z)=>face(s*.042+w*x,-.018+h*z+s*.004*x,-d+s*x*.019),
                    ['#14151b','#23282b','#4f4d49','#15191c','#221a1f','#752520','#b42f22','#ca5235']);
                shell(6,[[-.011,.001],[.006,.003],[.016,.001]],
                    ([u,r],x,z)=>face(s*.042+u,-.01-r*x,-.128+s*u*.4+z*r),
                    ['#e58863','#fabc89'],true);
            }
            shell(8,[[-.013,.009],[.009,.012],[.012,.009]],
                ([x,r],u,z)=>face(x,-.013-r*u,-.122+r*z),['#272426','#342c27']);
        }else if(kind===3){
            // Rigid shoulder shells follow each upper arm separately.
            for(const s of [-1,1]){
                const pad=anchor(pairs[s<0?0:1][2],3);
                shell(12,[[-.092,.058],[-.08,.094],[.002,.119],[.012,.121],
                    [.031,.116],[.056,.112],[.089,.092],[.112,.052],[.119,.024]],
                    ([y,r],x,z)=>pad(x*r*.94+s*.007,-y-.012-.028*s*x,-z*r*1.054),
                    ['#221c1b','#412b27','#191919','#d88738','#4a322a','#573b32','#372f2a','#2d2523']);
                shell(8,[[-.252,.02,-.051],[-.226,.029,-.08],[-.198,.03,-.105],[-.146,.026,-.119],
                    [-.046,.026,-.113],[.047,.024,-.086],[.071,.02,-.049]],
                    ([y,w,d],x,z)=>chest(.121*s+x*w,y,d+z*.016),
                    ['#362824','#50362a','#372827','#4d3628','#432f27','#382c28']);
            }
            shell(18,[[.024,.096],[.025,.13],[.037,.133],[.041,.117],[.054,.118],
                [.075,.119],[.107,.107],[.132,.076],[.143,.036]],
                ([y,w],x,z,j)=>face(x*w,y,z*1.19*w-(j<=2?.023:0)),
                ['#211f21','#a86a2e','#5b4031','#352e27','#ce8838','#584335','#4b4139','#362f29']);
            shell(16,[[.114,.032],[.143,.036],[.151,.029],[.154,.024],[.158,.012]],
                ([d,r],x,z)=>face(x*r,.074+z*r,-d),
                ['#322722','#76563c','#cca96c','#e9d39a']);
            shell(8,[[-.108,.107],[-.074,.135],[0,.15],[.074,.135],[.108,.107]],
                ([z,y],x,u)=>face(.023*x,y+.008*u,z),['#3b302a','#4f4234','#564435','#3b302a'],true);
        }else if(kind===4){
            // Asymmetrical clusters rooted at the sternum and shoulder blades.
            const pods=[[-.127,.047,-.068,.091],[.108,-.042,-.098,.078],[-.011,-.084,-.114,.047],
                [.132,.032,.095,.103],[.018,.065,.122,.085],[-.113,-.031,.121,.073],
                [.084,-.118,.118,.076],[-.183,.036,.068,.062],[.187,.076,.005,.058]];
            pods.forEach(([cx,cy,cz,r],j)=>{
                shell(9,[[-1,.35],[-.74,.75],[-.27,.98],[.26,.91],[.73,.68],[.96,.42],[1.03,.21]],
                    ([h,w],x,z,u,k)=>{
                        const scale=r*w*(1+.198*sin(k*7.4+j+u*.77));
                        return chest(cx+x*scale+h*r*.47*sin(j+1),cy+h*r*1.16,cz+z*scale+h*cz*.37);
                    },['#543727','#565328','#657634',j%3?'#86973a':'#9bae45','#c0c262','#d5b573']);
            });
        }else if(kind===5){
            // Hooked dorsal growths, each curving outward from its own root.
            for(const s of [-1,1]){
                for(let j=0;j<3;j++){
                    const length=[.269,.193,.159][j]+s*(.013-.021*j);
                    shell(9,[[0,.046],[.13,.057],[.31,.046],[.46,.034],[.61,.024],[.84,.012],[1,.003]],
                        ([u,r],x,z)=>chest(s*(.082+j*.041+u*u*.063)+x*r,
                            .011-.017*j+length*u,.101-.034*j+u*(.212-.096*u)+z*r),
                        ['#492733','#743148','#944059','#af6c78','#c9a897','#e2d2b2']);
                }
                const elbow=anchor(pairs[s<0?0:1][2],10);
                shell(9,[[-.083,.024],[-.043,.06],[.005,.069],[.054,.049],[.113,.008]],
                    ([y,r],x,z)=>elbow(.029*s+x*r,y,z*r-.016-y*.38),
                    ['#703049','#98445c','#b4526a','#d7898b']);
            }
        }
    }

    function bake(index,frame){
        const style=styles[index],kind=max(0,index-2),body=rigs[style];
        const ref=base[style][frame<runFrames?frame:3];
        const mesh={v:ref.v.slice(),i:kind?ref.i.slice():ref.i,c:kind?ref.c.slice():ref.c},v=mesh.v;
        const turn=style===1?1:-1;
        const fall=frame<death?0:falls[(frame-death)%4],direction=frame<death+4?-1:1;
        if(frame>=idle)articulate(v,frame,body,turn,fall,direction,style);
        if(kind){
            if(frame===0){
                const fabric=['#c5bba6','#578885','#b46134'][style];
                for(let j=0;j<mesh.c.length;j++)if(mesh.c[j]===fabric)mesh.c[j]=jerseys[index];
                mesh.decorLod={i:[],c:[]};
            }
            decorate(mesh,kind,body,mesh.decorLod);
            for(let i=0;i<v.length;i+=3)v[i]*=kind===3?1.3:kind===5?.92:1;
        }
        if(frame>=death){
            // Contact progresses from the planted sole to the knee and
            // finally the rib cage. Compress cloth and loose gear near the
            // floor without collapsing triangles or floating the body.
            const t=fall;
            let low=Infinity;
            for(let i=1;i<v.length;i+=3)low=min(low,v[i]);
            const rise=ring(v,body.jacket,1)[1]-low;
            const compression=max(0,rise-.143)*max(0,min(1,(t-.72)/.13));
            const contact=h=>h<.012?.012*.012/(.024-h):h;
            const pad=contact(-compression);
            for(let i=1;i<v.length;i+=3){
                v[i]=contact(v[i]-low-compression)-pad;
                v[i+1]+=direction*.32*t;
            }
        }
        return mesh;
    }
    function* skins(){
        for(const [index,style] of styles.entries()){
            const frames=Array.from({length:last+1},(_,f)=>bake(index,f));
            yield {frames,style,base:base[style][0],shirt:jerseys[index]};
        }
    }
    const batch=createInfectedBatch(device,view,lighting,skins());
    const {models}=batch,preview=createPreviewDraw(batch);
    const palette=['#889eb8','#bd9d8b','#87afad','#b6afa1','#bfb9b6','#aca09e','#c6b798','#8a8b8c'].map(packed);
    // Per actor: ID, clock, XYZ, stride phase, pace, climb, yaw, LOD,
    // arm tuck, sine and cosine. Keep full clock precision on long runs.
    const history=new Float64Array(32768*13),fallen=[];
    // Angular impulse, shoulder twist and recovery time in catalogue order.
    // Fast shots release between contacts. A scatter hit engages the whole
    // torso and builds with pellet count, up to one reaction per target.
    const response=[
        [.228,.24,.153],[.143,.29,.091],[.302,.31,.193],
        [.243,.175,.125],[.285,.236,.176],[.185,.25,.139]
    ];
    const impacts=new Map();
    function remember(e){
        const a=e.impacts,[push,twist,seconds]=response[e.gun];
        for(let i=0;i<a.length;i+=5){
            const x=a[i+1]*.01,z=a[i+3]*.01,flags=a[i+4];
            const dx=x-e.x,dz=z-e.z,d=max(.01,hypot(dx,dz));
            const power=push*(e.gun===2?min(1.25,.67+.14*(flags>>2)):1);
            impacts.set(a[i],{t:e.t,x,y:a[i+2]*.01,z,dx:dx/d,dz:dz/d,
                head:flags&1,fatal:flags&2,power,twist,seconds});
        }
    }
    function reaction(r,age,x,y,z,scale,s,c,kind){
        const u=age/r.seconds;
        if(u>=1)return 0;
        const height=(r.y-y)/scale,zone=r.head?3:height>1?2:height>.68?1:0;
        // A quick catch, then a slower release. An off-centre contact twists
        // the near shoulder about the spine. The feet never leave their clip.
        const release=max(0,(u-.21)/.79);
        const shape=min(1,.55+u*3)*(1-release*release*(3-2*release));
        const weight=shape*(kind===3?.72:1)*(zone===0?.53:1);
        const side=(r.z-z)*r.dx-(r.x-x)*r.dz;
        const turn=r.twist*max(-1,min(1,side*4))*weight;
        const pitch=(s*r.dx+c*r.dz)*r.power*weight;
        const roll=(s*r.dz-c*r.dx)*r.power*weight;
        // Store three signed angles and a contact band as an exact integer
        // in motion.z. Zero to one remains available for other damage.
        const code=a=>Math.round(64+128*a);
        return (1<<23)|(zone<<21)|(code(roll)<<14)|(code(turn)<<7)|code(pitch);
    }
    // A 64m square covers all close neighbours. Occupancy from the previous
    // frame lets both runners fold their arms regardless of iteration order.
    let density=new Uint16Array(32*32),nextDensity=new Uint16Array(32*32);
    let lastTime=-1,seen=0,detail=121;
    function draw(pass,cam,time,visible,battle){
        if(!battle)return preview(pass,cam,time,visible);
        const {v,actors}=battle,now=v.time;
        battle.visible=0;
        if(now<lastTime){
            history.fill(0);fallen.length=0;impacts.clear();seen=0;detail=121;density.fill(0);
        }
        const elapsed=now-lastTime;
        lastTime=now;
        let close=0;
        nextDensity.fill(0);
        // Death notifications precede the shot in the same simulation tick.
        for(const ev of v.events)if(ev.id>seen&&ev.type==='shot'&&ev.impacts)remember(ev);
        for(const ev of v.events){
            if(ev.id<=seen)continue;
            seen=ev.id;
            if(ev.type==='kill'){
                fallen.push({...ev,impact:impacts.get(ev.eid)});
                impacts.delete(ev.eid);
            }
        }
        for(const [id,r] of impacts)if(now-r.t>6)impacts.delete(id);
        while(fallen.length>192||fallen.length&&now-fallen[0].t>7)fallen.shift();
        function add(id,x,y,z,yaw,kind,scale,hit,attack,age,impact){
            const dead=age>=0,dx=x-cam.x,dy=y+.85-cam.y,dz=z-cam.z;
            const range=dx*dx+dy*dy+dz*dz;
            if(range>320*320||!visible(x,y+.81*scale,z,(dead?2:1.5)*scale,0))return;
            const h=(id&32767)*13,seed=Math.imul(id,0x9e3779b9),hash=(seed^(seed>>>16))>>>0;
            if(history[h]!==id||!dead&&now-history[h+1]>.4){
                history[h]=id;history[h+1]=now;
                history[h+5]=(hash&1023)/1024;
                // A newly visible street group has no measured stride yet.
                history[h+6]=v.phase==='prep'?0:1;history[h+7]=0;history[h+8]=yaw;
                history[h+9]=-1;history[h+10]=0;
                history[h+11]=sin(yaw);history[h+12]=cos(yaw);
            }
            if(range<17*17)close++;
            if(!dead){
                battle.visible++;
                const dt=now-history[h+1];
                if(range<20*20){
                    const cell=(Math.floor(x*.5)&31)+32*(Math.floor(z*.5)&31);
                    nextDensity[cell]++;
                    // The five special outfits carry rigid arm attachments.
                    const pinch=kind?0:min(1,max(0,(density[cell]-3)*.2));
                    history[h+10]+=min(1,dt*8)*(pinch-history[h+10]);
                }else history[h+10]=0;
                if(dt>0){
                    const mx=x-history[h+2],my=y-history[h+3],mz=z-history[h+4];
                    const distance=Math.sqrt(mx*mx+my*my+mz*mz);
                    // A position correction is not a long stride. Keep the
                    // authoritative anchor and avoid spinning the gait cycle.
                    const warp=distance>dt*15+.25;
                    if(!warp){
                        const phase=history[h+5]+distance/(3.4*scale);
                        history[h+5]=phase-Math.floor(phase);
                    }
                    history[h+6]+=min(1,dt*10)*(min(1,distance/(dt*2))-history[h+6]);
                    const climbing=y>.1&&(abs(my)>dt*1.6||(y<3.5&&abs(z+90.84)<3.5&&abs(x)<10));
                    history[h+7]+=min(1,dt*14)*(Number(climbing)-history[h+7]);
                    if(yaw!==history[h+8]){
                        const delta=yaw-history[h+8],d=delta-2*PI*Math.round(delta/(2*PI));
                        const angle=warp||abs(d)<.005?yaw:history[h+8]+min(1,dt*22)*d;
                        history[h+8]=angle;history[h+11]=sin(angle);history[h+12]=cos(angle);
                    }
                }
                history[h+1]=now;history[h+2]=x;history[h+3]=y;history[h+4]=z;
            }
            const style=kind?kind+2:hash%3;
            const lodRange=range*(.94+.12*(hash&255)/255)/(scale*scale);
            // Separate enter/leave thresholds keep small camera movements
            // near a boundary from swapping silhouettes on every frame.
            const prior=history[h+9],near=(kind?121:detail)*(prior===0?1.1:prior<0?1:.9);
            const street=(kind?1225:729)*(prior===1?1.09:prior<0?1:.91);
            const far=(kind?14400:4356)*(prior===3?.91:prior<0?1:1.09);
            const lod=lodRange<near?0:lodRange<street?1:lodRange<far?2:3;
            history[h+9]=lod;
            const mesh=models[style*4+lod],k=mesh.fill;
            if(k>=mesh.bin.length){
                const larger=new Float32Array(mesh.bin.length*2);
                larger.set(mesh.bin);mesh.bin=larger;
            }
            const bin=mesh.bin,count=mesh.stride;
            const stride=history[h+5]*runFrames,cycle=stride|0;
            let s=history[h+11],c=history[h+12];
            if(!dead&&impacts.size)impact=impacts.get(id);
            const bendCode=impact&&now-impact.t<.22?reaction(impact,max(0,now-impact.t),x,y,z,scale,s,c,kind):min(1,hit/.18);
            // Anchor to the model only once. Subsequent poses, turns and falls
            // use that same patch of fabric, not the original world position.
            if(impact&&impact.patch===undefined){
                const lateral=((impact.x-x)*c-(impact.z-z)*s)/scale;
                const height=impact.head?1.51:(impact.y-y)/scale;
                const ix=Math.round(16+min(.19,max(-.19,lateral))*64);
                const iy=min(63,max(0,Math.round(height*32)));
                const size=min(7,Math.round(impact.power*15)+(impact.fatal?1:0));
                impact.patch=(size<<11)|(iy<<5)|ix;
            }
            // The shadow channel holds opacity 0..1, a negative sign for
            // fallen bodies and excess above 1 for the arm-tuck blend.
            let a=idle,b=idle,weight=1-history[h+6],fraction=0,shadow=1+history[h+10];
            if(dead){
                const struck=impact?.fatal;
                const back=struck?s*impact.dx+c*impact.dz:(styles[style]===1?1:-1);
                const first=back>0?death+4:death;
                const t=min(1,max(0,age-(struck?.044:0))/(.55+(hash&7)*.024-(struck?impact.power*.36:0)));
                // Let the chest respond first. Rotate into the fall only as
                // the knees give way, keeping the anchor at the contact site.
                if(struck){
                    const side=c*impact.dx-s*impact.dz;
                    const u=min(1,t*1.55);
                    // Allow an off-centre hit and the planted foot to steer
                    // the landing even when the same row is hit head on.
                    const offset=(impact.patch&31)-16;
                    const stagger=((hash>>>12&255)/255-.5)*.65;
                    const turn=((back>0?1:-1)*side*.89+offset*.024+stagger)*u*u*(3-2*u);
                    s=sin(history[h+8]+turn);c=cos(history[h+8]+turn);
                }
                const f=4*t,j=f|0;
                a=j?first+j-1:idle;b=first+min(3,j);fraction=f-j;
                weight=min(1,t*5);
                if(y>.03&&y<4)y=max(0,y-9*age*age);
                shadow=max(0,min(1,7-age));
                y-=(1-shadow)*.8*scale;
                if(t>.65)shadow=-shadow;
            }else if(attack>0){
                b=strike;fraction=sin(PI*min(1,attack*2));weight=max(weight,fraction);
                shadow=1+history[h+10]*(1-fraction);
            }else if(history[h+7]>.05){
                // Alternate handholds on ascent, then draw both knees up
                // over the fence. Free jumps use the tucked pose throughout.
                const fence=abs(z+90.84)<3.5&&abs(x)<10;
                if(fence&&z< -91.24){
                    a=climb;b=climb+1;
                    fraction=.5+.5*sin(stride*PI/8+now*2);
                }else{
                    a=climb+(hash&1);b=vault;
                    fraction=fence?min(1,(z+91.24)*1.18):1;
                }
                weight=history[h+7];shadow=1-weight;
            }
            if(weight<.01)weight=0;
            bin[k]=x;bin[k+1]=y+.003;bin[k+2]=z;bin[k+3]=scale;
            bin[k+4]=s;bin[k+5]=c;bin[k+6]=bendCode;bin[k+7]=shadow;
            const planted=dead&&history[h+6]<.5;
            bin[k+8]=count*(planted?idle:cycle);bin[k+9]=count*(planted?idle:(cycle+1)%runFrames);
            bin[k+10]=count*a;bin[k+11]=count*b;
            bin[k+12]=stride-cycle;
            bin[k+13]=impact?(impact.patch<<10)|Math.round(fraction*1023):fraction;
            bin[k+14]=weight;
            bin[k+15]=kind?0xd1d1d1:palette[hash>>>29];
            mesh.fill+=16;
        }
        for(let i=0;i<actors.length;i+=10){
            if(actors[i+6]>0)add(actors[i],actors[i+1],actors[i+2],actors[i+3],actors[i+4],
                actors[i+5],actors[i+7],actors[i+8],actors[i+9],-1);
        }
        for(const e of fallen)add(e.eid,e.x,e.y,e.z,e.yaw,e.kind,e.scale,0,0,max(0,now-e.t),e.impact);
        const old=density;density=nextDensity;nextDensity=old;
        // Keep full detail for nearby threats and all special variants.
        // Shorten the ordinary detail distance gradually in a packed lane.
        const target=max(36,121*min(1,144/max(1,close)));
        detail+=(target-detail)*min(1,elapsed*(target<detail?11:4));
        return batch.submit(pass);
    }
    return draw;
}
