// North is -Z. Keep the map in metres, including the road and concourse meshes.
function createMap(world, go, close) {
    const atlas = document.getElementById("atlas");
    atlas.innerHTML = `
      <div class="atlas-head">
        <strong>北外滩</strong>
        <div class="atlas-layers">
          <button><kbd>M</kbd>街区总图</button>
          <button><kbd>B</kbd>地下通道</button>
        </div>
        <button class="atlas-close" aria-label="关闭地图">×</button>
      </div>
      <div class="atlas-field">
        <canvas aria-label="北外滩平面图"></canvas>
        <div class="atlas-labels"></div>
        <span class="atlas-north">N</span>
        <span class="atlas-scale"></span>
        <div class="atlas-nav">
          <button aria-label="放大">+</button>
          <button aria-label="缩小">−</button>
          <button aria-label="重置视图">⤢</button>
        </div>
      </div>
      <div class="atlas-foot"><strong>街巷</strong><div class="atlas-links"></div></div>`;
    const find = selector => atlas.querySelector(selector);
    const field = find(".atlas-field"), canvas = find("canvas");
    const ctx = canvas.getContext("2d", { alpha: false });
    const labels = find(".atlas-labels"), bar = find(".atlas-scale");
    const links = find(".atlas-links"), tabs = find(".atlas-layers").children;
    const [plus, minus, reset] = find(".atlas-nav").children;
    let width, height, player, drag, below, dirty;
    let x = 0, z = -232, zoom = 1;
    let paths;
    const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
    const scale = () => Math.min(width / 1060, height / 766) * zoom;
    const mapX = wx => width / 2 + (wx - x) * scale();
    const mapY = wz => height / 2 + (wz - z) * scale();

    // Build paths only while opening the overlay. The scene can have changed
    // since the last visit, e.g. a removed wall must leave a gap on the plan.
    function geometry() {
        const path = {};
        function layer(key) {
            return path[key] ??= new Path2D();
        }
        for (const object of world.objects) {
            if (object.active === false) continue;
            const { id, mat, mesh } = object;
            const hull = mesh && object.shapes?.[0]?.size
                && (object.shapes.length===1 || mesh.startsWith("Breach/fall/"))
                && (mesh.startsWith("Breach/") || mesh.startsWith("Blocks/"));
            const {m, size} = hull ? object.shapes[0] : object;
            if (mesh && !hull) {
                const key = { "Streets/Roadways": "roads", "Streets/Crossings": "paint",
                              "Boulevard/asphalt": "roads", "Boulevard/marking": "paint",
                              "Subway/Concourse": "tunnels" }[id];
                if (!key) continue;
                const { v, i } = world.meshes[mesh], shape = layer(key);
                for (let j = 0; j < i.length; j += 3) {
                    const a = i[j] * 3, b = i[j + 1] * 3, c = i[j + 2] * 3;
                    shape.moveTo(v[a], v[a + 2]);
                    shape.lineTo(v[b], v[b + 2]);
                    shape.lineTo(v[c], v[c + 2]);
                    shape.closePath();
                }
                continue;
            }
            if (id.startsWith("Pudong/") || mat === "basement") continue;
            const [w, h, d] = size;
            let key;
            if (mat === "ground" || mat === "lawn" || mat === "river") key = mat;
            else if (id.startsWith("CityEdge/")) key = "edge";
            else if (m[10] < -0.5 && !id.startsWith("Quay/")) {
                key = mat === "ramp" || mat === "under" ? "access" : "basementWalls";
            } else if (mat === "ramp") key = "ramp";
            else if (mat === "deck") key = "deck";
            else if (mat === "glass") key = "glass";
            else if (h > 4 || mat === "roof") key = "high";
            else key = "low";

            const shape = layer(key);
            const u = m[0] * w / 2, v = m[6] * w / 2;
            const s = m[2] * d / 2, t = m[8] * d / 2;
            const cx = m[9], cz = m[11];
            shape.moveTo(cx - u - s, cz - v - t);
            shape.lineTo(cx + u - s, cz + v - t);
            shape.lineTo(cx + u + s, cz + v + t);
            shape.lineTo(cx - u + s, cz - v + t);
            shape.closePath();
        }
        return path;
    }
    function drawBase() {
        ctx.fillStyle = "#12212c";
        ctx.fillRect(0, 0, width, height);
        const s = scale();
        ctx.save();
        ctx.translate(mapX(0), mapY(0));
        ctx.scale(s, s);
        function paint(key, fill, stroke, pixels = 0.7) {
            if (!paths[key]) return;
            ctx.fillStyle = fill;
            ctx.fill(paths[key]);
            if (stroke) {
                ctx.strokeStyle = stroke;
                ctx.lineWidth = pixels / s;
                ctx.stroke(paths[key]);
            }
        }
        paint("river", below ? "#112b38" : "#1e5065");
        paint("ground", below ? "#1b303b" : "#304454");
        paint("roads", below ? "#223946" : "#658193");
        if (!below) {
            paint("paint", "#a0b4ba");
            paint("edge", "#263b4a", "#486071");
            paint("lawn", "#547964");
            paint("low", "#7e92a0", "#465967");
            paint("glass", "#9dc7ce", "#3a5262");
            paint("high", "#d5d6c9", "#677885");
            paint("deck", "#a6bbc0", "#4a6976");
            paint("ramp", "#e9b67c", "#755b42");
        } else {
            paint("tunnels", "#5cb4af");
            paint("basementWalls", "#24414b", "#abe6dc");
        }
        paint("access", "#84ffda", "#225c53");
        ctx.restore();
        const step = (s < 1.5 ? 100 : 20) * s;
        ctx.beginPath();
        for (let u = mapX(0) % step; u < width; u += step) {
            ctx.moveTo(u, 0); ctx.lineTo(u, height);
        }
        for (let v = mapY(0) % step; v < height; v += step) {
            ctx.moveTo(0, v); ctx.lineTo(width, v);
        }
        ctx.lineWidth = 1;
        ctx.strokeStyle = "#b8e8ed17";
        ctx.stroke();
        const metres = [10, 20, 50, 100, 200].find(value => value * s >= 48) || 200;
        bar.style.width = metres * s + "px";
        bar.textContent = metres + " m";
    }
    function marker(tag, css, name) {
        const node = document.createElement(tag);
        node.className = css;
        node.textContent = name;
        labels.append(node);
        return node;
    }
    const stops = world.stops.map(([name], i) => {
        const node = marker("button", "atlas-stop", name);
        node.dataset.code = i===10 ? "N" : i;
        if(i===0)node.classList.add("atlas-down");
        node.onclick = () => go("stop", i);
        return node;
    });
    const sites = world.tours.map(([name], i) => {
        const code = String.fromCharCode(65 + i);
        const node = marker("button", "atlas-site", code);
        node.dataset.code = code;
        node.setAttribute("aria-label", name);
        const link = document.createElement("button");
        link.textContent = name;
        link.dataset.code = code;
        links.append(link);
        for (const button of [node, link]) {
            button.onclick = () => go("tour", i);
            button.onmouseenter = () => node.classList.add("atlas-hot");
            button.onmouseleave = () => node.classList.remove("atlas-hot");
        }
        return node;
    });
    const rooms = world.below.map(([name]) => marker("span", "atlas-room", name));
    const here = marker("span", "atlas-here", "");
    function place(node, wx, wz) {
        node.style.left = mapX(wx) + "px";
        node.style.top = mapY(wz) + "px";
    }
    // Place a room name on the free side of the pin. On narrow displays
    // suppress colliding labels until the player zooms in.
    function labelRooms() {
        const used = [[mapX(player.x), mapY(player.z), 17, 17]];
        for (const [i, [name, wx, wz]] of world.below.entries()) {
            const node = rooms[i], px = mapX(wx), py = mapY(wz);
            const half = name.length * 6 + 9;
            const offset = [-25, 25].find(dy => used.every(([cx, cy, w, h]) =>
                Math.abs(px - cx) > w + half || Math.abs(py + dy - cy) > h + 13));
            node.hidden = offset === undefined;
            if (node.hidden) continue;
            used.push([px, py + offset, half, 13]);
            node.classList.toggle("atlas-down", offset > 0);
            place(node, wx, wz);
        }
    }
    function draw() {
        dirty = false;
        x = clamp(x, -480, 480);
        z = clamp(z, -560, 122);
        drawBase();
        if (below) {
            labelRooms();
        } else {
            const compact = scale() < 0.54;
            atlas.classList.toggle("atlas-compact", compact);
            stops[9].classList.toggle("atlas-down", !compact);
            for (const [i, [, wx, , wz]] of world.stops.entries()) place(stops[i], wx, wz);
            for (const [i, [, wx, , wz]] of world.tours.entries()) {
                sites[i].hidden = Math.hypot(player.x - wx, player.z - wz) * scale() < 14;
                place(sites[i], wx, wz);
            }
        }
        place(here, player.x, player.z);
        here.style.transform = `translate(-50%, -50%) rotate(${-player.yaw}rad)`;
        plus.disabled = zoom === 9;
        minus.disabled = zoom === 1;
    }
    function resize() {
        width = field.clientWidth;
        height = field.clientHeight;
        const ratio = Math.min(2, devicePixelRatio);
        canvas.width = Math.round(width * ratio);
        canvas.height = Math.round(height * ratio);
        ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
        draw();
    }
    function setLayer(lower) {
        below = lower;
        atlas.classList.toggle("atlas-below", below);
        tabs[0].setAttribute("aria-pressed", !below);
        tabs[1].setAttribute("aria-pressed", below);
        resize();
    }
    function show(lower, position) {
        player = position;
        if (atlas.hidden) {
            x = 0; z = -232; zoom = 1;
            paths = geometry();
            atlas.hidden = false;
        }
        setLayer(lower);
    }
    function hide() {
        atlas.hidden = true;
        drag = null;
        paths = null;
    }
    function tick(dt, keys, position) {
        if (atlas.hidden) return;
        const pan = height * 0.65 * dt / scale();
        const dx = keys.has("KeyD") - keys.has("KeyA");
        const dz = keys.has("KeyS") - keys.has("KeyW");
        x += pan * dx;
        z += pan * dz;
        player = position;
        if (dirty || dx || dz) draw();
    }
    function magnify(factor, px = 0, py = 0) {
        const previous = scale();
        zoom = clamp(zoom * factor, 1, 9);
        x += px * (1 / previous - 1 / scale());
        z += py * (1 / previous - 1 / scale());
        dirty = true;
    }
    tabs[0].onclick = () => setLayer(false);
    tabs[1].onclick = () => setLayer(true);
    find(".atlas-close").onclick = close;
    plus.onclick = () => magnify(1.5);
    minus.onclick = () => magnify(1 / 1.5);
    reset.onclick = () => { x = 0; z = -232; zoom = 1; draw(); };
    field.addEventListener("wheel", event => {
        event.preventDefault();
        const rect = field.getBoundingClientRect();
        magnify(event.deltaY < 0 ? 1.25 : 0.8,
            event.clientX - rect.left - width / 2, event.clientY - rect.top - height / 2);
    }, { passive: false });
    canvas.onpointerdown = event => {
        if (drag || event.button !== 0) return;
        canvas.setPointerCapture(event.pointerId);
        drag = { px: event.clientX, py: event.clientY, x, z, id: event.pointerId };
    };
    canvas.onpointermove = event => {
        if (!drag || drag.id !== event.pointerId) return;
        x = drag.x - (event.clientX - drag.px) / scale();
        z = drag.z - (event.clientY - drag.py) / scale();
        dirty = true;
    };
    canvas.onlostpointercapture = () => { drag = null; };
    window.addEventListener("resize", () => { if (!atlas.hidden) resize(); });
    return { show, hide, tick, get below() { return below; } };
}
