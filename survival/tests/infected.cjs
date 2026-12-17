// node --test survival/tests/infected.cjs
// Capture the animation series before its GPU upload, including special outfits.
'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const {runInThisContext}=require('node:vm');
const source=['cpu/scene.js','cpu/infected.js','cpu/rush.js','survival/render/crowd.js']
    .map(name=>readFileSync(join(__dirname,'../..',name),'utf8')).join('\n');
const build=runInThisContext('(createInfectedBatch=>{'+source+
    '\nreturn {createBattleDraw}})');

test('六种命中有独立反应，衣物血迹跟随角色，正反向倒地和重开不串状态',()=>{
    let packet;
    const draw=build(()=>{
        const models=Array.from({length:32},()=>({stride:1,bin:new Float32Array(16),fill:0}));
        return {models,submit(){
            const active=models.filter(m=>m.fill);
            assert.equal(active.length,1);
            packet=Array.from(active[0].bin);
            active[0].fill=0;
        }};
    }).createBattleDraw();
    function frame(time,events=[],alive=true,x=0){
        const actors=alive?[1,x,0,0,0,0,50,1,0,0]:[];
        draw(null,{x:0,y:1.66,z:-5},time,()=>true,{v:{time,phase:'prep',events},actors});
        assert(packet.every(Number.isFinite));
        assert.equal(packet[0],x);
        assert.equal(packet[2],0);
        return packet;
    }
    const amplitudes=new Set();
    for(let gun=0;gun<6;gun++){
        assert.equal(frame(0)[13],0);
        const shot={type:'shot',id:1,t:1,gun,x:0,y:1.66,z:-5,impacts:[1,0,110,-25,gun===2?24:4]};
        const hit=frame(1.025,[shot]);
        assert((hit[6]&127)>64);
        amplitudes.add(hit[6]&127);
        assert.deepEqual(frame(1.025,[shot]),hit);
        const recovered=frame(1.35,[],true,1);
        assert.equal(recovered[6],0);
        assert(hit[13]>1);
        assert.equal(recovered[13]>>>10,hit[13]>>>10);
        for(const z of [-5,5]){
            frame(0);
            const kill={id:1,type:'kill',eid:1,x:0,y:0,z:0,t:1,yaw:0,kind:0,scale:1};
            const fatal={...shot,z,id:2,impacts:[1,0,147,-25,7]};
            const fall=frame(1.03,[kill,fatal],false);
            assert.equal((fall[6]>>21)&3,3);
            assert.equal(frame(2,[],false)[10],z<0?28:24);
        }
    }
    assert.equal(amplitudes.size,6);
});

function validMesh(mesh){
    assert.equal(mesh.i.length,3*mesh.c.length);
    assert.ok(mesh.v.every(Number.isFinite));
    const count=mesh.v.length/3;
    assert.ok(mesh.i.every(i=>Number.isInteger(i)&&i>=0&&i<count));
    assert.ok(mesh.c.every(c=>/^#[a-fA-F0-9]{6}$/.test(c)));
}

test('the 8 skins retain one indexed topology over all 29 poses',()=>{
    // Use the same bundle scope as the production worker. Consume one skin
    // at a time to avoid retaining hundreds of full-resolution JS arrays.
    let skins=0;
    function inspect(device,view,lighting,series){
        for(const {base,frames} of series){
            skins++;
            const {rig}=base;
            assert.equal(base.mat.length,base.c.length);
            assert.ok(base.mat.every(m=>Number.isInteger(m)&&m>=0&&m<=6));
            for(let i=rig.head.start;i<rig.head.end;i++)assert.ok(base.faceUV[i]>0);
            const first=frames[0];
            validMesh(first);
            assert.equal(frames.length,29);
            for(const [index,pose] of frames.entries()){
                assert.equal(pose.v.length,first.v.length);
                assert.ok(pose.v.every(Number.isFinite));
                assert.deepEqual(pose.i,first.i);
                if(index===16||index>=21){
                    let floor=Infinity;
                    for(let i=1;i<pose.v.length;i+=3)floor=Math.min(floor,pose.v[i]);
                    assert.ok(Math.abs(floor)<.0001,'floor contact at pose '+index);
                }
            }
            for(const [,boot,arm] of rig.pairs){
                const sole=f=>frames[f].v.slice(3*boot.start,3*arm.start);
                assert.deepEqual(sole(16),sole(17));
            }
            if(skins>3){
                validMesh({...first.decorLod,v:first.v});
                assert.ok(first.decorLod.c.length<first.c.length-base.c.length);
            }
        }
        return {models:[]};
    }
    build(inspect).createBattleDraw();
    assert.equal(skins,8);
});

test('all four LODs reference the correct frame, material and instance buffers',()=>{
    const batchSource=readFileSync(join(__dirname,'../../cpu/infected-batch.js'),'utf8');
    const encode=runInThisContext('((uploadGPU,GPUBufferUsage,infectedShader)=>{'+source+
        '\n'+batchSource+'\nreturn {createInfectedBatch,runners}})');
    const buffers=[];
    const kit=encode((device,data)=>buffers.push(data),{},'');
    // Capture the actual index and vertex uploads without a GPU in CI.
    const device={createBuffer(){},queue:{writeBuffer(){}},createShaderModule(){},
        createRenderPipeline(){return {getBindGroupLayout(){}}},createBindGroup(){}};
    let models;
    build((_,view,lighting,series)=>{
        const batch=kit.createInfectedBatch(device,null,[],series);
        models=batch.models;
        return batch;
    }).createBattleDraw();
    const [vertices,indices]=buffers;
    const counts=[0,0,0];
    for(const {model} of kit.runners())counts[model]++;
    assert.equal(models.length,8*4);
    let start=0;
    for(const [index,m] of models.entries()){
        const style=Math.floor(index/4);
        if(index%4)assert.ok(m.count<models[index-1].count);
        if(style<3)assert.ok(m.bin.length>=16*counts[style]);
        assert.ok(m.count>0&&m.count%3===0);
        for(const j of indices.subarray(m.first,m.first+m.count)){
            const poseIndex=vertices[3*j];
            assert.ok(poseIndex>=start&&poseIndex<start+m.stride);
            assert.ok((vertices[3*j+1]>>>29)<=6);
        }
        if(index%4===3)start+=m.stride*29;
    }
});
