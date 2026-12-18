'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const source=['sim/catalog','render/abilities']
    .map(file=>readFileSync(join(__dirname,'..',file+'.js'),'utf8')).join('\n');
const {createAbilityEffects,HOOK,ROLES}=new Function(source+
    '\nreturn {createAbilityEffects,HOOK,ROLES}')();
const cam={x:0,y:1.66,z:0,yaw:0,pitch:0,fov:1.1};
const player={id:1,x:0,y:0,z:0,hp:100,yaw:0,pitch:0};
const cast={t:0,x:0,y:0,z:0,pid:1};
const team=[player,{...player,id:2,x:4,z:-8}];
function layer(){
    const calls=[];
    const record=(...args)=>calls.push(args);
    const draw=createAbilityEffects(record,record,record,ROLES.map(r=>parseInt(r.color.slice(1),16)));
    function frame(time,state={},camera=cam,self=1){
        calls.length=0;
        draw.draw({time,players:team,fields:[],items:[],...state},camera,self,()=>true);
        assert(calls.flat(2).every(Number.isFinite));
        return calls.slice();
    }
    return {...draw,frame};
}
test('八职业技能按施放者与队员展开，效果保持确定且结束后清除',()=>{
    const fx=layer(),shapes=new Set();
    for(let role=0;role<8;role++){
        if(role!==6)fx.add(Object.freeze({...cast,type:'skill',role}));
        if(role===4)fx.add({...cast,type:'blast',role,radius:8,z:-12});
        if(role===6)fx.add({...cast,type:'blast',role,radius:6,y:1});
        const image=fx.frame(.23);
        assert(image.length>1);
        assert.deepEqual(image,fx.frame(.23));
        shapes.add(JSON.stringify(image));
        if(role===1||role===2)assert.equal(image.length,2*fx.frame(.23,{players:[player]}).length);
        assert.deepEqual(fx.frame(1),[]);
    }
    assert.equal(shapes.size,8);
});
test('震荡投射与破围按职业分流，扩大的冲击圈遵循施放时半径',()=>{
    const fx=layer();
    function rings(role,radius,time){
        fx.reset();
        fx.add({...cast,type:'blast',role,radius,y:1,z:role===4?-12:0});
        return fx.frame(time).filter(a=>a[11]===-3);
    }
    const [small]=rings(4,8,.36),[large]=rings(4,13,.36);
    assert(Math.abs(large[4]/small[4]-13/8)<1e-6);
    assert.deepEqual(rings(4,8,.54),[]);
    for(const radius of [6,8,10]){
        const [floor,arc]=rings(6,radius,.54);
        assert.deepEqual([floor[1],floor[4]],[.12,radius]);
        assert.equal(arc[4],radius*.91);
    }
});
test('光矛横贯路线扩大光束和光环，第一人称与队友的显示范围一致',()=>{
    const fx=layer(),widths=[];
    for(const radius of [2.5,4.5]){
        fx.add({...cast,type:'ult',hero:0,y:1.66,tx:0,ty:1.66,tz:-100,radius});
        for(const id of [1,2]){
            const image=fx.frame(0,{},cam,id);
            const rings=image.filter(a=>a[11]===-3);
            assert.equal(Math.max(...rings.map(a=>a[4])),radius);
            widths.push(image[0][8]);
        }
        fx.reset();
    }
    assert(widths[0]===widths[1]&&widths[2]===widths[3]&&widths[2]>widths[0]);
});
test('光矛与星轨终点匹配权威坐标，生命方舟覆盖倒地者，切局不留光迹',()=>{
    const fx=layer();
    const hits=Array.from({length:85},(_,i)=>[(i%8)-4,1,-Math.floor(i/8)-10]).flat();
    const beamEnd=a=>a.slice(0,3).map((v,i)=>v+a[4+i]);
    fx.add({...cast,type:'ult',hero:0,y:1.66,tx:-3,ty:16,tz:-4,radius:2.5});
    assert.deepEqual(beamEnd(fx.frame(.24)[0]).map(Math.round),[-3,16,-4]);
    fx.reset();
    assert.deepEqual(fx.frame(.26),[]);
    fx.add({...cast,type:'ult',hero:3,y:1.66,hits});
    const beams=fx.frame(.47).filter(a=>a[11]===-2).map(beamEnd);
    for(let i=0;i<hits.length;i+=3){
        assert(beams.some(pt=>pt.every((v,j)=>Math.abs(v-hits[i+j])<1e-6)));
    }
    fx.reset();
    fx.add({...cast,type:'ult',hero:1});
    const down={...team[1],hp:0,down:8};
    const image=fx.frame(1.1,{players:[player,down]});
    assert(image.some(a=>a[11]===-4&&a[2]<-4));
    assert.deepEqual(fx.frame(1.5),[]);
});
test('电场靠快照续播，起止与半秒脉冲遵守主机时间',()=>{
    const fx=layer(),state={fields:[{pid:1,x:3,y:1,z:-14,start:3,end:12,radius:11}]};
    assert.deepEqual(fx.frame(2.9,state),[]);
    const pulse=fx.frame(7.5,state),between=fx.frame(7.79,state);
    assert(pulse.length>between.length&&between.length>0);
    assert.deepEqual(fx.frame(12,state),[]);
    Object.assign(state.fields[0],{radius:18,end:23});
    assert.equal(fx.frame(22.5,state)[0][4],18/.94);
    assert.deepEqual(fx.frame(23,state),[]);
});
test('钩索端点在移动和开镜时仍与锚点重合，松开后立即消失',()=>{
    const fx=layer(),hook={x:3,y:15,z:-22};
    const p={...player,hook,hookAge:.3};
    for(const self of [1,2]){
        const [rope]=fx.frame(.3,{players:[p]},{...cam,x:1,yaw:.31,pitch:.68,fov:.53},self);
        assert.equal(rope[11],-2);
        for(const [i,axis] of ['x','y','z'].entries())assert(Math.abs(rope[i]+rope[i+4]-hook[axis])<1e-6);
    }
    assert.deepEqual(fx.frame(.4),[]);
});
test('打空沿准星伸出再回收，没有挂点光环，自己与队友都可见',()=>{
    const fx=layer(),hookMiss={x:0,y:1.66,z:-HOOK.range};
    for(const self of [1,2]){
        function reach(hookAge){
            const draws=fx.frame(hookAge,{players:[{...player,hookMiss,hookAge}]},cam,self);
            assert.deepEqual(draws.map(a=>a[11]),[-2,-5]);
            return -(draws[0][2]+draws[0][6]);
        }
        assert(reach(.05)>reach(.01));
        assert(Math.abs(reach(.12)-HOOK.range)<1e-6);
        assert(reach(.27)<reach(.18)&&reach(.18)<HOOK.range);
    }
});
