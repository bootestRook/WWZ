// node --test survival/tests/bots.cjs
'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync,readdirSync}=require('node:fs');
const {join}=require('node:path');
const {gunzipSync}=require('node:zlib');
const {createPilot}=require('./pilot.cjs');

const root=join(__dirname,'../..');
const read=file=>readFileSync(join(root,file),'utf8');
const scripts=readdirSync(join(root,'survival/sim')).filter(f=>f.endsWith('.js'));
const source=['cpu/motion.js','cpu/rush.js','cpu/voxels.js',...scripts.map(f=>'survival/sim/'+f)].map(read).join('\n');
const {createSession,deployTeam,actorData,createWayfinder,createBots,CORE,GUNS,SHOP,AMMO,reserve}=new Function(
    source+'\nreturn {createSession,deployTeam,actorData,createWayfinder,createBots,CORE,GUNS,SHOP,AMMO,reserve};')();
const packed=read('dist/断潮.html').match(/<script [^>]*id="scene"[^>]*>([^<]+)</)[1];
const world=JSON.parse(gunzipSync(Buffer.from(packed,'base64')));
const fronts=[[0,-78],[-68,-8],[67,-24],[-72,-28]];

function game(role=0,surge=false,atStation=true) {
    const players=deployTeam([{id:0,role,hero:0,name:'测试'}],true);
    const s=createSession(world,{players,seed:883,difficulty:0,surge});
    // Isolate station transfers and rescues from the initial city crossing.
    if(atStation)for(const p of s.v.players)Object.assign(p,{x:p.id-1.5,z:-75,yaw:0});
    return s;
}
function run(s,ticks) {
    for (let i=0;i<ticks;i++) s.step();
}
function walkTo(s,[x,z,y=0]) {
    const p=s.v.players[0];
    for (let i=0;i<480;i++) {
        const d=Math.hypot(p.x-x,p.z-z);
        if (d<.46 && Math.abs(p.y-y)<.7) break;
        s.step({0:{yaw:Math.atan2(p.x-x,p.z-z),f:Math.min(1,d*.8),run:d>2}});
    }
    assert(Math.hypot(p.x-x,p.z-z,p.y-y)<1,'human missed checkpoint');
}

test('the map route and a live escort take the broken end of the mall railing both ways',()=>{
    const ramp={x:276,y:2.25,z:-224}, landing={x:276,y:3,z:-218};
    for (const [from,to] of [[ramp,landing],[landing,ramp]]) {
        const s=game(),[leader,escort]=s.v.players;
        const path=s.route(from,to,null,true);
        assert(path?.some(p=>p.x<274),'the guide must bend around the intact rails');
        assert.deepEqual(s.route(from,to,[from,to]),path,'discard a trail jumping across the rail');
        Object.assign(escort,from);
        Object.assign(leader,to);
        s.v.wave=2;
        let crossing;
        for(let i=0;i<240;i++){
            s.step();
            if ((escort.z+221)*(to.z-from.z)>0) crossing??=escort.x;
        }
        assert(crossing>272.5 && crossing<274,'escort did not use the gap');
        assert(Math.hypot(escort.x-to.x,escort.y-to.y,escort.z-to.z)<4);
    }
});

test('the core leaves two usable aisles for rescue between the hall and the pier',()=>{
    for(const side of [-1,1]){
        const s=game(1),[leader,escort]=s.v.players;
        Object.assign(escort,{x:side*.5,y:0,z:side<0?0:22});
        Object.assign(leader,{x:side*.5,y:0,z:side<0?22:0});
        const path=s.route(escort,leader,null,true);
        assert(path?.some(a=>side*a.x>CORE.half));
        s.hurt(leader,120);
        let crossing;
        for(let i=0;i<7*60&&leader.down;i++){
            s.step();
            if(Math.abs(escort.z-CORE.z)<.15) crossing=side*escort.x;
        }
        assert(crossing>CORE.half+.3 && crossing<3.3);
        assert(leader.hp>0 && escort.saves===1);
    }
});

