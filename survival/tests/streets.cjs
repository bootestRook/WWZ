// Check the shipped street plan and simulation together, including the
// offsets to the actual feet of each wanderer, not just its group centre.
'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const {gunzipSync}=require('node:zlib');
const html=readFileSync(join(__dirname,'../../dist/断潮.html'),'utf8');
function unpack(id){
    const data=html.split('id="'+id+'"')[1].split('>')[1].split('<')[0];
    return gunzipSync(Buffer.from(data,'base64')).toString('utf8');
}
const world=JSON.parse(unpack('scene'));
const allSites=[...world.salvage,...world.outposts];
const {createSession,deployTeam,streetGroups,createMotion,createTrace,encodeState,decodeState}=new Function(unpack('sim')+
    '\nreturn {createSession,deployTeam,streetGroups,createMotion,createTrace,encodeState,decodeState}')();
const make=seed=>createSession(world,{seed,players:Array.from({length:4},(_,id)=>({id,role:id,hero:id,name:'P'+id}))});
const key=a=>[a.x,a.y,a.z].join('/');
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const boxes=s=>s.v.items.filter(o=>['cache','med','ammo'].includes(o.type));

const motion=createMotion(world.objects);
function sprint(x,y,z,yaw,frames){
    const p={x,y,z,yaw,grounded:true};
    for(let i=0;i<frames;i++)motion.step(p,1/60,1,0,true,false);
    return p;
}

test('百货坡顶挡住直立段，弯折缺口可双向通过，杆间保留空隙',()=>{
    const stopped=sprint(276.9,2.11,-224.61,-175*Math.PI/180,60);
    assert(stopped.z< -221.33 && stopped.z> -221.6);
    assert(sprint(277.5,3,-218,0,60).z> -220.7);
    const up=sprint(273.25,2.011,-225,Math.PI,60);
    assert(up.z> -218 && Math.abs(up.y-3)<.02);
    assert(sprint(273.25,3,-218,0,60).z< -224);
    const trace=createTrace(world.objects);
    const across=y=>trace.shot(277.9,y,-222,0,0,1,2);
    assert(across(3.53)<1 && across(4.14)<1);
    assert.equal(across(3.72),2);
});

test('站内两条斜坡的两侧扶手在每对立柱之间都能拦人',()=>{
    for(const [edge,z,y,rise,n,pitch] of [[3.87,-38,6,6,5,3.4],[6.78,-84,10,4,7,2]]){
        for(const side of [-1,1])for(let i=.5;i<n;i++){
            const p=sprint(side*(edge-1.1),y-rise*i/n+.04,z+i*pitch,-side*Math.PI/2,23);
            assert(side*p.x>edge-.5 && side*p.x<edge-.35,`x=${p.x} z=${p.z}`);
        }
    }
});

test('坠桥、花园、雨棚、站牌及实例化护栏均随模型放置碰撞',()=>{
    assert(sprint(311.33,1.05,-59.07,0,12).z> -59.3);
    assert(sprint(-67.4881,1.20645,-294.13,0,16).z> -295.1);
    for(const [name,min] of [['Blocks/Verge',125],['Blocks/GardenFence',4],['Blocks/Canopy',3],
                            ['stop',19],['Strand/fence',6],['Breach/fall/',15]]){
        const group=world.objects.filter(o=>o.mesh.startsWith(name));
        assert(group.length>=min,name);
        for(const o of group)assert(o.shapes.length>1,o.id);
    }
});

