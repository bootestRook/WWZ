// Run from the project root. Exercise the same CPU intervals, ownership
// and capsule contacts used by the single-file WebGPU build.
const assert=require('node:assert/strict');
const {execFileSync}=require('node:child_process');
const {readFileSync}=require('node:fs');
const world=JSON.parse(execFileSync("python",["-X","utf8","-B","-c",
    'import json,sys;sys.path.insert(0,"cpu");from build import world_data;print(json.dumps(world_data()))'
],{maxBuffer:32<<20}));
const {objects}=world;
const src=['motion','voxels','dust','tower','break'].map(n=>readFileSync('cpu/'+n+'.js','utf8')).join('\n');
const {createFracture,createMotion,createDust,createBreakage,voxelStart,voxelEnd}=new Function(src+
    ';return {createFracture,createMotion,createDust,createBreakage,voxelStart,voxelEnd}')();
const visible=new Map(),bound=new Map(),changed=new Set();
const renderer={
    put(id,o){assert(!visible.has(id));visible.set(id,o);},
    hide(id){visible.delete(id);},
    parent(id,root){assert(id>=voxelStart&&id<voxelEnd);bound.set(id,root);},
    strike(){}
};
const motion=createMotion(objects);
const f=createFracture(objects,renderer,motion,changed);
const volume=boxes=>boxes.reduce((v,o)=>v+o.size[0]*o.size[1]*o.size[2],0);
function first(id,p,axis,side){
    let front=-Infinity;
    for(const shape of f.solid(id)){
        const {size,m}=shape;
        if(size.every((d,j)=>axis===j||Math.abs(p[j]-m[9+j])<d*.5+1e-7)){
            front=Math.max(front,m[9+axis]*side+size[axis]*.5);
        }
    }
    return front*side;
}
function check(id){
    for(const [slot,o] of visible){
        const root=f.owner(slot);
        assert.equal(root,bound.get(slot));
        const source=objects[root];
        for(let j=0;j<3;j++){
            assert(o.size[j]>0);
            assert(Math.abs(o.m[9+j]-source.m[9+j])+o.size[j]/2<=source.size[j]/2+1e-6);
        }
    }
    const rendered=[...visible].filter(([slot])=>f.owner(slot)===id).map(([,o])=>o);
    assert(Math.abs(volume(rendered)-volume(f.solid(id)))<1e-6);
}
function hit(id,[x,y,z],r){return f.carve(id,{x,y,z},r);}
const post=objects.findIndex(o=>o.part==='post'&&o.cell===12);
const p=objects[post].m.slice(9);
p[2]+=.46;
let prev=volume([objects[post]]);
const stats=[];
for(let i=0;i<5&&isFinite(p[2]);i++){
    if(hit(post,p,.325))break;
    check(post);
    const v=volume(f.solid(post));
    assert(v<prev);
    const next=first(post,p,2,1);
    assert(next<p[2]-.04);
    if(i===0)assert(Number.isFinite(next),'one press should only chip the front of the post');
    stats.push([+v.toFixed(3),visible.size]);
    p[2]=next;prev=v;
}
assert(stats.length>=2);
const removed=[...visible.keys()];
f.clearRoot(post);motion.update(objects[post]);
assert.equal(visible.size,0);
assert(removed.every(i=>f.owner(i)===-1));
const deck=objects.findIndex(o=>o.part==='deck'&&o.cell===12);
const ceiling=objects[deck].m.slice(9);
ceiling[1]-=.18;
assert.equal(hit(deck,ceiling,.325),false);check(deck);
const wallCounts=[];
for(const [id,o] of objects.entries()){
    if(o.target?.kind!=='wall')continue;
    const axis=o.size[0]<o.size[2]?0:2;
    const centre=o.m.slice(9);
    centre[axis]+=o.size[axis]*.5;
    centre[1]=1.24;
    assert.equal(hit(id,centre,o.mat==='glass'?2.1:1.93),false);
    assert(f.has(id));
    check(id);
    assert(!isFinite(first(id,centre,axis,1)),o.id+' opening is blocked');
    wallCounts.push(f.solid(id).length);
}
assert(wallCounts.length===8);
f.clear();
for(const id of changed)motion.update(objects[id]);
assert(!visible.size&&!f.plan().length);
console.log('Progressive cuts, ownership, layer depth, bounds and eight wall openings passed',{stats,wallCounts});

// Exercise the real Rapier contacts, including when the next floor has
// already been cut before its supports drop. No rendering is needed here.
async function testCollapse(){
    const R=require('./vendor/rapier.cjs');
    await R.init();
    const draw={...renderer,gpu:true,dirty(){},put(id,o){
        assert(id<voxelEnd);
        if(o.moving)assert(id<voxelStart);
        visible.set(id,o);
    }};
    const damage=createBreakage(world,draw,motion,R,createDust());
    function strike(cell,part='post',fine=false){
        const id=objects.findIndex(o=>o.part===part&&o.cell===cell);
        const [x,y,z]=objects[id].m.slice(9);
        const hit={id,x,y:y-(part==='deck'?.18:0),z:z+(part==='post'?.46:0),d:33};
        assert(damage.strike(hit,fine));
    }
    function step(n){for(let i=0;i<n;i++)damage.step(1/60);}
    function settle(){
        step(540);
        assert(!damage.moving&&damage.settled);
        const {extra}=damage.changes();
        assert(objects.filter(o=>o.part==='deck').every(o=>o.active===false));
        assert(extra.every(o=>o.m.every(Number.isFinite)&&o.m[10]>-.1));
        const parts=[...visible.values()].filter(o=>o.moving);
        assert.equal(new Set(parts.map(o=>o.id)).size,parts.length);
        assert(![...visible.keys()].some(i=>i>=voxelStart));
        console.log('Settled',{collisions:extra.length,pieces:parts.length,glass:parts.filter(o=>o.mat==='glass').length});
        damage.restore();
        assert(!damage.moving&&!damage.changes().extra.length&&!damage.changes().hidden.length);
        assert(![...visible.keys()].some(i=>i>=objects.length));
        assert(objects.every(o=>o.active!==false));
    }
    strike(44);step(24);strike(12);step(99);strike(15);settle();
    strike(12);step(120);
    strike(31,'post',true);strike(47,'deck',true);strike(30,'glass',true);step(4);
    assert(visible.has(voxelStart));
    strike(15);settle();
    strike(12);step(99);strike(15);settle();
}
testCollapse().catch(e=>{console.error(e);process.exitCode=1;});