test('a defender flanks the chassis to clear the last attacker behind it',()=>{
    for(const side of [-1,1]){
        const s=game(1),v=s.v;
        for(const p of v.players)Object.assign(p,{x:p.id*.25,y:0,z:p.id?0:-75});
        v.phase='wave';
        s.horde.burst(1);
        v.sent=v.quota=1;
        const e=s.enemies[0];
        Object.assign(e,{x:CORE.x+side*.9,y:0,z:CORE.z+2,siege:true,delay:0});
        assert(!s.clear(v.players[1],e));
        let flanked=false;
        for(let i=0;i<600 && v.phase==='wave';i++){
            s.step();
            if(v.players.some(q=>q.bot && side*q.x>CORE.half && s.clear(q,e)))flanked=true;
        }
        assert.equal(v.cleared,1);
        assert.equal(v.kills,1);
        assert(flanked);
    }
});

test('the first breach draws one defender, a core attack draws two and leaves the front covered',()=>{
    for(const attack of [false,true]){
        const s=game(1),[leader,...crew]=s.v.players;
        Object.assign(leader,{x:-34,z:-390});
        crew.forEach((q,i)=>Object.assign(q,{x:0,y:0,z:-76+i*3}));
        s.v.phase='wave';
        s.horde.burst(1);
        s.v.sent=1;
        const e=s.enemies[0];
        if(attack) Object.assign(e,{x:CORE.x,y:CORE.y,z:CORE.z-2,siege:true,delay:0});
        else e.d=e.lane.length-30;
        run(s,120);
        assert.equal(crew.filter(q=>q.z>-65).length,attack?2:1);
        assert.equal(s.v.gate<100,attack);
        run(s,13*60);
        assert(s.v.gate>0 && s.v.cleared===1 && !leader.kills);
    }
});

test('target selection favours attackers on the core but reacts to an imminent personal hit',()=>{
    const s=game(1),p=s.v.players[1],decide=createBots(s);
    Object.assign(p,{x:0,y:0,z:-3,yaw:0});
    s.v.phase='wave';
    s.horde.burst(2);
    const [striker,runner]=s.enemies;
    Object.assign(striker,{x:0,y:0,z:3,siege:true});
    Object.assign(runner,{x:3,y:0,z:-2});
    // Observe the controller's aim without letting either target move or die.
    function faceTarget(){
        for(let i=0;i<60;i++){
            s.v.time+=1/60;
            const command=decide(p,1/60);
            p.yaw=command.yaw;
            p.pitch=command.pitch;
        }
    }
    faceTarget();
    assert(Math.cos(p.yaw)<-.99);
    Object.assign(runner,{x:1,z:-3,target:p,wind:.2});
    faceTarget();
    assert(Math.sin(p.yaw)<-.99);
});

test('staying in the deployment corner draws pursuers while three bots defend the core',()=>{
    const s=game(0,false,false),p=s.v.players[0];
    let hunted=false,hit=false;
    for(let i=0;i<600*60&&s.v.phase!=='over';i++){
        s.step();
        if(p.pressure && s.v.pursuing)hunted=true;
        if(hunted && p.hp<100)hit=true;
    }
    assert(hunted && hit && !p.kills);
    assert.equal(s.v.phase,'over');
    assert.equal(s.v.gate,0);
});

test('all defenders contribute to the opening surge but cannot clear it alone',()=>{
    const s=game(0,true,false),[p,...bots]=s.v.players;
    const pilot=createPilot(s.lanes,s.trace,0,1,{createWayfinder,GUNS,SHOP,AMMO,reserve});
    for (let i=0;i<60*225 && s.v.wave===1 && s.v.phase!=='over';i++) {
        s.step([pilot(s.v,p,actorData(s.enemies))]);
    }
    assert.equal(s.v.cleared,1);
    assert(bots.every(q=>q.kills>0));
    assert(p.kills>s.v.kills*.5 && p.kills<s.v.kills*.95);
    const idle=game(0,true);
    idle.step({0:{actions:['ready']}});
    run(idle,120*60);
    assert.equal(idle.v.phase,'over');
    assert.equal(idle.v.cleared,0);
});

