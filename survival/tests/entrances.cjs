'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync,readdirSync}=require('node:fs');
const {join}=require('node:path');
const src=['../../cpu/motion.js','../../cpu/rush.js','../../cpu/voxels.js',
    ...readdirSync(join(__dirname,'../sim')).filter(n=>n.endsWith('.js')).map(n=>'../sim/'+n)]
    .map(f=>readFileSync(join(__dirname,f),'utf8')).join('\n');
const {createSession,createPursuit,encodeState,decodeState}=new Function(src+
    '\nreturn {createSession,createPursuit,encodeState,decodeState}')();
const box=(x,y,z,...size)=>({shapes:[{m:[1,0,0,0,1,0,0,0,1,x,y,z],size}]});
function game(n,...walls){
    const entrances=[{x:0,z:-250,nx:0,nz:1},{x:0,z:-220,nx:0,nz:-1},
        {x:55,z:-240,nx:-1,nz:0},{x:-22,z:-240,nx:1,nz:0}].map(o=>({...o,y:0}));
    for(const e of entrances)walls.push(box(e.x-e.nx*1.91,2,e.z-e.nz*1.91,
        e.nx?2:6,4,e.nz?2:6));
    const players=Array.from({length:n},(_,id)=>({id,name:'P'+id,hero:id,role:id}));
    const s=createSession({entrances,objects:[box(0,-1,-240,960,2,620),...walls]},{players,seed:44});
    s.horde.repopulate([]);
    s.v.wave=2;
    for(const p of s.v.players) Object.assign(p,{x:0,y:0,z:-240,grounded:true,yaw:0,pitch:0});
    return s;
}
test('固定破口按不同方向分批出怪，四人背靠背与同向的结果一致',()=>{
    const a=game(4),b=game(4);
    for(const p of b.v.players){p.yaw=p.id*Math.PI/2;p.pitch=p.id*.3;}
    for(const s of [a,b]){
        const reinforce=createPursuit(s);
        reinforce();
        assert.equal(s.enemies.length,8);
        assert.equal(s.v.sent,0);
        assert(s.enemies.every(e=>e.pursuer && e.exit && !s.clear(s.v.players[0],e)));
        assert.equal(new Set(s.enemies.map(e=>e.exit.nx+','+e.exit.nz)).size,4);
        assert(s.enemies.some(e=>e.x>48),'邻区增援');
        assert(s.enemies.some(e=>Math.abs(e.exit.x)<1 && Math.abs(e.exit.z+240)<15),'近处破口');
        assert(s.enemies.every((e,i)=>i<4 || e.exit.wait>=.17));
        // The second pair only starts after the first has crawled through
        // and cleared the landing. Check both batches within 2.25 s.
        for(let i=0;i<135;i++){
            s.v.time+=1/60;
            s.horde.tickRoam(1/60);
            reinforce();
        }
        assert(s.enemies.length>8 && s.enemies.length<s.v.players[0].pressure);
        assert(s.enemies.slice(0,8).every(e=>!e.exit && s.clear(s.v.players[0],e)));
    }
    const positions=s=>s.enemies.map(e=>[e.x,e.y,e.z,e.target.id]);
    assert.deepEqual(positions(a),positions(b));
});

test('汇合后超额追兵不撤，增援只补全队缺口',()=>{
    const s=game(2),[p,q]=s.v.players;
    s.rand=()=>0; // Two players draw a joint budget of 20.
    const reinforce=createPursuit(s);
    for(let i=0;i<23;i++){
        s.horde.pursue({x:i,y:0,z:-230,nx:0,nz:-1,yaw:0,side:1},i<18?p:q);
    }
    const original=s.enemies.slice();
    reinforce();
    assert.equal(s.enemies.length,23);
    assert.equal(p.pressure,23);
    for(const e of original.slice(-4))s.horde.damage(e,1000,p);
    s.v.time+=4;
    reinforce();
    assert.equal(s.enemies.filter(e=>e.hp>0).length,20);
    assert.equal(s.enemies.at(-1).target,q);
    assert.equal(q.pressure,20);
    assert(original.slice(0,18).every(e=>e.target===p));
});

