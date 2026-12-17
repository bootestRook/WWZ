// node --test survival/tests/panes.cjs  (after packaging)
'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {join} = require('node:path');
const {gunzipSync} = require('node:zlib');
const html = readFileSync(process.env.GAME_FILE || join(__dirname,'../../dist/断潮.html'),'utf8');
function unpack(id) {
    const data = html.split('id="'+id+'"')[1].split('>')[1].split('<')[0];
    return gunzipSync(Buffer.from(data,'base64')).toString('utf8');
}
const {objects,meshes} = JSON.parse(unpack('scene'));
const {createTrace,createSurfaces} = Function(unpack('sim')+'\nreturn {createTrace,createSurfaces}')();

// Shoot normal to a real triangle, not the bounding box centre. The latter
// can already be an opening on a wreck with just a fringe of safety glass.
function* samples(pane, car) {
    const {v:verts,i} = meshes[pane.mesh], m = pane.m;
    const vertex = j => [0,3,6].map((k,r)=>m[k]*verts[j*3]+m[k+1]*verts[j*3+1]+m[k+2]*verts[j*3+2]+m[9+r]);
    const inside = [0,3,6].map((k,r)=>car.m[9+r]+car.m[k+1]);
    for (let j=0;j<i.length;j+=3) {
        const a=vertex(i[j]), b=vertex(i[j+1]), c=vertex(i[j+2]);
        const p=a.map((x,k)=>(x+b[k]+c[k])/3);
        const [x,y,z]=a.map((x,k)=>x-b[k]), [u,v,w]=a.map((x,k)=>x-c[k]);
        const n=[y*w-z*v,z*u-x*w,x*v-y*u];
        const length=Math.hypot(...n);
        assert(length>1e-8,pane.id+' has a degenerate face');
        const sign=n.reduce((sum,x,k)=>sum+x*(inside[k]-p[k]),0)<0?-1:1;
        const dir=n.map(x=>sign*x/length);
        yield [...p.map((x,k)=>x-dir[k]*.35),...dir];
    }
}

test('打包车队逐窗实测，两次突击命中碎窗，后续射线穿过原窗面', t=>{
    const fleet=objects.filter(o=>o.bodywork);
    const panes=objects.filter(o=>o.id.startsWith('Pane/'));
    const groups=Map.groupBy(panes,o=>o.id.slice(5,o.id.lastIndexOf('/')));
    const models=Map.groupBy(fleet,o=>o.mesh);
    assert(fleet.length>=500 && models.size>=20 && panes.length>=4000);
    assert.equal(groups.size,fleet.length);
    let tested=0, types=0;
    for (const car of fleet) {
        const windows=groups.get(car.id);
        assert(windows?.length>=3, car.id);
        const model=models.get(car.mesh)[0];
        if (model===car) types+=windows.length;
        else assert.deepEqual(windows.map(p=>p.mesh),groups.get(model.id).map(p=>p.mesh),car.id);
        // Keep the original transforms and chassis colliders. Omit nearby
        // scenery so parked neighbours do not mask the opposite side.
        const world={objects:[car,...windows],meshes};
        const trace=createTrace(world.objects,meshes), shell=createTrace([car],meshes);
        const v={broken:[]}, surfaces=createSurfaces({world,trace,v});
        for (const [j,pane] of windows.entries()) {
            assert.equal(pane.fragile,'glass');
            assert.equal(pane.shapes.length,0);
            assert.deepEqual(pane.m.slice(0,9),car.m.slice(0,9));
            const index=j+1;
            let found=false;
            for (const ray of samples(pane,car)) {
                const hit=trace.contact(...ray,1);
                if (hit?.index!==index || shell.shot(...ray,1)<hit.distance+.1) continue;
                for (let broken=0;broken<=1;broken++) {
                    const [x,y,z,dx,dy,dz]=ray, e={x,y,z,gun:0};
                    surfaces.shot(e,[dx,dy,dz,hit.distance],1);
                    assert.deepEqual(e.surface.slice(6),['glass',index,broken],pane.id);
                    assert.equal(v.broken.length,j+broken,pane.id);
                }
                assert(trace.shot(...ray,1)>=hit.distance+.1,pane.id);
                tested++;
                found=true;
                break;
            }
            assert(found,pane.id+' 未找到可穿透玻璃面');
        }
    }
    assert.equal(tested,panes.length);
    t.diagnostic(fleet.length+' 辆车，'+tested+' 处玻璃，'+models.size+' 款车型，'+types+' 个窗格原型');
});

test('轿车挡风玻璃受爆时连带震碎相邻侧窗，后窗与车体仍在', ()=>{
    const car=objects.find(o=>o.mesh==='sedan');
    const parts=[car,...objects.filter(o=>o.id.startsWith('Pane/'+car.id+'/'))];
    const world={objects:parts,meshes}, trace=createTrace(parts,meshes), v={broken:[]};
    const front=parts.findIndex(o=>o.id.endsWith('/front'));
    const p=parts[front].m.slice(9);
    const d=p.map((x,k)=>car.m[9+k]+car.m[k*3+1]-x);
    const length=Math.hypot(...d), dir=d.map(x=>x/length);
    const eye=p.map((x,k)=>x-.38*dir[k]);
    const hit=trace.contact(...eye,...dir,1);
    assert.equal(hit.index,front);
    const e={gun:2,x:eye[0],y:eye[1],z:eye[2],blast:[...hit.point,1.8]};
    createSurfaces({world,trace,v}).shot(e,[...dir,hit.distance],1);
    assert.deepEqual(e.surface.slice(6),['glass',front,1]);
    assert(e.shards.some(shard=>shard[3]==='glass' && /\/(left|right)0$/.test(parts[shard[4]].id)));
    const rear=parts.findIndex(o=>o.id.endsWith('/rear'));
    assert(rear>0 && !v.broken.includes(0) && !v.broken.includes(rear));
});
