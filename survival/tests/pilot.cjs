// Read-only test driver. This method can run in each browser: all input
// choices use its own view of the world, without consulting the LAN server.
function createPilot(lanes,trace,id,count,{createWayfinder,GUNS,SHOP,AMMO,reserve}){
    let plan=[],wave=0,stage=0,buyAfter=0,hold=0,previous=0,retreat;
    const route=createWayfinder(trace);
    const heavy=SHOP.findIndex(item=>item.equip===4);
    const dist=(a,p)=>Math.hypot(a[0]-p.x,a[2]-p.z);
    const nearest=(list,p)=>list.reduce((best,a,i)=>dist(a,p)<dist(list[best],p)?i:best,0);
    function station(deck){
        const point=[[0,-75],[-68,-8],[67,-24],[-72,-28],[0,-4],[72,-28]][deck];
        return [point[0]+(id-1.5)*.62,0,point[1]+(id%2)*1.25];
    }
    function seek(p,from,to){
        if(from===to)return [station(to)];
        const walk=i=>i===4?[[0,0,-4],[0,0,0]]:lanes[i===5?3:i][i===5?6:1].filter(q=>!q[1]);
        const a=walk(from),b=walk(to).slice().reverse(),dest=station(to);
        return [...a.slice(nearest(a,p)+1),...b.slice(1,nearest(b,{x:dest[0],z:dest[2]})+1),dest];
    }
    return function input(v,p,a){
        const actions=[],cmd={actions,yaw:p.yaw,pitch:p.pitch,aim:false,fire:false};
        if(!p.hp)return cmd;
        if(wave!==v.wave){
            wave=v.wave;stage=0;retreat=null;
            let sector=v.front;
            if(count===4&&v.flank){
                if(id===3)sector=v.flank.index;
                if(id===2&&sector===3)sector=5;
                else if(id===2&&v.flank.index===3)sector=5;
            }
            if(p.z> -25&&Math.abs(p.x)<4)previous=4;
            if(wave===1){
                const path=route(p,{x:0,y:0,z:-75},null,true);
                if(!path)throw Error('No route to the north entrance');
                plan=[...path.map(q=>[q.x,q.y,q.z]),station(0)];
            }else plan=seek(p,previous,sector);
            previous=sector;
        }
        const prep=v.phase==='prep';
        const can=p.shop&&v.time>=buyAfter;
        const primary=GUNS[p.primary],ammo=AMMO[primary.ammoType];
        const stock=reserve(p,p.primary);
        const afford=(i,keep=0)=>p.cash>=SHOP[i].cost+keep;
        function buy(i){
            actions.push('buy:'+i);buyAfter=v.time+.19;hold=v.time+.105;
        }
        if(p.hp<(prep?78:44)&&p.med)actions.push('med');
        if(prep){
            // A full inventory replaces the held weapon, so draw the primary first.
            if(p.slot===1){actions.push('primary');return cmd;}
            if(can){
                const room=type=>v.items.filter(o=>o.front===v.front&&o.type===type).length<2;
                if(p.primary!==SHOP[heavy].equip&&afford(heavy))buy(heavy);
                else if(stock<primary.stock*.75&&afford(ammo.offer))buy(ammo.offer);
                else if(v.gate<84&&v.time-v.coreHit>=5&&afford(2))buy(2);
                else if(v.bank<100&&afford(11,ammo.cost))buy(11);
                else if(p.med<1&&afford(1,ammo.cost))buy(1);
                else if(afford(4,ammo.cost)&&room('turret'))buy(4);
                else if(afford(3,ammo.cost)&&room('grid'))buy(3);
                else if(afford(5,ammo.cost)&&room('wall'))buy(5);
            }
            if(hold>v.time)return cmd;
            while(plan.length&&dist(plan[0],p)<.58)plan.shift();
            if(plan.length){
                const [x,,z]=plan[0],dx=x-p.x,dz=z-p.z,d=Math.hypot(dx,dz);
                const speed=Math.min(.38,1/d);
                Object.assign(cmd,{yaw:0,pitch:0,r:dx*speed,f:-dz*speed,run:d>2.6});
                if(wave>1&&++stage%230===0)cmd.jump=true;
                return cmd;
            }
            if(wave===1&&v.players.some(q=>q.bot&&q.hp>0&&dist(station(0),q)>16))return cmd;
            if(v.time>buyAfter&&!p.ready)actions.push('ready');
            return cmd;
        }
        if(can){
            if(!p.slot&&!p.ammo&&stock<primary.stock*.25&&afford(ammo.offer))buy(ammo.offer);
            else if(!p.med&&p.hp<68&&afford(1))buy(1);
            else if(v.gate<65&&v.time-v.coreHit>=5&&afford(2,ammo.cost))buy(2);
        }
        if(v.time<hold)return cmd;
        if(!p.slot&&!p.ammo&&!stock)actions.push('secondary');
        else if(p.slot===1&&(p.otherAmmo||stock))actions.push('primary');
        let aim=0,best=60*60;
        for(let i=0;i<a.length;i+=10){
            const x=a[i+1]-p.x,y=a[i+2]+1.36*a[i+7]-p.y-1.66,z=a[i+3]-p.z;
            const d=x*x+y*y+z*z;
            if(d>best||d<.01||a[i+6]<=0)continue;
            const l=Math.sqrt(d);
            if(trace.shot(p.x,p.y+1.66,p.z,x/l,y/l,z/l,l)<l-.1)continue;
            best=d;aim=i+1;
        }
        if(aim){
            const x=a[aim]-p.x,y=a[aim+1]+(v.surge?1.17:1.485)*a[aim+6]-p.y-1.66,z=a[aim+2]-p.z;
            cmd.yaw=Math.atan2(-x,-z);cmd.pitch=Math.atan2(y,Math.hypot(x,z));cmd.aim=cmd.fire=true;
            if(!GUNS[p.gun].auto)actions.push('fire');
        }else if(p.ammo<GUNS[p.gun].mag/3&&reserve(p)&&!p.reload)actions.push('reload');
        // Respond to the same alarm shown on the radar. A remote shopper
        // can no longer keep the device alive by holding the repair button.
        if(id===0 && !retreat && v.time-v.coreHit<5){
            const core=v.items.find(o=>o.type==='core');
            retreat=route(p,{x:core.x,y:core.y,z:core.z-5},null,true);
        }
        if(retreat?.length){
            while(retreat.length && Math.hypot(retreat[0].x-p.x,retreat[0].z-p.z)<.55)retreat.shift();
            if(retreat.length){
                const x=retreat[0].x-p.x,z=retreat[0].z-p.z,k=Math.min(.4,1/Math.hypot(x,z));
                const c=Math.cos(cmd.yaw),s=Math.sin(cmd.yaw);
                cmd.r=(x*c-z*s)*k;cmd.f=(-x*s-z*c)*k;
                cmd.run=true;cmd.aim=false;
            }
        }
        if(p.role===1&&v.players.some(q=>q.down||q.hp<45)||p.role===2&&v.players.some(q=>reserve(q)<GUNS[q.gun].stock*.3)||
           p.role===3&&v.gate<85||[0,4,7].includes(p.role)&&aim&&v.alive>45)if(!p.skill)actions.push('skill');
        return cmd;
    };
}
module.exports={createPilot};

