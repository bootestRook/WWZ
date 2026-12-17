const unitBox = {
    v: Array.from({length:24},(_,j)=>((j/3|0) >> (j%3) & 1)-.5),
    i: [4,6,7,4,7,5,0,1,3,0,3,2,1,5,7,1,7,3,0,2,6,0,6,4,2,3,7,2,7,6,0,4,5,0,5,1],
    c: Array(12).fill('#ffffff')
};
function packed(value) {
    const c=parseInt(value.slice(1),16);
    return (c>>16)|(c&65280)|((c&255)<<16);
}
const gridMats=new Set(['concrete','wall','slab','ground','road','deck','ramp','basement','core','roof','lawn']);

// Cache the sign glyphs, then project the text onto its actual world plane,
// depth testing individual samples so a corner can occlude half a sign.
function signTexture({text,height,color,m}) {
    const canvas=new OffscreenCanvas(64,64), ctx=canvas.getContext('2d',{willReadFrequently:true});
    const name=text.replace(/\s/g,'');
    const shop=/百货|旅社|钟表|照相|书局|茶|银行|饭店|里$|水产|绸庄|市场|文具|商店/.test(name);
    const guide=/疏散|登船|放行|转运通道|应急|客运站|[↑←→]|感染区|救护|禁止|急救|检疫/.test(name);
    const font=shop?'bold 45px SimSun, serif':guide?'bold 44px "Microsoft YaHei", sans-serif':
        '600 41px "Microsoft YaHei", sans-serif';
    ctx.font=font;
    canvas.width=Math.ceil(ctx.measureText(text).width/8)*8+8;
    ctx.font=font;
    ctx.textBaseline='middle';
    ctx.fillStyle=color;
    ctx.fillText(text,4,32);
    const masks=[];
    let w=canvas.width,h=64;
    const data=ctx.getImageData(0,0,w,h).data;
    let mask=new Uint8Array(w*h);
    for(let i=0;i<mask.length;i++)mask[i]=data[i*4+3];
    masks.push(mask);
    for(let mip=1;mip<=3;mip++){
        const next=new Uint8Array(w*h/4);
        for(let y=0;y<h;y+=2)for(let x=0;x<w;x+=2){
            const i=y*w+x;
            next[(y*w+2*x)>>2]=(mask[i]+mask[i+1]+mask[i+w]+mask[i+w+1]+2)>>2;
        }
        w>>=1;h>>=1;mask=next;masks.push(mask);
    }
    const ink=packed(color);
    return {m,masks,ink:[ink&255,(ink>>8)&255,ink>>16],width:canvas.width,scale:height/48,
        paint:guide?1:shop?.72:height>2?.49:.64};
}
// Build one compact scene for all workers. Per-frame traffic only contains
// changes to object transforms, flags or visibility, in their original order.
// Material codes are shared with surface.h. The low bits still describe
// geometry, selection and shadow behaviour independently of the finish.
const finishCodes={brick:1,limestone:2,office:3,bronze:4,ribbon:5,jade:6,clay:7};
const keepSilhouette=new Set(['lamp','van','taxi','taxi_gold','sedan','saloon_dark','saloon_wine','truck','bus']);
const materialCodes={asphalt:1,paving:2,marking:3,metal:4,glow:5,brick:6,rubber:7,foliage:8,leaves:9,
    blood:10,beacon:11,ground:12,road:12,basement:12,ramp:13,under:13,wreckage:14,enamel:15};
function packScene(world){
    const meshes=new Map(), geometry=[], signs=world.signs.map(signTexture);
    for(const [name,mesh] of [['',unitBox],...Object.entries(world.meshes)]){
        meshes.set(name,meshes.size);
        const stage=new Float32Array(mesh.v.length+mesh.i.length/3*4);
        stage.set(mesh.v);
        let j=mesh.v.length;
        for(let t=0;t<mesh.i.length;t+=3){
            stage[j++]=mesh.i[t];
            stage[j++]=mesh.i[t+1];
            stage[j++]=mesh.i[t+2];
            stage[j++]=packed(mesh.c[t/3]);
        }
        geometry.push({stage,n:mesh.v.length/3,f:mesh.i.length/3,name});
    }
    // Each record contains id, mesh, flags, color, 12 transform and 3 size floats.
    let changes=new Float32Array(19*world.objects.length),used=0,dirty=false;
    function record(id,mesh){
        if(used===changes.length){
            const larger=new Float32Array(changes.length*2);
            larger.set(changes);
            changes=larger;
        }
        const start=used;
        changes[start]=id;changes[start+1]=mesh;
        used+=19;
        return start;
    }
    function hide(id){record(id,-1);}
    function put(id,o,effect=false) {
        if(o.active===false){hide(id);return;}
        const mark=o.target&&(o.target.kind!=='tower'||o.part==='post');
        let flag=effect?8:(o.id.startsWith('StreetProps/')&&!keepSilhouette.has(o.mesh)?1:gridMats.has(o.mat)?2:0)|
                            (mark?4:0)|(o.mat==='glass'?16:0);
        if(!effect){
            if(o.moving)flag|=1<<15;
            if(o.mat==='river')flag|=1<<17;
            if(o.finish)flag|=32|(finishCodes[o.finish]<<6);
            if(o.target?.kind==='tower')flag|=512;
            flag|=(materialCodes[o.mat]||0)<<10;
        }
        if(o.fractured)flag|=16384|(o.mat==='glass'?16:0);
        const start=record(id,meshes.get(o.mesh||''));
        changes[start+2]=flag;
        changes[start+3]=o.color?packed(o.color):0;
        changes.set(o.m,start+4);
        if(o.size)changes.set(o.size,start+16);
        else changes[start+16]=changes[start+17]=changes[start+18]=1;
    }
    function pull(){
        const edits=changes.slice(0,used);
        const packet={edits,dirty};
        used=0;dirty=false;
        return packet;
    }
    world.objects.forEach((o,i)=>put(i,o));
    return {assets:{geometry,signs,materials:world.materials,initial:pull().edits},put,hide,dirty(){dirty=true;},pull};
}
