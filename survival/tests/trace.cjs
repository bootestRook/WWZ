// node --test survival/tests/trace.cjs   (after packaging the game)
const {test} = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {join} = require('node:path');
const {gunzipSync} = require('node:zlib');
const read = file => readFileSync(join(__dirname, '../..', file), 'utf8');
const createTrace = Function(read('survival/sim/trace.js') + ';return createTrace')();
const createMotion = Function(read('cpu/motion.js') + ';return createMotion')();
const close = (a,b) => assert.ok(Math.abs(a-b)<1e-6, a+' != '+b);
const box = (x,y,z,size) => ({m:[1,0,0,0,1,0,0,0,1,x,y,z], size});

test('thin panels, open net, inactive props, independent match removals', () => {
    const objects = [
        {shapes:[box(0,1,-33,[24,4,1]),box(0,1,-24,[24,4,.01])]},
        {mesh:'EvacNet',shapes:[box(0,1,-4,[24,4,.1])]},
        {shapes:[box(0,1,-38,[32,4,1])]},
        {active:false, shapes:[box(0,1,-2,[2,4,.1])]},
        {mesh:'papers', shapes:[]}
    ];
    const original = structuredClone(objects), a = createTrace(objects), b = createTrace(objects);
    const ray = [0,1,0,0,0,-1];
    close(a(...ray,3),3);
    assert.equal(a.pick(...ray,3), null);
    assert.equal(a.pick(...ray,60).index, 1);
    close(a(...ray,60), 3.95);
    close(a.shot(...ray,60), 23.995);
    assert.equal(a.pick(...ray,60,true).index, 0);
    a.remove(0);
    close(a.shot(...ray,60), 37.5);
    close(b.shot(...ray,60), 23.995);
    assert.deepEqual(objects,original);
});

test('walking checks thin bars across cell boundaries without enlarging ordinary rays', () => {
    const t=createTrace([
        {shapes:[box(8.08,.72,0,[.06,.06,2])]},
        {shapes:[box(7.8,.07,0,[2,.14,.12]),box(7.8,1.94,0,[2,.12,.12])]},
        {shapes:[box(2,1,2.7,[.1,2,.1])]}
    ]);
    const a={x:7.8,y:0,z:-3}, b={...a,z:3};
    assert(t.crossesBar(a,b) && t.crossesBar(b,a));
    assert.equal(t.pick(7.8,.72,-3,0,0,1,6),null);
    close(t.shot(8.08,.72,-3,0,0,1,6),2);
    t.remove(0);
    assert(!t.crossesBar(a,b),'step and overhead clearance');
    assert(!t.crossesBar({x:0,y:0,z:0},{x:4,y:0,z:4}),'round a post diagonally');
});

test('both triangle windings, edge, parallel, vertical, inside and cell boundary', () => {
    const t = createTrace([{shapes:[{tri:[0,0,0,0,0,0,0,0,0, -3,3,1, 2,3,1, 2,3,4]}]}]);
    close(t(1,9,2,0,-1,0,60), 6);
    close(t(0,-9,1,0,1,0,60), 12);
    assert.equal(t.pick(-2,9,3,0,-1,0,60),null);
    assert.equal(t.pick(0,4,3,1,0,0,Infinity),null);
    const a = createTrace([{shapes:[box(9,0,9,[2,2,2])]}]);
    close(a(4,0,12,Math.SQRT1_2,0,-Math.SQRT1_2,20), 4*Math.SQRT2);
    close(a(9,0,9,0,1,0,20),0);
    assert.deepEqual(a.pick(8,1,-8,0,0,1,16), {index:0,distance:16});
});

test('oblique slabs from all octants, including negative world cells', () => {
    for (let i = 0; i < 48; i++) {
        const c = Math.cos(i), s = Math.sin(i), u = Math.cos(i/3), v = Math.sin(i/3);
        const m = [c,s*v,s*u, 0,u,-v, -s,c*v,c*u, -132,10,-128];
        const trace = createTrace([{shapes:[{m,size:[.1,10,7]}]}]);
        for (const dir of [-1,1]) {
            const point = (j,off) => m[9+j]+dir*80*m[3*j]+off*m[3*j+1];
            const shot = off => trace(point(0,off),point(1,off),point(2,off),-dir*c,0,dir*s,200);
            close(shot(4.99),79.95);
            close(shot(5.01),200);
        }
    }
});

test('packed city: north line, four respawn slots, isolation net and pharmacy', () => {
    const html = process.argv[2] ? readFileSync(process.argv[2],'utf8') : read('dist/断潮.html');
    const scene = html.split('id="scene"')[1].split('>')[1].split('<')[0];
    const {objects} = JSON.parse(gunzipSync(Buffer.from(scene,'base64')));
    const trace = createTrace(objects), motion = createMotion(objects);
    for (let i = 0; i < 4; i++) {
        for (const [z,y] of [[-75+(i%2)*1.35,.04],[-18,.05]]) {
            const x = -1.8+i*1.15;
            const p = {x,y,z,yaw:0,vy:0,vx:0,vz:0};
            for (let t=0;t<90;t++) motion.step(p,1/60,0,0,false,false);
            assert.ok(p.grounded);
            close(p.x,x); close(p.z,z); close(p.y,.00001);
            close(trace(x,y+1.66,z,0,-1,0,30),y+1.66);
            for (let i=0;i<16;i++) {
                const a = i*Math.PI/8;
                assert.equal(trace(x,1.05,z,Math.cos(a),0,Math.sin(a),.35),.35);
            }
        }
    }
    const fence = [-6,1.66,-86,0,0,-1,60];
    assert.equal(objects[trace.pick(...fence).index].mesh,'EvacNet');
    assert.ok(trace.shot(...fence) > trace(...fence));
    const panel = [8,1.66,-260.85,1,0,0,60];
    const hit = trace.pick(...panel,true);
    assert.equal(objects[hit.index].id,'AmbulanceCourt/Glass_1839');
    trace.remove(hit.index);
    assert.ok(trace.shot(...panel) > hit.distance);
});
