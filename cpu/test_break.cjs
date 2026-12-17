// From the project root: node cpu/test_break.cjs
const assert = require("node:assert/strict");
const {execFileSync} = require("node:child_process");
const {readFileSync} = require("node:fs");
const {runInThisContext} = require("node:vm");

const world = JSON.parse(execFileSync("python", ["-B", "-X", "utf8", "-c",
    'import json, sys; sys.path.insert(0,"cpu"); from build import world_data; print(json.dumps(world_data()))'
], {maxBuffer: 32 << 20}));
const {objects, tours} = world;
world.materials=readFileSync("cpu/materials.bin");
const original = objects.slice();
const idsFor = kind => original.flatMap((o,i) => o.target?.kind === kind ? [i] : []);
const walls = idsFor("wall"), kiosk = idsFor("shed"), props = idsFor("prop");
assert.deepEqual([walls.length, kiosk.length, props.length], [8, 4, 21]);

// Use the real software framebuffer and centre-pixel picking. Node has no
// window, so skip glyph painting and don't present the completed image.
const scripts = ["scene", "render", "motion", "dust", "tower", "break"].map(f => readFileSync("cpu/"+f+".js", "utf8")).join("\n");
const {createMotion, createRenderer, createBreakage, createDust} = runInThisContext(
    "(function(ImageData) {" + scripts + "\nreturn {createMotion,createRenderer,createBreakage,createDust};})(class {})");
const wasm = new WebAssembly.Instance(new WebAssembly.Module(readFileSync("cpu/raster.wasm")));
const canvas = {getContext: () => ({putImageData() {}})};
const renderer = createRenderer(wasm.exports, canvas, {...world, signs: []});
const motion = createMotion(objects);
const R = require('./vendor/rapier.cjs');
const damage = createBreakage(world, renderer, motion, R, createDust());

function expectHidden(ids) {
    assert.deepEqual(new Set(damage.changes().hidden), new Set(ids));
    assert.deepEqual(new Set(original.flatMap((o,i) => o.active === false ? [i] : [])), new Set(ids));
}
function reset() {
    damage.restore();
    assert.equal(objects.length, original.length);
    assert.equal(damage.moving, false);
    expectHidden([]);
}

// Test every protected instance, including duplicates of permitted assets.
const fixed = idsFor(undefined);
assert(fixed.some(i => props.some(j => objects[i].mesh === objects[j].mesh)));
assert(fixed.some(i => walls.some(j => objects[i].color === objects[j].color)));
for (const id of fixed) {
    const sample = {id, d: 1, x: 0, y: 1, z: 0};
    assert.equal(damage.aim(sample), null, objects[id].id);
    assert(!damage.strike(sample), objects[id].id);
}
expectHidden([]);
for (const id of props) {
    const [x,y,z] = objects[id].shapes[0].m.slice(9);
    const hit = {id, x, y, z, d: 14};
    assert(!damage.strike({...hit, d: 14.01}));
    assert.equal(damage.strike(hit).kind, "prop");
    assert(!damage.strike(hit));
    expectHidden([id]);
    reset();
    assert.equal(damage.aim(hit), objects[id].target);
}

function walk(start) {
    const p = {...start};
    for (let i = 0; i < 100; i++) motion.step(p, 1/60, 1, 0, false, false);
    assert(p.grounded && Math.abs(p.y) < .01);
    return p;
}

// Each marked destination and the other side entrances of three buildings.
const approaches = [...tours.slice(0,-1), ["展厅橱窗", -56, .035, -197, -37, -4],
    ["药房东墙", 24.6, .035, -257.2, 90, -4], ["装卸厅东墙", -199, .035, -259, 90, -4]];
const checked = new Set();
for (const [label, x, y, z, yaw, pitch] of approaches) {
    const start = {x, y, z, yaw: yaw*Math.PI/180, pitch: pitch*Math.PI/180};
    const camera = {...start, y: y + 1.66};
    const hit = renderer.draw(camera);
    const obj = original[hit.id];
    assert(damage.aim(hit), label);
    const before = walk(start);
    const result = damage.strike(hit);
    const after = walk(start);
    assert.notEqual(renderer.draw(camera).id, hit.id, label);
    expectHidden(result.kind === "shed" ? kiosk : [hit.id]);
    if (result.kind === "wall") {
        checked.add(hit.id);
        const axis = obj.size[0] < obj.size[2] ? 0 : 2;
        const key = axis === 0 ? "x" : "z";
        const mid = obj.m[9+axis], radius = obj.size[axis]/2 + .35;
        const side = Math.sign(start[key] - mid);
        assert(side*(before[key]-mid) >= radius-.001, label + " intact");
        assert(side*(after[key]-mid) <= -radius+.001, label + " opening");
        assert(damage.changes().extra.length > 0, label + " remaining wall");
    } else {
        assert(Math.hypot(before.x-after.x, before.z-after.z) > .5, label);
    }
    damage.step(1/60);
    assert(damage.moving);
    reset();
    assert.equal(renderer.draw(camera).id, hit.id, label);
    assert.deepEqual(walk(start), before, label + " restored");
}
assert.deepEqual(checked, new Set(walls));
console.log("Break tests passed", {walls: checked.size, props: props.length, kiosk: kiosk.length,
    protected: fixed.length, approaches: approaches.length});

