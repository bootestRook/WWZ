// Positions are in Godot world metres. The player's origin is the bottom
// of a vertical capsule, including on ramps and in the underground passages.
function createMotion(objects) {
    const R = 0.35, H = 1.8, SPINE = H - 2 * R;
    const cells = new Map(), entries = new WeakMap();
    const cell = value => Math.floor(value / 8);
    const key = (x, z) => x * 65536 + z;
    const clamp = (x, min, max) => Math.max(min, Math.min(x, max));

    // Pad horizontal bounds by R so a point lookup covers the entire capsule.
    function add(list, body, x0, x1, y0, y1, z0, z1) {
        body.x0 = x0 - R; body.x1 = x1 + R;
        body.z0 = z0 - R; body.z1 = z1 + R;
        body.bottom = y0; body.top = y1;
        list.push(body);
        for (let x = cell(body.x0); x <= cell(body.x1); x++) {
            for (let z = cell(body.z0); z <= cell(body.z1); z++) {
                const k = key(x, z);
                if (!cells.has(k)) cells.set(k, new Set());
                cells.get(k).add(body);
            }
        }
    }
    function update(obj, shapes=obj.shapes) {
        const old = entries.get(obj);
        if (old) {
            for (const b of old) {
                for (let x = cell(b.x0); x <= cell(b.x1); x++) {
                    for (let z = cell(b.z0); z <= cell(b.z1); z++) {
                        const k = key(x, z), group = cells.get(k);
                        group.delete(b);
                        if (!group.size) cells.delete(k);
                    }
                }
            }
            entries.delete(obj);
        }
        if (obj.active === false || !shapes?.length) return;
        const list = [];
        entries.set(obj, list);
        for (const {m, size, tri} of shapes) {
            if (tri) {
                for (let i = 0; i < tri.length; i += 9) {
                    const [ax, ay, az, bx, by, bz, cx, cy, cz] = tri.slice(i, i + 9);
                    const ux = bx - ax, uy = by - ay, uz = bz - az;
                    const vx = cx - ax, vy = cy - ay, vz = cz - az;
                    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
                    const area = Math.hypot(nx, ny, nz);
                    if (area < 1e-8) continue;
                    add(list, {tri, i, nx: nx / area, ny: ny / area, nz: nz / area},
                        Math.min(ax, bx, cx), Math.max(ax, bx, cx), Math.min(ay, by, cy),
                        Math.max(ay, by, cy), Math.min(az, bz, cz), Math.max(az, bz, cz));
                }
            } else {
                const a = size[0] / 2, b = size[1] / 2, c = size[2] / 2;
                const span = i => Math.abs(m[i]) * a + Math.abs(m[i + 1]) * b + Math.abs(m[i + 2]) * c;
                const dx = span(0), dy = span(3), dz = span(6);
                add(list, {m, a, b, c}, m[9] - dx, m[9] + dx, m[10] - dy, m[10] + dy, m[11] - dz, m[11] + dz);
            }
        }
    }
    for (const obj of objects) update(obj);

    // Vector from the obstacle to the closest point on the capsule spine.
    let dx, dy, dz;
    function box(body, x, y, z) {
        const {m, a, b, c} = body;
        x -= m[9]; y -= m[10]; z -= m[11];
        const u = x * m[0] + y * m[3] + z * m[6];
        const v = x * m[1] + y * m[4] + z * m[7];
        const w = x * m[2] + y * m[5] + z * m[8];
        // Distance to a box is convex on the spine. Find the minimum
        // along it in local space, fast-pathing upright boxes.
        let t = clamp(-y, 0, SPINE);
        if (Math.abs(m[4]) < 0.9999999) {
            let lo = 0, hi = SPINE;
            t = 0;
            for (let j = 0; j < 14; j++) {
                const px = u + t * m[3], py = v + t * m[4], pz = w + t * m[5];
                const slope = (px - clamp(px, -a, a)) * m[3] + (py - clamp(py, -b, b)) * m[4]
                    + (pz - clamp(pz, -c, c)) * m[5];
                if (slope === 0 || (t === 0 && slope > 0) || (t === SPINE && slope < 0)) break;
                if (slope < 0) lo = t; else hi = t;
                t = j === 0 ? SPINE : (lo + hi) / 2;
            }
        }
        const px = u + t * m[3], py = v + t * m[4], pz = w + t * m[5];
        const ex = px - clamp(px, -a, a), ey = py - clamp(py, -b, b), ez = pz - clamp(pz, -c, c);
        dx = ex * m[0] + ey * m[1] + ez * m[2];
        dy = ex * m[3] + ey * m[4] + ez * m[5];
        dz = ex * m[6] + ey * m[7] + ez * m[8];
    }

    function triangle(body, x, y, z) {
        const {tri, i, nx, ny, nz} = body;
        const d = (x - tri[i]) * nx + (y - tri[i + 1]) * ny + (z - tri[i + 2]) * nz;
        const t = ny ? clamp(-d / ny, 0, SPINE) : 0;
        const plane = d + ny * t;
        let inside = true, best = Infinity;
        // Either the nearest point projects inside the face, or it lies
        // on one of its three edges. Both tests work on vertical faces too.
        for (let j = i; j < i + 9; j += 3) {
            const k = j === i + 6 ? i : j + 3;
            const u = tri[k] - tri[j], v = tri[k+1] - tri[j+1], w = tri[k+2] - tri[j+2];
            const a = x - tri[j], b = y - tri[j+1], c = z - tri[j+2];
            if ((v*c-w*(b+t))*nx + (w*a-u*c)*ny + (u*(b+t)-v*a)*nz < 0) inside = false;
            const flat = u*u + w*w;
            let s = flat ? clamp((a*u + c*w) / flat, 0, 1) : 0;
            const h = clamp(s*v-b, 0, SPINE);
            if (h === 0 || h === SPINE) s = clamp((a*u + (b+h)*v + c*w) / (flat + v*v), 0, 1);
            const ex = a-u*s, ey = b+h-v*s, ez = c-w*s;
            const dist2 = ex*ex + ey*ey + ez*ez;
            if (dist2 < best) {
                best = dist2;
                dx = ex; dy = ey; dz = ez;
            }
        }
        if (inside) {
            dx = plane*nx; dy = plane*ny; dz = plane*nz;
        }
    }

    function contact(b, x, y, z) {
        if (x < b.x0 || x > b.x1 || y > b.top || y + H < b.bottom || z < b.z0 || z > b.z1) return 0;
        if (b.m) box(b, x, y + R, z);
        else triangle(b, x, y + R, z);
        const d2 = dx*dx + dy*dy + dz*dz;
        if (d2 > R*R || d2 < 1e-16) return 0;
        const d = Math.sqrt(d2);
        dx /= d; dy /= d; dz /= d;
        return R - d;
    }

    function move(p, dt) {
        const snap = p.grounded && p.vy <= 0;
        p.x += p.vx * dt;
        p.z += p.vz * dt;
        p.y += p.vy * dt;
        p.grounded = false;
        for (let pass = 0; pass < 4; pass++) {
            const nearby = cells.get(key(cell(p.x), cell(p.z)));
            if (!nearby) return;
            let changed = false;
            for (const b of nearby) {
                const overlap = contact(b, p.x, p.y, p.z);
                if (!overlap) continue;
                const correction = overlap + 0.00001;
                if (dy >= Math.SQRT1_2) {
                    p.y += correction / dy;
                    if (p.vy <= 0) {
                        p.vy = 0;
                        p.grounded = true;
                    }
                } else if (dy <= -Math.SQRT1_2) {
                    p.y += correction / dy;
                    p.vy = Math.min(0, p.vy);
                } else if (snap && b.top > p.y && b.top - p.y <= 0.2) {
                    p.y = b.top + 0.00001;
                    p.vy = 0;
                    p.grounded = true;
                } else {
                    // Slide parallel to steep surfaces without climbing them.
                    const k = 1 / (dx*dx + dz*dz);
                    p.x += dx * correction * k;
                    p.z += dz * correction * k;
                    const inward = Math.min(0, p.vx*dx + p.vz*dz) * k;
                    p.vx -= inward * dx;
                    p.vz -= inward * dz;
                }
                changed = true;
            }
            if (!changed) break;
        }
        if (snap && !p.grounded) {
            // Match the 40 cm snap on the Godot controller. Probe in short
            // increments so that the sample stays above the floor normal.
            const nearby = cells.get(key(cell(p.x), cell(p.z)));
            if (!nearby) return;
            for (let i = 1; i <= 4; i++) {
                const low = p.y - 0.1*i;
                let foot = -Infinity;
                for (const b of nearby) {
                    const overlap = contact(b, p.x, low, p.z);
                    if (overlap && dy >= Math.SQRT1_2) foot = Math.max(foot, low + overlap / dy);
                }
                if (foot !== -Infinity) {
                    p.y = foot + 0.00001;
                    p.vy = 0;
                    p.grounded = true;
                    break;
                }
            }
        }
    }

    function step(p, dt, forward, right, sprint, jump, reset = true) {
        const speed = (sprint ? 9.75 : 6) / Math.max(1, Math.hypot(forward, right));
        const sa = Math.sin(p.yaw), ca = Math.cos(p.yaw);
        const vx = p.vx || 0, vz = p.vz || 0;
        const ax = speed * (right*ca - forward*sa) - vx;
        const az = speed * (-forward*ca - right*sa) - vz;
        const f = Math.min(1, 47 * dt / Math.hypot(ax, az));
        p.vx = vx + f * ax;
        p.vz = vz + f * az;
        p.vy = jump && p.grounded ? 6.6 : (p.vy || 0) - 19.5 * dt;
        return integrate(p, dt, reset);
    }

    function integrate(p, dt, reset = true) {
        // Never move more than a third of the capsule radius before
        // resolving contact, even after a long fall onto a thin floor.
        const n = Math.max(1, Math.ceil(Math.hypot(p.vx, p.vy, p.vz) * dt / 0.11));
        for (let i = 0; i < n; i++) move(p, dt / n);
        // A caller with its own death rules handles the exit in place.
        if (p.y >= -10) return;
        if (!reset) return true;
        Object.assign(p, {
            x: 0, y: 0.035, z: 8, yaw: 0, pitch: -Math.PI / 45,
            vx: 0, vy: 0, vz: 0, grounded: false
        });
    }

    return { step, integrate, update };
}
