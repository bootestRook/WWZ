// node --test survival/tests/scars.cjs
'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const createScars=new Function(readFileSync(join(__dirname,'../render/scars.js'),'utf8')+
    '\nreturn createScars')();
const eye={x:0,y:1.6,z:0};
const identity=[1,0,0,0,1,0,0,0,1,0,0,0];
function fixture(objects=[],meshes={},patch=()=>null){
    const sprites=[];
    const layer=createScars(objects,(...sprite)=>sprites.push(sprite),meshes,patch);
    let id=0;
    return {
        reset:layer.reset,
        hit(type,index=0,broken=0,props={}){
            const event={type:'shot',...eye,id:++id,pid:2,t:1,gun:0,
                surface:[0,1,-4,0,0,1,type,index,broken],...props};
            layer.add(event,event.t,eye,2);
        },
        draw(t,broken=[],visible=true){
            sprites.length=0;
            layer.draw(t,eye,()=>visible,broken);
            assert(sprites.every(s=>s.every(Number.isFinite)));
            return sprites.slice();
        }
    };
}
const kind=n=>sprite=>sprite[11]===n;

test('墙面、路面、木头、金属、玻璃与垃圾有不同的持久痕迹，粒子按材质衰减',()=>{
    const results=new Set();
    for(const type of ['stone','ground','wood','metal','glass','trash']){
        const effects=fixture();
        effects.hit(type);
        const first=effects.draw(1.04);
        assert(first.some(kind(type==='metal'?2:type==='glass'?17:15)));
        assert.deepEqual(effects.draw(1.05,[],false),[]);
        const marks=effects.draw(200);
        assert.equal(marks.length,1);
        assert(marks[0][2]>-4&&marks[0][2]<-3.99);
        results.add(marks[0][3]);
        const repeat=fixture();
        repeat.hit(type);
        assert.deepEqual(repeat.draw(1.04),first);
    }
    assert.equal(results.size,6);
});
test('直接击碎、爆炸溅射和联机丢帧后清除原弹孔，重开不保留上局状态',()=>{
    const effects=fixture();
    for(let i=0;i<4;i++)effects.hit('glass',i);
    effects.hit('glass',0,1,{blast:[0,1,-4,2],shards:[[0,1,-4,'glass',0],[1,1,-4,'glass',1]]});
    assert(effects.draw(1.04).some(kind(17)));
    assert.equal(effects.draw(2).length,2);
    assert.equal(effects.draw(2.1,[0,1,2]).length,1);
    effects.reset();
    assert.deepEqual(effects.draw(1),[]);
    effects.hit('glass',1);
    assert(effects.draw(2).some(kind(11)));
});
test('近爆留下更大的焦痕，开凿后不会在真实孔洞上悬挂旧贴花',()=>{
    const effects=fixture();
    effects.hit('stone',0);
    effects.hit('stone',1,0,{blast:[0,1,-4,2.5]});
    const [hole,char]=effects.draw(2);
    assert.equal(hole[11],10);
    assert.equal(char[11],14);
    assert(char[4]>hole[4]*4);
    effects.hit('stone',0,0,{cut:true,blast:[0,1,-4,1.8]});
    assert.deepEqual(effects.draw(3),[char]);
});
test('斜面基向量与法线垂直，近边收缩，路面命中沿射线重投影到漆面',()=>{
    const n=[.36,.48,.8],wall={size:[.068,4,.1],m:[...identity.slice(0,9),0,1,-4.05]};
    const effects=fixture([wall,{mat:'marking',mesh:'stripe',m:identity}],{
        stripe:{v:[-1,.024,-5, 1,.024,-5, 0,.024,-2],i:[0,1,2]}
    });
    effects.hit('metal');
    effects.hit('glass',2,0,{surface:[0,1,-4,...n,'glass',2,0]});
    effects.hit('ground',3,0,{surface:[0,0,-4,0,1,0,'ground',3,0]});
    const [mark,slope,street]=effects.draw(2);
    assert(mark[4]<=.034);
    for(const off of [4,8])assert(Math.abs(n.reduce((v,k,i)=>v+k*slope[off+i],0))<1e-7);
    assert(street[1]>.024&&street[1]<.030);
    assert(Math.abs(street[2]-(-4+.024*4/eye.y))<1e-7);
});
test('密集射击不会占满共享透明实例池',()=>{
    const effects=fixture();
    for(let i=0;i<300;i++)effects.hit('stone',i);
    for(let i=0;i<300;i++)effects.hit('trash',i+300,1);
    assert(effects.draw(1.02).length<=128+22*26);
    assert.equal(effects.draw(2).length,128);
});
test('倾斜车窗边缘击中时，星裂半径收在窗框内',()=>{
    const m=[1,0,0,0,.8,-.6,0,.6,.8,0,1,-4];
    const window={mesh:'pane',fragile:'glass',m};
    const pane={v:[-.6,-.25,0,.6,-.25,0,.6,.25,0,-.6,.25,0]};
    const effects=fixture([window],{pane});
    effects.hit('glass',0,0,{surface:[0,1+.8*.19,-4+.6*.19,0,-.6,.8,'glass',0,0]});
    const [mark]=effects.draw(2);
    assert(Math.abs(mark[13]-.06)<1e-6);
});
test('只有实际支撑的断口下方会残留碎石与玻璃，重开清除',()=>{
    const effects=fixture([],{},(x,y,z,nx,ny,nz,limit,r,seed)=>
        ({x,y:.014,z,ax:r,ay:0,az:0,bx:0,by:0,bz:r,seed}));
    effects.hit('stone',0,0,{cut:true,blast:[0,1,-4,1.8]});
    effects.hit('glass',1,1);
    assert.equal(effects.draw(1.04).filter(kind(10)).length,0);
    const debris=effects.draw(3);
    assert.equal(debris.length,4);
    assert.equal(debris.filter(s=>s[14]===-2).length,1);
    assert(debris.every(s=>s[1]===.014&&s[14]<0));
    effects.reset();
    assert.deepEqual(effects.draw(4),[]);
});