test('实图每个补给点落地、可接近、场景有遗留物，楼层和朝向随包一致',t=>{
    const s=make(39);
    const unique=new Set();
    for(const a of allSites){
        assert(!unique.has(key(a)));
        unique.add(key(a));
        assert(Number.isFinite(a.yaw));
        const p={...a,y:a.y+.04,grounded:true};
        s.motion.step(p,1/60,0,0,false,false);
        assert(p.grounded && Math.abs(a.y-p.y)<.04 && distance(p,a)<.01,'箱位 '+key(a));
        let reachable=0;
        for(let i=0;i<16;i++){
            const angle=i*Math.PI/8;
            const b={x:a.x+1.7*Math.sin(angle),y:a.y+.04,z:a.z+1.7*Math.cos(angle),yaw:angle,grounded:true};
            s.motion.step(b,1/60,0,0,false,false);
            if(b.grounded && Math.abs(b.y-a.y)<.04 && s.clear(b,a))reachable++;
        }
        assert(reachable>=3,'可搜索面过小 '+key(a));
        if('gx' in a){
            const guard={x:a.gx,y:a.y,z:a.gz};
            assert(distance(a,guard)>=4 && distance(a,guard)<=11 && s.clear(a,guard),'守卫位置 '+key(a));
        }else assert(world.objects.some(o=>o.id.startsWith('EvacDistrict/') && o.mesh &&
            Math.abs(o.m[10]-a.y)<.1 && Math.hypot(o.m[9]-a.x,o.m[11]-a.z)<2.2),key(a));
    }
    for(const box of boxes(s)){
        const a=allSites.find(a=>key(a)===key(box));
        assert.deepEqual([box.lift,box.yaw],[a.lift,a.yaw]);
    }
    t.diagnostic(unique.size+' 个落点，'+boxes(s).length+' 个开局可搜点');
});

test('整备阶段的过街通道和两侧行包道有守卫、能搜索，地面玩家不会隔层领取',t=>{
    const s=make(53),p=s.v.players[0];
    const b1=boxes(s).filter(a=>a.y< -2);
    const passage=b1.filter(a=>a.x>=-86&&a.x<=92&&Math.abs(a.z+132)<10);
    assert(passage.length>=5);
    for(const x of [-80,40]){
        const freight=b1.filter(a=>Math.abs(a.x-x)<8&&a.z>=-110&&a.z<=-54);
        assert(freight.length>=2);
        passage.push(...freight);
    }
    const {v,actors}=decodeState(encodeState(s.v,s.enemies));
    for(const box of passage){
        assert(v.items.some(a=>a.id===box.id&&key(a)===key(box)));
        const guards=s.enemies.filter(e=>Math.abs(e.y-box.y)<.1&&distance(e,box)<14&&s.clear(box,e));
        assert(guards.length>=2,'缺少守卫 '+key(box));
        for(const e of guards)assert(Math.abs(actors[s.enemies.indexOf(e)*10+2]-box.y)<.01);
    }
    const box=passage.find(a=>a.type==='cache');
    assert(box);
    Object.assign(p,{x:box.x,y:0,z:box.z});
    for(let i=0;i<60;i++)s.economy.tick(1/60,{0:{use:true}});
    assert(s.v.items.includes(box));
    // Approach the case from the patrol side, using regular movement and F.
    const post=world.outposts.find(a=>key(a)===key(box));
    const dx=post.gx-box.x,dz=post.gz-box.z,r=Math.hypot(dx,dz);
    Object.assign(p,{x:box.x+dx*4/r,y:box.y,z:box.z+dz*4/r,yaw:Math.atan2(dx,dz),grounded:true});
    const cash=p.cash;
    for(let i=0;i<18;i++)s.step({0:{f:1,run:true}});
    assert(distance(p,box)<2.5);
    for(let i=0;i<53;i++)s.step({0:{use:true}});
    assert(s.enemies.some(e=>e.target===p&&e.y< -2));
    assert(!s.v.items.includes(box));
    assert.equal(p.cash,cash+box.value);
    t.diagnostic(b1.length+' 个地下补给，过街与行包道检查 '+passage.length+' 处');
});

test('站内地面集结区的保护不影响楼上环廊和码头',()=>{
    const s=make(53);
    const loot=boxes(s);
    for(const [x,y,z] of [[-54,6,-48],[54,6,-48],[-38,6,22],[38,6,22],[0,10,-92],
                            [-49,0,99],[46,0,99]]){
        const near=a=>Math.abs(a.y-y)<.1&&distance({x,z},a)<40;
        assert(loot.some(near),'附近没有同层补给 '+key({x,y,z}));
        assert(s.enemies.some(near),'附近没有同层守卫 '+key({x,y,z}));
    }
});

