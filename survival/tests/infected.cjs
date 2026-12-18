// node --test survival/tests/infected.cjs
// Capture the animation series before its GPU upload, including special outfits.
'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const {runInThisContext}=require('node:vm');
const source=['survival/sim/catalog.js','cpu/scene.js','cpu/infected.js','cpu/rush.js','survival/render/crowd.js']
    .map(name=>readFileSync(join(__dirname,'../..',name),'utf8')).join('\n');
const build=runInThisContext('(createInfectedBatch=>{'+source+
    '\nreturn {createBattleDraw,INFECTED}})');
const clips=['crawl','','','call','leap','charge','spit','','call','',
    'slam','leap','spit','charge','spit','call','leap','slam',''];
const frameCounts=clips.map(clip=>32+({'':0,crawl:10,call:2,leap:2,charge:9,spit:2,slam:3})[clip]);

test('菜单人潮保持三种步态，普通怪移动时延续同一体型和衣色',()=>{
    const {createBattleDraw,INFECTED}=build(()=>{
        const models=Array.from({length:frameCounts.length*4},()=>({stride:1,bin:new Float32Array(16*256),fill:0}));
        return {models,submit(){
            const rows=[];
            for(const [index,mesh] of models.entries()){
                for(let i=0;i<mesh.fill;i+=16){
                    const p=mesh.bin.subarray(i,i+16);
                    assert(p.every(Number.isFinite));
                    assert(p[8]>=0&&p[8]<16&&p[9]===(p[8]+1)%16);
                    rows.push({skin:index>>2,dye:p[15],x:p[0],z:p[2],stride:p[8]+p[12]});
                }
                mesh.fill=0;
            }
            return rows;
        }};
    });
    const draw=createBattleDraw(),cam={x:0,y:1.66,z:-100},visible=()=>true;
    const before=draw(null,cam,0,visible),after=draw(null,cam,1,visible);
    assert.deepEqual([...new Set(before.map(r=>r.skin))],[0,1,2]);
    // Actors fade out between the end of each approach and its restart.
    assert.deepEqual([...new Set(after.map(r=>r.skin))],[0,1,2]);
    assert(before.some(r=>after.some(q=>r.dye===q.dye&&r.skin===q.skin&&r.z!==q.z)));
    const runners=INFECTED.filter(t=>!t.rank);
    function move(time){
        const actors=[...runners,...Array(32).fill(runners[0])].flatMap(({kind,hp,scale},i)=>
            [i+1,i,0,-83+5*time,0,kind,hp,scale,0,0]);
        return draw(null,cam,time,visible,{v:{time,phase:'wave',events:[]},actors}).sort((a,b)=>a.x-b.x);
    }
    const first=move(0),second=move(.1);
    assert.equal(first.length,42);
    assert.equal(new Set(first.slice(10).map(r=>r.dye)).size,8);
    for(const [i,r] of first.entries()){
        assert(r.skin<3&&r.skin===second[i].skin);
        assert.equal(r.dye,second[i].dye);
        assert.notEqual(r.stride,second[i].stride);
    }
});

