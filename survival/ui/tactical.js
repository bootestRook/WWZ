// Use the same rotated collision boxes as the controller. A horizontal
// section keeps overpasses and station roofs out of the ground plan.
const cityPlans = new WeakMap();
function cityPlan(world,broken) {
    const signature=broken.join(','), cached=cityPlans.get(world);
    if(cached?.signature===signature)return cached.paths;
    const paths={};
    const layer=key=>paths[key]??=new Path2D();
    const skipped=new Set(broken);
    for(const [index,obj] of world.objects.entries()){
        if(obj.active===false||skipped.has(index))continue;
        const {id,mat,mesh}=obj;
        if(id.startsWith('Pudong/'))continue;
        if(id==='Streets/Roadways'||id==='Subway/Concourse'||id==='Boulevard/asphalt'){
            const {i,v}=world.meshes[mesh],path=layer(id==='Subway/Concourse'?'tunnels':'roads');
            for(let k=0;k<i.length;k+=3){
                const a=i[k]*3,b=i[k+1]*3,d=i[k+2]*3;
                path.moveTo(v[a],v[a+2]);path.lineTo(v[b],v[b+2]);path.lineTo(v[d],v[d+2]);path.closePath();
            }
        }
        for(const {m,size} of obj.shapes){
            if(!size)continue;
            const [w,h,d]=size;
            const top=m[10]+h/2, bottom=m[10]-h/2;
            let key;
            if(mat==='ground'||mat==='lawn'||mat==='river')key=mat;
            else if(mat==='under'&&m[10]<0)key='ramp';
            else if(mat==='ramp'&&m[10]<4)key='upper';
            else if(bottom< -4.8 && top> -5.6)key='subwall';
            else if(bottom<1.65 && top>.28)key=mat==='glass'?'glass':h>2.6?'wall':'block';
            else continue;
            const b=layer(key),u=m[0]*w/2,v=m[6]*w/2,r=m[2]*d/2,t=m[8]*d/2;
            const cx=m[9],cz=m[11];
            b.moveTo(cx-u-r,cz-v-t);b.lineTo(cx+u-r,cz+v-t);
            b.lineTo(cx+u+r,cz+v+t);b.lineTo(cx-u+r,cz-v+t);b.closePath();
        }
    }
    cityPlans.set(world,{signature,paths});
    return paths;
}

// Shared warning marks stay upright on the rotating radar and the street map.
function eliteContact(c,x,y){
    c.beginPath();c.arc(x,y,2.8,0,Math.PI*2);
    c.fillStyle='#ed3939';c.fill();
    c.strokeStyle='#ffead2';c.lineWidth=1.25;c.stroke();
}
function bossContact(c,x,y){
    c.save();c.translate(x,y);
    c.beginPath();c.moveTo(0,-9);c.lineTo(8,-5);c.lineTo(8,4);
    c.lineTo(0,10);c.lineTo(-8,4);c.lineTo(-8,-5);c.closePath();
    c.strokeStyle='#091620';c.lineWidth=4;c.stroke();
    c.fillStyle='#cf153b';c.fill();
    c.strokeStyle='#ffb5bf';c.lineWidth=1.5;c.stroke();
    c.fillStyle='#fff';c.fillRect(-1.4,-5,2.8,6.5);c.fillRect(-1.4,3,2.8,2.5);
    c.restore();
}

