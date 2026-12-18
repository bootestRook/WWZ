// node --test survival/tests/impact.cjs
'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {join} = require('node:path');
const source = ['catalog','wire','trace','combat'].map(name =>
    readFileSync(join(__dirname,'../sim',name+'.js'),'utf8')).join('\n');
const {GUNS,createCombat,createTrace,encodeState,decodeState} = new Function(source+
    '\nreturn {GUNS,createCombat,createTrace,encodeState,decodeState}')();

function foe(id,z=-4,hp=500,x=0) {
    return {id,x,y:0,z,yaw:Math.PI,hp,scale:1,kind:0,hit:0};
}
function fire(gun,enemies,{pitch=-.16,bot=false,surge=false,drone=false,wall}={}) {
    const p = {id:2,x:0,y:0,z:0,yaw:0,pitch,vx:0,vz:0,grounded:true,hp:100,bot,
        gun,primary:gun,ammo:GUNS[gun].mag,role:drone?7:0,skill:0,buff:0,reload:0};
    const v = {players:[p],events:[],phase:'wave',time:2,surge};
    const trace = createTrace(wall ? [{shapes:[{m:[1,0,0,0,1,0,0,0,1,0,1,wall],size:[5,3,.1]}]}] : []);
    const contacts = [];
    const s = {v,enemies,trace,clear:()=>true,rand:()=>0,emit:e=>v.events.push(e),
        horde:{
            near:(x,z,r)=>enemies.filter(e=>e.hp>0 && Math.hypot(e.x-x,e.z-z)<=r),
            damage(e,amount,p,head,direct) {
                if (direct) contacts.push([e.id,head]);
                e.hp=Math.max(0,e.hp-amount);
                e.hit=.18;
                return e.hp===0;
            }
        }};
    createCombat(s).tick(p,{fire:true,seq:73,actions:drone?['skill']:[]},1/60);
    return {shot:v.events.at(-1),v,contacts};
}

test('六种装备与电脑队友均有真实接触点，身体和头部分别标记',()=>{
    for (let gun=0;gun<6;gun++) for (const bot of [false,true]) {
        for (const head of [false,true]) {
            const {shot,contacts} = fire(gun,[foe(15,-4,1000)],{pitch:head?-.055:-.2,bot});
            assert.deepEqual([shot.pid,shot.seq,shot.gun,shot.hit,shot.head],[2,73,gun,true,head]);
            assert.equal(shot.impacts.length,5);
            const [id,x,y,z,bits] = shot.impacts;
            assert.equal(id,15);
            assert.equal(bits&3,Number(head));
            assert.equal(bits>>2,contacts.length);
            assert(contacts.length>0 && contacts.length<=GUNS[gun].pellets);
            if (!head) assert.equal(contacts.length,GUNS[gun].pellets);
            assert(z>-400 && z<-315 && Math.abs(x)<32 && y>0 && y<175);
            if (GUNS[gun].pellets===1)
                assert.deepEqual([x,y,z],[shot.tx,shot.ty,shot.tz].map(n=>Math.round(n*100)));
        }
    }
});

test('散射按目标合并，后来的头部优先，后续身体致死保留头部接触点',()=>{
    // Offset the second actor to catch an outer pellet, not penetration.
    const {shot,contacts,v} = fire(2,[foe(12,-5,40),foe(19,-5,200,.42)],{pitch:Math.atan2(-.45,5)});
    assert.deepEqual(v.events.map(e=>e.type),['reload','shot']);
    const a = contacts.filter(([id])=>id===12);
    const b = contacts.filter(([id])=>id===19);
    assert.deepEqual(a.map(hit=>hit[1]),[false,true,false]);
    assert(b.length>0 && b.every(hit=>!hit[1]));
    const points = shot.impacts;
    assert.equal(points.length,10);
    assert.deepEqual([points[0],points[4],points[5],points[9]],[12,(a.length<<2)|3,19,b.length<<2]);
    assert(points[2]>100*shot.ty && points[6]>points[1]);
});

test('穿过多个目标按接触次序记录，网络快照保留死者位置及逐个标志',()=>{
    const enemies = [foe(4,-10),foe(100003,-4,50),foe(3,-8),foe(5,-12),foe(2,-6)];
    const {shot,v} = fire(3,enemies,{pitch:-.09});
    assert.deepEqual(shot.impacts,[
        100003,0,135,-349,7, 2,0,116,-558,4, 3,0,98,-758,4, 4,0,80,-958,4
    ]);
    const live=enemies.filter(e=>e.hp>0);
    assert.equal(live.length,4);
    const packet=encodeState(v,live);
    const copy=decodeState(packet);
    assert.deepEqual(copy.v.events,v.events);
    assert.equal(copy.actors.length,40);
});