test('六种命中有独立反应，衣物血迹跟随角色，正反向倒地和重开不串状态',()=>{
    let packet;
    const draw=build(()=>{
        const models=Array.from({length:frameCounts.length*4},()=>({stride:1,bin:new Float32Array(16),fill:0}));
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

test('攀爬仅看动作阶段。远近模型和死亡首帧延续同一姿势，盾随耐久破裂',()=>{
    let skin,pose,lod,dye;
    const {createBattleDraw,INFECTED}=build(()=>{
        const models=Array.from({length:frameCounts.length*4},()=>({stride:1,bin:new Float32Array(16),fill:0}));
        return {models,submit(){
            const i=models.findIndex(m=>m.fill);
            skin=i>>2;
            lod=i%4;
            dye=models[i].bin[15];
            pose=models[i].bin.slice(8,15);
            models[i].fill=0;
            assert(pose.every(Number.isFinite));
            for(const f of pose.slice(0,4))assert(f>=0&&f<frameCounts[skin]);
            for(const f of pose.slice(4))assert(f>=0&&f<=1);
        }};
    });
    const draw=createBattleDraw();
    const v={phase:'prep',time:0,events:[],infectedHp:INFECTED.map(t=>t.hp)};
    function frame(kind,action,z=-5,hp=v.infectedHp[kind],fence=false){
        const actors=[kind+1,0,fence?2:0,fence?-91.6:0,0,kind,hp,INFECTED[kind].scale,0,action];
        v.time+=1/60;
        draw(null,{x:0,y:1.66,z},v.time,()=>true,{v,actors});
        return pose;
    }
    // Standing on a balcony and at the old north fence no longer invents a climb.
    frame(0,0);
    assert.equal(frame(0,0,-90,50,true)[2],16);
    assert.equal(frame(0,1)[5],0);
    assert.equal(frame(0,1.5)[5],1);
    const kinds=[0,0,0,1,2,3,4,0,0];
    for(let action=1;action<=8;action++){
        for(let i=0;i<16;i++){
            const code=action+i/16;
            const near=frame(kinds[action],code);
            assert.deepEqual(frame(kinds[action],code,-150),near);
            assert.equal(near[6],1);
        }
    }
    assert.equal(frame(6,3.7)[3],33);
    // Ordinary runners share the phase byte with the leaper, not its poses.
    for(let i=0;i<16;i++){
        const code=4+i/16,near=frame(0,code);
        assert.deepEqual(frame(0,code,-150),near);
        if(i<11)assert(near[2]>=32&&near[2]<40&&near[3]>=32&&near[3]<40&&near[6]===1);
    }
    assert(frame(0,4.999)[6]<.02);
    const shield=v.infectedHp[7]*.55;
    frame(7,0,-5,shield+1);
    assert.equal(skin,9);
    frame(7,0,-5,shield);
    assert.equal(skin,18);
    const ordinary=new Set(),unique=new Set();
    for(const {kind,rank,skill} of INFECTED){
        const action=[0,3,4,5,6,0,3,0][skill];
        for(let i=0;i<16;i++){
            const code=action+i/16;
            const near=frame(kind,code),model=skin;
            assert.deepEqual(frame(kind,code,-300),near);
            assert.equal(skin,model);
            if(rank===2)assert.equal(lod,2);
            if(kind===17||kind===24)assert.equal(near[3]===34,i>=11);
        }
        if(rank)unique.add(skin);
        else ordinary.add(skin+'-'+dye);
    }
    assert.equal(ordinary.size,10);
    assert.equal(unique.size,15);
    const leap=frame(2,4.6);
    v.events.push({type:'kill',id:1,t:v.time,eid:3,x:0,y:0,z:0,yaw:0,scale:1,kind:2});
    draw(null,{x:0,y:1.66,z:-5},v.time,()=>true,{v,actors:[]});
    assert.deepEqual(pose.slice(0,2),leap.slice(2,4));
    assert(Math.abs(pose[4]-leap[5])<.001);
    v.time=0;v.events=[];
    const crawl=frame(0,4.35);
    v.events.push({type:'kill',id:1,t:v.time,eid:1,x:0,y:0,z:0,yaw:0,scale:1,kind:0});
    draw(null,{x:0,y:1.66,z:-5},v.time+=.08,()=>true,{v,actors:[]});
    assert.deepEqual(pose.slice(0,2),crawl.slice(2,4));
    assert.equal(pose[2],24);
    assert.equal(pose[3],24);
});

test('普通、特殊和破盾模型保持同一拓扑，蹬地、落地和伏低时鞋底贴地',()=>{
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
            const first=frames[0],clip=clips[skins-1];
            validMesh(first);
            assert.equal(frames.length,frameCounts[skins-1]);
            for(const [index,pose] of frames.entries()){
                assert.equal(pose.v.length,first.v.length);
                assert.ok(pose.v.every(Number.isFinite));
                assert.deepEqual(pose.i,first.i);
                if(index===16||index>=21&&index<=32||index===33&&clip!=='charge'&&clip!=='leap'||index===34&&clip==='slam'){
                    let floor=Infinity;
                    for(let i=1;i<pose.v.length;i+=3)floor=Math.min(floor,pose.v[i]);
                    assert.ok(Math.abs(floor)<.0001,'floor contact at pose '+index);
                }
            }
            for(const [,boot,arm] of rig.pairs){
                const sole=f=>frames[f].v.slice(3*boot.start,3*arm.start);
                assert.deepEqual(sole(16),sole(17));
                assert.ok(Math.abs(sole(29)[1])<.001);
            }
            const height=(f,part,row)=>frames[f].v[3*(part.start+row*part.n)+1];
            const head=f=>height(f,rig.head,8);
            if(clip==='crawl'){
                // Probe every vertex at maximum runner scale. Linear in-between
                // poses are bounded by these same keys on all four LODs.
                for(let f=32;f<40;f++){
                    const {v}=frames[f];
                    let ceiling=0,floor=Infinity,width=0;
                    for(let i=1;i<v.length;i+=3){
                        ceiling=Math.max(ceiling,v[i]);
                        floor=Math.min(floor,v[i]);
                        width=Math.max(width,Math.abs(v[i-1]));
                    }
                    assert(ceiling*1.06+.003<.78&&Math.abs(floor)<.001);
                    assert(.42+width*1.06*1.09<.78);
                }
                assert(head(32)<head(40)&&head(40)<head(41)&&head(41)<head(29));
            }
            assert(head(31)<head(16)-.32);
            for(const [side,[,,arm]] of rig.pairs.entries())
                assert(height(18+side,arm,16)>height(19-side,arm,16)+.25);
            if(clip==='call')assert(head(33)>head(32)+.19);
            if(clip==='leap')assert(head(32)<head(16)-.39);
            if(clip==='charge')assert(Math.abs(height(33,rig.pairs[0][1],0)-height(37,rig.pairs[0][1],0))>.08);
            if(clip==='spit')assert(head(32)>head(33)+.17);
            if(clip==='slam'){
                for(const [,,arm] of rig.pairs){
                    assert(height(33,arm,16)>head(33));
                    assert(height(34,arm,16)<.39);
                }
                const plate=frames[34].v.slice(base.v.length).filter((_,i)=>i%3===1);
                assert(Math.min(...plate)<.005);
            }
            if(skins>3){
                validMesh({...first.decorLod,v:first.v});
                assert.ok(first.decorLod.c.length<first.c.length-base.c.length);
            }
        }
        return {models:[]};
    }
    build(inspect).createBattleDraw();
    assert.equal(skins,frameCounts.length);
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
    assert.equal(models.length,frameCounts.length*4);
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
        if(index%4===3)start+=m.stride*frameCounts[style];
    }
    assert(start*16<64*1024*1024);
});
