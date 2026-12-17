// Two scales of concrete dust: a fast, low skirt and slower rising billows.
// Shading stays in small cached CPU canvases, independent of display size.
function createDust(){
    const puffs=[],textures=[];
    const limit=36,stamps=4;
    function texture(){
        const tile=new OffscreenCanvas(96,96);
        const ink=tile.getContext('2d',{willReadFrequently:true});
        for(let i=0;i<17;i++){
            const a=i*2.4,offset=i?12+Math.random()*17:0;
            const x=48+Math.sin(a)*offset,y=48+Math.cos(a)*offset;
            const r=i?Math.min(46-offset,11+Math.random()*14):40;
            const g=ink.createRadialGradient(x,y,0,x,y,r);
            g.addColorStop(0,y<48?'#f0e6d4bc':'#baa995c4');
            g.addColorStop(.5,y<48?'#e5d8c685':'#c7b9ab81');
            g.addColorStop(1,'#cdbfae00');
            ink.fillStyle=g;
            ink.fillRect(x-r,y-r,2*r,2*r);
        }
        return tile;
    }
    function emit(x,y,z,power){
        const n=Math.round(4+power*4),turn=Math.random()*Math.PI*2;
        for(let i=0;i<n;i++){
            const low=i%2===0,a=turn+i*2.4;
            const speed=(low?5:2.3)*power*(.65+Math.random()*.6);
            puffs.push({x,y:y+.12,z,vx:Math.cos(a)*speed,vz:Math.sin(a)*speed,
                vy:(low?.9:2.3)*power*(.7+Math.random()*.5),low,
                life:(low?.9:1.35)+Math.random()*.5+power*.34,t:0,
                size:(.64+Math.random()*.42)*power,stamp:i%stamps});
        }
        if(puffs.length>limit)puffs.splice(0,puffs.length-limit);
    }
    function step(dt){
        for(let i=puffs.length-1;i>=0;i--){
            const p=puffs[i];
            if((p.t+=dt)>=p.life){puffs.splice(i,1);continue;}
            p.x+=p.vx*dt;p.z+=p.vz*dt;
            p.y=Math.max(.12,p.y+p.vy*dt);
            const drag=1/(1+2.2*dt);
            p.vx*=drag;p.vz*=drag;p.vy=p.vy*drag-.54*dt;
        }
    }
    function paint(ctx,cam,w,h,tan,depthAt){
        if(!puffs.length)return;
        const sa=Math.sin(cam.yaw),ca=Math.cos(cam.yaw),sp=Math.sin(cam.pitch),cp=Math.cos(cam.pitch);
        const f=.5*h/tan;
        ctx.save();
        for(const p of puffs){
            const x=p.x-cam.x,y=p.y-cam.y,z=p.z-cam.z;
            const front=-sa*x-ca*z,d=cp*front+sp*y;
            if(d<1.2||d>96)continue;
            const s=f/d,u=w*.5+s*(ca*x-sa*z),v=h*.5-s*(cp*y-sp*front);
            const r=Math.min(h*.30,s*p.size*(.56+1.8*p.t/(.65+p.t)));
            const ry=r*(p.low?.5:1);
            if(r<1||u+r<0||u-r>=w||v+ry<0||v-ry>=h)continue;
            // Clip horizontal runs against the renderer's 8-pixel depth grid.
            // This keeps a passing foreground column sharp through the plume.
            const left=Math.max(-4,Math.floor((u-r+4)/8)*8-4),right=Math.min(w,u+r);
            const top=Math.max(-4,Math.floor((v-ry+4)/8)*8-4),bottom=Math.min(h,v+ry);
            let visible=false,blocked=false;
            ctx.beginPath();
            for(let j=top;j<bottom;j+=8){
                let start=left;
                for(let i=left;i<right;i+=8){
                    if(depthAt(Math.min(w-1,i+4),Math.min(h-1,j+4))>=d)continue;
                    blocked=true;
                    if(i>start){ctx.rect(start,j,i-start,8);visible=true;}
                    start=i+8;
                }
                if(start<right){ctx.rect(start,j,right-start,8);visible=true;}
            }
            if(!visible)continue;
            if(blocked){ctx.save();ctx.clip();}
            ctx.globalAlpha=.46*Math.min(1,p.t*14,(d-1.2)*.32)*(1-p.t/p.life)**1.5;
            const stamp=textures[p.stamp]??=texture();
            ctx.drawImage(stamp,u-r,v-ry,2*r,2*ry);
            if(blocked)ctx.restore();
        }
        ctx.restore();
    }
    return {emit,step,paint,puffs,texture,limit,stamps,clear(){puffs.length=0;},get moving(){return puffs.length>0;}};
}
