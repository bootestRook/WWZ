// Build first. Exercise the actual simulation and navigation rows shipped
// together to solo clients and the LAN host.
'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {gunzipSync}=require('node:zlib');
const {join}=require('node:path');
const html=readFileSync(process.env.GAME_FILE||join(__dirname,'../../dist/断潮.html'),'utf8');
const unpack=id=>gunzipSync(Buffer.from(html.split('id="'+id+'"')[1].split('>')[1].split('<')[0],'base64')).toString('utf8');
const world=JSON.parse(unpack('scene'));
const {createSession,createPursuit,pursuitPassage}=new Function(unpack('sim')+'\nreturn {createSession,createPursuit,pursuitPassage}')();
const game=()=>createSession(world,{seed:3918,players:[{id:0,name:'甲',hero:0,role:0}]});
const feet=([x,y,z])=>({x,y:y+.00001,z,grounded:true});

test('西北二层庭院：原生守怪听到枪声后经北侧连廊绕过断口并击中玩家',t=>{
    const s=game(),p=s.v.players[0];
    assert(world.navigation.length>0);
    Object.assign(p,feet([-220.7,4.5,-367.7]));
    const pack=s.enemies.filter(e=>e.roamer.x===-199.6 && e.roamer.z===-367);
    assert(pack.length>0);
    assert(pack.every(e=>s.clear(e,p) && !pursuitPassage(s,e,p)));
    s.emit({type:'shot',pid:p.id,hit:false});
    const locked=new Set(),crossed=new Set();
    for(let i=0;i<900 && p.hp===100;i++){
        s.step();
        for(const e of pack){
            if(e.target===p)locked.add(e);
            if(locked.has(e))assert.equal(e.target,p);
            assert(e.grounded && Math.abs(e.y-4.5)<.05);
            if(e.x< -203 && e.x> -209 && e.z< -380)crossed.add(e);
        }
    }
    assert.equal(locked.size,pack.length);
    assert.equal(crossed.size,pack.length);
    assert(p.hp<100 && pack.some(e=>Math.hypot(e.x-p.x,e.z-p.z)<2.1));
    t.diagnostic('首次命中 '+s.v.time.toFixed(2)+' 秒');
});

// Isolate path following after detection. The ground directly below the
// gallery is another walkable floor, not a connection to the gallery.
function chase(s,from,to) {
    const p=s.v.players[0],start=feet(from);
    s.horde.repopulate([]);
    Object.assign(p,{x:0,y:0,z:55,hp:100,shield:0});
    s.horde.repopulate([{...start,count:1}]);
    const [e]=s.enemies;
    Object.assign(e,{...start,target:p,trail:from.slice()});
    Object.assign(p,feet(to));
    assert(!pursuitPassage(s,e,p));
    return e;
}
function tick(s) {
    s.v.time+=1/60;
    s.horde.tickRoam(1/60);
}
test('地面锁定后发射钩锁，普通感染者追上售票亭、民居、医院塔楼及工地屋顶',t=>{
    const s=game(),p=s.v.players[0];
    for(const [name,x,z,yaw,anchors,u,w,levels] of [
        ['售票亭',-21,-49.5,Math.PI/2,[[-32,2.7]],-28,-49.5,[3.2]],
        ['民居',-420,-495,0,[[-506,8.5]],-420,-501,[9]],
        ['医院',107,-512,Math.PI/2,[[96,24],[96,38.5]],101,-512,[39]],
        ['工地',362,-388,0,[[-400,11.7],[-424,29.7],[-428,44.5]],362,-396,[12,24,30,45]]
    ]){
        s.horde.repopulate([]);
        const start=feet([u,0,w]);
        Object.assign(p,feet([0,0,8]));
        s.horde.repopulate([{...start,count:1}]);
        const [e]=s.enemies;
        Object.assign(e,start,{yaw:yaw+Math.PI,strollAt:1e6});
        Object.assign(p,feet([x,0,z]),{hp:100,shield:0,yaw,pitch:0,vx:0,vy:0,vz:0});
        s.v.left=180;
        for(let i=0;i<12;i++)s.step();
        assert.equal(e.target,p);
        assert.equal(e.kind,0);
        const time=s.v.time,landed=[];
        let next=0,wait=0;
        for(let i=0;i<2400 && p.hp===100;i++){
            const {x,y,z,mantle}=e;
            if(next<anchors.length&&!p.hook&&!wait){
                const [face,height]=anchors[next++];
                const pitch=Math.atan2(height-p.y-1.66,(yaw?p.x:p.z)-face);
                s.step({0:{actions:['hook'],pitch}});
                assert(p.hook,name);
                wait=22;
            }else{
                if(!p.hook&&wait)wait--;
                s.step();
            }
            if(i===260)assert(p.grounded && Math.abs(p.y-levels.at(-1))<.02,name);
            assert.equal(e.target,p);
            assert(Math.hypot(e.x-x,e.y-y,e.z-z)<.22,'不允许瞬移');
            if(mantle){
                const probe={x:e.x,y:e.y,z:e.z,grounded:false,vx:0,vy:0,vz:0};
                s.motion.integrate(probe,1,false);
                assert(Math.hypot(e.x-probe.x,e.y-probe.y,e.z-probe.z)<.015,'不可穿过墙面或楼板');
                if(!e.mantle)landed.push(Math.round(e.y*10)/10);
            }
        }
        assert.deepEqual(landed,levels);
        assert(p.hp<100 && e.grounded && Math.abs(p.y-e.y)<.02 && s.clear(e,p));
        t.diagnostic(name+'首次命中 '+(s.v.time-time).toFixed(2)+' 秒');
    }
});

