// The worker accepts at most one frame at a time. A slow GPU never queues
// several frames of old mouse input behind a new simulation state.
function actorLayer(device,view,lighting,objects,meshes){
    const crowd=createBattleDraw(device,view,lighting);
    const props=createPropsDraw(device,view,objects,meshes);
    return (pass,cam,time,visible,battle)=>{
        if(!battle)return crowd(pass,cam,time,visible);
        return crowd(pass,cam,time,visible,battle)+props(pass,cam,time,visible,battle);
    };
}
async function run({canvas,world,materials}){
    world.materials=new Uint8Array(materials);
    const renderer=await createGameRenderer(canvas,world,(...args)=>actorLayer(...args,world.objects,world.meshes)),dust=createDust();
    const replayCuts=createBreachReplay(world.objects,renderer,null);
    let prev=null,same=0,broken=[],adaptive=false;
    onmessage=async({data:m})=>{
        try{
            const {battle,cam,time,aspect,h,auto}=m;
            const start=performance.now();
            replayCuts(battle?.v.cuts);
            const holes=battle?.v.broken||[];
            if(holes.length<broken.length||broken.some((x,i)=>x!==holes[i])){
                for(const i of broken)renderer.put(i,world.objects[i]);
                broken=[];
            }
            for(const i of holes.slice(broken.length))renderer.hide(i);
            broken=holes;
            if(adaptive!==auto){adaptive=auto;renderer.quality(!auto);}
            renderer.resize(aspect,h);
            const still=prev&&['x','y','z','pitch','yaw','fov'].every(k=>prev[k]===cam[k])
                &&prev.h===h&&prev.aspect===aspect&&prev.auto===auto;
            same=still?Math.min(6,same+1):0;
            if(!prev||prev.game!==!!battle)renderer.relocate();
            prev={...cam,h,aspect,auto,game:!!battle};
            const result=await renderer.draw(cam,same,dust,time,battle);
            const ms=performance.now()-start;
            if(auto&&!same)renderer.adapt(ms);
            const buffer=battle?.actors.buffer;
            postMessage({type:'done',w:result.w,h:result.h,ms,tris:result.tris,visible:battle?.visible||0,buffer},
                buffer?[buffer]:[]);
        }catch(e){postMessage({type:'error',text:e.stack||String(e)});}
    };
    postMessage({type:'ready'});
}
onmessage=({data})=>run(data).catch(e=>postMessage({type:'error',text:e.stack||String(e)}));