// Top-down floor sections and live contacts share world metres. No map action
// feeds back into movement. North is -Z and all button targets change the view.
function createTactical(root, world, close) {
    root.hidden = true;
    const colors = {self:'#74f3cf', friend:'#b7d8ff', hot:'#ff7560', alert:'#ffbb55',
        shop:'#ffe79c', core:'#ffbb55', defence:'#a4cbfa',elite:'#ed3939',boss:'#cf153b'};
    const areas = [[0,-77],[-68,-8],[67,-24],[0,-51]];
    root.innerHTML = `
      <header><strong><b>07</b>战术地图</strong>
        <div class="t-state"><span></span><b></b><output></output></div>
        <div class="t-layers"><button>地面</button><button>地下</button></div>
        <button class="t-close" aria-label="关闭战术地图"><kbd>M</kbd> ×</button>
      </header>
      <section>
        <canvas aria-hidden="true"></canvas><canvas aria-label="核心、防区与队员位置"></canvas>
        <div class="t-north">N</div><div class="t-bar"></div>
        <div class="t-tools">
          <button aria-label="定位自己"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="2"/><path d="M12 1v5m0 12v5M1 12h5m12 0h5"/></svg></button>
          <button aria-label="放大">+</button><button aria-label="缩小">−</button>
        </div>
        <div class="t-key">${[['self','我'],['friend','队友'],['core','核心'],['hot','尸群'],['elite','精英'],['boss','BOSS'],['shop','物资站'],['defence','工事']]
             .map(([k,label])=>`<span style="--t-color:${colors[k]}"><i class="t-${k}"></i>${label}</span>`).join('')}</div>
      </section>
      <footer><button>全城</button><button>客运站</button>${FRONTS.map((n,i)=>
        `<button><b>${'ABCD'[i]}</b>${n}</button>`).join('')}</footer>`;
    const el = key=>root.querySelector(key);
    const field=el('section'), [floor,contacts]=field.querySelectorAll('canvas');
    const bg=floor.getContext('2d',{alpha:false}), c=contacts.getContext('2d');
    const status=el('.t-state'), bar=el('.t-bar');
    const layers=el('.t-layers').children, presets=el('footer').children;
    const [locate,plus,minus]=el('.t-tools').children;
    const clamp=(v,a,b)=>Math.min(b,Math.max(v,a));
    let width,height,x,z,scale,below,preset,position,state,paths,lanes;
    let wayfinder,routeOrigin,route,legendBounds;
    let baseDirty=true, last=-1000, front=-1, flank=-1, drag,selected;
    const X=wx=>width/2+(wx-x)*scale, Z=wz=>height/2+(wz-z)*scale;
    const minScale=()=>Math.min(width/1030,height/740);

    function base(){
        baseDirty=false;
        x=clamp(x,-480,480);z=clamp(z,-560,120);
        plus.disabled=scale>=18;minus.disabled=scale<=minScale();
        for(let i=0;i<2;i++)layers[i].setAttribute('aria-pressed',String(i===+below));
        for(let i=0;i<presets.length;i++){
            presets[i].setAttribute('aria-pressed',String(i===preset));
            presets[i].classList.toggle('t-live',i===front+2||flank>=0&&i===flank+2);
        }
        bg.fillStyle=below?'#0a1821':'#102536';
        bg.fillRect(0,0,width,height);
        bg.save();bg.translate(X(0),Z(0));bg.scale(scale,scale);
        const paint=(key,fill,stroke,pixels=1)=>{
            if(!paths[key])return;
            bg.fillStyle=fill;bg.fill(paths[key]);
            if(stroke){bg.lineWidth=pixels/scale;bg.strokeStyle=stroke;bg.stroke(paths[key]);}
        };
        if(below){
            paint('roads','#10212b');
            paint('tunnels','#28595d');
            paint('subwall','#21303b','#89b2b2');
        }else{
            paint('river','#123345');paint('ground','#1c333f');paint('roads','#354f5c');
            paint('lawn','#284d48');paint('upper','#536c70','#7d9599');
            paint('wall','#587480','#9ab1ba');paint('glass','#3f6977','#7cc0cd');
            paint('block','#324657','#6d8a96',.7);
            bg.fillStyle='#65e6cb19';bg.fillRect(-14,-12,28,24);
            bg.strokeStyle='#67cdb9';bg.lineWidth=1/scale;bg.strokeRect(-14,-12,28,24);
        }
        paint('ramp','#327368','#7defd5');
        bg.restore();
        const metres=[5,10,20,50,100,200].find(d=>d*scale>44)||200,step=metres*scale;
        bar.style.width=step+'px';bar.textContent=metres+' m';
        bg.strokeStyle='#a6d0dd17';bg.lineWidth=1;bg.beginPath();
        for(let i=X(0)%step;i<width;i+=step){bg.moveTo(i,0);bg.lineTo(i,height);}
        for(let i=Z(0)%step;i<height;i+=step){bg.moveTo(0,i);bg.lineTo(width,i);}
        bg.stroke();

        // Two representative approach lines keep bottlenecks and forks readable.
        bg.save();bg.lineJoin='round';bg.lineCap='round';
        const active=[front,flank].filter(i=>i>=0&&(!below||i===3));
        for(const lane of active.flatMap(i=>[lanes[i][1],lanes[i].at(-2)])){
            let prev=null,carry=0;
            bg.beginPath();
            const arrows=[];
            for(const [wx,wy,wz] of lane){
                const u=X(wx),v=Z(wz);
                if(below?wz> -30:wy<0){prev=null;continue;}
                if(!prev)bg.moveTo(u,v);
                else{
                    bg.lineTo(u,v);
                    const dx=u-prev[0],dz=v-prev[1],length=Math.hypot(dx,dz);
                    for(let at=48-carry;at<=length;at+=48)
                        arrows.push([prev[0]+dx*at/length,prev[1]+dz*at/length,Math.atan2(dz,dx)]);
                    carry=(carry+length)%48;
                }
                prev=[u,v];
            }
            bg.strokeStyle='#ff76342d';bg.lineWidth=9;bg.stroke();
            bg.strokeStyle='#ffb051ca';bg.lineWidth=1.4;bg.stroke();
            bg.lineWidth=2.4;
            for(const [u,v,angle] of arrows){
                bg.save();bg.translate(u,v);bg.rotate(angle);
                bg.beginPath();bg.moveTo(-3,-3);bg.lineTo(1,0);bg.lineTo(-3,3);bg.stroke();bg.restore();
            }
        }
        bg.restore();
    }
    const sameLevel=o=>(o.y< -2.5)===below;
    function approach(core){
        if(below||position.y< -2||Math.hypot(position.x-core.x,position.z-core.z)<10)return;
        if(!routeOrigin||Math.hypot(position.x-routeOrigin.x,position.z-routeOrigin.z)>3){
            wayfinder??=createWayfinder(createTrace(defenceObjects(world.objects)));
            routeOrigin={x:position.x,y:position.y,z:position.z};
            // End on the open floor in front of the power unit.
            route=wayfinder(routeOrigin,{x:core.x,y:core.y,z:core.z-5},null,true);
        }
        if(!route)return;
        c.save();
        c.beginPath();
        c.moveTo(X(position.x),Z(position.z));
        for(const p of route)c.lineTo(X(p.x),Z(p.z));
        c.lineJoin='round';c.lineCap='round';
        c.strokeStyle='#061623bc';c.lineWidth=5;c.stroke();
        c.strokeStyle=colors.self;c.lineWidth=2.4;c.setLineDash([6,6]);c.stroke();
        c.restore();
    }
    function draw(actors){
        const {phase,wave,left,alive,gate,players,items}=state;
        const attack=coreUnderAttack(state),entering=state.boss&&state.time-state.boss.at<4;
        const text=attack?'核心受袭 '+corePercent(gate)+'%':phase==='prep'?'整备 '+Math.ceil(left)+' s':'在场 '+(alive+state.roaming+state.pursuing);
        const hud=['第 '+wave+' 波',entering?'BOSS 来袭':FRONTS[front],text];
        status.classList.toggle('t-impact',attack);
        hud.forEach((s,i)=>{if(status.children[i].textContent!==s)status.children[i].textContent=s;});
        c.clearRect(0,0,width,height);
        const compact=width<650||height<440;
        const occupied=[legendBounds];
        const radius=compact?7:9;
        const seen=(u,v)=>u>=-10&&v>=-10&&u<=width+10&&v<=height+10;
        const clear=(u,v,w,h)=>!occupied.some(([a,b,r,s])=>Math.abs(a-u)<w+r&&Math.abs(b-v)<h+s);
        c.font='bold '+(compact?11:13)+'px "Microsoft YaHei UI",sans-serif';
        c.textAlign='center';c.textBaseline='middle';
        function label(u,v,name,color,offsets){
            const half=c.measureText(name).width/2+7;
            for(const [dx,dy] of offsets){
                const tx=u+dx,ty=v+dy;
                if(tx<half+3||tx>width-half-3||ty<11||ty>height-11)continue;
                if(!clear(tx,ty,half,12))continue;
                c.fillStyle='#06151feb';c.fillRect(tx-half,ty-10,half*2,21);
                c.fillStyle=color;c.fillText(name,tx,ty+1);
                occupied.push([tx,ty,half,11]);return;
            }
        }
        const core=items.find(o=>o.type==='core');
        if(core)approach(core);
        const elites=[];
        let boss;
        c.fillStyle='#fa5546';
        for(let i=0;actors&&i<actors.length;i+=10){
            if(!actors[i+6]||(actors[i+2]<-2.5)!==below)continue;
            const u=X(actors[i+1]),v=Z(actors[i+3]);
            if(!seen(u,v))continue;
            const kind=actors[i+5];
            if(isBoss(kind))boss=[u,v,kind];
            else if(isElite(kind))elites.push(u,v);
            else c.fillRect(u-2,v-2,4,4);
        }
        for(let i=0;i<elites.length;i+=2)eliteContact(c,elites[i],elites[i+1]);
        const team=[...players.filter(q=>q.id!==position.id),position];
        for(const q of team){
            occupied.push([X(q.x),Z(q.z),13,13]);
            if(q.mark&&sameLevel(q.mark))occupied.push([X(q.mark.x),Z(q.mark.z),11,11]);
        }
        if(boss){
            const [u,v,kind]=boss;
            bossContact(c,u,v);
            occupied.push([u,v,11,11]);
            label(u,v,'BOSS '+SPECIAL[kind],'#ff9faf',[[0,-28],[0,28],[68,0],[-68,0],[0,-54],[0,54]]);
        }
        if(core&&!below&&seen(X(core.x),Z(core.z))){
            // If defenders surround the unit, use a short leader instead of
            // covering their arrows. Keep its exact location at the line end.
            const a=X(core.x),b=Z(core.z);
            const [dx,dy]=[[0,0],[36,0],[-36,0],[0,-36],[0,36],[32,-32],[-32,-32],[32,32],[-32,32],[62,0],[-62,0]]
                .find(([x,y])=>a+x>12&&a+x<width-12&&b+y>12&&b+y<height-12&&clear(a+x,b+y,14,14))||[0,0];
            const u=a+dx,v=b+dy;
            if(dx||dy){
                c.strokeStyle=colors.core;c.lineWidth=1.5;
                c.beginPath();c.moveTo(a,b);c.lineTo(u,v);c.stroke();
            }
            c.save();c.translate(u,v);c.rotate(Math.PI/4);
            c.fillStyle='#071720';c.fillRect(-10,-10,20,20);
            c.fillStyle=colors.core;c.fillRect(-8,-8,16,16);
            c.fillStyle='#071720';c.fillRect(-5,-5,10,10);
            c.fillStyle=colors.core;c.fillRect(-2,-2,4,4);
            c.restore();
            occupied.push([u,v,14,14]);
            label(u,v,'核心 '+corePercent(gate)+'%',attack||gate<=30?colors.hot:colors.core,
                [[0,30],[0,-30],[62,0],[-62,0],[54,-30],[-54,-30],[54,30],[-54,30]]);
        }
        // Only permanent stations and deployed defences appear on the map.
        // Unopened street supplies are discovered in the 3D view.
        const pins=[];
        const toolColors={grid:colors.defence,turret:colors.defence,wall:colors.defence,shop:colors.shop};
        for(const o of items){
            const color=toolColors[o.type];
            if(!color||!sameLevel(o)||scale<1)continue;
            const u=X(o.x),v=Z(o.z);
            if(!seen(u,v)||!clear(u,v,radius,radius))continue;
            pins.push([u,v,o]);occupied.push([u,v,radius,radius]);
            c.save();c.translate(u,v);c.scale(radius/9,radius/9);
            c.fillStyle='#071720';c.fillRect(-9,-9,18,18);
            c.fillStyle=color;c.fillRect(-7,-7,14,14);
            c.fillStyle='#0a1c26';
            if(o.type==='shop'){c.font='900 13px Arial';c.fillText('S',0,.5);}
            else {c.fillRect(-4,-4,8,8);c.fillStyle=color;c.fillRect(-2,-2,4,4);}
            c.restore();
        }
        for(const q of players)if(q.mark&&sameLevel(q.mark)){
            const u=X(q.mark.x),v=Z(q.mark.z);
            if(!seen(u,v))continue;
            c.strokeStyle='#ffbd5d';c.lineWidth=3;
            c.beginPath();c.arc(u,v,9,0,Math.PI*2);c.stroke();
            label(u,v,q.name+' · 标记','#ffbd5d',[[0,-25],[0,25],[60,0],[-60,0]]);
        }
        for(const q of team){
            const u=X(q.x),v=Z(q.z),self=q.id===position.id;
            if(!seen(u,v))continue;
            const color=q.hp<=0?colors.hot:self?colors.self:colors.friend;
            if(!sameLevel(q))c.globalAlpha=.5;
            c.save();c.translate(u,v);c.rotate(-q.yaw);
            if(self){
                c.fillStyle=colors.self+'33';c.beginPath();c.moveTo(0,0);
                c.arc(0,0,38,-2.24,-.9);c.fill();
            }
            c.fillStyle='#071720';c.strokeStyle=color;c.lineWidth=2;
            c.beginPath();c.arc(0,0,self?12:8,0,Math.PI*2);c.fill();c.stroke();
            if(self)c.scale(1.5,1.5);
            c.fillStyle=color;c.beginPath();c.moveTo(0,-6);c.lineTo(5,5);c.lineTo(0,3);c.lineTo(-5,5);c.fill();
            c.restore();c.globalAlpha=1;
        }
        for(const q of team.reverse()){
            const u=X(q.x),v=Z(q.z),self=q.id===position.id;
            if(!seen(u,v))continue;
            const color=q.hp<=0?colors.hot:self?colors.self:colors.friend;
            const life=q.down>0?' · 求援 '+Math.ceil(q.down)+'s':q.respawn>0?' · 复活 '+Math.ceil(q.respawn)+'s':'';
            const title=(self?'我':q.name)+life+(sameLevel(q)?'':below?' ↑':' ↓');
            label(u,v,title,color,[[0,26],[0,-26],[42,0],[-42,0],[0,51],[0,-51],
                [49,27],[-49,27],[49,-27],[-49,-27],[67,0],[-67,0],[0,76],[0,-76]]);
        }
        const current=pins.find(([, ,o])=>o.id===selected);
        if(current){
            const [u,v,o]=current;
            c.strokeStyle='#fff';c.lineWidth=1;c.beginPath();c.arc(u,v,14,0,Math.PI*2);c.stroke();
            label(u,v,o.name,'#fff',[[0,-29],[0,29],[56,0],[-56,0]]);
        }
        for(let i=0;i<areas.length;i++){
            if((i===3)!==below)continue;
            const [a,b]=areas[i],active=i===front||i===flank,px=X(a),pz=Z(b);
            if(!seen(px,pz))continue;
            const name='ABCD'[i]+'  '+FRONTS[i]+(i===flank?' · 侧翼':'');
            const offsets=i===0?[[66,-46],[-70,-48],[55,-72]]:[[0,44],[0,-46],[64,-34],[-58,36]];
            label(px,pz,name,active?colors.alert:'#d5e8ed',offsets);
        }
        if(scale>2)for(const side of [-1,1]){
            label(X(72*side),Z(-38),below?'↑ 地面':'↓ 地下',colors.self,[[0,-12],[0,12]]);
        }
        const names=below?world.below:world.stops.slice(1,9).map(([n,x,,z])=>[n,x,z]);
        for(const [n,a,b] of names)if(seen(X(a),Z(b)))
            label(X(a),Z(b),n,'#96b8c8',[[0,0],[0,22],[0,-22]]);
        return pins;
    }
    function focus(i){
        preset=i;selected=null;
        if(i===0){x=0;z=-220;scale=minScale();}
        if(i===1){x=0;z=-55;scale=Math.min(width/256,height/239);}
        if(i>=2){
            [x,z]=areas[i-2];below=i===5;
            scale=Math.min(width/(below?210:134),height/132);
        }
        if(i===-1){
            x=position.x;z=position.z;below=position.y< -2.5;
            scale=Math.min(width/93,height/102);
        }
        baseDirty=true;
    }
    function resize(){
        width=field.clientWidth;height=field.clientHeight;
        const legend=el('.t-key').getBoundingClientRect(),box=field.getBoundingClientRect();
        legendBounds=[legend.x-box.x+legend.width/2,legend.y-box.y+legend.height/2,legend.width/2+3,legend.height/2+3];
        const ratio=Math.min(2,devicePixelRatio);
        for(const ctx of [bg,c]){
            ctx.canvas.width=Math.round(width*ratio);ctx.canvas.height=Math.round(height*ratio);
            ctx.setTransform(ratio,0,0,ratio,0,0);
        }
        if(preset!==null)focus(preset);
        else scale=clamp(scale,minScale(),18);
        baseDirty=true;
    }
    function magnify(factor,dx=0,dz=0){
        const old=scale;scale=clamp(scale*factor,minScale(),18);
        x+=dx*(1/old-1/scale);z+=dz*(1/old-1/scale);
        preset=null;baseDirty=true;
    }
    let pins=[];
    contacts.onpointerdown=e=>{
        if(e.button!==0||drag)return;
        contacts.setPointerCapture(e.pointerId);
        drag={id:e.pointerId,u:e.clientX,v:e.clientY,x,z};
    };
    contacts.onpointermove=e=>{
        if(drag?.id!==e.pointerId)return;
        const dx=e.clientX-drag.u,dz=e.clientY-drag.v;
        if(!drag.moved&&Math.hypot(dx,dz)<4)return;
        drag.moved=true;
        x=drag.x-dx/scale;z=drag.z-dz/scale;
        preset=null;baseDirty=true;
    };
    contacts.onpointerup=e=>{
        if(drag?.id!==e.pointerId)return;
        if(!drag.moved){
            let best=16;selected=null;
            for(const [u,v,o] of pins){
                const d=Math.hypot(u-e.offsetX,v-e.offsetY);
                if(d<best){selected=o.id;best=d;}
            }
            last=-1000;
        }
        drag=null;
    };
    contacts.onlostpointercapture=()=>drag=null;
    contacts.addEventListener('wheel',e=>{
        e.preventDefault();
        magnify(e.deltaY<0?1.25:.8,e.offsetX-width/2,e.offsetY-height/2);
    },{passive:false});
    plus.onclick=()=>magnify(1.45);minus.onclick=()=>magnify(1/1.45);
    locate.onclick=()=>focus(-1);
    Array.from(presets).forEach((button,i)=>button.onclick=()=>{
        if(i<2)below=false;
        focus(i);
    });
    Array.from(layers).forEach((button,i)=>button.onclick=()=>{
        below=!!i;selected=null;preset=null;baseDirty=true;
    });
    el('.t-close').onclick=close;
    window.addEventListener('resize',()=>{if(!root.hidden)resize();});
    function tick(v,p,actors){
        if(root.hidden)return;
        state=v;position=p;
        const now=performance.now();
        if(!baseDirty&&now-last<65)return;
        last=now;
        if(front!==v.front||flank!==(v.flank?.index??-1)){
            front=v.front;flank=v.flank?.index??-1;baseDirty=true;
        }
        const next=cityPlan(world,v.broken);
        if(next!==paths){paths=next;baseDirty=true;}
        if(baseDirty)base();
        pins=draw(actors);
    }
    function open(v,p){
        lanes??=createLanes();
        state=v;position=p;below=p.y< -2.5;
        routeOrigin=null;
        const outside=Math.abs(p.x)>112||Math.abs(p.z+55)>98;
        preset=outside?(v.wave===1&&!below?0:-1):1;
        root.hidden=false;
        resize();
        tick(v,p);
    }
    function hide(){
        root.hidden=true;
        state=position=drag=null;
        pins=[];
    }
    return {open,tick,hide};
}