test('all twelve station transfers, including a split defence of the lower deck',()=>{
    const s=game(),v=s.v;
    for (const front of [0,1,2,3,0,2,1,3,2,0,3,1,0]) {
        const [x,z]=fronts[front];
        v.front=front;
        v.left=60;
        v.focus={x,y:0,z};
        Object.assign(v.players[0],v.focus);
        run(s,24*60);
        for (const [i,p] of v.players.slice(1).entries()) {
            const anchor=front===3 && i===1 ? -x : x;
            assert(Math.hypot(p.x-anchor,p.z-z)<11,`bot ${i} missed front ${front}`);
            assert(Math.abs(p.y)<.1 && Number.isFinite(p.yaw+p.pitch));
        }
    }
});

test('late waves cover the announced flank, both luggage ramps and the core approach',()=>{
    const s=game(),v=s.v;
    const anchors=fronts.map(([x,z],index)=>({index,x,y:0,z}));
    const [p,...bots]=v.players;
    const near=(x,z)=>bots.some(q=>Math.hypot(q.x-x,q.y,q.z-z)<9);
    for (const main of anchors) for (const side of anchors) {
        if (main===side) continue;
        v.surge=main.index===3;
        v.wave=v.surge ? 7 : 14;
        v.front=main.index;
        v.focus=main;
        v.flank=side;
        v.left=30;
        Object.assign(p,{x:main.x,z:main.z});
        run(s,24*60);
        assert(near(side.x,side.z),'no crew on the reported flank');
        assert(near(0,0),'no crew at the core approach');
        if (main.index===3 || side.index===3) assert(near(72,-28),'east ramp uncovered');
        else assert(near(main.x,main.z),'no escort at the main entrance');
    }
});

test('a disconnected human is covered immediately and returns to primary on resupply',()=>{
    const s=game(2),[p]=s.v.players;
    s.step({0:{actions:['secondary']}});
    assert.equal(p.gun,5);
    p.bot=true;
    s.step();
    assert.equal(p.gun,p.primary);
    p.skill=10;
    p.ammo=p.reserves[GUNS[p.gun].ammoType]=0;
    run(s,90);
    assert.equal(p.gun,5);
    assert.equal(p.otherAmmo+reserve(p,p.primary),0);
    p.skill=0;
    run(s,18);
    assert(p.skill>0 && p.gun===p.primary && reserve(p)>0);
    p.bot=false;
    s.step({0:{yaw:1.234,actions:['secondary']}});
    assert.equal(p.yaw,1.234);
    assert.equal(p.gun,5);
});

test('takeover keeps a secondary rifle usable and supports a completely empty inventory',()=>{
    const s=game(),p=s.v.players[0];
    s.combat.equip(p,1,{gun:3,level:1,ammo:4,tree:0});
    s.combat.equip(p,0,null);
    p.bot=true;
    run(s,30);
    assert.deepEqual([p.slot,p.gun,p.level],[1,3,1]);
    s.combat.equip(p,1,null);
    run(s,30);
    assert.deepEqual([p.gun,p.aim,p.reload],[-1,false,0]);
});

test('takeover at remote supply sites returns to the station without falling through the roadway',()=>{
    const s=game(),[p,mate]=s.v.players;
    mate.bot=false;
    for (const [x,z] of [[-38,-164],[68,-170],[-206,-35],[159,-30],[0,-258],[-34,-390]]) {
        p.bot=false;
        s.v.left=75;
        run(s,22);
        Object.assign(p,{x,y:0,z,vx:0,vy:0,vz:0,bot:true});
        for (let i=0;i<55*60;i++) {
            s.step();
            assert(p.y>-.5,'fell through the damaged road');
            if (Math.hypot(p.x+5,p.z+75)<2) break;
        }
        assert(Math.hypot(p.x+5,p.z+75)<2,`stranded on route from ${x},${z}`);
    }
});

