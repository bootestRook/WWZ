// The worker owns the software framebuffer. Only putImageData presents a frame.
function paintSigns(signs,cam,W,H,buf,zbuf,sa,ca,sp,cp,f,first,past) {
    for (const s of signs) {
        const m=s.m, x=m[9]-cam.x,y=m[10]-cam.y,z=m[11]-cam.z;
        const distance=m[2]*x+m[8]*z;
        if (distance>-.05) continue;
        const r=(s.width+64)*s.scale*.5;
        const front=-sa*x-ca*z, dz=cp*front+sp*y;
        if(dz+r<.08 || Math.abs(ca*x-sa*z)>W*.5/f*dz+r*(1+W*.5/f)
           || Math.abs(cp*y-sp*front)>H*.5/f*dz+r*(1+H*.5/f))continue;
        let left=W,top=H,right=0,bottom=0;
        for(const k of [-.5,.5]){
            const a=x+m[0]*s.width*k*s.scale,b=z+m[6]*s.width*k*s.scale;
            const ahead=-sa*a-ca*b;
            for(const l of [-32,32]) {
                const h=y+l*s.scale, d=cp*ahead+sp*h;
                if (d<.08){left=top=0;right=W;bottom=H;continue;}
                const u=W*.5+f*(ca*a-sa*b)/d,v=H*.5-f*(cp*h-sp*ahead)/d;
                left=Math.min(u,left);right=Math.max(u,right);top=Math.min(v,top);bottom=Math.max(v,bottom);
            }
        }
        if(bottom-top<5 || right<0 || bottom<first || left>=W || top>=past)continue;
        const mip=Math.max(0,Math.min(3,Math.round(Math.log2(Math.max(.01,dz)/(f*s.scale)))));
        const mask=s.masks[mip],stride=s.width>>mip;
        const endX=Math.min(W,Math.ceil(right)),endY=Math.min(past,Math.ceil(bottom));
        for(let j=Math.max(first,Math.floor(top));j<endY;j++){
            const dy=(H*.5-j-.5)/f, ry=sp+dy*cp;
            for(let i=Math.max(0,Math.floor(left));i<endX;i++){
                const dx=(i+.5-W*.5)/f;
                const rx=sa*(dy*sp-cp)+ca*dx, rz=ca*(dy*sp-cp)-sa*dx;
                const d=distance/(rx*m[2]+rz*m[8]), pos=(j-first)*W+i;
                if(d<.08||d*zbuf[pos]>1.00004)continue;
                const u=Math.floor(((rx*d-x)*m[0]+(rz*d-z)*m[6])/s.scale+s.width*.5);
                const v=Math.floor(32-(ry*d-y)/s.scale);
                if(u<0||v<0||u>=s.width||v>=64)continue;
                const a=mask[(v>>mip)*stride+(u>>mip)]/255;
                if(a>0) for(let t=0;t<3;t++)buf[pos*4+t]=buf[pos*4+t]*(1-a)+s.ink[t]*a;
            }
        }
    }
}
function prepareRaster(api,{geometry,signs,initial,materials}){
    const mem=api.memory.buffer, stage=new Float32Array(mem,api.input(),65536);
    new Uint8Array(mem,api.atlas(),materials.length).set(materials);
    geometry.forEach((mesh,key)=>{
        stage.set(mesh.stage);
        if(!api.geometry(key,mesh.n,mesh.f))throw Error('模型越界 '+mesh.name);
    });
    function apply(edits){
        const batch=stage.length-stage.length%19;
        for(let i=0;i<edits.length;i+=batch){
            const chunk=edits.subarray(i,i+batch);
            stage.set(chunk);
            if(!api.apply(chunk.length))throw Error('场景超限');
        }
    }
    apply(initial);
    api.captureStreet();
    return function renderRows({cam,w,h,tan,first,past,edits,dirty,step,sample}){
        const began=performance.now();
        apply(edits);
        if(dirty)api.dirty();
        const sa=Math.sin(cam.yaw),ca=Math.cos(cam.yaw),sp=Math.sin(cam.pitch),cp=Math.cos(cam.pitch);
        if(!api.render(w,h,cam.x,cam.y,cam.z,sa,ca,sp,cp,tan,first,past,sample))throw Error('画面尺寸越界');
        const pixels=new Uint8ClampedArray(mem,api.pixels(),w*(past-first)*4);
        const depth=new Float32Array(mem,api.distances(),w*(past-first));
        const f=h*.5/tan;
        paintSigns(signs,cam,w,h,pixels,depth,sa,ca,sp,cp,f,first,past);
        let hit;
        const cx=w>>1,cy=h>>1;
        if(first<=cy&&cy<past){
            // Use the exact centre of the sampled pixel, even on odd screens.
            const d=1/depth[(cy-first)*w+cx],dx=(cx+.5-w*.5)/f,dy=(h*.5-cy-.5)/f;
            hit={id:api.pick(),d,x:cam.x+d*(sa*(dy*sp-cp)+ca*dx),
                y:cam.y+d*(sp+dy*cp),z:cam.z+d*(ca*(dy*sp-cp)-sa*dx)};
        }
        // Dust only needs a sparse occlusion map. Anchor samples in global
        // screen coordinates so the grid stays continuous across strip edges.
        let samples;
        if(step){
            const start=Math.ceil(first/step),end=Math.ceil(past/step);
            samples=new Float32Array((end-start)*Math.ceil(w/step));
            let i=0;
            for(let y=start*step;y<past;y+=step){
                const row=(y-first)*w;
                for(let x=0;x<w;x+=step)samples[i++]=depth[row+x];
            }
        }
        return {pixels,first,hit,tris:api.tris(),samples,cost:performance.now()-began};
    };
}
function bindRenderer(api,canvas,scene,peers){
    const ctx=canvas.getContext('2d',{alpha:false,willReadFrequently:true});
    const renderRows=prepareRaster(api,scene.assets);
    const count=peers.length+1;
    // Use the preceding moving frame as a cost map. Redistribute rows so
    // each worker receives about the same amount of shading and raster work.
    // Freeze the partition for a stationary camera (debris and still samples).
    // A strip may never exceed the per-instance pixel budget. At six or
    // more workers even the largest allowed band occupies at most 32%.
    let cuts=Array.from({length:count+1},(_,i)=>i/count);
    let lastCam,lastCosts;
    function balance(cam){
        if(lastCosts&&count>=6&&lastCam&&(cam.yaw!==lastCam.yaw||cam.pitch!==lastCam.pitch||
                Math.fround(cam.x)!==Math.fround(lastCam.x)||Math.fround(cam.y)!==Math.fround(lastCam.y)||
                Math.fround(cam.z)!==Math.fround(lastCam.z))){
            const mean=lastCosts.reduce((a,b)=>a+b,0)/count;
            if(mean>2){
                // A delayed worker should not move all the boundaries at once.
                const costs=lastCosts.map(x=>Math.min(mean*1.6,Math.max(mean*.6,x)));
                const target=costs.reduce((a,b)=>a+b,0)/count;
                const next=[0];
                let j=0,base=0;
                for(let i=1;i<count;i++){
                    const t=target*i;
                    while(j<count-1&&base+costs[j]<t)base+=costs[j++];
                    const y=cuts[j]+(cuts[j+1]-cuts[j])*(t-base)/costs[j];
                    const low=Math.max(next[i-1]+.30/count,1-1.92*(count-i)/count);
                    const high=Math.min(next[i-1]+1.92/count,1-.30*(count-i)/count);
                    next.push(Math.min(high,Math.max(low,cuts[i]+.4*(y-cuts[i]))));
                }
                next.push(1);
                cuts=next;
            }
        }
        lastCam=cam;
    }
    // Small changes near 1440p keep the optional motion mode from
    // jumping directly from native size to 1080p or below.
    const widths=[960,1120,1280,1440,1600,1728,1856,1920,2048,2176,2304,2432,2560];
    const pixels=widths.map(width=>width*width*9/16);
    let aspect=16/9,pixelHeight=1080,native=true,slow=0,fast=0;
    let level=widths.indexOf(count>=10?2304:count>=7?1920:1280);
    function draw(cam,sample=0,dust){
        // The synchronous test renderer uses a single WASM strip. The browser
        // uses at least three, enough for a full 2560 x 1440 viewport.
        const budget=peers.length?(native||sample?2560*1440:pixels[level]):1280*720;
        const height=Math.min(pixelHeight,2560,2560/aspect,Math.sqrt(budget/aspect));
        const h=Math.round(height),w=Math.round(height*aspect);
        const tan=Math.tan(65*Math.PI/360)*Math.max(1,1.18/aspect);
        const step=dust?.moving?8:0;
        const frame={cam,w,h,tan,step,sample,...scene.pull()};
        if(!sample)balance(cam);
        const boundary=i=>Math.round(h*(h<4*count?i/count:cuts[i]));
        function rows(i){return {...frame,first:boundary(i),past:boundary(i+1)};}
        function present(tiles){
            if(canvas.width!==w||canvas.height!==h){
                canvas.width=w;canvas.height=h;
            }
            lastCosts=tiles.map(t=>t.cost);
            let hit,tris=0;
            for(const tile of tiles){
                ctx.putImageData(new ImageData(tile.pixels,w,tile.pixels.length/(4*w)),0,tile.first);
                if(tile.hit)hit=tile.hit;
                tris+=tile.tris;
            }
            if(step){
                const stride=Math.ceil(w/step),rows=Math.ceil(h/step);
                const depth=new Float32Array(stride*rows);
                for(const tile of tiles)depth.set(tile.samples,Math.ceil(tile.first/step)*stride);
                dust.paint(ctx,cam,w,h,tan,(x,y)=>{
                    if(x<0||x>=w||y<0||y>=h)return Infinity;
                    const i=Math.min(stride-1,Math.round(x/step)),j=Math.min(rows-1,Math.round(y/step));
                    return 1/depth[j*stride+i];
                });
            }
            return {...hit,w,h,tris};
        }
        const pending=peers.map((peer,i)=>peer(rows(i+1)));
        const local=renderRows(rows(0));
        if(!peers.length)return present([local]);
        return Promise.all(pending).then(tiles=>present([local,...tiles]));
    }
    function adapt(ms){
        if(native)return;
        const target=pixelHeight>1080?23:14.5;
        slow=ms>target?slow+1:Math.max(0,slow-1);
        fast=ms<target*.69?fast+1:Math.max(0,fast-2);
        if(slow>5&&level>0){level--;slow=fast=0;}
        if(fast>65&&level<pixels.length-1){level++;slow=fast=0;}
    }
    return {draw,put:scene.put,hide:scene.hide,dirty:scene.dirty,adapt,
            quality(value){native=value;slow=fast=0;},
            resize(a,height=1080){aspect=Math.max(.25,Math.min(5,a));pixelHeight=Math.max(count,16,height);}};
}
function createRenderer(api,canvas,world){
    return bindRenderer(api,canvas,packScene(world),[]);
}
