// Usage from the project root: node cpu/test_routes.cjs <path-to-godot-console>
// The path list is generated directly by the existing Godot suite.
const assert = require("node:assert/strict");
const {execFileSync} = require("node:child_process");
const {readFileSync} = require("node:fs");
const {runInThisContext} = require("node:vm");
const createMotion = runInThisContext("(" + readFileSync("cpu/motion.js", "utf8") + ")");

// Check movement not covered by static route waypoints: jump, free fall,
// a thin door that disappears, its intact neighbour, and a wall made of triangles.
function testContacts() {
    const solid = (x, y, z, size) => ({shapes:[{m:[1,0,0,0,1,0,0,0,1,x,y,z],size}]});
    const floor = solid(0,-0.01,0,[30,0.02,30]);
    const door = solid(0,1.5,0,[2.5,3,0.02]);
    const fixed = solid(0,1.5,-4,[3,3,0.2]);
    const wall = {shapes:[{tri:[-5,0,4, 5,0,4, 0,5,4]}]};
    const physics = createMotion([floor, door, fixed, wall]);
    const p = {x:0, y:53, z:2, yaw:0};
    function move(n, dir = 0, jump = false) {
        for (let i = 0; i < n; i++) physics.step(p, 1/60, dir, 0, true, jump && i === 0);
    }
    move(170);
    assert(p.grounded && Math.abs(p.y) < 0.001);
    move(21, 0, true);
    assert(!p.grounded && p.y > 1 && p.y < 1.2);
    move(60, 1);
    assert(p.grounded && Math.abs(p.z - 0.36) < 0.001);
    door.active = false;
    physics.update(door);
    move(70, 1);
    assert(Math.abs(p.z + 3.55) < 0.001);
    door.active = true;
    physics.update(door);
    move(70, -1);
    assert(Math.abs(p.z + 0.36) < 0.001);
    door.active = false;
    physics.update(door);
    move(70, -1);
    assert(Math.abs(p.z - 3.65) < 0.001);

    const angled = solid(0,1.5,0,[20,3,0.02]);
    const a = Math.SQRT1_2;
    angled.shapes[0].m = [a,0,a,0,1,0,-a,0,a,0,1.5,0];
    physics.update(angled);
    move(60, 1);
    assert(p.x > 1 && Math.abs((p.x + p.z)*a - 0.36) < 0.001);
}
testContacts();

const opt = {encoding:"utf8", maxBuffer:16*1024*1024, timeout:90000};
const data = execFileSync("python", ["-B", "-X", "utf8", "-c",
    "import sys,json; sys.path.insert(0,'cpu'); from build import world_data; print(json.dumps(world_data()['objects']))"], opt);
const motion = createMotion(JSON.parse(data));
const routeData = execFileSync(process.argv[2] || "godot", [
    "--headless", "--path", ".", "--fixed-fps", "60", "--script", "res://cpu/test_routes.gd"
], opt);
const paths = routeData.split(/\r?\n/).filter(line => line.startsWith("WEB_PATH ")).map(line => JSON.parse(line.slice(9)));
assert.equal(paths.length, 302);
// Check the actual lane data from the renderer with the player's collision
// capsule as well. Godot's route points use the original map origin.
const lanes = runInThisContext("(()=>{" + readFileSync("cpu/rush.js", "utf8") + ";return approaches})()");
assert.equal(lanes.length, 8);
for (const [i,lane] of lanes.entries()) {
    paths.push(["north gate " + i, lane.map(([x,z])=>[x+480,z+560])]);
}
const bus = [[923.094,323.323],[924.742,320.350],[918.358,316.810],[919.861,314.099]];
paths.push(["evacuation bus", bus], ["evacuation bus return", bus.toReversed()]);

function walk(label, points) {
    const [x0, z0, y0 = 0] = points[0];
    const p = {x:x0-480, y:y0+0.035, z:z0-560, yaw:0, vy:0, grounded:false};
    for (const [x, z, y = 0] of points) {
        const distance = () => Math.hypot(x-480-p.x, z-560-p.z, y-p.y);
        let ticks = Math.ceil(distance()*8) + 30;
        while (ticks-- > 0) {
            const dx = x-480-p.x, dz = z-560-p.z;
            const d = Math.hypot(dx,dz);
            if (d < 0.09 && Math.abs(y-p.y) < 0.35) break;
            // As in tests/routes.gd, impose the desired horizontal velocity
            // each tick so that tests can follow sharp corners precisely.
            const speed = Math.min(60, 9.75/d);
            p.vx = dx * speed;
            p.vz = dz * speed;
            motion.step(p, 1/60, -p.vz/9.75, p.vx/9.75, true, false);
        }
        if (distance() > 0.4) {
            console.error("BLOCK", label, [p.x+480,p.z+560,p.y], "towards", [x,z,y]);
            return false;
        }
    }
    return true;
}
const failed = paths.filter(([label, points]) => !walk(label, points));
console.log("CPU routes tested", paths.length, "failed", failed.length);
assert.equal(failed.length, 0);
