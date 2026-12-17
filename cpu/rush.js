// The north gate is approached over the two intact arms of the collapsed
// road. World-space centre lines follow the walkable ground around the wrecks.
const approaches=[
    [[-21,-147.67],[-18,-147],[-15,-143.33],[-14,-140.67],[-11,-137],[-9.67,-134],[-9,-131],[-8,-128.33],[-7.33,-124.33],[-5.67,-121.67],[-4,-119],[-4.67,-113.33],[-10.33,-107],[-14.67,-106.33],[-16.67,-104.33],[-16.33,-103.33],[-15,-102]],
    [[-21.67,-147],[-18.33,-145.67],[-16,-143],[-15,-140.33],[-11,-137],[-8.67,-134.33],[-8.33,-129],[-7,-127],[-5.33,-122.67],[-4.33,-120],[-5.67,-113.67],[-8,-110.67],[-9.67,-107.67],[-11,-106.33],[-14.67,-105],[-17,-104.33],[-16.67,-102.33],[-15.67,-101.33]],
    [[-20.33,-148.33],[-17.67,-148],[-14,-143.67],[-13,-141],[-7.67,-134.67],[-8,-133.33],[-4.67,-123.33],[-3.33,-121],[-3.33,-116.67],[-3.67,-113.33],[-5.33,-110.67],[-9.67,-107.33],[-10.33,-107],[-11,-107],[-15,-107.33],[-17,-104.67],[-16.67,-104],[-16,-103.33],[-14.33,-102.67]],
    [[-22.33,-146.33],[-18.67,-144.33],[-16.67,-142],[-15.67,-139.67],[-10.33,-135],[-10,-135],[-9.67,-131.33],[-9,-126],[-7,-124.33],[-4.67,-120],[-4.33,-119.33],[-6,-115.33],[-7,-112.33],[-6.67,-111.67],[-13.33,-111.33],[-14,-111.67],[-14.67,-110.67],[-15.33,-108.67],[-14.33,-106.33],[-17.67,-105.33],[-17.33,-102],[-16,-100.67]],
    [[23,-155.67],[22.33,-143.33],[15.33,-136.33],[14,-135.33],[8.67,-134.67],[7.33,-126.67],[1.67,-120.67],[2,-119.67],[2.67,-119],[7,-114.33],[8,-111.67],[9.33,-110.33],[9,-104],[8.33,-100.33],[8,-100]],
    [[23,-156.33],[24,-153.67],[23.33,-150.67],[22.33,-147.67],[21.33,-143.67],[16.67,-138.33],[15.67,-135.67],[13.33,-134.33],[7,-134.33],[6.33,-127],[1,-121],[3.33,-117.33],[5.33,-115],[4,-110.67],[4.33,-110],[7.33,-106.33],[7.33,-100.67]],
    [[23.67,-155],[25,-153],[24.33,-150.33],[23.33,-143],[18.67,-137.67],[14,-133.33],[8.67,-133.33],[8.33,-126.33],[2.67,-121.33],[2,-121],[1.67,-120.33],[2.67,-119],[5.67,-117.67],[7.67,-115],[9,-112],[9.67,-110],[8.33,-107],[8.67,-99.33]],
    [[23,-157],[23.33,-151],[23,-148],[21,-146],[20,-143.67],[16.67,-140],[17.33,-137],[14.67,-135.33],[13.67,-135.33],[11,-136.33],[6.33,-135],[5.33,-127.33],[0.33,-121.67],[1.67,-119.33],[2,-117.33],[4.33,-116],[4,-113.67],[3.67,-109.33],[6.67,-106.67],[7,-106],[6.67,-101.67]]
];