test('空射、墙后目标和设备不生成射击接触点，连锁不冒充直接击杀',()=>{
    for (const {shot} of [fire(2,[]),fire(0,[foe(7)],{wall:-2})]) {
        assert(!shot.hit && !('impacts' in shot));
    }
    const {shot,v} = fire(3,[foe(1),foe(2,-7)],{wall:-5,drone:true});
    assert(v.events.some(e=>e.drone && e.hit && !('impacts' in e)));
    assert.equal(shot.impacts.length,5);
    assert.equal(shot.impacts[0],1);
    const crowd=[foe(33,-4,90),foe(34,-4,20,2),foe(35,-4,90,-2)];
    const surge=fire(5,crowd,{surge:true});
    assert(surge.v.events.some(e=>e.type==='pulse'));
    assert.deepEqual(crowd.map(e=>e.hp),[64,0,42]);
    assert.deepEqual(surge.shot.impacts,[33,0,108,-359,4]);
});

test('千人潮与散群混在一起时，散群不能发起或接收脉冲',()=>{
    for(const fromStreet of [true,false]){
        const first=foe(1,-4,144), runner=foe(2,-4,90,2), guard=foe(3,-4,144,-2);
        guard.roamer={};
        if(fromStreet)first.roamer=guard.roamer;
        const {v}=fire(1,[first,runner,guard],{surge:true});
        assert.deepEqual([first.hp,runner.hp,guard.hp],[120,fromStreet?90:42,144]);
        assert.equal(v.events.some(e=>e.type==='pulse'),!fromStreet);
    }
});

const buildEffects=new Function(source+'\n'+readFileSync(join(__dirname,'../render/impacts.js'),'utf8')+
    '\nreturn createImpactEffects')();
function surface(x,y,z,...size) {
    return {shapes:[{m:[1,0,0,0,1,0,0,0,1,x,y,z],size}]};
}
function layer(objects) {
    const cam={x:0,y:1.66,z:0},sprites=[];
    const fx=buildEffects(objects,(...sprite)=>sprites.push(sprite));
    return {
        reset:fx.reset,
        add:(e,id=1)=>fx.add({...e,id,t:1},1,cam,2),
        at(t,visible=true){
            sprites.length=0;
            fx.draw(1+t,cam,()=>visible);
            assert(sprites.every(s=>s.every(Number.isFinite)));
            return sprites.slice();
        }
    };
}
test('枪械与近战命中飞溅可重现，摄像机外不绘制，远处与近处独立消散',()=>{
    const signatures=new Set();
    for(let gun=0;gun<GUNS.length;gun++){
        const {shot}=fire(gun,[foe(1,GUNS[gun].melee?-1.4:-4,1000)]);
        const fx=layer([]);
        fx.add(shot);
        const visible=fx.at(.063);
        assert.deepEqual(fx.at(.063,false),[]);
        assert(visible.filter(s=>s[11]===4).length>=10);
        assert.equal(visible.filter(s=>s[11]===5).length,2);
        signatures.add(JSON.stringify(visible));
        assert.deepEqual(fx.at(1),[]);
        fx.reset();fx.add(shot);
        assert.deepEqual(fx.at(.063),visible);
        fx.reset();
        assert.deepEqual(fx.at(.063),[]);
        fx.add({...shot,impacts:[1,0,100,-19000,4]});
        assert.deepEqual(fx.at(.063),[]);
    }
    assert.equal(signatures.size,GUNS.length);
});

test('命中痕迹贴合楼板和墙面，跳过玻璃、网和窄边，重开与长局有上限',()=>{
    const {shot}=fire(0,[foe(1)]);
    const floor=surface(0,-.1,-4,12,.2,12),wall=surface(0,1,-5,8,4,.2);
    const fx=layer([floor,wall]);
    fx.add(shot);
    const marks=fx.at(1);
    assert.equal(marks.length,2);
    assert(marks.every(s=>s[11]===6));
    assert(marks.some(s=>s[1]>.001&&s[1]<.02));
    assert(marks.some(s=>Math.abs(s[2]+4.9)<.03));
    assert.deepEqual(fx.at(13),[]);
    for(let id=0;id<300;id++)fx.add(shot,id);
    assert.equal(fx.at(1).length,128);
    fx.reset();
    assert.deepEqual(fx.at(1),[]);
    const thin=layer([{...wall,mat:'glass'},{...wall,mesh:'EvacNet'},surface(0,1,-5,.025,3,.1)]);
    thin.add(shot);
    assert.deepEqual(thin.at(1),[]);
});
