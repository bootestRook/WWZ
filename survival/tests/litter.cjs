// node --test survival/tests/litter.cjs   (after packaging the defence build)
'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const {gunzipSync}=require('node:zlib');
const html=readFileSync(process.env.GAME_FILE || join(__dirname,'../../dist/断潮.html'),'utf8');
function unpack(id){
    const data=html.split('id="'+id+'"')[1].split('>')[1].split('<')[0];
    return gunzipSync(Buffer.from(data,'base64')).toString('utf8');
}
const world=JSON.parse(unpack('scene')), {objects}=world;
const {createSession}=new Function(unpack('sim')+'\nreturn {createSession}')();
const match=role=>createSession(world,{seed:17,players:[{id:0,name:'Test',hero:0,role}]});

function shoot(s,x,y,z,range){
    const p=s.v.players[0];
    Object.assign(p,{x,y:0,z:z+range,yaw:0,pitch:Math.atan2(y-1.66,range),grounded:true});
    s.combat.tick(p,{fire:true,aim:true},1/60);
    const shot=s.v.events.at(-1);
    assert.equal(shot.type,'shot');
    for(let i=0;i<30;i++)s.combat.tick(p,{},1/60);
    return shot;
}

test('北门同一堆的三袋垃圾独立受击，散射会波及周围碎物',()=>{
    const s=match(0);
    const sacks=[[-14.473,-102.765],[-13.866,-102.896],[-13.738,-103.588]];
    const probes=()=>sacks.map(([x,z])=>s.trace.contact(x,1,z,0,-1,0,2).index);
    const ids=probes();
    assert.equal(new Set(ids).size,3);
    for(const i of ids)assert.equal(objects[i].fragile,'trash');
    const aim=[-13.866,.38,-102.896,1.8];
    const direct=shoot(s,...aim);
    assert.deepEqual(direct.surface.slice(6),['trash',ids[1],1]);
    assert.deepEqual(s.v.broken,[ids[1]]);
    const [left,middle,right]=probes();
    assert.equal(left,ids[0]);
    assert.notEqual(middle,ids[1]);
    assert.equal(right,ids[2]);

    const other=match(4);
    const blast=shoot(other,...aim);
    assert.deepEqual(blast.surface.slice(6),['trash',ids[1],1]);
    assert(blast.blast && blast.shards.some(a=>a[3]==='trash' && a[4]!==ids[1]));
    for(const a of blast.shards)assert(other.v.broken.includes(a[4]));
    assert.equal(new Set(other.v.broken).size,other.v.broken.length);
    assert.deepEqual(s.v.broken,[ids[1]]);
});

test('站内垃圾桶先留弹痕，击毁后射线和玩家都能穿过原位',()=>{
    const s=match(0), x=-12.75, z=-69.5;
    const id=s.trace.pick(x,1,z+2.3,0,0,-1,4).index;
    assert.equal(objects[id].mesh,'bin');
    function sprint(){
        const p={x,y:.05,z:z+2.3,yaw:0,grounded:true};
        for(let i=0;i<30;i++)s.motion.step(p,1/60,1,0,true,false);
        return p.z;
    }
    assert(sprint()>z+.7);
    for(let i=0;i<4;i++){
        const e=shoot(s,x,.7,z,2.3);
        assert.deepEqual(e.surface.slice(6),['metal',id,Number(i===3)]);
    }
    assert.deepEqual(s.v.broken,[id]);
    assert.equal(s.trace.shot(x,1,z+2.3,0,0,-1,3.35),3.35);
    assert(sprint()<z-1);
});

test('可搜刮补给的托盘保持完整，空托盘可破坏',()=>{
    const pallets=objects.filter(o=>o.mesh==='pallet');
    const elevated=world.salvage.filter(a=>a.lift>.1);
    assert(elevated.length && pallets.some(o=>o.fragile==='wood'));
    for(const {x,y,z} of elevated){
        const support=pallets.find(({m})=>Math.hypot(x-m[9],y-m[10],z-m[11])<.5);
        assert(support && !support.fragile);
    }
});
