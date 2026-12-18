// Shared vertex animation atlas. The LODs sample the same rings of the same
// poses, so neither foot phase nor the position of a reaching hand changes.
function createBattleDraw(device,view,lighting){
    const {sin,cos,atan2,acos,hypot,PI,min,max,abs}=Math;
    const runFrames=16, idle=16, strike=17, climb=18, vault=20, death=21;
    const land=29, stagger=30, support=31, special=32;
    const base=createInfectedMeshes().map(pose=>Array.from({length:runFrames},(_,i)=>pose(i/runFrames)));
    // Ten street types share three gaits and the same draw calls. The first
    // three slots are also used by the pre-match street preview.
    const outfits=[{style:0},{style:1},{style:2}],skinByKind=[],dye=[];
    for(const [kind,style,tint] of [
        [0,0,'#c6b798'],[8,1,'#98c9c1'],[9,2,'#baa39b'],[10,1,'#8795cb'],
        [11,2,'#568392'],[12,1,'#dace82'],[13,2,'#e16f63'],[14,0,'#8ca3b8'],
        [15,0,'#967276'],[16,2,'#bad456']
    ]){
        skinByKind[kind]=style;
        dye[kind]=packed(tint);
    }
    const patrolTints=['#889eb8','#bd9d8b','#87afad','#b6afa1','#bfb9b6','#aca09e','#c6b798','#8a8b8c'].map(packed);
    // Special silhouettes keep their own attachments, body width and clips.
    for(const [kind,style,shirt,width] of [
        [1,2,'#ab6929',1],[2,1,'#26303c',.89],[3,2,'#66372d',1.3],
        [4,1,'#545f39',1],[5,0,'#5d4149',.92],[6,2,'#50342c',1],[7,2,'#354247',1.15],
        [17,2,'#815025',1.17],[18,2,'#752c38',.88],[19,2,'#4a5926',1.05],
        [20,2,'#542622',1.31],[21,2,'#3b492e',1.14],[22,2,'#482933',1.12],
        [23,2,'#24344b',.93],[24,2,'#27343d',1.35]
    ]){
        skinByKind[kind]=outfits.length;
        dye[kind]=0xd1d1d1;
        outfits.push({kind,style,shirt,width});
    }
    const brokenShield=outfits.length;
    outfits.push(outfits[skinByKind[7]]);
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
    // Pitches are measured from vertical. Lead and trailing arms each get
    // an upper/lower joint angle. Hip compression keeps the soles planted.
    const shared=[
        {pitch:.73,sink:.207,arms:[-.52,-1.37,.58,-.26],spread:.15},
        {pitch:.11,sink:.088,arms:[-1.13,-2.47,.44,-.32],spread:.18,twist:-.28},
        {pitch:.84,sink:.248,arms:[-1.18,-1.89,-1.26,-1.97],spread:.042}
    ];
    const inhale={pitch:.01,sink:.01,arms:[.52,-.64,.27,-.64],spread:.163};
    const call=[
        {pitch:.64,sink:.134,arms:[-.45,-2.42,-.66,-2.46],spread:.074,inward:.16},
        {pitch:-.129,arms:[-1.4,-2.24,-1.16,-2.17],spread:.21,inward:-.084}
    ];
    // Both hands clear the shoulders on the wind-up. The hips drop just
    // before contact, so the forearm weights strike together at release.
    const slam=[
        {pitch:.58,sink:.125,arms:[-.87,-2.23,-.74,-2.27],spread:.14},
        {pitch:-.139,arms:[-2.62,-3.17,-2.55,-3.21],spread:.091},
        {pitch:1.08,sink:.37,arms:[-.28,-.018,-.12,-.035],spread:.073,twist:-.114}
    ];
    const leap=[
        {pitch:.86,sink:.293,arms:[.74,-.65,.92,-.48],spread:.118},
        {pitch:1.01,arms:[-2.07,-2.16,-1.77,-2.21],spread:.107,air:true}
    ];
    const charge=[
        {pitch:.78,sink:.14,arms:[-.92,-2.54,.68,-.58],spread:.084,twist:.22},
        // Derive eight advancing poses from alternate frames of the run.
        ...Array.from({length:8},(_,i)=>({pitch:.757,arms:[-.98,-2.57,.13+.59*cos(i*PI/4),-1.34],
            spread:.067,inward:.135,twist:.204,stride:2*i}))
    ];
    const spit=[inhale,{pitch:.774,sink:.036,arms:[.54,-.13,.41,-.72],spread:.107}];
    // One eight-key scramble, followed by a palm push and a tucked step.
    // The two hands alternate every half-cycle over a .705 m crawl stride.
    const crawl=Array.from({length:10},(_,step)=>{
        const lift=sin(PI*step/4)**2;
        const [pitch,sink,look]=step<8?[1.54+.10*lift,.364-.048*lift,.43]:
            step===8?[1.33,.351,.37]:[1.09,.31,.26];
        return {pitch,sink,look,step,twist:.079*cos(PI*step/4)};
    });
    // Append only the clips each variant can play to its own vertex block.
    const moves=[[],call,leap,charge,spit,[],call,[]];
    function placeFoot(v,boot,end,ankle,foot){
        const toe=boot.start*3,heel=toe+3*boot.n/2;
        const angle=atan2(v[heel+1]-v[toe+1],v[heel+2]-v[toe+2]);
        const base=[ankle[0],ankle[1]-.085*cos(foot)+.045*sin(foot),ankle[2]-.085*sin(foot)-.045*cos(foot)];
        bend(v,boot.start,end,ring(v,boot,0),base,angle+foot);
    }
    function scramble(v,{pairs,jacket,head,neck},turn,{step,look}){
        const pivot=ring(v,neck,2);
        bend(v,head.start,v.length/3,pivot,pivot,look);
        for(const [s,[leg,boot,arm,palm]] of pairs.entries()){
            const side=s*2-1,lead=side===turn;
            const k=(step+(lead?0:4))%8;
            const u=min(k,8-k)/4,arc=sin(PI*u);
            // A planted hand stays in world space while the hips travel.
            // The opposite hand swings forward with the raised knee.
            const end=s?jacket.start:pairs[1][0].start;
            // Pull both shoulders in to clear the broken edges, even on
            // the broadest worker. Relax as the front foot comes through.
            if(step<9)for(let i=arm.start*3;i<end*3;i+=3)v[i]-=side*.031;
            const shoulder=ring(v,arm,2);
            const wrist=[side*.224,.072+(k>4?.106*arc:0),-.763+.3525*u];
            if(step===8){
                wrist[1]=lead?.072:.223;wrist[2]=lead?-.625:-.254;
            }else if(step===9){
                wrist[1]=lead?.207:.448;wrist[2]=lead?-.51:-.365;
            }
            const dy=shoulder[1]-wrist[1],dz=wrist[2]-shoulder[2];
            const dx=side*.048,r=sqrtLength(.30,dx);
            const d=hypot(dy,dz),fore=sqrtLength(.257,shoulder[0]+dx-wrist[0]);
            const angle=atan2(dz,dy)+acos(min(1,(d*d+r*r-fore*fore)/(2*d*r)));
            const elbow=[shoulder[0]+dx,shoulder[1]-r*cos(angle),shoulder[2]+r*sin(angle)];
            limb(v,arm,2,10,16,end,elbow,wrist);
            const knuckle=ring(v,palm,3);
            const roll=atan2(knuckle[2]-wrist[2],wrist[1]-knuckle[1]);
            bend(v,palm.start,end,wrist,wrist,roll+1.54);

            const lift=k<4?arc:0;
            const knee=[side*(.19+.051*lift),.068+.056*lift*lift,.185-.38*u-.106*lift];
            const ankle=[side*.139,.19+.096*lift,knee[2]+.404];
            let foot=-1.07;
            if(step>=8){
                if(lead){
                    knee[2]=step===8?.076:-.115;
                    ankle[2]=knee[2]+.404;
                }else{
                    knee[1]=step===8?.223:.414;knee[2]=step===8?-.347:-.405;
                    ankle[2]=step===8?.063:-.145;
                    ankle[1]=step===8?.184:.085;
                    foot=step===8?-.8:0;
                }
            }
            limb(v,leg,1,7,15,boot.start,knee,ankle);
            placeFoot(v,boot,arm.start,ankle,foot);
        }
    }
    function articulate(v,frame,body,turn,fall,direction,style,pose){
        const {pairs,jacket,head}=body;
        const ladder=frame===climb||frame===climb+1;
        const tucked=frame===vault,lunge=frame===strike;
        const drop=min(1,1.42*fall*fall),slack=drop*drop;
        if(pose?.sink)for(let i=1;i<v.length;i+=3)v[i]-=pose.sink;
        const hip=ring(v,jacket,1),face=ring(v,head,8);
        const lean=atan2(hip[2]-face[2],face[1]-hip[1]);
        const crouch=pose?pose.pitch:lunge?.59:tucked?.51:ladder?.32:.38;
        const tilt=lean-crouch+drop*(crouch+direction*PI/2);
        const twist=turn*(pose?.twist??(lunge?.22:ladder?.105*(frame===climb?1:-1):.046));
        // Whole upper body, including attached clothing. Keep the hips at the
        // original simulation anchor as the lead shoulder reaches forwards.
        bend(v,pairs[0][2].start,pairs[1][0].start,hip,hip,tilt,twist);
        bend(v,pairs[1][2].start,v.length/3,hip,hip,tilt,twist);
        if(pose?.step!==undefined)return scramble(v,body,turn,pose);
        for(let s=0;s<2;s++){
            const [leg,boot,arm]=pairs[s],side=s*2-1,high=ladder&&frame===climb+s;
            const lead=side===turn,shoulder=ring(v,arm,2);
            // Angles run from down towards local +Z. Reach with one hand
            // first, lagging the opposite elbow behind the rotating chest.
            const upper=pose?pose.arms[lead?0:2]:ladder?(high?-2.73:-1.04):tucked?-.51+side*.63:
                lunge?(lead?-1.42:-.91):lead?-.51:-.09;
            const fore=pose?pose.arms[lead?1:3]:ladder?(high?-2.51:-2.53):tucked?-1.28+side*.53:
                lunge?(lead?-1.88:-1.59):lead?-1.32:-.79;
            const a=upper*(1-drop)+(-direction*1.44+.08*side)*drop;
            const b=fore*(1-drop)+(-direction*1.67+side*.28)*drop;
            const reach=slack*(lead?(style===2?.235:.125):.039);
            const spread=(pose?pose.spread:ladder?.055:lunge?.059:tucked?.145:.077)+reach;
            const span=sqrtLength(.29,pose?spread:reach);
            const elbow=[shoulder[0]+side*spread,shoulder[1]-span*cos(a),shoulder[2]+span*sin(a)];
            const inward=pose?.inward??(high?.008:lunge?(lead?.083:.073):.031);
            const hand=drop*(lead?.233:style===1?-.102:.119);
            const forearm=sqrtLength(.256,pose?inward:hand);
            const wrist=[elbow[0]+side*(hand-inward),elbow[1]-forearm*cos(b),elbow[2]+forearm*sin(b)];
            limb(v,arm,2,10,16,s?jacket.start:pairs[1][0].start,elbow,wrist);
            if(pose?.stride!==undefined)continue;

            // Use the same sole anchors at both ends of the lunge. During a
            // climb only the trailing foot lifts. A vault tucks both knees.
            const root=ring(v,leg,1);
            const h=pose?.air?(lead?.49:.36):ladder&&!high?.411:tucked?.34+side*.109:.085;
            const z=pose?.air?(lead?.37:.681):ladder?(high?-.028:-.209):tucked?side*.042:lead?-.192:.148;
            const dy=root[1]-h,dz=z-root[2],axis=atan2(dz,dy);
            const flex=acos(min(1,hypot(dy,dz)/.87))+.22*sin(PI*fall);
            const rest=-direction*(direction<0?1.447:1.509);
            const fold=direction>0&&lead?slack*(style===0?.15:style===1?.54:.32):0;
            const thigh=(axis-flex)*(1-drop)+(rest-.095)*drop-fold;
            const shin=(axis+flex)*(1-drop)+(rest+.134)*drop+fold;
            const knee=[root[0]+side*(.068+.053*slack),root[1]-.435*cos(thigh),root[2]+.435*sin(thigh)];
            const ankle=[side*(.157+(lead?.145:.012)*slack),knee[1]-.435*cos(shin),knee[2]+.435*sin(shin)];
            limb(v,leg,1,7,15,boot.start,knee,ankle);
            const foot=(direction<0?-2.35:1.32)*drop-(pose?.air?1:ladder&&!high?.57:tucked?.68:0);
            placeFoot(v,boot,arm.start,ankle,foot);
        }
    }
    function sqrtLength(length,side){return Math.sqrt(length*length-side*side);}

    // Use the animated cross-sections as local frames. A hood follows head
    // roll while a strap or growth on the chest follows torso rotation.
    function decorate(mesh,kind,{pairs,jacket,head},lod,guard){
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
                    ([y,r],x,z)=>chest(s*(.161+.19*y)+x*r,1.38*y,.126+z*r),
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
                    ([y,r],x,z)=>pad(x*r*1.12+s*.009,-y*1.15-.012-.031*s*x,-z*r*1.16),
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
                [.084,-.118,.118,.076],[-.183,.036,.068,.085],[.194,.096,.005,.113]];
            pods.forEach(([cx,cy,cz,r],j)=>{
                shell(9,[[-1,.35],[-.74,.75],[-.27,.98],[.26,.91],[.73,.68],[.96,.42],[1.03,.21]],
                    ([h,w],x,z,u,k)=>{
                        const scale=r*w*(1+.198*sin(k*7.4+j+u*.77));
                        return chest(cx+x*scale+h*r*.47*sin(j+1),cy+h*r*1.16,cz+z*scale+h*cz*.37);
                    },['#472727','#3e3925','#515d30',j%3?'#737838':'#88904a','#a7ab59','#b99c69']);
            });
        }else if(kind===5){
            // Hooked dorsal growths, each curving outward from its own root.
            for(const s of [-1,1]){
                for(let j=0;j<3;j++){
                    const length=[.357,.239,.163][j]+s*(.013-.021*j);
                    shell(9,[[0,.046],[.13,.057],[.31,.046],[.46,.034],[.61,.024],[.84,.012],[1,.003]],
                        ([u,r],x,z)=>chest(s*(.082+j*.041+u*u*.063)+x*r,
                            .011-.017*j+length*u,.101-.034*j+u*(.212-.096*u)+z*r),
                        ['#39292a','#5c3334','#804442','#986259','#c2aa92','#dfceac']);
                }
                const elbow=anchor(pairs[s<0?0:1][2],10);
                shell(9,[[-.083,.024],[-.043,.06],[.005,.069],[.054,.049],[.113,.008]],
                    ([y,r],x,z)=>elbow(.029*s+x*r,y,z*r-.016-y*.38),
                    ['#552d34','#763733','#954843','#bd796c']);
            }
        }else if(kind===6){
            // One distended abdomen, not a uniform scatter of pustules.
            // The amber sacs break through darker folds on one flank.
            shell(24,[[-.53,.102],[-.51,.17],[-.45,.269],[-.35,.305],[-.26,.319],
                [-.16,.292],[-.08,.238],[-.025,.179],[.012,.061]],
                ([y,r],x,z,j,k)=>{
                    const fold=.98+.079*sin(k*1.31+.46*j)+.052*sin(k*2.62-j*.3);
                    return chest(x*r*fold-.04*(y+.53),y+.052*x+.023*sin(j+k*1.31),
                        .047+z*r*fold*.9-r*.64);
                },['#291f1f','#422125','#572623','#632d22','#482425','#592d27','#452421','#302422']);
            const sacs=[[-.144,-.22,-.377,.125],[.068,-.321,-.392,.113],[-.071,-.394,-.33,.056],
                [.194,-.171,-.362,.077],[-.018,-.112,-.354,.042],[-.257,.072,.031,.136],
                [-.154,.167,.082,.095],[-.103,.048,.164,.117],[.045,-.078,.147,.077],
                [.097,-.202,.146,.117],[-.076,-.27,.136,.092],[.195,-.33,.059,.067],
                [.027,-.037,-.28,.045],[-.221,-.28,-.295,.049],[.135,-.146,-.325,.039]];
            for(const [index,[cx,cy,cz,r]] of sacs.entries()){
                const d=cz<0?-1:1,fold=sin(23*cy);
                shell(12,[[-.67,.65],[-.1,.98],[.17,1],[.38,.92],[.57,.79],[.8,.55],[.92,.24]],
                    ([h,w],x,z,j,k)=>{
                        const organic=r*w*(1+.145*sin(k*1.57+.26*j+cy*7));
                        return chest(cx+organic*(x+.22*z*fold),cy-d*(1+.23*fold)*organic*z,
                            cz+d*r*h+.017*x+.085*r*sin(2.1*k+fold));
                    },index%3===2?['#271519','#4c2420','#622c22','#a04924','#d17c3c','#ea9e47']:
                        ['#361e1d','#752d21','#391b1a','#c75121','#fb8628','#ffd670']);
            }
            // Stretched tissue wraps around the sacs rather than following
            // the horizontal rings of the abdomen.
            for(const [cx,cy,ex,ey,bow,width,depth] of [
                [-.19,-.01,.08,-.479,-.048,.043,.284],[.07,.017,.161,-.432,.066,.064,.209],
                [-.211,-.077,-.113,-.456,-.091,.066,.173],[.193,.03,-.117,-.467,.045,.037,.279],
                [-.086,.012,.033,-.452,.014,.013,.296],[.141,.023,.01,-.458,.098,.014,.274],
                [.167,-.017,.238,-.346,.086,.043,.131],[-.14,.18,.182,-.331,-.097,.014,-.281]]){
                shell(7,[[0,.74],[.18,1],[.36,.56],[.53,.95],[.72,.53],[.88,.86],[1,.21]],
                    ([u,r],x,z)=>{
                        const t=sin(PI*u);
                        return chest(cx+(ex-cx)*u+bow*t+x*r*width,cy+(ey-cy)*u+.03*x,
                            (depth>0?-.093-.16*u:.016)-depth*t+z*r*.026);
                    },['#351a19','#5e2e28','#402226','#842e21','#2f1719','#512420'],width<.03);
            }
        }else if(kind===7){
            // The chipped shoulder root survives the break. Its centre
            // moves with the upper arm, even on a fall.
            const arm=pairs[1][2],pad=anchor(arm,3);
            shell(14,[[-.078,.06],[-.052,.093],[.028,.131],[.094,.105],[.131,.047]],
                ([y,r],x,z,j,k)=>pad(.017+x*r,-y-.017-.045*x-.028*sin(k*2.24),-z*r),
                ['#382223','#49292b','#5d6362','#87928a']);
            for(const [px,py,extent] of [[.011,-.088,.08],[.083,-.048,.127],[.097,.051,.063]]){
                shell(8,[[0,.054],[.35,.056],[.71,.047],[.87,.023],[1,.015]],
                    ([u,r],x,z,j,k)=>pad(px+x*r+.04*u,py-r*z-.029*u,
                        .035+extent*u+.016*sin(k*1.571+py)),
                    ['#3e2826','#862e27','#6b5146','#b29375']);
            }
            if(!guard)return;
            // Tendons between overlapping sheets of bone stay visible
            // through the broken edges. Keep the jaw above the plates.
            shell(14,[[-.392,.125],[-.322,.199],[-.174,.247],[-.085,.275],[.042,.184],[.083,.091]],
                ([y,w],x,z,j,k)=>chest(.069+.944*w*x,y+.112*x,-.149+.112*z+.023*sin(k*2.24+j)),
                ['#3c1e1c','#562929','#752e25','#542725','#3c2321']);
            const edge=[[-1,-.13],[-.71,-.24],[-.49,-.54],[-.27,-.56],[-.23,-.85],[.21,-.6],
                [.32,-.71],[.67,-.32],[.86,-.42],[.94,.21],[.57,.95],[.18,.74],[.02,.85],
                [-.33,.52],[-.49,.55],[-.64,.24]];
            for(const [cx,cy,depth,w,h,angle] of [
                [.212,-.153,.25,.209,.123,1.14],[-.009,-.205,.27,.229,.142,.74],
                [.046,-.023,.29,.249,.103,.32],[.098,-.239,.304,.258,.114,1.16],
                [.074,-.091,.342,.313,.149,.65],[.261,.012,.315,.161,.117,1.18]]){
                shell(16,[[-.094,.53],[-.037,.91],[-.019,.99],[-.008,1],[.006,.94],[.041,.66],[.065,.105]],
                    ([d,r],x,z,j,k)=>{
                        const chip=sin(6*angle+2.6*k);
                        const u=edge[k][0]*w*r,v=edge[k][1]*h*r+.011*chip*r;
                        const a=cx+cos(angle)*u-sin(angle)*v;
                        return chest(a,cy+sin(angle)*u+cos(angle)*v,
                            -depth-d+.074*x*x*r+.017*chip*r+.055*z*r+.36*a*a);
                    },['#322929','#405155','#c5c7ae','#8c9e9d','#4d6870','#7d9190']);
            }
            for(const [cx,cy,cz,rx,ry,rz] of [
                [.266,.012,-.189,.111,.161,-.086],[.292,-.042,-.164,.085,.06,-.117],
                [.256,-.094,-.218,.144,.071,-.081],[-.05,-.259,-.29,-.082,-.152,-.07],
                [.08,-.234,-.329,.025,-.137,-.086],[-.066,-.102,-.29,-.11,-.03,-.09]]){
                shell(8,[[0,.058],[.26,.067],[.43,.048],[.68,.031],[.91,.01],[1,.002]],
                    ([u,r],x,z)=>chest(cx+x*r+rx*u,cy+.81*r*z+ry*u*u,cz+rz*u),
                    ['#412429','#704039','#6a706b','#a6a894','#d1c09f']);
            }
        }else if(kind===17||kind===24){
            // A hammer of riveted rings follows each forearm. The anchor's
            // flukes turn with the wrists, not the centre of the chest.
            const heavy=kind===24;
            for(const side of [-1,1]){
                const arm=pairs[side<0?0:1][2],cuff=anchor(arm,13);
                const size=heavy?1.38:1;
                shell(12,[[-.15,.052],[-.116,.087],[-.073,.089],[-.064,.074],
                    [-.006,.082],[.005,.114],[.029,.118],[.176,.118],[.189,.124],[.232,.096],[.249,.081]],
                    ([y,r],x,z,j,k)=>cuff(size*r*x,y-.015*max(0,1-j*.13)*sin(2.32*k),size*r*z),
                    heavy?['#573031','#77888c','#b8c2b6','#29353b','#1d2429','#e8bd61','#344653','#756039','#403933','#242b2f']:
                        ['#352722','#7e5238','#db914c','#423736','#211f20','#f5b557','#87512a','#4a3932']);
                if(!heavy)continue;
                shell(8,[[0,.089],[.27,.078],[.53,.056],[.72,.064],[.81,.072],[1,.008]],
                    ([u,r],x,z)=>cuff(side*(.063+.211*u+r*x),.089+.103*sin(PI*u)-.179*u,.9*r*z),
                    ['#342826','#425058','#64513e','#91a5a6','#bdbca0']);
                const pad=anchor(arm,3);
                for(let j=0;j<2;j++){
                    shell(10,[[-.097,.081],[-.066,.123],[.014,.15],[.047,.165],[.062,.164],[.092,.142]],
                        ([y,r],x,z,row,k)=>pad(.034*side+r*x,y+.112*j-.057*side*x+.016*sin(k*2.39),.97*r*z),
                        ['#58666b','#303e49','#3b4954',j?'#75868a':'#dca24d','#202b34']);
                }
            }
            shell(12,[[-.097,.066],[-.057,.108],[-.032,.116],[-.008,.112],[.007,.125],
                [.029,.126],[.066,.113],[.116,.092],[.137,.054]],
                ([y,r],x,z)=>face(r*x,y+.024*x*x,1.23*r*z-.013),
                ['#332627','#513733','#dc7832','#241f20','#84705a','#404750','#2f373d','#514842']);
            if(heavy)for(let k=-2;k<=2;k++){
                shell(6,[[-.121,.007],[-.09,.013],[-.053,.014],[-.035,.007]],
                    ([y,r],x,z)=>face(.028*k+r*x,y+.009*k*k,-.15+.007*k*k+.45*r*z),
                    ['#54382e','#9e8e71','#4a3b31'],true);
            }
        }else if(kind===18||kind===23){
            // Hooked bone blades emerge from the sleeve at the wrist. The
            // larger hunter carries a pair of swept fins above each scapula.
            const shadow=kind===23;
            const ridge=shadow?['#232332','#24394c','#3d687a','#93b7ba','#d4e6d8']:
                ['#3e2124','#672d31','#a54337','#d29775','#dcc49a'];
            for(const side of [-1,1]){
                const hand=anchor(pairs[side<0?0:1][2],15);
                for(const k of [-1,0,1]){
                    const reach=(shadow?.389:.32)-.047*k*k;
                    shell(6,[[0,.032],[.25,.04],[.47,.032],[.72,.024],[.89,.014],[1,.002]],
                        ([u,r],x,z)=>hand(side*(.032+.086*sin(PI*u)+r*x),
                            -.06+reach*u,.038*k*(1+.81*u)+r*z+.075*u*u),ridge);
                }
                for(let j=0;j<(shadow?3:1);j++){
                    const root=shadow?chest:face;
                    shell(8,[[0,.086],[.22,.094],[.49,.072],[.68,.049],[.89,.022],[1,.003]],
                        ([u,r],x,z,t,k)=>root(side*((shadow?.18:.071)+r*x*.58+(shadow?.209+.036*j:.023)*u),
                            .027+u*(shadow?.53-.194*j:.181)+r*z+.14*r*sin(k*4.77+t),
                            .03+u*(shadow?.27:.21)+u*u*.085+r*z*.41),ridge);
                }
            }
            for(const side of [-1,1]){
                shell(10,[[.051,.049],[.091,.067],[.123,.054],[.138,.048],[.147,.028],[.15,.019]],
                    ([d,r],x,z)=>face(side*(.047+r*x),-.014+.58*r*z+.032*x,-d+.028*x),
                    ['#332832','#1c1d25',ridge[2],'#20222b',shadow?'#a6e6fb':'#ff8961']);
                if(shadow)shell(8,[[0,.063],[.18,.087],[.4,.071],[.75,.034],[1,.002]],
                    ([u,r],x,z)=>face(side*(.047+r*x+.065*u),.046+.202*u+r*z,.014+.227*u+.045*z),ridge);
            }
        }else if(kind===19||kind===21){
            // The carrier has a distended throat. On the matriarch the
            // colony arches across both shoulders, with one dominant bloom.
            const mother=kind===21;
            const sacs=mother?[
                [-.196,.155,.106,.213],[.209,.086,.054,.149],[.063,.157,.141,.151],
                [-.327,.032,.041,.116],[-.119,.336,.071,.123],[.084,-.091,-.131,.113],
                [.253,.188,.016,.075],[-.115,.051,-.112,.103],[-.338,.253,.058,.073],
                [.157,.025,-.089,.067],[.067,-.219,.116,.103]
            ]:[
                [.132,.121,.114,.142],[.211,.013,.025,.086],
                [-.069,.035,-.106,.1],[-.131,-.069,-.087,.064],[-.101,.021,.103,.123]
            ];
            for(const [i,[cx,cy,cz,r]] of sacs.entries()){
                shell(9,[[-1,.28],[-.71,.73],[-.28,.96],[.21,.992],[.69,.73],[.9,.41],[1,.24]],
                    ([u,w],x,z,j,k)=>{
                        const q=r*w*(1+.145*sin(2.1*k+.57*j+i));
                        return chest(cx+q*x+.16*r*u,cy+1.17*r*u+.29*q*sin(2.9*k+i),cz+q*z);
                    },i%3===1?['#2e3122','#33442a','#426438','#818735','#b8b94b','#7e6133']:
                        ['#462722','#394925','#577531','#99a348','#e6cf57','#845a25']);
            }
            shell(12,[[-.222,.058],[-.167,.096],[-.112,.124],[-.055,.117],[-.045,.101],[-.018,.078]],
                ([y,r],x,z,j,k)=>face(x*r,y+.038*x+.012*sin(k*2.71),z*r-.051+.27*y),
                ['#493627','#798533','#babd31','#f5d44d','#765a2a']);
            if(mother)for(const [cx,cy,cz,r] of sacs.slice(0,6)){
                shell(6,[[0,.019],[.25,.028],[.54,.019],[.82,.021],[1,.004]],
                    ([u,w],x,z)=>chest(cx+r*(u-.52)+x*w,cy+r*(1.18*sin(PI*u)-.37*u),cz-r*(.786-.29*u)+w*z),
                    ['#602726','#835537','#784121','#572321'],true);
            }
        }else if(kind===20){
            // A plough of red-black plate and ivory tusks braces the charge.
            for(const side of [-1,1]){
                const pad=anchor(pairs[side<0?0:1][2],3);
                shell(14,[[-.166,.06],[-.147,.129],[-.077,.164],[.013,.176],[.039,.174],
                    [.048,.162],[.113,.135],[.127,.093]],
                    ([y,r],x,z,j,k)=>pad(.02*side+.96*r*x,y-side*x*.052+.016*sin(k*3.191+j*.82),z*r),
                    ['#9c6950','#4c3229','#753126','#cb4928','#f88f3e','#402a25','#302622']);
                for(let j=0;j<2;j++){
                    shell(8,[[0,.077],[.21,.082],[.47,.062],[.71,.043],[.86,.025],[1,.003]],
                        ([u,r],x,z)=>pad(side*(.027+.166*u+r*x),-.092-.19*u*u-.018*j,
                            (.077-.139*j)+(.29-.11*j)*u+r*z),
                        ['#542523','#8d4831','#bc8a60','#dcc094','#f6dcad']);
                }
                shell(8,[[0,.046],[.26,.047],[.56,.038],[.83,.022],[1,.002]],
                    ([u,r],x,z)=>face(side*(.077+.048*u+r*x),-.113+.232*u,-.097-.202*u+.053*u*u+r*z),
                    ['#702d22','#b37c4f','#e5ba8b','#eed1ae']);
            }
            shell(16,[[-.151,.068],[-.115,.122],[-.073,.107],[-.027,.104],[-.016,.12],[.003,.122],[.012,.139],
                [.079,.121],[.105,.114],[.135,.075],[.142,.052]],
                ([y,r],x,z,j,k)=>face(r*x,y+.056*x*x+.006*sin(k*4.5+j*.7),z*r*1.26-.032),
                ['#572821','#392521','#241d1d','#973221','#ff7337','#311f1b','#8b3224','#51251f','#8d4736','#592a24']);
            shell(12,[[-.345,.111],[-.324,.171],[-.17,.191],[-.133,.209],[-.029,.203],[.025,.106]],
                ([y,r],x,z)=>chest(x*r,y+.093*x*x,-.091+z*r*.81),
                ['#322020','#612724','#d86631','#783729','#3d2421']);
            for(let j=-1;j<=1;j++){
                shell(8,[[-.073,.024],[0,.043],[.073,.045],[.121,.024],[.165,.007]],
                    ([y,r],x,z)=>face(.038*j+r*x*.72,y-.044*j*j,-.197+.113*(y+.073)*3.9+r*z),
                    ['#342222','#8d4531','#ae6546','#7a3828']);
            }
        }else if(kind===22){
            // Split brass bells sweep into a fan behind the head. The dark
            // throat inside each flared lip stays visible at street distance.
            for(let j=-3;j<=3;j++){
                const a=j*.406,h=.553-.028*abs(j)+.047*sin(4.35*j);
                shell(8,[[0,.061],[.42,.042],[.75,.055],[.9,.079],[.98,.102],[1,.098],[.93,.077],[.79,.023]],
                    ([u,r],x,z,t,k)=>{
                        const reach=h*u+.17*z*r+.019*sin(k*2.9+j)*u;
                        return chest(sin(a)*reach+cos(a)*x*r,.029+cos(a)*reach-sin(a)*x*r+.76*z*r,
                            .112+.083*u-.192*u*u*u+.68*r*z);
                    },['#4e2027','#762e33','#a85139','#d48549','#f8c680','#843321','#35151e']);
            }
            shell(14,[[.036,.078],[.104,.054],[.157,.063],[.182,.079],[.206,.084],[.171,.063],[.151,.052],[.125,.039]],
                ([d,r],x,z,j,k)=>face(r*x,-.082+1.19*r*z,-d+.023*sin(k*1.8)+.009*x),
                ['#382127','#563037','#993731','#ecaa59','#a44c34','#542229','#2e1420']);
            for(let j=-2;j<=2;j++){
                shell(7,[[0,.032],[.26,.039],[.61,.024],[.87,.014],[1,.003]],
                    ([u,r],x,z)=>chest(j*(.072-.029*u)+r*x,.025-u*(.366-.05*j*j),-.118-.057*u+.072*j*j*.24+r*z),
                    ['#48202b','#703533','#b67844','#e3ae75']);
            }
        }
    }

    function bake(index,frame,pose){
        const {style,kind,shirt,width}=outfits[index],body=rigs[style];
        const ref=base[style][frame<runFrames?frame:pose?.stride??3];
        const mesh={v:ref.v.slice(),i:kind?ref.i.slice():ref.i,c:kind?ref.c.slice():ref.c},v=mesh.v;
        const turn=style===1?1:-1;
        const fall=frame>=death&&frame<land?falls[(frame-death)%4]:0,direction=frame<death+4?-1:1;
        if(frame>=idle)articulate(v,frame,body,turn,fall,direction,style,pose);
        if(kind){
            // A heavy runner carries the foot lower on the forward swing.
            // Rotate about each hip, keeping both bone lengths and the sole
            // at its original contact point on planted frames.
            if((width>1 || kind===6) && frame<runFrames){
                for(const [leg,boot,arm] of body.pairs){
                    const hip=ring(v,leg,1),knee=ring(v,leg,7);
                    const lower=max(0,(knee[1]-.549)*1.95);
                    if(lower)bend(v,leg.start,arm.start,hip,hip,-lower);
                }
            }
            if(frame===0){
                const fabric=['#c5bba6','#578885','#b46134'][style];
                // Stains are baked onto the garment once. Ragged hems and
                // the darker streak under the collar follow the posed cloth.
                const {jacket}=body;
                for(let j=0;j<mesh.c.length;j++){
                    const vertex=mesh.i[j*3];
                    if(mesh.c[j]===fabric)mesh.c[j]=shirt;
                    if(vertex<jacket.start||vertex>=jacket.end)continue;
                    const uv=(vertex-jacket.start)/jacket.n,row=Math.floor(uv);
                    const a=(uv-row)*2*PI,rag=sin(a*7+kind)+.62*sin(a*13+row*.37);
                    const streak=cos(a-.13*row+1.4+kind*.21);
                    if(row<2+1.38*rag)mesh.c[j]=rag>1.1?'#423431':'#392e2a';
                    if(row>4&&row>12.6-3.3*rag-5*streak&&streak>.8)
                        mesh.c[j]=rag>.27?'#532522':'#412322';
                }
                mesh.decorLod={i:[],c:[]};
            }
            if(kind===6){
                // Spread both elbows around the swollen abdomen, carrying
                // the palm and all five fingers with the same offset.
                for(let s=0;s<2;s++){
                    const arm=body.pairs[s][2],end=s?body.jacket.start:body.pairs[1][0].start;
                    for(let i=arm.start;i<end;i++){
                        const row=Math.floor((i-arm.start)/arm.n);
                        v[i*3]+=(s*2-1)*min(.159,.051+.014*row);
                    }
                }
            }else if(kind===7 && index!==brokenShield && frame<=strike){
                // Brace the right forearm behind the plates. The other arm
                // stays free to swing. Both hands are needed for a mantle.
                const arm=body.pairs[1][2],shoulder=ring(v,arm,2);
                const [x,y,z]=shoulder;
                limb(v,arm,2,10,16,body.jacket.start,[x+.03,y-.21,z-.175],[x-.192,y-.209,z-.119]);
            }
            decorate(mesh,kind,body,mesh.decorLod,index!==brokenShield);
            if(kind===6 && frame>=special){
                // Inflate the membrane and its attached sacs around the ribs.
                // The arms, spine and feet keep their separate joint tracks.
                const [x,,z]=ring(v,body.jacket,7),growth=frame===special?.06:.28;
                for(let i=ref.v.length;i<v.length;i+=3){
                    v[i]+=growth*(v[i]-x);
                    v[i+2]+=growth*(v[i+2]-z);
                }
            }
            if(width!==1)for(let i=0;i<v.length;i+=3)v[i]*=width;
        }
        if(fall){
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
        for(const [index,{kind,style,shirt}] of outfits.entries()){
            // Only kind 0 leaves a low crawlspace. Do not replicate its ten
            // keys on the other two street rigs, which never play this clip.
            const extra=index===0?crawl:kind===17||kind===24?slam:kind?moves[INFECTED[kind].skill]:[];
            const frames=Array.from({length:special+extra.length},(_,f)=>
                bake(index,f,f<special?shared[f-land]:extra[f-special]));
            yield {frames,style,base:base[style][0],shirt};
        }
    }
    const batch=createInfectedBatch(device,view,lighting,skins());
    const {models}=batch,preview=createPreviewDraw(batch);
    // Per actor: ID, clock, XYZ, stride phase, pace, last action, yaw, LOD,
    // arm tuck, sine and cosine. Keep full clock precision on long runs.
    const history=new Float64Array(32768*13),fallen=[];
    // Angular impulse, shoulder twist and recovery time in catalogue order.
    // Fast shots release between contacts. A scatter hit engages the whole
    // torso and builds with pellet count, up to one reaction per target.
    const response=[
        [.228,.24,.153],[.143,.29,.091],[.302,.31,.193],
        [.243,.175,.125],[.285,.236,.176],[.185,.25,.139],
        [.325,.40,.21],[.136,.16,.105]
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
        const weight=shape*(isBoss(kind)?.42:kind===3?.72:1)*(zone===0?.53:1);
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
        for(const ev of v.events)if(ev.id>seen&&ev.impacts)remember(ev);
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
        function add(id,x,y,z,yaw,kind,scale,hit,attack,age,impact,hp){
            const dead=age>=0,dx=x-cam.x,dy=y+.85*scale-cam.y,dz=z-cam.z;
            const range=dx*dx+dy*dy+dz*dz;
            if(range>320*320||!visible(x,y+.81*scale,z,(dead?2:1.5)*scale,0))return;
            const equipped=isSpecial(kind);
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
                    // Special outfits carry rigid arm attachments.
                    const pinch=equipped?0:min(1,max(0,(density[cell]-3)*.2));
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
                    if(yaw!==history[h+8]){
                        const delta=yaw-history[h+8],d=delta-2*PI*Math.round(delta/(2*PI));
                        const angle=warp||abs(d)<.005?yaw:history[h+8]+min(1,dt*22)*d;
                        history[h+8]=angle;history[h+11]=sin(angle);history[h+12]=cos(angle);
                    }
                }
                history[h+1]=now;history[h+2]=x;history[h+3]=y;history[h+4]=z;
            }
            const style=kind===7&&(dead||hp<=v.infectedHp[7]*.55)?brokenShield:skinByKind[kind];
            const lodRange=range*(.94+.12*(hash&255)/255)/(scale*scale);
            // Separate enter/leave thresholds keep small camera movements
            // near a boundary from swapping silhouettes on every frame.
            const prior=history[h+9],near=(equipped?121:detail)*(prior===0?1.1:prior<0?1:.9);
            const street=(equipped?1225:729)*(prior===1?1.09:prior<0?1:.91);
            const far=(equipped?14400:4356)*(prior===3?.91:prior<0?1:1.09);
            // The last LOD drops attachments. Preserve the boss silhouette
            // even at the opposite end of a long approach.
            const lod=lodRange<near?0:lodRange<street?1:lodRange<far||isBoss(kind)?2:3;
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
            const held=dead?history[h+7]:0;
            if(dead){
                const struck=impact?.fatal;
                const back=struck?s*impact.dx+c*impact.dz:(outfits[style].style===1?1:-1);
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
                // Collapse directly onto the chest when hit in a low opening.
                if(!kind&&(held&63)>=special){
                    a=b=death+3;fraction=0;
                    weight=min(1,t*t*3);
                }
                if(y>.03&&y<4)y=max(0,y-9*age*age);
                shadow=max(0,min(1,7-age));
                y-=(1-shadow)*.8*scale;
                if(t>.65)shadow=-shadow;
            }else if(attack>=1){
                // A host action is a clip number plus normalized time. It also
                // works on a balcony or a player-built wall, on every LOD.
                const action=attack|0,t=attack-action;
                weight=1;shadow=1;
                if(action===1){
                    a=climb;b=climb+1;fraction=.5-.5*cos(2*PI*t);shadow=0;
                }else if(action===2){
                    if(t<.45){
                        a=climb+(hash&1);b=vault;fraction=t/.45;
                    }else if(t<.88){
                        a=vault;b=land;fraction=(t-.45)/.43;
                    }else{
                        a=land;fraction=(t-.88)/.12;
                    }
                    shadow=max(0,min(1,(t-.74)/.16));
                }else if(action===3){
                    if(t<.3){b=special;fraction=t/.3;}
                    else if((kind===17||kind===24)&&t>=.65){
                        // The wire's last quantized phase is 15/16.
                        a=special+1;b=special+2;fraction=min(1,max(0,(t-.76)/(.9375-.76)));
                    }
                    else{
                        a=special;b=special+1;
                        fraction=t<.65?(t-.3)/.35:.96+.04*cos((t-.65)*PI*14);
                    }
                }else if(action===4&&!kind){
                    if(t<.65){
                        const phase=16*t/.65,j=phase|0;
                        a=special+j%8;b=special+(j+1)%8;fraction=phase-j;
                    }else if(t<.74){
                        a=special;b=special+8;fraction=(t-.65)/.09;
                    }else if(t<.83){
                        a=special+8;b=special+9;fraction=(t-.74)/.09;
                    }else if(t<.91){
                        a=special+9;b=land;fraction=(t-.83)/.08;
                    }else{
                        a=b=land;weight=min(1,(1-t)/.09);
                    }
                }else if(action===4){
                    if(t<.28){b=special;fraction=t/.28;}
                    else if(t<.74){
                        a=special;b=special+1;fraction=min(1,(t-.28)/.16);
                    }else if(t<.9){
                        a=special+1;b=land;fraction=(t-.74)/.16;
                    }else{
                        a=land;fraction=(t-.9)/.1;
                    }
                    shadow=1-max(0,min(1,(t-.28)*10,(.91-t)*10));
                }else if(action===5){
                    if(t<.25){b=special;fraction=min(1,t*5);}
                    else{
                        const step=stride*.5,j=step|0;
                        a=special+1+j;b=special+1+(j+1)%8;fraction=step-j;
                    }
                }else if(action===6){
                    if(t<.35){b=special;fraction=t/.35;}
                    else{
                        a=special;b=special+1;fraction=min(1,(t-.35)/.55);
                    }
                }else if(action===7){
                    a=stagger;fraction=t*t;
                }else if(action===8){
                    a=support;b=land;fraction=.09-.09*cos(2*PI*t);
                }
                // Ease between contact keys, except the distance-driven run.
                if(!(action===5&&t>=.25||action===4&&!kind&&t<.65))fraction*=fraction*(3-2*fraction);
            }else if(attack>0){
                b=strike;fraction=sin(PI*min(1,attack*2));weight=max(weight,fraction);
                shadow=1+history[h+10]*(1-fraction);
            }
            if(weight<.01)weight=0;
            bin[k]=x;bin[k+1]=y+.003;bin[k+2]=z;bin[k+3]=scale;
            bin[k+4]=s;bin[k+5]=c;bin[k+6]=bendCode;bin[k+7]=shadow;
            // A shot during a leap should start the fall in mid-pounce, with
            // neither a standing frame nor a running stride in between.
            if(!dead)history[h+7]=attack>=1?a|(b<<6)|(Math.round(1023*fraction)<<12):0;
            const planted=dead&&history[h+6]<.5;
            bin[k+8]=count*(held?held&63:planted?idle:cycle);
            bin[k+9]=count*(held?(held>>6)&63:planted?idle:(cycle+1)%runFrames);
            bin[k+10]=count*a;bin[k+11]=count*b;
            bin[k+12]=held?(held>>12)/1023:stride-cycle;
            bin[k+13]=impact?(impact.patch<<10)|Math.round(fraction*1023):fraction;
            bin[k+14]=weight;
            bin[k+15]=kind===0?patrolTints[hash>>>29]:dye[kind];
            mesh.fill+=16;
        }
        for(let i=0;i<actors.length;i+=10){
            if(actors[i+6]>0)add(actors[i],actors[i+1],actors[i+2],actors[i+3],actors[i+4],
                actors[i+5],actors[i+7],actors[i+8],actors[i+9],-1,null,actors[i+6]);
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