function runners(){
    let seed=2235;
    const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
    const group=[];
    for(const points of approaches){
        const path=[];
        let length=0;
        for(let i=1;i<points.length;i++){
            const [x,z]=points[i-1], dx=points[i][0]-x,dz=points[i][1]-z;
            const d=Math.hypot(dx,dz);
            path.push({x,z,dx:dx/d,dz:dz/d,begin:length,end:length+d});
            length+=d;
        }
        function point(distance){
            const d=Math.min(length,Math.max(0,distance));
            const s=path.find(s=>s.end>=d);
            return [s.x+s.dx*(d-s.begin),s.z+s.dz*(d-s.begin)];
        }
        const speed=4.55+random()*.77,lead=random()*6;
        for(let d=0;d<length-5;d+=.91+.63*random()+(random()<.06?2.3:0)){
            const scale=.905+random()*.178,phase=random(),shift=random(),tint=.8+random()*.25;
            const model=random()<.52?0:random()<.69?1:2;
            group.push({model,scale,phase,shift,tint,point,speed,length,offset:d+lead});
        }
    }
    return group;
}

// The clothing, hair and skin are separate islands. Average the facets
// within each island and keep sharp creases at seams and torn hems.
function poseNormals(mesh){
    const {v,i}=mesh, sum=new Float32Array(v.length);
    for(let j=0;j<i.length;j+=3){
        const a=3*i[j],b=3*i[j+1],c=3*i[j+2];
        const x=v[c]-v[a],y=v[c+1]-v[a+1],z=v[c+2]-v[a+2];
        const u=v[b]-v[a],w=v[b+1]-v[a+1],h=v[b+2]-v[a+2];
        for(let k=j;k<j+3;k++){
            const n=i[k]*3;
            sum[n]+=y*h-z*w;sum[n+1]+=z*u-x*h;sum[n+2]+=x*w-y*u;
        }
    }
    const data=new Uint32Array(sum.length/3);
    for(let i=0;i<sum.length;i+=3){
        const x=sum[i],y=sum[i+1],z=sum[i+2];
        const s=127/(Math.hypot(x,y,z)||1);
        data[i/3]=(Math.round(x*s)&255)|((Math.round(y*s)&255)<<8)|((Math.round(z*s)&255)<<16);
    }
    return data;
}
function createRush(device,view,lighting){
    function* skins(){
        for(const [style,pose] of createInfectedMeshes().entries()){
            const frames=Array.from({length:16},(_,i)=>pose(i/16));
            yield {frames,style,base:frames[0]};
        }
    }
    return createPreviewDraw(createInfectedBatch(device,view,lighting,skins()));
}
function createPreviewDraw({models,submit}){
    const people=runners(),frameCount=16;
    const colors=['#889eb8','#bd9d8b','#87afad','#b6afa1','#bfb9b6','#aca09e','#c6b798','#8a8b8c'].map(packed);
    for(const agent of people){
        const rgb=colors[Math.floor(agent.shift*8)];
        const tone=n=>Math.round(agent.tint*((rgb>>n)&255));
        agent.dye=tone(0)|(tone(8)<<8)|(tone(16)<<16);
    }
    function draw(pass,cam,t,visible){
        if(!visible(0,1,-126,47,0)||Math.hypot(cam.x,cam.z+126)>148)return 0;
        for(const agent of people){
            const {model,scale,speed,length,point,offset,phase,dye}=agent;
            const progress=(offset+t*speed)%(length+7);
            if(progress>=length)continue;
            const [x,z]=point(progress);
            if(!visible(x,.86,z,1.45,0))continue;
            const [ax,az]=point(progress-.6),[bx,bz]=point(progress+.65);
            const angle=Math.atan2(bx-ax,bz-az);
            const alpha=Math.min(1,progress*.33,(length-progress)*.32);
            const clip=frameCount*((progress/(3.4*scale)+phase)%1);
            const d2=((x-cam.x)**2+(z-cam.z)**2)/(scale*scale);
            const m=models[model*4+(d2<121?0:d2<729?1:d2<4356?2:3)];
            const k=m.fill,frame=clip|0;
            const bin=m.bin;
            bin[k]=x;bin[k+1]=.003;bin[k+2]=z;bin[k+3]=scale;
            bin[k+4]=-Math.sin(angle);bin[k+5]=-Math.cos(angle);bin[k+6]=alpha-1;bin[k+7]=alpha;
            bin[k+8]=m.stride*frame;bin[k+9]=m.stride*((frame+1)%frameCount);
            bin[k+12]=clip-frame;bin[k+14]=0;bin[k+15]=dye;
            m.fill+=16;
        }
        return submit(pass);
    }
    return draw;
}
