// node --test survival/tests/mantle.cjs
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {gunzipSync}=require('node:zlib');
const {join}=require('node:path');
const read=name=>readFileSync(join(__dirname,'../..',name),'utf8');
const source=['cpu/motion','cpu/rush','survival/sim/trace','survival/sim/catalog',
    'survival/sim/lanes','survival/sim/pursuit','survival/sim/navigation','survival/sim/horde'].map(file=>read(file+'.js')).join('\n');
const {createHorde,createLanes,createTrace,createMotion}=new Function(source+
    '\nreturn {createHorde,createLanes,createTrace,createMotion}')();

function box(x,y,z,w,h,d) {
    return {shapes:[{m:[1,0,0,0,1,0,0,0,1,x,y,z],size:[w,h,d]}]};
}
const floor=box(0,-.5,0,30,1,30);
const wall=box(0,.6,0,8,1.2,.2);

function pursuit(objects,kind=0,start=[0,0,-3],end=[0,0,3]){
    const [x,y,z]=start,p={id:0,hp:100,x:end[0],y:end[1],z:end[2]};
    const v={time:0,phase:'wave',wave:1,difficulty:0,players:[p]};
    const trace=createTrace(objects),motion=createMotion(objects),events=[];
    const s={v,trace,motion,lanes:createLanes(),enemies:[],rand:()=>.5,
        clear:(a,b)=>trace(a.x,a.y+1.05,a.z,b.x-a.x,b.y-a.y,b.z-a.z,1)>.99,
        hurt(q,n){q.hp-=n;},emit(a){events.push(a);},economy:{block:()=>1}};
    const horde=createHorde(s);
    horde.burst(1);
    const e=s.enemies[0];
    Object.assign(e,{x,y:y+.04,z,kind,side:0});
    motion.step(e,1/60,0,0,false,false);
    const origin=[e.x,e.y,e.z];
    horde.damage(e,1,p,false,true);
    const seen=new Set();
    function step(){
        v.time+=1/60;
        horde.tick(1/60);
        seen.add(Math.floor(e.action));
        const body={x:e.x,y:e.y,z:e.z,yaw:0,vy:19.5/60,grounded:false};
        motion.step(body,1/60,0,0,false,false);
        assert(Math.hypot(e.x-body.x,e.y-body.y,e.z-body.z)<.02,
            '碰撞体穿入障碍 '+[e.x,e.y,e.z].map(a=>a.toFixed(2)).join(','));
    }
    function roundTrip(climbs=1){
        assert.equal(e.target,p);
        for(let i=0;i<600 && p.hp===100;i++) step();
        assert.ok(seen.has(1)&&seen.has(2),'应当出现攀爬和翻越动作');
        assert.equal(events.filter(a=>a.type==='threat'&&a.kind===5).length,climbs);
        assert(p.hp<100 && e.grounded,'落地后继续追击并攻击');
        p.hp=0;
        for(let i=0;i<600 && e.trail;i++) step();
        assert.equal(e.trail,null);
        assert(Math.hypot(e.x-origin[0],e.y-origin[1],e.z-origin[2])<.03);
    }
    return {e,p,step,roundTrip};
}

test('追击时翻过矮墙、间隔横杆，失去目标后沿原路回撤',()=>{
    pursuit([floor,wall]).roundTrip();
    pursuit([floor,box(0,.49,0,8,.055,.055),box(0,1.09,0,8,.055,.055)]).roundTrip();
});

test('普通感染者和攀行者都能锁定台边玩家，爬上高台并原路回撤',()=>{
    for(const kind of [0,5]){
        const h=9;
        const {e,p,step,roundTrip}=pursuit([floor,box(0,h/2,4,10,h,8)],kind,[0,0,-4],[0,h,.15]);
        assert.equal(e.target,p);
        for(let i=0;i<400 && e.y<h;i++){
            step();
            if(e.y>h-1)assert(Math.hypot(e.x-p.x,e.z-p.z)>.66);
        }
        assert(e.y>=h);
        roundTrip();
    }
});

test('躲进高台内侧不会被隔板发现，锁定后能借雨棚分段上攀并越过女儿墙',()=>{
    const objects=[floor,box(0,4,4,10,8,8),box(0,2.35,-1,3,.3,2),
        box(0,8.25,.1,10,.5,.2)];
    assert.equal(pursuit(objects,0,[0,0,-5],[0,8,3]).e.target,null);
    const {p,roundTrip}=pursuit(objects,0,[0,0,-5],[0,0,-3]);
    Object.assign(p,{y:8,z:3});
    roundTrip(2);
});

test('追兵在架空台面正下方时先走到外沿，不能穿过楼板',()=>{
    const {p,roundTrip}=pursuit([floor,box(0,6.85,3,10,.3,8)],0,[0,0,3],[0,0,1]);
    Object.assign(p,{y:7,z:3});
    roundTrip();
});

test('低顶、侧向障碍和落点悬空都阻止越墙',()=>{
    const cliff=box(0,-.5,-5,10,1,10);
    for(const objects of [[floor,wall,box(0,2.4,0,4,.2,4)],
        [floor,wall,box(.29,2.4,0,.2,.2,4)],[cliff,wall]]) {
        const {e,p,step}=pursuit(objects);
        for(let i=0;i<130;i++) {
            step();
            assert(!e.mantle && e.y<.01);
            if (Math.abs(e.z)<.1) assert(Math.abs(e.x)>4.34,'不能从受阻的墙段穿过');
            if (objects[0]===cliff) assert(e.z<0 && e.grounded);
        }
        assert.equal(p.hp,100);
    }
});

test('百货中庭坡顶实景护栏可以双向翻越并原路撤回',()=>{
    const scene=read('dist/断潮.html').split('id="scene"')[1].split('>')[1].split('<')[0];
    const {objects}=JSON.parse(gunzipSync(Buffer.from(scene,'base64')));
    const a=[276,2.5,-223], b=[276,3,-219];
    pursuit(objects,0,a,b).roundTrip();
    pursuit(objects,0,b,a).roundTrip();
});
