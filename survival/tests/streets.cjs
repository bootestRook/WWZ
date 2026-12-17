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
const {createSession,streetGroups}=new Function(unpack('sim')+'\nreturn {createSession,streetGroups}')();
const make=seed=>createSession(world,{seed,players:Array.from({length:4},(_,id)=>({id,role:id,hero:id,name:'P'+id}))});
const key=a=>[a.x,a.y,a.z].join('/');
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const boxes=s=>s.v.items.filter(o=>['cache','med','ammo'].includes(o.type));

test('实图每个补给点落地、可接近、场景有遗留物，楼层和朝向随包一致',t=>{
    const s=make(39);
    const unique=new Set();
    for(const a of world.salvage){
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
        assert(world.objects.some(o=>o.id.startsWith('EvacDistrict/') && o.mesh &&
            Math.abs(o.m[10]-a.y)<.1 && Math.hypot(o.m[9]-a.x,o.m[11]-a.z)<2.2),key(a));
    }
    for(const box of boxes(s)){
        const a=world.salvage.find(a=>key(a)===key(box));
        assert.deepEqual([box.lift,box.yaw],[a.lift,a.yaw]);
    }
    t.diagnostic(unique.size+' 个落点，'+boxes(s).length+' 个开局可搜点');
});

test('整备点按种子可复现，每个街区轮换物资，散群分散并避开集结区和玩家',t=>{
    const s=make(53),copy=make(53),{v}=s;
    const snapshot=s=>[s.v.players,boxes(s),s.enemies.map(e=>[e.x,e.y,e.z,e.yaw])];
    assert.deepEqual(snapshot(s),snapshot(copy));
    assert.notDeepEqual(snapshot(s),snapshot(make(54)));
    let previous=new Set(),min=Infinity,max=0,samples=0,groupMin=Infinity,groupMax=0;
    const sites=new Map(world.salvage.map(a=>[key(a),a]));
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
        const groups=[...new Set(s.enemies.map(e=>e.roamer))];
        min=Math.min(min,v.roaming);max=Math.max(max,v.roaming);
        groupMin=Math.min(groupMin,groups.length);groupMax=Math.max(groupMax,groups.length);
        assert(groups.length>=sectors.size);
        assert.equal(v.roaming,s.enemies.length);
        assert.equal(v.alive,0);
        for(const a of groups){
            assert(world.salvage.some(b=>(b.scene||b.district==='relief') && distance(a,b)<=15));
            const count=s.enemies.filter(e=>e.roamer===a).length;
            assert(count>=1&&count<=7);
        }
        for(const e of s.enemies){
            assert(Math.abs(e.x)>=120 || e.z<=-334,'中央禁刷区 '+key(e));
            assert(v.players.every(p=>distance(p,e)>=35),'贴近玩家 '+key(e));
            assert(Math.abs(s.trace(e.x,1.84,e.z,0,-1,0,2.4)-1.84)<.06,'地面 '+key(e));
            samples++;
        }
    }
    t.diagnostic(samples+' 次个体检查，'+groupMin+'–'+groupMax+' 群，'+min+'–'+max+' 名');
});
