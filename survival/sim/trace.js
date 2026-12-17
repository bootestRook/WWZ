// Match createMotion's collision geometry, including thin panels and the
// double-sided triangles of the collapsed road. Each match owns its removals.
// Render meshes retain their local coordinates. Share triangle batches
// across instances and rooms, including the open space between window posts.
const ballisticMeshes = new WeakMap();
function ballisticMesh(mesh) {
    if (ballisticMeshes.has(mesh)) return ballisticMeshes.get(mesh);
    const {i,v}=mesh, tri=new Float32Array(i.length*3), batches=[];
    const min=[Infinity,Infinity,Infinity], max=[-Infinity,-Infinity,-Infinity];
    for (let start=0;start<i.length;start+=72) {
        const lo=[Infinity,Infinity,Infinity], hi=[-Infinity,-Infinity,-Infinity];
        const end=Math.min(start+72,i.length);
        for (let j=start;j<end;j++) for (let k=0;k<3;k++) {
            const x=tri[3*j+k]=v[3*i[j]+k];
            lo[k]=Math.min(lo[k],x); hi[k]=Math.max(hi[k],x);
        }
        for (let k=0;k<3;k++) {
            min[k]=Math.min(min[k],lo[k]); max[k]=Math.max(max[k],hi[k]);
        }
        batches.push({lo,hi,start:start*3,end:end*3});
    }
    const data={min,max,tri,batches};
    ballisticMeshes.set(mesh,data);
    return data;
}
function createTrace(objects,meshes) {
    const cells = new Map(), removed = new Uint8Array(objects.length);
    const width = 8, cell = n => Math.floor(n / width);
    const key = (x, z) => x * 65536 + z;
    let minX = Infinity, minZ = Infinity, maxX = -Infinity, maxZ = -Infinity;

    function add(index, shape, offset, x0, x1, y0, y1, z0, z1, detail=false) {
        // Keep both adjacent cells at exact corners, even with rounded map
        // transforms. The final intersection still uses the unpadded shape.
        x0 -= 1e-5; y0 -= 1e-5; z0 -= 1e-5;
        x1 += 1e-5; y1 += 1e-5; z1 += 1e-5;
        const net = objects[index].mesh === 'EvacNet';
        // Thin bars fit between the wayfinder's sampled sight lines. For
        // walking only, project the capsule onto each local axis. Omit
        // the 20 cm step at its feet. Leave ray geometry untouched.
        const {size,m}=shape;
        const bar=!detail && size && size.filter(v=>v<.25).length>=2 ?
            {m,size:size.map((v,i)=>v+.7+.9*Math.abs(m[i+3]))} : null;
        const body = {index, shape, offset, x0, x1, y0, y1, z0, z1, net, bar, detail, seen: 0};
        const pad = bar ? .35 : 0;
        const left = cell(x0-pad), right = cell(x1+pad), front = cell(z0-pad), back = cell(z1+pad);
        minX = Math.min(left, minX); maxX = Math.max(right, maxX);
        minZ = Math.min(front, minZ); maxZ = Math.max(back, maxZ);
        for (let x = left; x <= right; x++) {
            for (let z = front; z <= back; z++) {
                const k = key(x, z);
                if (!cells.has(k)) cells.set(k, []);
                cells.get(k).push(body);
            }
        }
    }
    function insert(index, shapes, detail=false) {
        for (const shape of shapes) {
            const {m, size, tri} = shape;
            if (tri) {
                for (let i = 0; i < tri.length; i += 9) {
                    const ax = tri[i], ay = tri[i+1], az = tri[i+2];
                    const bx = tri[i+3], by = tri[i+4], bz = tri[i+5];
                    const cx = tri[i+6], cy = tri[i+7], cz = tri[i+8];
                    const nx = (by-ay)*(cz-az) - (bz-az)*(cy-ay);
                    const ny = (bz-az)*(cx-ax) - (bx-ax)*(cz-az);
                    const nz = (bx-ax)*(cy-ay) - (by-ay)*(cx-ax);
                    if (nx*nx + ny*ny + nz*nz < 1e-16) continue;
                    add(index, shape, i, Math.min(ax,bx,cx), Math.max(ax,bx,cx),
                        Math.min(ay,by,cy), Math.max(ay,by,cy), Math.min(az,bz,cz), Math.max(az,bz,cz));
                }
            } else {
                const extent = i => (Math.abs(m[i])*size[0] + Math.abs(m[i+1])*size[1] + Math.abs(m[i+2])*size[2]) / 2;
                const x = extent(0), y = extent(3), z = extent(6);
                add(index, shape, -1, m[9]-x, m[9]+x, m[10]-y, m[10]+y, m[11]-z, m[11]+z, detail);
            }
        }
    }
    for (let index=0;index<objects.length;index++) {
        const o=objects[index];
        if (o.active===false) continue;
        if (o.shapes) insert(index,o.shapes);
        if (!meshes || !(o.bodywork || o.fragile || o.surface)) continue;
        if (!o.mesh) {
            if (!o.shapes?.length) insert(index,[o],true);
            continue;
        }
        const model=ballisticMesh(meshes[o.mesh]), {min,max}=model, m=o.m.slice();
        for (let j=0;j<3;j++) for (let k=0;k<3;k++) m[9+j]+=m[j*3+k]*(min[k]+max[k])/2;
        insert(index,[{m,size:max.map((v,k)=>v-min[k]),model,basis:o.m}],true);
    }

    // Ray in the box's orthonormal basis. Intersect the three slab intervals.
    function box({m, size}, x, y, z, dx, dy, dz, limit) {
        x -= m[9]; y -= m[10]; z -= m[11];
        let lo = 0, hi = limit;
        for (let i = 0; i < 3; i++) {
            const o = x*m[i] + y*m[i+3] + z*m[i+6];
            const d = dx*m[i] + dy*m[i+3] + dz*m[i+6];
            const r = size[i] * .5;
            if (d === 0) {
                if (Math.abs(o) > r) return -1;
            } else {
                const a = (-r-o)/d, b = (r-o)/d;
                lo = Math.max(lo, Math.min(a,b));
                hi = Math.min(hi, Math.max(a,b));
                if (hi < lo) return -1;
            }
        }
        return lo;
    }
    function triangle(t, i, x, y, z, dx, dy, dz) {
        const ux = t[i+3]-t[i], uy = t[i+4]-t[i+1], uz = t[i+5]-t[i+2];
        const vx = t[i+6]-t[i], vy = t[i+7]-t[i+1], vz = t[i+8]-t[i+2];
        const px = dy*vz-dz*vy, py = dz*vx-dx*vz, pz = dx*vy-dy*vx;
        const det = px*ux + py*uy + pz*uz;
        if (Math.abs(det) < 1e-10) return -1;
        x -= t[i]; y -= t[i+1]; z -= t[i+2];
        const u = (x*px + y*py + z*pz)/det;
        if (u < -1e-9 || u > 1+1e-9) return -1;
        const qx = y*uz-z*uy, qy = z*ux-x*uz, qz = x*uy-y*ux;
        const v = (dx*qx + dy*qy + dz*qz)/det;
        if (v < -1e-9 || u+v > 1+1e-9) return -1;
        return (vx*qx + vy*qy + vz*qz)/det;
    }

    // Visit cells along the ray in distance order. Large surfaces span many
    // cells, so test their full segment just once without allocating a Set.
    // Reject whole runs of adjacent faces before testing individual triangles.
    // Props use the same orthonormal basis as the collision boxes.
    let face=-1;
    function meshDistance({basis:m,model},x,y,z,dx,dy,dz,limit) {
        x-=m[9]; y-=m[10]; z-=m[11];
        const a=x*m[0]+y*m[3]+z*m[6], b=x*m[1]+y*m[4]+z*m[7], c=x*m[2]+y*m[5]+z*m[8];
        const u=dx*m[0]+dy*m[3]+dz*m[6], v=dx*m[1]+dy*m[4]+dz*m[7], w=dx*m[2]+dy*m[5]+dz*m[8];
        let closest=-1;
        for (const {lo,hi,start,end} of model.batches) {
            const x1=a+u*limit,y1=b+v*limit,z1=c+w*limit;
            if (lo[0]>Math.max(a,x1)||hi[0]<Math.min(a,x1)||lo[1]>Math.max(b,y1)||hi[1]<Math.min(b,y1)||
                lo[2]>Math.max(c,z1)||hi[2]<Math.min(c,z1)) continue;
            for (let i=start;i<end;i+=9) {
                const d=triangle(model.tri,i,a,b,c,u,v,w);
                if (d>=0 && d<=limit) {closest=i;limit=d;}
            }
        }
        if (closest<0) return -1;
        face=closest;
        return limit;
    }
    let query = 0, index = -1, contact;
    function trace(x, y, z, dx, dy, dz, limit, throughNet = false, walking = false) {
        query++;
        index = -1;
        let gx = cell(x), gz = cell(z);
        const sx = Math.sign(dx), sz = Math.sign(dz);
        const stepX = width / Math.abs(dx), stepZ = width / Math.abs(dz);
        let tx = dx ? ((gx + (dx > 0))*width-x) / dx : Infinity;
        let tz = dz ? ((gz + (dz > 0))*width-z) / dz : Infinity;
        const endX = dx ? x+dx*limit : x, endY = dy ? y+dy*limit : y, endZ = dz ? z+dz*limit : z;
        const r = walking ? .35 : 0, h = walking ? .8 : 0;
        const x0 = Math.min(x,endX)-r, y0 = Math.min(y,endY)-h, z0 = Math.min(z,endZ)-r;
        const x1 = Math.max(x,endX)+r, y1 = Math.max(y,endY)+h, z1 = Math.max(z,endZ)+r;
        for (;;) {
            const group = cells.get(key(gx, gz));
            if (group) for (let j = 0; j < group.length; j++) {
                const b = group[j];
                if (b.seen === query || removed[b.index] || (throughNet && b.net)) continue;
                b.seen = query;
                if (b.detail && !throughNet) continue;
                if (throughNet && !b.detail && meshes && objects[b.index].mesh &&
                    (objects[b.index].bodywork || objects[b.index].fragile || objects[b.index].surface)) continue;
                if (y1 < b.y0 || y0 > b.y1 || x1 < b.x0 || x0 > b.x1 || z1 < b.z0 || z0 > b.z1) continue;
                if (walking) {
                    if (!b.bar || box(b.bar,x,y,z,dx,dy,dz,limit)<0) continue;
                    // The capsule rounds corners. Keep a diagonal path
                    // open when only the inflated box's corner grazes it.
                    const {size,m}=b.shape;
                    let reach=r*Math.hypot(dx,dz);
                    for (let k=0;k<3;k++) reach+=.5*size[k]*Math.abs(dx*m[k+6]-dz*m[k]);
                    if (Math.abs(dx*(m[11]-z)-dz*(m[9]-x))<=reach) return 0;
                    continue;
                }
                let d = b.offset < 0 ? box(b.shape,x,y,z,dx,dy,dz,limit)
                    : triangle(b.shape.tri,b.offset,x,y,z,dx,dy,dz);
                if (d>=0 && b.shape.model) d=meshDistance(b.shape,x,y,z,dx,dy,dz,limit);
                if (d >= 0 && d <= limit) {
                    index = b.index;
                    contact = b;
                    limit = d;
                }
            }
            if (Math.min(tx,tz) > limit || (tx === Infinity && tz === Infinity)) break;
            if (tx < tz) {
                gx += sx;
                if (sx > 0 ? gx > maxX : gx < minX) break;
                tx += stepX;
            } else {
                gz += sz;
                if (sz > 0 ? gz > maxZ : gz < minZ) break;
                tz += stepZ;
            }
        }
        return limit;
    }
    trace.crossesBar = (a,b) => trace(a.x,a.y+1,a.z,b.x-a.x,b.y-a.y,b.z-a.z,1,false,true)===0;
    // The open wire mesh is a barrier to movement and interaction only.
    trace.shot = (x,y,z,dx,dy,dz,limit) => trace(x,y,z,dx,dy,dz,limit,true);
    trace.pick = (x,y,z,dx,dy,dz,limit,throughNet = false) => {
        const distance = trace(x,y,z,dx,dy,dz,limit,throughNet);
        return index < 0 ? null : {distance, index};
    };
    trace.contact = (x,y,z,dx,dy,dz,limit,throughNet=true) => {
        const distance=trace(x,y,z,dx,dy,dz,limit,throughNet);
        if (index<0) return null;
        const point=[x+dx*distance,y+dy*distance,z+dz*distance];
        const {shape,offset}=contact, {m,model}=shape;
        let nx,ny,nz;
        if (offset>=0 || model) {
            const t=model?model.tri:shape.tri, i=model?face:offset;
            const ax=t[i+3]-t[i],ay=t[i+4]-t[i+1],az=t[i+5]-t[i+2];
            const bx=t[i+6]-t[i],by=t[i+7]-t[i+1],bz=t[i+8]-t[i+2];
            nx=ay*bz-az*by;ny=az*bx-ax*bz;nz=ax*by-ay*bx;
            if (model) [nx,ny,nz]=[nx*m[0]+ny*m[1]+nz*m[2],nx*m[3]+ny*m[4]+nz*m[5],nx*m[6]+ny*m[7]+nz*m[8]];
        } else {
            let best=Infinity;
            for (let k=0;k<3;k++) {
                const local=(point[0]-m[9])*m[k]+(point[1]-m[10])*m[k+3]+(point[2]-m[11])*m[k+6];
                const error=Math.abs(Math.abs(local)-.5*shape.size[k]);
                if (error<best) {best=error;nx=m[k];ny=m[k+3];nz=m[k+6];}
            }
        }
        const scale=(dx*nx+dy*ny+dz*nz>0?-1:1)/Math.hypot(nx,ny,nz);
        return {index,distance,point,normal:[nx*scale,ny*scale,nz*scale]};
    };
    // Blast candidates share the broad phase used for bullets.
    trace.nearby = (x,y,z,r) => {
        const found=new Map();
        for (let gx=cell(x-r);gx<=cell(x+r);gx++) for (let gz=cell(z-r);gz<=cell(z+r);gz++) {
            const group=cells.get(key(gx,gz));
            if (!group) continue;
            for (const b of group) {
                const i=b.index;
                if (removed[i]||found.has(i)||!objects[i].fragile||(!b.detail && objects[i].mesh)) continue;
                if (x+r<b.x0||x-r>b.x1||y+r<b.y0||y-r>b.y1||z+r<b.z0||z-r>b.z1) continue;
                const {m,size}=b.shape;
                const p=m.slice(9);
                for (let k=0;k<3;k++) {
                    const d=(x-m[9])*m[k]+(y-m[10])*m[k+3]+(z-m[11])*m[k+6];
                    const u=Math.min(size[k]*.46,Math.max(-size[k]*.46,d));
                    for(let j=0;j<3;j++)p[j]+=u*m[j*3+k];
                }
                if (Math.hypot(p[0]-x,p[1]-y,p[2]-z)<r) found.set(i,p);
            }
        }
        return found;
    };
    trace.replace = (i,shapes) => {
        // A cut never extends beyond the original panel. Drop its old
        // collision runs in the affected cells before indexing the new ones.
        const {m,size}=objects[i],r=Math.hypot(...size)/2+.36;
        for (let x=cell(m[9]-r);x<=cell(m[9]+r);x++) for (let z=cell(m[11]-r);z<=cell(m[11]+r);z++) {
            const k=key(x,z),group=cells.get(k);
            if (group) cells.set(k,group.filter(b=>b.index!==i));
        }
        insert(i,shapes);
    };
    trace.remove = i => { removed[i] = 1; };
    return trace;
}