test('绝境实图散群有独行者和大群，街道、地面守卫、地下和楼上都有疏密变化',t=>{
    const areas=new Map(),counts=[];
    for(let seed=1;seed<=10;seed++){
        const players=deployTeam([{id:0,role:6,hero:0,name:'近卫'}],true);
        const s=createSession(world,{players,seed,difficulty:2,surge:true});
        const groups=Map.groupBy(s.enemies,e=>e.roamer);
        assert(s.enemies.every(e=>e.hp===144));
        assert(s.v.roaming>650 && s.v.roaming<1050);
        for(const [pack,members] of groups){
            const area=!pack.patrol?'街道':pack.y< -2?'地下':pack.y<2?'地面守卫':'楼上';
            if(!areas.has(area))areas.set(area,[]);
            areas.get(area).push(members.length);
            counts.push(members.length);
        }
    }
    assert.equal(areas.size,4);
    for(const [area,sizes] of areas){
        assert(sizes.some(n=>n<=2) && sizes.some(n=>n>=8),area);
    }
    const solo=counts.filter(n=>n===1).length,large=counts.filter(n=>n>=8).length;
    assert(solo>counts.length*.15 && large>counts.length*.03);
    assert(counts.filter(n=>n===2||n===3).length<counts.length*.60);
    t.diagnostic(counts.length+' 群，独行 '+solo+'，8 只以上 '+large+'，平均每局 '+counts.reduce((a,b)=>a+b,0)/10+' 只');
});

test('整备点按种子可复现，每个街区轮换物资，散群分散并避开集结区和玩家',t=>{
    const s=make(53),copy=make(53),{v}=s;
    const snapshot=s=>[s.v.players,boxes(s),s.enemies.map(e=>[e.x,e.y,e.z,e.yaw])];
    assert.deepEqual(snapshot(s),snapshot(copy));
    assert.notDeepEqual(snapshot(s),snapshot(make(54)));
    let previous=new Set(),min=Infinity,max=0,samples=0,groupMin=Infinity,groupMax=0;
    const sites=new Map(allSites.map(a=>[key(a),a]));
    const b1=world.outposts.filter(a=>a.y< -2);
    const sectors=new Set(world.salvage.filter(a=>a.scene).map(a=>a.district));
    for(let wave=1;wave<=80;wave++){
        if(wave>1){
            v.wave=wave;v.front=wave%4;v.left=wave%5===1?115:60;
            s.economy.refresh();
            s.horde.repopulate(streetGroups(s));
        }
        const fresh=new Set(),byDistrict=new Map();
        for(const a of boxes(s)){
            const site=sites.get(key(a));
            if(!site.scene)continue;
            assert(!previous.has(key(a)) && !fresh.has(key(a)));
            fresh.add(key(a));
            byDistrict.set(site.district,(byDistrict.get(site.district)||0)+1);
        }
        previous=fresh;
        for(const zone of sectors)assert.equal(byDistrict.get(zone),2);
        const stocked=new Set(boxes(s).map(key));
        assert(b1.every(a=>stocked.has(key(a))));
        const groups=[...new Set(s.enemies.map(e=>e.roamer))];
        min=Math.min(min,v.roaming);max=Math.max(max,v.roaming);
        groupMin=Math.min(groupMin,groups.length);groupMax=Math.max(groupMax,groups.length);
        assert(groups.length>=sectors.size);
        assert(groups.filter(a=>a.y< -2).length>=.95*b1.length);
        assert.equal(v.roaming,s.enemies.length);
        assert.equal(v.alive,0);
        for(const a of groups){
            if(a.patrol)assert(world.outposts.some(b=>b.y===a.y&&b.gx===a.x&&b.gz===a.z));
            else assert(world.salvage.some(b=>(b.scene||b.district==='relief') && distance(a,b)<=15));
            const count=s.enemies.filter(e=>e.roamer===a).length;
            assert(count>=1&&count<=12);
        }
        for(const e of s.enemies){
            if(Math.abs(e.y)<2){
                assert(Math.abs(e.x)>=114 || e.z<=-110 || e.z>=25,'集结区 '+key(e));
                assert(Math.hypot(e.x,e.z-5)>=25,'核心 '+key(e));
            }
            assert(v.players.every(p=>Math.abs(p.y-e.y)>=2||distance(p,e)>=35),'贴近玩家 '+key(e));
            assert(Math.abs(s.trace(e.x,e.y+1.84,e.z,0,-1,0,2.4)-1.84)<.06,'地面 '+key(e));
            samples++;
        }
    }
    t.diagnostic(samples+' 次个体检查，'+groupMin+'–'+groupMax+' 群，'+min+'–'+max+' 名');
});
