'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const source=['sim/trace','render/impacts','render/ordnance']
    .map(name=>readFileSync(join(__dirname,'..',name+'.js'),'utf8')).join('\n');
const {createOrdnance,createImpactEffects}=new Function(source+
    '\nreturn {createOrdnance,createImpactEffects}')();

const shot={type:'shot',id:7,t:12,pid:2,gun:2,x:0,y:1.66,z:0,tx:0,ty:1,tz:-5};
const camera={x:0,y:1.66,z:0,yaw:0,pitch:0,fov:1.07,muzzle:[.25,-.3]};
function box(y,z,w,h,d){
    return {shapes:[{m:[1,0,0,0,1,0,0,0,1,0,y,z],size:[w,h,d]}]};
}
function layer(objects,event){
    const sprites=[],trails=[];
    const patch=createImpactEffects(objects,()=>{}).patch;
    const rounds=createOrdnance((...s)=>sprites.push(s),()=>{},(...v)=>trails.push(v),patch);
    const e=rounds.prepare(Object.freeze(event),12.07);
    assert.equal(event.t,12);
    assert(e.t>12.05);
    return (age,visible=true,cam=camera)=>{
        sprites.length=trails.length=0;
        rounds.draw(e,age,cam,shot.pid,new Map(),()=>visible);
        assert(sprites.flat().every(Number.isFinite));
        assert(trails.flat(2).every(Number.isFinite));
        return {sprites:sprites.slice(),trails:trails.slice()};
    };
}

test('六把枪各自的曳光，空射不生成火球，穿透弹沿实际命中点继续',()=>{
    const signatures=new Set();
    for(let gun=0;gun<6;gun++){
        const draw=layer([],{...shot,gun});
        const frame=draw(.025);
        signatures.add(JSON.stringify(frame.trails));
        assert.equal(frame.sprites.length,0);
        assert.equal(draw(.21).trails.length,0);
    }
    assert.equal(signatures.size,6);
    const impacts=[1,0,100,-500,4,2,0,87,-700,4,3,0,61,-900,4];
    const {trails}=layer([],{...shot,gun:3,impacts})(.022);
    assert.deepEqual(trails[2].slice(0,2),[[0,.87,-7],[0,.61,-9]]);
});

test('腰射和开镜都从画面里的枪口出发，俯仰转向不改变投影',()=>{
    const draw=layer([],shot);
    for(const [fov,muzzle] of [[1.23,[.27,-.36]],[.54,[0,-.22]]]){
        const yaw=2.17,pitch=-.51;
        const [x,y,z]=draw(.011,true,{...camera,fov,muzzle,yaw,pitch}).trails[0][0];
        const right=x*Math.cos(yaw)-z*Math.sin(yaw);
        const flat=-x*Math.sin(yaw)-z*Math.cos(yaw);
        const up=(y-camera.y)*Math.cos(pitch)-flat*Math.sin(pitch);
        const depth=flat*Math.cos(pitch)+(y-camera.y)*Math.sin(pitch);
        const scale=depth*Math.tan(fov/2);
        assert(Math.abs(right/scale-muzzle[0])<1e-6);
        assert(Math.abs(up/scale-muzzle[1])<1e-6);
    }
});

test('爆心随升级放大，真实支撑面只生成一道冲击波，余烟和碎片按阶段消散',()=>{
    const floor=box(-.1,-5,10,.2,10);
    let size=0;
    for(const r of [1.8,2.5,3.2]){
        const draw=layer([floor],{...shot,blast:[0,1,-5,r]});
        const initial=draw(.06);
        assert.deepEqual(initial,draw(.06));
        assert(initial.trails.length>8 && initial.sprites.some(s=>s[11]===9));
        const front=initial.sprites.filter(s=>s[11]===8);
        assert.equal(front.length,1);
        const m=front[0];
        assert(m[1]>0 && m[1]<.02);
        const radius=Math.hypot(m[4],m[6]);
        assert(radius>size);
        size=radius;
        const smoke=draw(.54);
        assert(smoke.sprites.length && smoke.sprites.every(s=>s[11]===7));
        assert.deepEqual(draw(.4,false),{trails:[],sprites:[]});
        assert.deepEqual(draw(.66),{trails:[],sprites:[]});
    }
});

test('墙面冲击波贴在实际接触面，空中爆炸和无支撑的窄边跳过贴面绘制',()=>{
    const event={...shot,blast:[0,1,-5,1.8],surface:[0,1,-5,0,0,1,'stone',0,0]};
    const wave=objects=>layer(objects,event)(.09).sprites.filter(s=>s[11]===8);
    const [m]=wave([box(1,-5.1,6,6,.2)]);
    assert(m[2]>-5&&m[2]<-4.98);
    assert.equal(wave([]).length,0);
    assert.equal(wave([box(1,-5.1,.03,6,.2)]).length,0);
});
