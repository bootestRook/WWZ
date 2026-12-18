// node --test survival/tests/vitals.cjs
'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync,readdirSync}=require('node:fs');
const {join}=require('node:path');
const scripts=readdirSync(join(__dirname,'../sim')).filter(f=>f.endsWith('.js'));
const source=['../../cpu/motion.js','../../cpu/rush.js','../../cpu/voxels.js',...scripts.map(f=>'../sim/'+f)]
    .map(f=>readFileSync(join(__dirname,f),'utf8')).join('\n');
const {createSession,TRAINING,encodeState,decodeState}=new Function(source+
    '\nreturn {createSession,TRAINING,encodeState,decodeState}')();

function game(){
    const floor={shapes:[{m:[1,0,0,0,1,0,0,0,1,0,-1,-240],size:[960,2,620]}]};
    const players=[0,1].map(id=>({id,role:id?1:5,hero:id,name:'P'+id}));
    const s=createSession({objects:[floor]},{players,seed:44}),[p,q]=s.v.players;
    const station=s.v.items.find(a=>a.type==='shop');
    for(const member of [p,q])Object.assign(member,{x:station.x+member.id+1,y:0,z:station.z,cash:2000});
    const run=(n,inputs)=>{for(let i=0;i<n;i++)s.step(inputs);};
    run(3);
    function train(key){
        for(const id of TRAINING[key].upgrades)s.step({0:{actions:['buy:'+id]}});
    }
    return {s,p,q,run,train};
}

test('常驻护甲仅减免穿透临时护盾的伤害，保留小数和受击保护',()=>{
    const {s,p,q,run,train}=game();
    train('armor');
    s.step({0:{actions:['skill']}});
    s.hurt(p,78);
    assert.deepEqual([p.hp,p.shield,p.shieldMax],[100,22,100]);
    run(17);
    s.hurt(p,30);
    s.hurt(p,900);
    assert.deepEqual([p.hp,p.shield],[93.92,0]);
    s.hurt(q,8);
    assert.equal(q.hp,92);
    const [remote]=decodeState(encodeState(s.v,s.enemies)).v.players;
    assert.deepEqual([remote.hp,remote.ranks.armor],[93.92,3]);
});

test('升级后带盾落水仍阵亡，复活满血与手动救助分别按上限和固定值处理',()=>{
    const {s,p,q,run,train}=game();
    train('health');
    train('armor');
    s.step({0:{actions:['skill']}});
    assert.deepEqual([p.hp,p.shield],[175,100]);
    Object.assign(p,{y:-11,z:85,grounded:false});
    s.step();
    assert.deepEqual([p.hp,p.shield,p.down,p.respawn],[0,0,0,30]);
    run(30*60);
    assert.deepEqual([p.hp,p.shield,p.shieldMax,p.ranks.health,p.ranks.armor],[175,0,0,3,3]);
    run(181);
    Object.assign(q,{x:p.x+1,y:p.y,z:p.z});
    s.hurt(p,300);
    assert(p.down>0);
    run(123,{1:{use:true}});
    assert.deepEqual([p.hp,p.down,q.saves],[45,0,1]);
});

test('联机由电脑接管的队员在整备时仍按个人上限恢复',()=>{
    const {s,p,run,train}=game();
    train('health');
    s.hurt(p,10);
    p.bot=true;
    Object.assign(s.v,{phase:'wave',sent:s.v.quota});
    run(55);
    assert.equal(s.v.wave,2);
    assert.equal(p.hp,175);
});