test('玩家先占据没有同层出口的屋顶，增援仍从固定出口出发并爬上来攻击',()=>{
    const s=game(),p=s.v.players[0],reinforce=createPursuit(s);
    s.horde.repopulate([]);
    Object.assign(p,feet([94,39,-512]),{shield:0});
    reinforce();
    assert(s.enemies.length>0 && s.enemies.every(e=>e.pursuer && e.exit && e.exit.y<1 &&
        world.entrances.some(a=>Math.hypot(a.x-e.exit.x,a.y-e.exit.y,a.z-e.exit.z)<.43)));
    for(let i=0;i<2100 && p.hp===100;i++){
        tick(s);
        reinforce();
    }
    assert(p.hp<100 && s.enemies.some(e=>e.grounded && Math.abs(e.y-p.y)<.01));
});
test('玩家在攀爬途中换到街上，追兵能离开医院高塔继续追击',()=>{
    const s=game(),p=s.v.players[0];
    const e=chase(s,[101,0,-512],[94,39,-512]);
    let left=false,landed=false;
    for(let i=0;i<1500 && p.hp===100;i++){
        tick(s);
        assert.equal(e.target,p);
        if(!left && e.y>20){
            Object.assign(p,feet([107,0,-512]));
            left=true;
        }
        if(e.y>38.9 && e.grounded)landed=true;
    }
    assert(left && landed && e.grounded && e.y<.05 && p.hp<100);
});
test('行包道三层重叠、核心、玻璃、断桥上下层均可双向追到',()=>{
    const s=game(),p=s.v.players[0];
    for(const [a,b,minY,limit] of [
        [[-56,-6,-24],[-56,6,-24],-6,1800],
        [[0,0,0],[0,0,10],0,300],
        [[-37,0,-55],[-37,0,-44],0,480],
        [[-16,0,-300],[-10,0,-255],0,1100],
        [[-50,12,-296],[32,12,-296],6,11000]
    ])for(const [from,to] of [[a,b],[b,a]]){
        const e=chase(s,from,to);
        for(let i=0;i<limit && p.hp===100;i++){
            const {x,y,z}=e;
            tick(s);
            assert.equal(e.target,p);
            assert(e.y>=minY-.1 && Math.hypot(e.x-x,e.y-y,e.z-z)<.25);
        }
        assert(p.hp<100,'未接敌 '+from+' → '+to);
    }
});
test('售票亭隔墙开洞后改走近路，其他房间仍需绕行',()=>{
    for(const cut of [true,false]){
        const s=game(),p=s.v.players[0];
        const e=chase(s,[-53.61,0,-57.5],[-53.61,0,-65]);
        for(let i=0;i<10;i++)tick(s);
        assert(e.nav.path?.length);
        if(cut){
            const id=world.objects.findIndex(o=>o.id==='Terminal/Wall_0022');
            const point=[-53.61,1.05,-62];
            s.breach.hit(id,point,{gun:2,blast:[...point,3.2]});
            assert.equal(s.v.cuts.length,5);
        }
        let lateral=0;
        for(let i=0;i<500 && p.hp===100;i++){
            tick(s);
            lateral=Math.max(lateral,Math.abs(e.x-p.x));
        }
        assert(p.hp<100);
        assert(cut ? lateral<1.5 : lateral>4);
    }
});
