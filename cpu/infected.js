// One 3.4 m stride runs from a right foot plant to the next. The renderer bakes
// the positions once and shares the triangle order and colours across frames.
function createInfectedMeshes(){
    const {sin,cos,PI,atan2,acos,hypot}=Math;
    const tau=2*PI;
    const bone='#b8b39d',skin='#939484',bruise='#72685f',red='#742c26',scab='#462729',ink='#201e22';
    function add([x,y,z],dx,dy,dz){return [x+dx,y+dy,z+dz];}
    function pitch([x,y,z],a){return [x,y*cos(a)-z*sin(a),z*cos(a)+y*sin(a)];}
    function yaw([x,y,z],a){return [x*cos(a)+z*sin(a),y,z*cos(a)-x*sin(a)];}
    function roll([x,y,z],a){return [x*cos(a)-y*sin(a),y*cos(a)+x*sin(a),z];}
    function oval(n,point){
        return Array.from({length:n},(_,k)=>point(sin(tau*k/n),-cos(tau*k/n),k));
    }
    // Ankle path in the sagittal plane. Stance occupies the first quarter.
    // During toe-off the shoe pivots about its tip, then the heel folds up.
    function stride(t){
        const toe=a=>[.085*cos(a)+.17*sin(a),.085*sin(a)+.17*(1-cos(a))];
        const z=3.4*t-.34;
        if(t<.25){
            const a=.8*Math.max(0,(t-.15)*10)**2;
            const [h,d]=toe(a);
            return [z-d,h,a];
        }
        const keys=[[.25,.51-toe(.8)[1],toe(.8)[0],.8],[.35,.568,.373,1.31],
            [.47,.51,.583,1.21],[.60,.229,.541,.87],[.74,-.198,.382,.43],
            [.87,-.427,.238,.18],[.945,-.451,.152,.066],[1,-.34,.085,0]];
        let i=1;
        while(t>keys[i][0])i++;
        const p=keys[i-1],q=keys[i],a=keys[i-2]||[.22,.348,.143,.39],b=keys[i+1]||[1.05,-.17,.085,0];
        const dt=q[0]-p[0],u=(t-p[0])/dt;
        return [1,2,3].map(k=>{
            const m=dt*(q[k]-a[k])/(q[0]-a[0]),n=dt*(b[k]-p[k])/(b[0]-p[0]);
            return p[k]+(q[k]-p[k])*u*u*(3-2*u)+u*(1-u)*((1-u)*m-u*n);
        });
    }

    function animate(style,t){
        const v=[],i=[],c=[],mat=[],rig={},faceUV=[];
        // Joints are named explicitly so adding a cuff, a lip or a strand
        // cannot turn that island into an elbow in an action animation.
        const codes={cloth:0,skin:1,hair:2,eye:3,tooth:4,leather:5,trim:6};
        let surface=0,part='';
        function mark(name){part=name;}
        function material(name){surface=codes[name];}
        function vertex(p){
            if(p.uv)faceUV[v.length/3]=p.uv;
            v.push(...p);
        }
        function tri(a,b,d,color,kind=surface){i.push(a,b,d);c.push(color);mat.push(kind);}
        // Shared indices along the curved surfaces. Garment edges, patches,
        // hair and separate pieces retain their own creases at the joins.
        function loft(rows,colors){
            const n=rows[0].length,first=v.length/3,last=first+n*(rows.length-1);
            if(part){
                rig[part]={start:first,n,end:last+n};
                part='';
            }
            for(const ring of rows)for(const p of ring)vertex(p);
            for(let j=0;j<rows.length-1;j++){
                const low=first+j*n;
                for(let k=0;k<n;k++){
                    const a=low+k,b=low+(k+1)%n;
                    const color=typeof colors==='function'?colors(j,k):colors[j];
                    tri(a,b,b+n,color);
                    tri(a,b+n,a+n,color);
                }
            }
            const bottom=c.length-2*n*(rows.length-1),top=c[c.length-1];
            for(let k=1;k<n-1;k++){
                tri(first,first+k+1,first+k,c[bottom],mat[bottom]);
                tri(last,last+k,last+k+1,top);
            }
        }
        function patch(color,...points){
            const idx=v.length/3;
            for(const p of points)vertex(p);
            for(let j=2;j<points.length;j++)tri(idx,idx+j-1,idx+j,color);
        }
        const office=style===0,medic=style===1,worker=style===2;
        const pants=['#39383c','#324a4c','#47433e'][style];
        const seam=['#25262b','#233338','#302d29'][style];
        const cloth=['#c5bba6','#578885','#b46134'][style];
        const faded=['#afa895','#507876','#985332'][style];
        const dirty=['#877465','#426865','#703c2b'][style];
        const hair=['#332c2a','#241f21','#514a46'][style];
        const stripe='#c5bc98';
        const width=[.985,.89,1.066][style];
        const swing=t*tau,beat=cos(2*swing-1.39),rock=sin(swing+.61);
        const shudder=sin(3*swing+.72*style);
        const hips=[.029*rock,.843-.041*beat+.006*shudder,0];
        const turn=.128*cos(swing+.03);
        // Start at the pelvis and let the rib cage lead. The top of the
        // spine curls forward and turns against the weight-bearing leg.
        const hunch=[.29,.456,.35][style]+.058*sin(2*swing)+.045*rock;
        const sway=[.108,.142,.084][style]*rock+.028*shudder;
        function torso(x,y,z){
            const twist=turn*(1-4.92*y);
            const bow=.16*y*y+.015*sin(2*swing+.5)*y;
            return add(hips,...roll(yaw(pitch([x*width,y,z-bow],-hunch),twist),sway));
        }
        // The shared animator samples these loops for distant models
        // and action poses. Leg rows 1/7/15 and arm rows 2/10/16 mark joints.
        for(const side of [-1,1]){
            const phase=(t+(side===1?0:.5))%1;
            const [z,h,a]=stride(phase);
            const socket=torso(side*.092,0,0);
            const ankle=[side*(.076+.042*sin(PI*Math.max(0,(phase-.25)/.75))**2),h,z];
            // Bend the thigh and shin towards the knee, then bridge their
            // cross sections in the plane that bisects the knee angle.
            const dy=socket[1]-h,dz=z-socket[2],axis=atan2(dz,dy);
            const bend=acos(Math.min(1,hypot(dy,dz)/.87));
            const knee=[side*.1+hips[0]*.76,socket[1]-.435*cos(axis-bend),socket[2]+.435*sin(axis-bend)];
            const thigh=axis-bend,shin=axis+bend;
            function tube(origin,angle,d,rx,rz,offset=0,fold=0,n=18){
                return oval(n,(x,z,k)=>{
                    const crease=fold*(sin(k*tau*3/n+31*d)+.44*cos(k*tau*5/n-27*d));
                    return add(origin,...pitch([x*(rx+crease)*width,d+x*fold*2,z*(rz+crease)*width+offset],PI-angle));
                });
            }
            // The outer fabric rounds the kneecap. At the back the same
            // section follows the thigh or calf, closing the fold as it bends.
            function kneeSection(d,rx,rz,offset,fold){
                const angle=d<0?-bend:bend;
                const ring=tube(knee,axis+.48*angle,0,rx,rz,offset,fold);
                return ring.map((p,k)=>{
                    const front=-cos(tau*k/ring.length);
                    const path=axis+(.74-.31*front)*angle;
                    const span=d*(.845-.095*front);
                    return add(p,0,-span*cos(path),span*sin(path));
                });
            }
            const leg=[
                tube(socket,thigh,-.043,.073,.077),tube(socket,thigh,.02,.094,.105),
                tube(socket,thigh,.113,.096,.108,.007,.003),tube(socket,thigh,.209,.087,.097,.013,.005),
                tube(knee,thigh,-.137,.069,.08,.007,.004),tube(knee,thigh,-.111,.073,.081,.006,.006),
                kneeSection(-.065,.065,.069,.008),tube(knee,axis,0,.064,.073,.009),
                kneeSection(.063,.063,.064,.005,.003),tube(knee,shin,.125,.066,.077,-.009,.004),
                tube(knee,shin,.2,.067,.076,-.014),tube(ankle,shin,-.136,.051,.059,-.006,.004),
                tube(ankle,shin,-.088,.057,.056,0,.006),tube(ankle,shin,-.073,.051,.05),
                tube(ankle,shin,-.035,.061,.057,.002,.005),tube(ankle,shin,-.012,.052,.05),
                tube(ankle,shin,.025,.042,.046)
            ];
            material('cloth');
            mark(side<0?'leftLeg':'rightLeg');
            loft(leg,j=>j===15?seam:pants);
            // A thin outsole rolls around its leading contact at z = -.17.
            const foot=(x,y,z)=>add(ankle,...pitch([x,y,z],-a));
            const shoe=(dy,w,len,off,rise=0)=>oval(20,(x,z)=>foot(x*w*(1-.20*z),dy+rise*z,z*len+off));
            const boot=medic?'#a8a18e':worker?'#513d2e':'#413931';
            material('leather');
            mark(side<0?'leftBoot':'rightBoot');
            loft([shoe(-.085,.054,.125,-.045),shoe(-.077,.057,.125,-.045),
                  shoe(-.06,.057,.125,-.045),shoe(-.055,.055,.122,-.044),
                  shoe(-.035,.054,.12,-.041),shoe(-.011,.052,.103,-.025,.012),
                  shoe(.033,.046,.066,-.002,.009),shoe(.042,.044,.055,.002)],
                (j,k)=>j===1||j===2?(medic?'#d4c6a9':'#302c2a'):
                    j===0||j===6?ink:(j===3)?(medic?'#776e5e':'#342e2b'):boot);
            for(let lace=0;lace<3;lace++){
                const y=.012-lace*.011,z=-.081-lace*.015;
                patch(medic?'#d8cdb1':'#675e54',foot(-.028,y,z),foot(.028,y+.003,z-.004),
                    foot(.027,y+.007,z+.003),foot(-.027,y+.005,z+.007));
            }

            const cycle=phase*tau, pump=cos(cycle-.23), lag=sin(cycle-.49);
            // One runner reaches on the left, the second scrambles with both
            // hands and the heavier worker leads with the right shoulder.
            const back=[.034,-.41,.11][style]+[.93,.64,.82][style]*pump+
                [.235,-.193,-.29][style]*side+.074*shudder;
            const reach=back-[1.16,.69,1.09][style]-.33*sin(cycle+.18)-.11*shudder*side;
            const shoulder=torso(side*.189,.492,.015);
            const outward=.067+.042*pump+.017*lag;
            const elbow=add(shoulder,side*outward,-.301*cos(back),.301*sin(back));
            const wrist=add(elbow,side*(.01+.078*pump-.053*lag),-.256*cos(reach),.256*sin(reach));
            const sleeve=worker?'#44413f':cloth;
            const edge=worker?'#363435':faded;
            const elbowAxis=.5*(back+reach);
            const bicep=(d,rx,rz,fold=0)=>tube(add(shoulder,side*outward*d/.301,0,0),back,d,rx,rz,0,fold);
            const forearm=(d,rx,rz)=>tube(add(elbow,(wrist[0]-elbow[0])*d/.256,0,0),reach,d,rx,rz);
            mark(side<0?'leftArm':'rightArm');
            loft([bicep(-.062,.031,.039),bicep(-.039,.058,.064),
                bicep(.003,.073,.079),bicep(.049,.071,.076,.003),
                bicep(.088,.065,.071,.004),bicep(.136,.061,.065,.003),
                bicep(.155,.065,.068,.005),bicep(.173,.056,.057,.003),
                bicep(.226,.051,.055,.002),bicep(.259,.045,.049,.002),
                tube(elbow,elbowAxis,0,.042,.047,-.003),forearm(.044,.044,.05),
                forearm(.101,.041,.046),forearm(.167,worker?.044:.034,worker?.043:.036),forearm(.206,worker?.042:.029,worker?.044:.03),
                tube(wrist,reach,-.019,.028,.029),tube(wrist,reach,.013,.023,.024)],
                j=>{
                    const cuff=worker?14:office?9:7;
                    material(j<cuff?'cloth':'skin');
                    if(j>=cuff)return skin;
                    if(worker&&j===5)return '#a39a79';
                    return j===cuff-1?edge:sleeve;
                });
            // Turn the knuckles outwards as the arm extends. The palm arches
            // around the thumb pad and recedes towards the little finger.
            const claw=reach+.13+.14*side+.22*lag+.126*shudder;
            const grip=.51+.31*pump+.126*sin(2*cycle)+.054*side;
            const turnHand=-side*(.69+.32*lag-.22*pump+.09*shudder);
            const palm=(x,d,z)=>add(wrist,...pitch(yaw([x*width,d,z*width],turnHand),PI-claw));
            const knuckles=(d,rx,rz,arch)=>oval(16,(u,w,k)=>{
                const cup=.002*w-.009*w*w;
                const ridge=u*side>0?(k%2?-.0016:.001)*arch:.008*w*w;
                const x=rx*u*(1+.37*w*w)+side*cup*arch+u*ridge;
                return palm(x,d+arch*(.005*w-.015*w*w),rz*w*(1+.19*u*u));
            });
            const hand=[knuckles(-.012,.022,.024,0),knuckles(.030,.020,.036,.27),
                knuckles(.065,.017,.042,.64),knuckles(.093,.0105,.041,1)];
            material('skin');
            mark(side<0?'leftPalm':'rightPalm');
            loft(hand,[skin,skin,skin]);
            // Shallow extensor tendons follow the changing dorsal surface.
            const lift=palm(side*.00056,0,0).map((p,j)=>p-wrist[j]);
            for(let k=3;k<=5;k++){
                const a=side>0?k:16-k;
                const p=hand[1][a],q=hand[2][a],r=hand[3][a];
                const edge=b=>q.map((x,j)=>x*.80+.2*hand[2][a+b][j]+.14*lift[j]);
                const high=add(q,...lift);
                patch('#969584',high,p,edge(1),r);
                patch('#8d887b',high,r,edge(-1),p);
            }
            // Space the finger roots along the curved last row of the hand.
            // Sections at the two hinges bisect the adjacent phalanges.
            const fingers=[ // root, length, radius, splay
                [-.005,.071,-.029,.074,.0087,-.275],
                [0,.078,-.011,.091,.0098,-.096],
                [.001,.081,.0095,.1,.0102,.055],
                [-.003,.077,.0305,.096,.0102,.229],
                [-.005,.02,.015,.092,.0126,.87]
            ];
            const path=[0,.15,.39,.5,.645,.76,.82,.95,1];
            for(let digit=0;digit<fingers.length;digit++){
                let [x,d,z,length,radius,splay]=fingers[digit];
                const thumb=digit===4;
                const lagging=3-digit;
                const fan=thumb?splay-.28*grip:splay*(1.16-.56*grip+.18*shudder);
                const cf=cos(fan),sf=sin(fan);
                const first=thumb ? .24+.18*grip:.06+.121*lagging+.34*grip+.075*cos(cycle+digit);
                const middle=first+(thumb ? .35:.42+.49*grip+.046*lagging);
                const last=middle+(thumb ? .49:.34+.18*grip+.061*sin(cycle+2*digit));
                const girth=thumb?[1,1.42,1.4,1.16,.92,.94,.87,.8,.425]:
                    [1.04,1,.82,.96,.76,.81,.76,.68,.36];
                const rows=[];
                for(let j=0;j<path.length;j++){
                    const a=j<=3?first:j<=5?middle:last;
                    const bend=j===3?(first+middle)/2:j===5?(middle+last)/2:a;
                    const step=j?length*(path[j]-path[j-1]):0;
                    x-=step*sin(a);
                    d+=step*cos(a)*cf;
                    z+=step*cos(a)*sf;
                    const r=radius*girth[j],along=r*side*sin(bend),out=r*cos(bend);
                    const web=thumb&&j<5?[1,1.38,1.62,1.45,1.1][j]:1;
                    rows.push(oval(8,(u,w)=>{
                        const span=r*w*(w<0?web:1);
                        return palm(side*x+u*out,d+u*along*cf-span*sf,z+u*along*sf+span*cf);
                    }));
                }
                mark((side<0?'left':'right')+digit);
                loft(rows,(j,k)=>{
                    // The outer two facets carry the nail and its dirty edge.
                    const dorsal=side===1?k===1||k===2:k===5||k===6;
                    if(dorsal&&j===6)return (digit+style)%3?'#aba68e':'#908978';
                    if(dorsal&&j===7)return (digit+side+style+k)%3?'#766055':scab;
                    if(j===5&&k===(digit+style)%8)return bruise;
                    return j>2&&j<5?'#888479':skin;
                });
            }
        }

        // Wrinkles run diagonally around the ribs. The loose lower hem
        // trails the chest; torn points on the back lift with each stride.
        const waist=worker ? .169 : .143;
        const ring=(y,w,r,d=0,fold=0)=>oval(32,(x,z,k)=>{
            const ridge=fold*sin(5*tau*k/32+36*y+style)+fold*.46*cos(3*tau*k/32+15*y);
            return torso((w+ridge)*x,y+fold*(1.4*x+.74*z),d+(r+ridge)*z);
        });
        const hem=(offset)=>oval(32,(x,z,k)=>{
            const rag=sin(k*1.64+style)*.73+.27*cos(k*12.5);
            const lift=.026*rock*x+.022*sin(2*swing-1.4+k*.436);
            return torso((.183+.007*rag)*x,-.048+.022*rag+lift+offset,
                    .133*z+Math.max(0,z)*(.049+.61*lift));
        });
        const jacket=[
            hem(0),hem(.012),ring(.061,.181,.13,.009,.005),ring(.103,.168,.122,0,.009),
            ring(.139,waist+.01,.105,0,.004),ring(.191,waist,.103,0,.008),
            ring(.219,waist+.003,.106,0,.003),ring(.247,waist+.007,.111,0,.006),
            ring(.284,.166,.119,.004,.002),ring(.329,.18,.121,.004,.006),
            ring(.389,.192,.125,.004,.004),ring(.422,.193,.13,.007,.003),
            ring(.481,.202,.114,.011,.006),ring(.514,.221,.106,.021,.002),
            ring(.544,.178,.084,.018),ring(.573,.092,.069,.008)
        ];
        mark('jacket');
        material('cloth');
        loft(jacket,j=>{
            if(j===0)return dirty;
            if(worker&&(j===7||j===8))return '#b5aa89';
            return cloth;
        });
        // Place stains and seams against the actual deformed shirt. Each
        // panel uses the same diagonal as loft rather than a flat decal.
        function fabric(u,h,bias=.003){
            const col=((2*u)%32+32)%32;
            const k=Math.floor(col),j=Math.floor(h),x=col-k,y=h-j;
            const a=jacket[j][k],b=jacket[j+1][(k+1)%32];
            const d=x>y?jacket[j][(k+1)%32]:jacket[j+1][k];
            const theta=tau*u/16;
            const axis=torso(bias*sin(theta),0,-bias*cos(theta));
            return a.map((v,p)=>v*(1-Math.max(x,y))+b[p]*Math.min(x,y)+d[p]*Math.abs(x-y)+axis[p]-hips[p]);
        }
        const torn=[6.76,9.1,7.48][style];
        for(let k=0;k<6;k++){
            const u=torn+.144*k,y=12.84-.42*k+.21*sin(k*21.56);
            const drop=y-1.34-.8*sin(k*38.4);
            patch(k%2?red:scab,fabric(u,y-.32,.005),fabric(u+.055,drop,.006),fabric(u+.18,y+.22,.005));
            patch(k%3?dirty:scab,fabric(u+.37,y-.45),fabric(u+.44,y-.88),fabric(u+.51,y-.71));
        }
        for(let j=7;j<13;j++){
            patch(dirty,fabric(8,j),fabric(8.036,j),fabric(8.036,j+1),fabric(8,j+1));
        }
        const neckRing=(y,w,r,d)=>oval(22,(x,z)=>torso(w*x,y,z*r+d));
        material('skin');
        mark('neck');
        loft([neckRing(.509,.058,.051,.014),neckRing(.558,.067,.058,.009),
            neckRing(.598,.06,.062,.003),neckRing(.629,.052,.055,-.006),
            neckRing(.659,.048,.05,-.019)],[skin,skin,skin,skin]);
        material('trim');
        // Thin sewn strips follow the curved shirt. Split the collar at
        // the throat, roll its edges towards the back of the neck.
        function ribbon(color,rows){
            const start=v.length/3;
            for(const [a,b] of rows){vertex(a);vertex(b);}
            for(let j=1;j<rows.length;j++){
                const a=start+2*(j-1);
                tri(a,a+1,a+3,color);
                tri(a,a+3,a+2,color);
            }
        }
        function tape(color,u,w,h,top,lift){
            const rows=[];
            for(let j=h;j<top;j++)rows.push([fabric(u-w,j,lift),fabric(u+w,j,lift)]);
            rows.push([fabric(u-w,top,lift),fabric(u+w,top,lift)]);
            ribbon(color,rows);
        }
        const edging=worker?'#493730':medic?'#335651':'#a0957f';
        if(!medic){
            tape(edging,.006,.107,1,12,.005);
            tape(worker?'#80796b':faded,.012,.064,1,12,.007);
        }
        if(!office){
            const opening=[[.022,12.18],[.204,12.81],[.366,13.34],[.586,14.13],[.697,14.96]];
            ribbon(worker?'#3d3733':bruise,opening.map(([x,y])=>[fabric(-x,y,.008),fabric(x,y,.008)]));
        }
        for(const s of [-1,1]){
            const rows=[];
            const trim=worker?'#554338':medic?'#355753':'#c9bda6';
            if(worker){
                tape(stripe,s*1.37,.17,9,14.55,.007);
            }
            const profile=office?
                [[.82,14.98,1.39,14.68],[.61,14.67,1.59,14.29],[.41,14.18,1.55,13.78],
                 [.29,13.74,1.32,13.35],[.55,13.21,1.10,12.88],[.89,12.29,.94,12.3]]:
                [[.63,14.94,1.12,14.94],[.45,14.14,.91,14.16],[.3,13.34,.65,13.42],[.03,12.46,.42,12.64],[0,12.32,.03,12.04]];
            for(const [x,y,u,h] of profile)rows.push([fabric(s*x,y,.013),fabric(s*u,h,.016)]);
            ribbon(trim,rows);
            ribbon(edging,rows.map(([a,b])=>[b,b.map((v,i)=>v*.967+.033*a[i]+(i===2?-.001:0))]));
            const back=[];
            for(let j=0;j<=10;j++){
                const r=.54+j*.26;
                back.push([torso(.102*s*sin(r),.545,-.073*cos(r)),torso(.084*s*sin(r),.589,-.067*cos(r))]);
            }
            ribbon(trim,back);
        }
        if(office){
            const tie=(x,y,z,w)=>oval(10,(a,b)=>torso(x+w*a,y,z+.005*b+.008*a*a));
            loft([tie(.146*rock,.061,-.211-.055*beat,.003),tie(.116*rock,.114,-.211-.052*beat,.029),
                tie(.08*rock,.22,-.17,.028),tie(.024*rock,.364,-.161,.018),
                tie(0,.45,-.137,.014),tie(0,.488,-.131,.012),tie(0,.512,-.135,.017),
                tie(0,.535,-.123,.021),tie(0,.544,-.116,.018)],Array(8).fill('#492c33'));
            for(let j=3;j<=10;j+=2){
                const p=fabric(.01,j,.009);
                loft([0,.002,.003].map(d=>oval(8,(x,y)=>add(p,.004*x,.004*y,-d))),['#7e776a','#d2cab7']);
            }
        }
        // Pocket pleat, worn piping, clip and the remains of a staff pass.
        if(!worker){
            const pocket=medic?'#4d7774':'#b4ac99';
            const panel=(y,inset=0)=>[fabric(.59+inset,y,.006),fabric(1.96-inset,y,.006)];
            ribbon(pocket,[panel(8.02,.49),panel(8.5),panel(9),panel(10),panel(10.7)]);
            ribbon(edging,[panel(10.56),panel(10.73)]);
            for(const u of [.61,1.94])tape(edging,u,.017,9,10.5,.008);
            if(medic){
                const card=(x,y)=>torso(.08+x+rock*y*.21,.421+y,-.135+y*.18+.28*x);
                const band=(col,l,r,a,b)=>patch(col,card(l,a),card(r,a),card(r,b),card(l,b));
                band('#9a9e8d',-.022,.022,-.069,0);
                band('#375963',-.022,.022,-.078,-.069);
                band('#504a3c',-.005,.005,-.006,.018);
                band('#5b6c68',-.017,-.001,-.038,-.014);
                band('#666659',.004,.016,-.021,-.018);
                band('#807664',.004,.016,-.032,-.029);
            }
        }
        // The head lags behind the roll of the torso on landing.
        material('skin');
        const nape=torso(0,.588,-.046);
        const tilt=[.134,-.184,.051][style]+.151*rock+.064*shudder;
        const shake=.164*sin(swing+.73)+.092*sin(3*swing+.3*style);
        const gape=[.01,.019,.003][style]+.003*beat+.002*shudder;
        function head(x,y,z){
            const jawWeight=Math.max(0,1-7*y);
            const sx=width+(worker ? .13 : medic ? -.07 : 0)*jawWeight;
            const p=pitch([x*sx,y,z],-.166+.083*beat+.053*shudder);
            const q=add(nape,...yaw(roll(p,tilt),shake+.061*style));
            // Half-millimetre coordinates in the unposed head. This is
            // baked only once, regardless of the number of animation frames.
            if(t===0)q.uv=Math.round(420+2000*x)|(Math.round(256+2000*y)<<10)|(Math.round(420+2000*z)<<20);
            return q;
        }
        // Sculpt in millimetres around the existing neck pivot. The loops
        // crowd toward the nose, leaving a coarser arc at the back of the head.
        const face=(x,y,z)=>head(x*.001,y*.001,z*.001);
        const drop=1000*gape;
        const {abs,pow}=Math;
        const gauss=(x,r)=>Math.exp(-(x*x)/(r*r));
        const complexion=medic?'#a4a293':worker?'#988d78':'#a4a38f';
        const sallow=medic?'#949082':worker?'#887967':'#969584';
        const socket='#645351';
        const brow=worker?'#625747':'#5b5045';
        const gum=worker?'#452725':'#512a2d';
        // y, half width, radius, centre, nasal prominence, orbital relief
        const profile=[
            [11-drop,23,37,-68],[20-drop,45,59,-58],
            [36-drop,56,73,-45],[52-drop*.46,63,84,-32],
            [70,68,89,-28,3],[87,72,96,-23,15],
            [103,78,102,-18,13,1],[120,79,101,-13,13,-8],
            [137,79,104,-15,7,2],[149,81,106,-14,3,1],
            [165,84,108,-9],[187,82,105,-5],[206,75,96,-1],
            [225,61,79,2],[240,42,52,4],[248,20,25,5]
        ];
        const skull=profile.map(([y,w,r,d,nose=0,cheek=0],j)=>oval(40,(_,__,k)=>{
            const theta=tau*k/40;
            const angle=theta-.185*sin(2*theta);
            const side=sin(angle),front=cos(angle);
            const x=w*side*(medic&&j<6?0.95:worker&&j<5?1.06:1);
            const u=abs(x);
            const cheekbone=gauss(u-42,17);
            const ridge=gauss(x,10);
            const arch=gauss(u-27,16);
            // The jaw recedes toward the ears. One cheek sits higher and
            // the two brow arches meet low on the bridge of the nose.
            const jaw=Math.max(0,1-j*.2);
            const lift=jaw*(10*(1-front)-5*side*side)+
                (j===7||j===8?4*cheekbone+1.8*side:0);
            let z=d-r*(front>0?pow(front,.74):front);
            if(front>0){
                z-=nose*ridge+cheek*arch;
                if(j===6||j===5)z-=(j===6?6:3)*cheekbone;
                if(j===7)z-=2*gauss(u-52,11);
                if(j===4||j===3)z+=cheekbone*(medic?9:6);
                if(j===8)z-=5*arch+(worker?4:2);
                if(j<3)z-=jaw*gauss(u,26)*(worker?5:2);
                if(j>1&&j<5)z+=(j===3?16:12)*Math.exp(-pow(x/34,4));
            }
            return [x+side*side*.7,y+lift,z];
        }));
        // Sample the two adjacent skull rings to wrap each outer lid and
        // lip around the natural slope of the cheek.
        function skinDepth(x,y){
            const sign=x<0?-1:1;
            let prev;
            for(const row of skull){
                let p=row[0],q;
                for(let k=1;k<=10;k++){
                    q=row[(40+sign*k)%40];
                    if(sign*(q[0]-x)>=0||k===10)break;
                    p=q;
                }
                const t=Math.min(1,(x-p[0])/(q[0]-p[0]));
                const h=p[1]+(q[1]-p[1])*t,d=p[2]+(q[2]-p[2])*t;
                if(h>=y)return prev?prev[1]+(d-prev[1])*(y-prev[0])/(h-prev[0]):d;
                prev=[h,d];
            }
        }
        mark('head');
        loft(skull.map(row=>row.map(p=>face(...p))),(j,k)=>{
            const col=Math.min(k,39-k);
            if(!worker&&(j>10||j>8&&col>=9||j>6&&col>=13))return hair;
            return complexion;
        });
        for(const s of [-1,1]){
            const eyeX=31.5*s;
            const eyeY=120.3+s*(medic?1.7:-1.2);
            const injured=s===(medic?-1:1);
            const hood=injured?(office?0.7:medic?0.72:.64):(medic?0.94:.84);
            // Nested rings run from the cheek across the lower orbital rim
            // and lid margins to the cornea.
            function lid(w,h,z,bow,wrap=0){
                return oval(20,(a,b)=>{
                    const u=s*a;
                    const mask=1-.23*u*u;
                    const y=eyeY+b*h*mask*(h>=15?1:hood)+2.2*u+bow*(1-u*u);
                    const x=eyeX+w*a;
                    const d=z+u*w*.39+u*u*w*.29+abs(b)*.66-1.5*(1-b*b);
                    return face(x,y,wrap?d+(skinDepth(x,y)-d)*wrap+(wrap===1?5:wrap>.7?1:-1.2):d);
                });
            }
            mark(s<0?'leftLid':'rightLid');
            loft([lid(29,23,-106,1,1),lid(24,18,-114,1,.91),lid(20,13,-114.6,1,.4),
                lid(17,10,-113.9,1),lid(15.4,7.7,-115.1,1),lid(13.5,5.4,-112.5,.7)],
                (j,k)=>j===0?sallow:j===1?(injured?'#897970':'#918777'):j===2?(k<5||k>=15?'#7d6d61':'#665449'):
                    j===3?(k<5||k>=15?'#5c4140':'#493936'):'#352829');
            material('eye');
            mark(s<0?'leftEye':'rightEye');
            loft([lid(13.4,5.4,-112.5,.7),lid(11,4.9,-114,.8),lid(6.4,4.2,-115.3,.8)],
                ['#827468','#a9a58f']);
            const iris=(r,z)=>oval(14,(u,v)=>face(eyeX-.7*s+r*u,eyeY+.9+r*v*hood,z+s*u*r*.37));
            loft([iris(6.4,-115.6),iris(5.3,-116.2),iris(3.3,-116.8),iris(2,-117.1)],
                ['#4b443f',injured?'#979281':'#858b7e','#383937']);
            material('skin');
            // Partly buried, broken eyebrows follow the orbital arches.
            const eyebrow=[];
            for(let j=0;j<8;j++){
                const f=j/7;
                const height=130+11*sin(2.67*f)-3*f+1.3*s+1.3*cos(7*f+s);
                const depth=skinDepth(s*(10+49*f),height)+2+1.2*cos(4*j+s+style);
                const radius=.82+2.6*sin(PI*f)+.48*cos(3*j+s);
                eyebrow.push(oval(7,(a,b)=>face(s*(10+49*f),height+s*b*radius,depth+a*(3+2.6*sin(PI*f)))));
            }
            loft(eyebrow,(j,k)=>k===5?brow:k===4?'#6a6051':sallow);
            // The lobule, inner ear and rolled outer rim share one cup.
            const ear=(x,h,r)=>oval(14,(a,b)=>face(s*(x+2*a),103+a*h,-9-s*b*r*(1+.28*a)+5*a));
            loft([ear(73,25,11),ear(81,32,16),ear(85,30,15),ear(90,26,14),
                ear(90,21,11),ear(87,17,8),ear(86,10,5)],
                [sallow,complexion,'#a28f79','#927766','#775951','#664b43']);
            const helix=(y,x,z,w)=>oval(8,(a,b)=>face(s*x+a*w,y,z+5*b));
            loft([helix(81,86,-11,2),helix(94,89,-13,3),helix(102,90,-15,3),
                  helix(111,88,-10,2),helix(119,88,-11,2)],[sallow,complexion,'#916f60',sallow]);
        }
        // Blend the wings and the tip of the nose in one surface. The small
        // hollows beneath the tip are shaded separately from the bridge.
        function nose(y,w,d,r,lobe){
            return oval(20,(u,b)=>{
                const wing=gauss(abs(u)-.79,.20);
                const arc=gauss(u,.42);
                return face((worker?1.08:medic?0.92:1)*w*u+1.4*sin(y*.11),
                    y+lobe*(2.9*(1-arc)-1.8*wing),
                    d+r*b+lobe*(8-8*arc-6*wing));
            });
        }
        mark('nose');
        loft([nose(81,4,-126,3,.6),nose(82,11,-126,6,.9),nose(84,16,-127,9,1),
              nose(87,18,-128,14,1.2),nose(91,17,-129,15,1.3),nose(95,13,-130,13,.89),
              nose(100,10,-128,11.5,.4),nose(111,8,-125,9,.2),nose(122,7,-120,8,.1),
              nose(139,6,-117,6,0)],(j,k)=>{
            const col=Math.min(k,19-k);
            if((j===1&&col>=1&&col<=3)||(j===2&&col>=2&&col<=3))return '#3b302e';
            if(j<2)return socket;
            if(j===2)return '#80675c';
            return j<5?sallow:complexion;
        });
        // The inside of the mouth recedes behind both lips. Lower incisors
        // follow the descending jaw, upper teeth stay with the maxilla.
        const low=43-drop;
        const top=worker?62:medic?70:67;
        const mouthWidth=worker?31:medic?28:30;
        function lips(w,addY,z,wrap=0){
            return oval(24,(u,b)=>{
                const h=(top-low)*.5;
                const cupid=2.4*gauss(u,.19)-1.4*gauss(abs(u)-.28,.17);
                const y=low+h+(h+addY)*b*(1-.24*u*u)+(worker?4:2)*u-u*u*4-(b>0?cupid:0);
                const x=w*u+(medic?3:-1)*(1-b);
                const d=z+(addY<-1?7:addY<2?12.2:16)*u*u+1.9*Math.max(0,-b);
                return face(x,y,wrap?d+(skinDepth(x,y)-d)*wrap+(wrap===1?6:wrap>.7?3:-.6):d);
            });
        }
        mark('lips');
        loft([lips(mouthWidth+18,16,-101,1),lips(mouthWidth+10,10,-112,.90),lips(mouthWidth+4,5,-118,.27),
            lips(mouthWidth+1,1,-122),lips(mouthWidth,-1,-121),lips(mouthWidth-3,-3,-119),
            lips(mouthWidth-5,-5,-117),lips(mouthWidth-11,-7,-116.4)],
            [sallow,'#815f54','#6d4841','#592f2f',gum,'#381d21','#1e1418']);
        material('tooth');
        for(const dir of [-1,1]){
            for(let k=-3;k<=3;k++){
                if((k===-2&&medic&&dir===1)||(k===1&&worker&&dir<0))continue;
                const t=k/3.65;
                const y=dir>0?top-1-7*t*t+2*t:low+1+6*t*t+2*t;
                const r=3.5-.81*abs(t),h=(dir>0?8.4:5.8)+1.7*sin(k*17+style);
                const tooth=(n,w)=>oval(6,(a,b)=>face(k*7+r*a*w+(dir<0&&medic?3:0),y-dir*n*h,
                    -118.8+1.4*(dir<0)+7.6*t*t+2.1*b+.8*t*a));
                const rows=[tooth(-.39,.78),tooth(.42,1.03),tooth(.99,.88)];
                loft(dir>0?rows.reverse():rows,[dir>0?'#bbb090':'#a89b83','#938069']);
            }
        }
        material('skin');
        if(!worker){
            material('hair');
            // The roots start on the occiput and rise toward a broken front
            // parting. Loose locks trail the temples on each landing.
            const rootHeight=(x,z)=>135-47*z+(medic?-5:11)*x+
                3*sin(10*x+style)+(medic?7:2)*Math.max(0,-z)+3*cos(17*x-1.2*style);
            const scalp=(lift,w,r,z,off)=>oval(24,(u,b,k)=>{
                const y=rootHeight(u,b);
                const rumple=1.95*sin(13.84*k+style);
                return face(off+u*(w+rumple),y+(258-y)*lift,z+b*(r+rumple));
            });
            mark('hair');
            loft([scalp(0,84,111,-5,0),scalp(.16,90,118,-6,0),scalp(.34,91,116,-5,-2),
                  scalp(.64,81,104,-1,-4),scalp(.87,56,76,3,-6),scalp(1,23,28,2,-7)],
                (j,k)=>k%4===1?'#302a28':hair);
            const chestnut=office?'#473931':'#372d2e';
            for(let j=0;j<23;j++){
                const a=tau*(j+.24*sin(11*j+style))/23;
                const x=sin(a),z=-cos(a);
                const y=rootHeight(x,z);
                const drag=cos(j*3.71+style)*10+shudder*2+(medic?-12:21);
                const length=(medic?-4+8*cos(j*2.74):1+6*sin(j*3.4))+(z>0?5:0);
                const strand=(h,w,r,bend)=>oval(5,(u,b)=>{
                    const t=w*u+bend;
                    return face((91*r-w*.49*b)*x-z*t,h,(118*r-w*.52*b)*z-5+x*t);
                });
                const tone=(j*5+style)%7?hair:chestnut;
                loft([strand(y-length,1.15,.904,drag),strand(y+5-length*.65,5.4,.943,drag*.91),
                      strand(y+14-length*.38,9,.976,drag*.68),strand(y+29,13,.972,0),
                      strand(y+57,8,.68,-drag*.67)],[tone,tone,tone,hair]);
                if((j+style)%3===1||j===0||abs(x)>.87){
                    const reach=7+10*sin(j*17+style)+(medic?3:0)+(abs(x)>.87?16:0);
                    loft([strand(y-reach,.52,.957,drag+3),strand(y+2-reach*.48,1.6,.985,drag-1),
                         strand(y+13,2.8,1,.48*drag),strand(y+28,2.6,.935,.19*drag)],[hair,tone,hair]);
                }
            }
            if(medic){
                const bun=(y,w,d)=>oval(12,(x,z,k)=>face(w*x+rock*5,y+2.4*sin(5*k),d+w*z));
                loft([bun(137,28,106),bun(155,50,124),bun(182,56,135),bun(204,54,137),
                      bun(226,42,132),bun(239,24,127),bun(243,9,125)],(j,k)=>k%4===1?'#302a28':hair);
                for(const side of [-1,1]){
                    const lock=(x,y,w,z)=>oval(6,(u,v)=>face(x*side+w*u,y,z+v*w*.57));
                    loft([lock(22+18*rock,45,1,141+21*shudder),lock(16,101,6,169),
                        lock(19,147,10,176),lock(14,183,9,165)],[hair,chestnut,hair]);
                }
            }
        }
        rig.pairs=[[rig.leftLeg,rig.leftBoot,rig.leftArm,rig.leftPalm],
                   [rig.rightLeg,rig.rightBoot,rig.rightArm,rig.rightPalm]];
        return {v,i,c,mat,rig,faceUV};
    }
    return [0,1,2].map(style=>phase=>animate(style,phase));
}
