'use strict';
// Flood from playable streets, patrols and service doors, using the same
// solids and capsule sweeps as the host. No render meshes or camera data.
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const source=['../cpu/motion','sim/catalog','sim/trace','sim/navigation']
    .map(f=>readFileSync(join(__dirname,f+'.js'),'utf8')).join('\n');
const {createMotion,createTrace,defenceObjects,chaseKey,chaseStep,chaseDirections,isolatedDeck}=
    new Function(source+'\nreturn {createMotion,createTrace,defenceObjects,chaseKey,chaseStep,chaseDirections,isolatedDeck}')();
const {objects,streets,seeds}=JSON.parse(readFileSync(0,'utf8'));
const solids=defenceObjects(objects);
const s={motion:createMotion(solids),trace:createTrace(solids)};
const queue=[],seen=new Set(),flat=[];
function visit(a) {
    if (!a || seen.has(chaseKey(a))) return;
    seen.add(chaseKey(a));
    queue.push(a);
}
// Flood the streets first. A roof may have its own exit or patrol without
// any walking connection to the street below it.
function flood(starts,flag) {
    const first=queue.length;
    for (const [x,y,z] of starts) {
        for (let u=-1;u<=1;u++) for (let w=-1;w<=1;w++)
            visit(chaseStep(s,{x,y,z},Math.round(x)+u,Math.round(z)+w));
    }
    for (let i=first;i<queue.length;i++) {
        const a=queue[i];
        let mask=flag,level=true;
        for (const [j,[u,w]] of chaseDirections.entries()) {
            const b=chaseStep(s,a,a.x+u,a.z+w);
            if (!b) continue;
            visit(b);
            if (Math.abs(b.y-a.y)>.001) level=false;
            mask|=1<<j;
        }
        if (level) flat.push({x:a.x,y:Math.round(a.y*1000)/1000,z:a.z,mask});
    }
}
flood(streets,0);
flood(seeds,isolatedDeck);
flat.sort((a,b)=>a.x-b.x || a.y-b.y || a.z-b.z);
const rows=[];
for (const {x,y,z,mask} of flat) {
    const i=rows.length-5;
    if (rows[i]===x && rows[i+1]===y && rows[i+2]+rows[i+3]===z && rows[i+4]===mask)
        rows[i+3]++;
    else rows.push(x,y,z,1,mask);
}
console.error('Navigation:',queue.length,'cells,',flat.length,'flat,',rows.length/5,'runs');
process.stdout.write(JSON.stringify(rows));
