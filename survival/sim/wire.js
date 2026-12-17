// One LAN frame is a self-contained snapshot. An overdue frame can be discarded.
const codecText=new TextEncoder(),codecRead=new TextDecoder();
function writeActor(a,i,e){
    a[i]=e.id;a[i+1]=e.x;a[i+2]=e.y;a[i+3]=e.z;a[i+4]=e.yaw;
    a[i+5]=e.kind;a[i+6]=e.hp;a[i+7]=e.scale;a[i+8]=e.hit||0;a[i+9]=e.action||e.attack||0;
}
function actorData(enemies,buffer){
    const n=enemies.length,bytes=10*Float32Array.BYTES_PER_ELEMENT;
    if(!buffer?.byteLength||buffer.byteLength<n*bytes)buffer=new ArrayBuffer(Math.ceil(n/256)*256*bytes);
    const a=new Float32Array(buffer,0,n*10);
    for(let i=0;i<enemies.length;i++)writeActor(a,i*10,enemies[i]);
    return a;
}
// V13 adds the prone exit clip to normal runners and changes the city apertures.
const FRAME_MAGIC=0x42535457;
// Each record starts with 7 bytes: kind + presence bits, x, z, yaw, scale.
// Ground runners usually have consecutive IDs and no damage or animation.
// Only the preceding ID *in this packet* is used. No prior frame is needed.
const ACTOR_ID=8, ACTOR_Y=16, ACTOR_HP=32, ACTOR_HIT=64, ACTOR_POSE=128;
function encodeState(v,enemies){
    const header=codecText.encode(JSON.stringify(v)),count=enemies.length;
    if(count>20000||header.length>2000000)throw Error('局域网快照超出限制');
    const flags=new Uint8Array(count);
    let size=10+header.length+count*7,previous=0;
    for(let i=0;i<count;i++){
        const e=enemies[i];
        let f=e.kind;
        if(f<0||f>7)throw Error('未知敌人类型');
        if(e.id!==previous+1){f|=ACTOR_ID;size+=4;}
        if(e.y){f|=ACTOR_Y;size+=2;}
        if(e.hp!==v.infectedHp?.[e.kind]){f|=ACTOR_HP;size+=2;}
        if(e.hit>0){f|=ACTOR_HIT;size++;}
        if(e.action>0||e.attack>0){f|=ACTOR_POSE;size++;}
        flags[i]=f;
        previous=e.id;
    }
    const b=new ArrayBuffer(size),d=new DataView(b);
    d.setUint32(0,FRAME_MAGIC,true);
    d.setUint32(4,header.length,true);
    d.setUint16(8,count,true);
    new Uint8Array(b,10,header.length).set(header);
    let j=10+header.length;
    for(let i=0;i<count;i++){
        const e=enemies[i],f=flags[i];
        d.setUint8(j,f);
        d.setInt16(j+1,Math.round(e.x*48),true);
        d.setInt16(j+3,Math.round(e.z*48),true);
        d.setUint8(j+5,Math.round(e.yaw*128/Math.PI));
        d.setUint8(j+6,Math.min(255,Math.round(e.scale*96)));
        j+=7;
        if(f&ACTOR_ID){d.setUint32(j,e.id,true);j+=4;}
        if(f&ACTOR_Y){d.setInt16(j,Math.round(e.y*128),true);j+=2;}
        if(f&ACTOR_HP){d.setUint16(j,Math.ceil(Math.max(0,e.hp)),true);j+=2;}
        if(f&ACTOR_HIT)d.setUint8(j++,Math.min(255,e.hit*255));
        // 0..127: ordinary 0.5 s attack countdown. 128..255: action 1..8, 16 phases each.
        if(f&ACTOR_POSE)d.setUint8(j++,e.action?128+(e.action-1)*16:Math.min(127,e.attack*255));
    }
    return b;
}
function decodeState(b){
    const d=new DataView(b);
    if(b.byteLength<10||d.getUint32(0,true)!==FRAME_MAGIC)throw Error('局域网版本不一致');
    const length=d.getUint32(4,true),count=d.getUint16(8,true),bytes=b.byteLength-10-length;
    if(count>20000||length>2000000||bytes<count*7||bytes>count*17)throw Error('无效的局域网快照');
    const v=JSON.parse(codecRead.decode(new Uint8Array(b,10,length)));
    const a=new Float32Array(count*10);
    let j=10+length,id=0;
    for(let i=0;i<a.length;i+=10){
        const f=d.getUint8(j);
        a[i+1]=d.getInt16(j+1,true)/48;
        a[i+3]=d.getInt16(j+3,true)/48;
        a[i+4]=d.getInt8(j+5)*Math.PI/128;
        a[i+5]=f&7;
        a[i+7]=d.getUint8(j+6)/96;
        j+=7;
        if(f&ACTOR_ID){id=d.getUint32(j,true);j+=4;}else id++;
        a[i]=id;
        if(f&ACTOR_Y){a[i+2]=d.getInt16(j,true)/128;j+=2;}
        if(f&ACTOR_HP){a[i+6]=d.getUint16(j,true);j+=2;}
        else a[i+6]=v.infectedHp[f&7];
        if(f&ACTOR_HIT)a[i+8]=d.getUint8(j++)/255;
        if(f&ACTOR_POSE){
            const pose=d.getUint8(j++);
            a[i+9]=pose<128?pose/255:1+(pose-128)/16;
        }
    }
    if(j!==b.byteLength)throw Error('无效的局域网快照');
    return {v,actors:a};
}