test('the escort follows a moving human up to the gallery and down to the lower deck',()=>{
    const trips=[
        [[0,-63],[13,-56],[13,-28],[0,-9],[0,-19],[0,-38,6],[-6,-42,6],
            [-6,-49,6],[-17,-49,6],[-17,-66,6],[0,-70,6],[0,-84,10],[0,-94,10]],
        [[.5,-59],[-13,-54.5],[-29,-40],[-32,-24],[-72,-24],[-72,-30],
            [-72,-47,-6],[-48,-50,-6],[-8,-50,-6],[0,-50,-6]]
    ];
    for (const trip of trips) {
        const s=game(1),[p,escort]=s.v.players;
        const gap=()=>Math.hypot(escort.x-p.x,escort.z-p.z,escort.y-p.y);
        for (const point of trip) {
            walkTo(s,point);
            assert(gap()<16,'escort fell behind on a bend');
        }
        run(s,120);
        assert(gap()<6 && Math.abs(escort.y-p.y)<.2);
        s.hurt(p,120);
        run(s,300);
        assert(p.hp>0 && escort.saves===1);
    }
});

test('the core lookout escorts a long supply run, rescues in the clinic and returns to duty',()=>{
    const s=game(1),v=s.v,[p,escort]=v.players;
    v.wave=11;
    v.flank={index:3,x:-72,y:0,z:-28};
    v.left=130;
    const road=[[2,-95],[7,-101],[7,-107],[-2,-113],[-8,-128],[-8,-134],
        [-14,-137],[-38,-164],[-33,-171],[-39,-183],[-51,-192],[-48,-213],
        [-33,-246],[-24,-255],[-16,-276],[-7,-279],[-4,-285],[-16,-300],
        [-34,-333],[-43,-354],[-34,-390]];
    for (const point of road) walkTo(s,point);
    s.hurt(p,120);
    for (let i=0;i<22*60 && p.down;i++) s.step();
    assert(p.hp>0 && escort.saves===1);
    for (const point of road.slice(1,-1).reverse()) walkTo(s,point);
    walkTo(s,[0,-87]);
    walkTo(s,[0,-75]);
    run(s,16*60);
    assert.equal(v.phase,'prep');
    assert(Math.hypot(escort.x,escort.z)<9);
});

test('a single helper reaches a downed teammate across the hall and completes the hold',()=>{
    const s=game(1),[p,...others]=s.v.players;
    run(s,210);
    Object.assign(p,{x:0,z:-19,y:0});
    s.hurt(p,120);
    run(s,22*60);
    assert(p.hp>0 && !p.down);
    assert.equal(others.reduce((n,q)=>n+q.saves,0),1);
});

test('the medic spends a ready skill on a downed teammate',()=>{
    const s=game(),[p,medic]=s.v.players;
    s.hurt(p,120);
    run(s,30);
    assert(p.hp>0 && !p.down && medic.skill>0);
    assert.equal(medic.saves,1);
});

test('mass-wave triage reserves the team revive for a distant casualty',()=>{
    const s=game(0,true),[p,medic,engineer]=s.v.players;
    s.v.xl=true;
    s.v.phase='wave';
    s.horde.burst(800);
    s.v.sent=800;
    s.hurt(engineer,64);
    run(s,30);
    assert.equal(medic.skill,0);
    Object.assign(p,{x:-34,y:0,z:-390});
    s.hurt(p,120);
    run(s,30);
    assert(p.hp>0 && medic.skill>0 && medic.saves===1);
});

test('two crew members can rescue two separated humans at the same time',()=>{
    const players=deployTeam([{id:0,role:1,hero:0},{id:1,role:0,hero:1}],true);
    const s=createSession(world,{players,seed:883,difficulty:0});
    run(s,180);
    const [a,b,left,right]=s.v.players;
    a.x=left.x; a.z=left.z+1;
    b.x=right.x; b.z=right.z+1;
    s.hurt(a,120);
    s.hurt(b,120);
    run(s,180);
    assert(a.hp>0 && b.hp>0);
    assert.equal(left.saves,1);
    assert.equal(right.saves,1);
});