test('站外追兵跨组换人后，原组不会因为换人凭空多补一批',()=>{
    const s=game(2),[a,b]=s.v.players;
    s.rand=()=>0;
    a.x=65;
    b.x=12;
    for(let i=0;i<12;i++){
        s.horde.pursue({x:0,y:0,z:-246+i,nx:1,nz:0,yaw:-Math.PI/2,side:1},a);
    }
    for(let i=0;i<210;i++)s.horde.tickRoam(1/60);
    assert(s.enemies.every(e=>e.target===b));
    const reinforce=createPursuit(s);
    reinforce();
    assert.equal(s.enemies.length,12);
    s.horde.damage(s.enemies[0],1000,b);
    s.v.time+=4;
    reinforce();
    assert(s.enemies.some(e=>e.exit && e.target===a));
});

test('地缝和高窗都先爬出再起身，高窗越过窗台才落地，联机传递匍匐动作',()=>{
    for(const sill of [0,1.28]){
        const s=game(1);
        const [door]=s.world.entrances;
        door.sill=sill;
        s.world.entrances=[door];
        createPursuit(s)();
        const e=s.enemies[0];
        let visible=false,air=false,rising=false;
        for(let i=0;i<120 && e.exit;i++){
            const d=e.z-(door.z-.91);
            assert(e.action>=4 && e.action<5 && !e.wind);
            if(d<.38){
                assert(e.action<4.65);
                assert(Math.abs(e.y-sill)<.01);
            }
            if(d>.1 && e.action<4.65)visible=true;
            if(sill && e.y>.05 && e.y<sill-.05){
                assert(d>.54);
                air=true;
            }
            if(e.action>4.9 && e.y<.01)rising=true;
            const {actors}=decodeState(encodeState(s.v,[e]));
            assert.equal(actors[5],0);
            assert(actors[9]>=4 && Math.abs(e.action-actors[9])<=1/16);
            s.horde.tickRoam(1/60);
        }
        assert(visible && rising && air===!!sill);
        assert(!e.exit && e.y<.01 && e.action===0 && Math.abs(e.z-door.z)<.01);
    }
});

test('破口的实墙挡住玩家，队友贴门只占用所在位置，进攻者跑出后才接敌',()=>{
    const s=game(2),[p,q]=s.v.players;
    s.world.entrances.length=1;
    Object.assign(q,{x:-.42,z:-250});
    createPursuit(s)();
    assert.equal(s.enemies.length,1);
    assert(s.enemies[0].exit.x>0);
    for(let i=0;i<60;i++)s.motion.step(q,1/60,1,0,true,false);
    assert(q.z> -250.91 && q.z< -250);
    assert(!s.enemies[0].wind);
    for(let i=0;i<240;i++){s.v.time+=1/60;s.horde.tickRoam(1/60);}
    assert(p.hp<100||q.hp<100);
});

test('缺少通路时不在空地补怪，也不改变主潮路线或配额',()=>{
    const s=game(1,box(0,2,-244,14,4,1),box(0,2,-236,14,4,1),
        box(5,2,-240,1,4,10),box(-5,2,-240,1,4,10));
    const {v}=s;
    const reinforce=createPursuit(s);
    for(let i=0;i<8;i++){v.time+=.51;reinforce();}
    assert.equal(s.enemies.length,0);
    assert(v.players[0].pressure>=12);
    v.phase='wave';
    s.horde.begin();
    s.horde.tick(1/60);
    assert(v.sent>0 && v.alive===v.sent);
    assert(s.enemies.every(e=>e.lane));
});

test('上层出怪者从边沿起跳，落地后追击，撤退时不会倒飞回楼顶',()=>{
    const s=game(1,box(0,5.5,-249,10,1,8),box(0,8,-251.91,6,4,2));
    s.world.entrances=[{x:0,y:6,z:-250,nx:0,nz:1}];
    const p=s.v.players[0];
    createPursuit(s)();
    assert.equal(s.enemies.length,2);
    const e=s.enemies[0];
    let maxY=e.y,air=false;
    for(let i=0;i<320&&p.hp===100;i++){
        s.v.time+=1/60;
        s.horde.tickRoam(1/60);
        if(e.dropping && e.y<5 && e.y>1)air=true;
        maxY=Math.max(maxY,e.y);
    }
    assert(air && maxY>6.8 && e.grounded && e.y<.1 && p.hp<100);
    p.hp=0;
    for(let i=0;i<100;i++){
        s.horde.tickRoam(1/60);
        assert(e.y<.1);
    }
    assert(!s.enemies.includes(e));
});

test('跳跃路径被实墙封死时，不从高处强行出怪',()=>{
    const s=game(1,box(0,5.5,-249,10,1,8),box(0,7,-245,20,5,1));
    s.world.entrances=[{x:0,y:6,z:-250,nx:0,nz:1}];
    createPursuit(s)();
    assert.equal(s.enemies.length,0);
});
