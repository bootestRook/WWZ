// Match createMotion's collision geometry, including thin panels and the
// double-sided triangles of the collapsed road. Each match owns its removals.
function createTrace(objects) {
    const cells = new Map(), removed = new Uint8Array(objects.length);
    const width = 8, cell = n => Math.floor(n / width);
    const key = (x, z) => x * 65536 + z;
    let minX = Infinity, minZ = Infinity, maxX = -Infinity, maxZ = -Infinity;

    function add(index, shape, offset, x0, x1, y0, y1, z0, z1) {
        // Keep both adjacent cells at exact corners, even with rounded map
        // transforms. The final intersection still uses the unpadded shape.
        x0 -= 1e-5; y0 -= 1e-5; z0 -= 1e-5;
        x1 += 1e-5; y1 += 1e-5; z1 += 1e-5;
        const net = objects[index].mesh === 'EvacNet';
        const body = {index, shape, offset, x0, x1, y0, y1, z0, z1, net, seen: 0};
        const left = cell(x0), right = cell(x1), front = cell(z0), back = cell(z1);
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
    for (let index = 0; index < objects.length; index++) {
        const object = objects[index];
        if (object.active === false || !object.shapes) continue;
        for (const shape of object.shapes) {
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
                add(index, shape, -1, m[9]-x, m[9]+x, m[10]-y, m[10]+y, m[11]-z, m[11]+z);
            }
        }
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
    let query = 0, index = -1;
    function trace(x, y, z, dx, dy, dz, limit, throughNet = false) {
        query++;
        index = -1;
        let gx = cell(x), gz = cell(z);
        const sx = Math.sign(dx), sz = Math.sign(dz);
        const stepX = width / Math.abs(dx), stepZ = width / Math.abs(dz);
        let tx = dx ? ((gx + (dx > 0))*width-x) / dx : Infinity;
        let tz = dz ? ((gz + (dz > 0))*width-z) / dz : Infinity;
        const endX = dx ? x+dx*limit : x, endY = dy ? y+dy*limit : y, endZ = dz ? z+dz*limit : z;
        const x0 = Math.min(x,endX), y0 = Math.min(y,endY), z0 = Math.min(z,endZ);
        const x1 = Math.max(x,endX), y1 = Math.max(y,endY), z1 = Math.max(z,endZ);
        for (;;) {
            const group = cells.get(key(gx, gz));
            if (group) for (let j = 0; j < group.length; j++) {
                const b = group[j];
                if (b.seen === query || removed[b.index] || (throughNet && b.net)) continue;
                b.seen = query;
                if (y1 < b.y0 || y0 > b.y1 || x1 < b.x0 || x0 > b.x1 || z1 < b.z0 || z0 > b.z1) continue;
                const d = b.offset < 0 ? box(b.shape,x,y,z,dx,dy,dz,limit)
                    : triangle(b.shape.tri,b.offset,x,y,z,dx,dy,dz);
                if (d >= 0 && d <= limit) {
                    index = b.index;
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
    // The open wire mesh is a barrier to movement and interaction only.
    trace.shot = (x,y,z,dx,dy,dz,limit) => trace(x,y,z,dx,dy,dz,limit,true);
    trace.pick = (x,y,z,dx,dy,dz,limit,throughNet = false) => {
        const distance = trace(x,y,z,dx,dy,dz,limit,throughNet);
        return index < 0 ? null : {distance, index};
    };
    trace.remove = i => { removed[i] = 1; };
    return trace;
}