async function testTower(){
    await R.init();
    const tower=idsFor("tower");
    assert(tower.every(i=>objects[i].id.startsWith("Mall/Wall_1397/")));
    const decks=tower.filter(i=>objects[i].part==="deck");
    const posts=tower.filter(i=>objects[i].part==="post");
    assert.equal(posts.length,80);
    assert.equal(decks.length,80);
    const gone=()=>decks.filter(i=>objects[i].active===false).map(i=>objects[i].cell);
    const tick=n=>{for(let i=0;i<n;i++)damage.step(1/60);};
    function strike(cell,part="post"){
        const id=tower.find(i=>objects[i].cell===cell&&objects[i].part===part);
        const [x,y,z]=objects[id].m.slice(9);
        assert(!damage.strike({id,x,y,z,d:55.1}));
        assert.equal(damage.strike({id,x,y,z,d:32}).kind,"tower");
        assert(!damage.aim({id,x,y,z,d:1}));
        assert(damage.changes().hidden.every(i=>objects[i].target?.kind==="tower"));
    }
    strike(28,"glass");
    tick(180);
    assert.equal(gone().length,0);
    assert(posts.every(i=>objects[i].active!==false));
    reset();
    const [label,x,y,z,yaw,pitch]=tours.at(-1);
    const view={x,y:y+1.66,z,yaw:yaw*Math.PI/180,pitch:pitch*Math.PI/180};
    // Sample 1 has the exact same projection as motion but bypasses the
    // static background cache. Check picking and all pixels, including pixels
    // revealed by moving debris and reset.
    function checkView(advance=0){
        const frame=()=>Buffer.from(wasm.exports.memory.buffer,wasm.exports.pixels(),1280*720*4);
        renderer.draw(view);
        // Prime the street, then move the debris while retaining the
        // previous lit frame. Cross a sun/contact refresh on longer advances.
        if(advance){renderer.draw(view);tick(advance);}
        const cached=renderer.draw(view);
        assert.equal(cached.w*cached.h,1280*720);
        const copy=Buffer.from(frame());
        const fresh=renderer.draw(view,1);
        assert.equal(fresh.id,cached.id);
        assert(copy.equals(frame()),'cached background is stale');
        renderer.draw(view);
    }
    const hit=renderer.draw(view);
    checkView();
    assert.equal(objects[hit.id].cell,44,label);
    assert.equal(objects[hit.id].part,"post");
    damage.strike(hit);
    assert.deepEqual(gone(),[44,60,76]);
    checkView(24);
    checkView(1);
    assert(damage.changes().extra.some(o=>o.m[10]>15&&Math.abs(o.m[1])>.01));
    reset();
    assert.equal(renderer.draw(view).id,hit.id);
    const offsets=[];
    for(const i of [12,15]){
        strike(i);
        const lost=gone();
        assert.equal(lost.length,15);
        assert(lost.every(c=>i===12?c%4<=1:c%4>=2));
        tick(20);
        const rubble=damage.changes().extra;
        const top=rubble.find(o=>o.id===objects[decks[i+64]].id);
        offsets.push(top.m[9]-objects[decks[i+64]].m[9]);
        tick(125);
        assert(damage.impact);
        if(i===12)reset();
    }
    assert(offsets[0]<0&&offsets[1]>0);
    strike(12);
    assert.equal(gone().length,80);
    checkView(42);
    checkView(80);
    checkView(418);
    const debris=damage.changes().extra;
    assert(damage.settled&&!damage.moving);
    assert(debris.length>=80);
    assert(debris.every(o=>o.m.every(Number.isFinite)&&o.m[10]>-.1));
    assert(fixed.every(i=>objects[i].active!==false));
    reset();
    assert.equal(renderer.draw(view).id,hit.id);
    checkView();
    console.log("Tower tests passed",{parts:tower.length,offsets,settled:debris.length});
}
testTower().catch(e=>{console.error(e);process.exitCode=1;});
