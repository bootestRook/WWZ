"""Street-level cladding on the existing blocks around the east annex.

The original building remains the collision envelope. Recessed-looking
glass and stone reveals sit against that envelope. The overhangs and
projecting signs start above walking height.
"""

from export_world import IDENTITY


def dress_frontage(world):
    objects, signs = world["objects"], world["signs"]
    buildings = {o["id"]: o for o in objects}
    for finish, blocks in (
        ("brick", ("Mall/Wall_1378", "CityEdge/Slab_3619", "Mall/Wall_1345")),
        ("limestone", ("Mall/Slab_1347", "Mall/Slab_1396", "CityEdge/Slab_3628")),
        ("office", ("Mall/Slab_1379", "Mall/Wall_1348", "CityEdge/Slab_3622")),
    ):
        for key in blocks:
            buildings[key]["finish"] = finish

    stone, slate, bronze = "#deceb4", "#34424d", "#cb9960"
    pine, oxblood, blue, ochre = "#164c47", "#8e332b", "#23445a", "#b36835"

    def row(key, normal, shops, blade=None, awnings=()):
        # Local u runs left to right when looking at a storefront.
        nx, nz = normal
        wall = buildings[key]
        x, _, z = wall["m"][9:]
        w, height, d = wall["size"]
        x += nx * w / 2
        z += nz * d / 2
        length = d if nx else w
        finish = wall["finish"]
        floor = 4 if finish == "limestone" else 3.8

        def trim(u, y, depth, span, h, t, color, mat="metal"):
            origin = [round(x + nz * u + nx * depth, 4), round(y, 4), round(z - nx * u + nz * depth, 4)]
            size = [t, h, span] if nx else [span, h, t]
            objects.append({"id": f"{key}/Trim_{len(objects)}", "layer": 1, "mesh": "",
                            "m": IDENTITY[:9] + origin, "size": [round(n, 4) for n in size],
                            "mat": mat, "color": color, "shapes": []})

        def label(u, y, depth, size, text, facing):
            a, b = facing
            m = [b, 0, a, 0, 1, 0, -a, 0, b, x + nz*u + nx*depth, y, z - nx*u + nz*depth]
            signs.append({"m": m, "text": text, "height": size, "color": "#fff0c6"})

        # Common stone plinth and projecting cornices follow the storeys.
        trim(0, .22, .12, length, .44, .24, slate, "concrete")
        trim(0, floor - .17, .29, length + .1, .34, .6, stone, "concrete")
        trim(0, floor + .06, .19, length, .12, .4, bronze)
        for y in (floor * 2, floor * 4, height - .23):
            trim(0, y, .22, length, .33, .46, stone, "concrete")
            trim(0, y - .21, .15, length, .09, .32, slate)

        if not shops:
            # The long return follows the loading lane behind the bookstore.
            trim(0, 1.82, .05, length, 3.15, .11, "#43505b")
            trim(0, 3.32, 1.02, length, .16, 2.07, slate)
            for j in range(-3, 4):
                centre = j * 8.25
                trim(centre, 1.55, .12, 5.2, 3.1, .1, "#75818b")
                trim(centre, 2.47, .21, 4.75, .48, .12, "#39525c", "glass")
                trim(centre, 3.21, 1.91, 3.8, .08, .13, "#ffdb95", "glow")
                trim(centre + 3.7, 1.63, .17, .42, 3.26, .34, stone, "concrete")
            return

        # Line the pilasters up with the joints in the procedural windows.
        pitch = {"brick": 4.8, "limestone": 5.5, "office": 4}[finish]
        crest = min(floor * 5, height - .6)
        trim(0, crest + .27, .24, length, .23, .5, stone, "concrete")
        for j in range(1, int((length - .5) / pitch) + 1):
            u = (j * pitch - length / 2) * (nz - nx)
            trim(u, (crest + floor) / 2, .095, .38, crest - floor, .22, stone, "concrete")
            trim(u, crest, .15, .66, .36, .34, stone, "concrete")
            trim(u, crest - .42, .16, .47, .32, .36, bronze)
        for side in (-1, 1):
            trim(side * (length / 2 - .26), crest / 2, .1, .5, crest, .23, stone, "concrete")
        if finish == "office":
            # A stepped cinema marquee with illuminated horizontal ribs.
            trim(3.7, 5.58, .35, 13.6, 3.8, .73, slate)
            trim(3.7, 5.16, .47, 15.3, 2.8, .94, oxblood)
            trim(3.7, 4.95, 1.03, 14.8, 1.49, .18, "#213944")
            trim(3.7, 3.8, 1.1, 15.65, .43, 2.25, slate)
            trim(3.7, 3.74, 2.25, 15.68, .095, .085, "#ffd399", "glow")
            for y in (4.17, 5.75, 6.19):
                trim(3.7, y, 1.11, 15.36, .1, .16, "#ffd690", "glow")
            for k in range(-3, 4):
                h = 3.1 - abs(k) * .48
                trim(3.7 + .55*k, 6.32 + h/2, .79, .36, h, .5, bronze)
            label(3.7, 4.97, 1.16, .84, "今  日  放  映    ·    江  上  晚  风", normal)

        # A row of bays shares the same steel transoms and stone piers.
        width = length / len(shops)
        for i in range(len(shops) + 1):
            u = (i - len(shops) / 2) * (width - .6 / len(shops))
            trim(u, 1.88, .14, .53, 3.75, .32, stone, "concrete")
            trim(u, .38, .23, .62, .76, .46, slate, "concrete")
            trim(u, 3.35, .19, .68, .41, .4, stone, "concrete")
        for i, (name, paint) in enumerate(shops):
            centre = (i + .5) * width - length / 2
            span = width - .52
            trim(centre, 1.68, .04, span, 2.72, .11, "#466471", "glass")
            trim(centre, .46, .15, span, .24, .13, paint)
            trim(centre, 2.28, .13, span, .11, .14, slate)
            door = centre + (.22 if i % 2 else -.22) * span
            trim(door, 1.14, .15, 1.5, 2.28, .09, "#203138", "glass")
            for j in (-1, 1):
                trim(door + j * .77, 1.14, .2, .1, 2.28, .13, slate)
            trim(door, 1.1, .23, .055, 1.05, .07, bronze)
            trim(centre, 3.1, .2, span, .86, .25, paint)
            trim(centre, 3.49, .35, span, .07, .07, bronze)
            if i in awnings:
                # The striped canopy slopes down across the pavement.
                for j in range(11):
                    cloth = paint if j % 2 == 0 else "#f3daa8"
                    u = centre + (j - 5) * span / 11
                    trim(u, 2.49, .79, span / 11, .08, 1.4, cloth)
                    if nx:
                        objects[-1]["m"][:9] = [.96, .28 * nx, 0, -.28 * nx, .96, 0, 0, 0, 1]
                    else:
                        objects[-1]["m"][:9] = [1, 0, 0, 0, .96, -.28 * nz, 0, .28 * nz, .96]
                    trim(u, 2.24, 1.46, span / 11, .19 if j % 2 else .24, .08, cloth)
            else:
                trim(centre, 2.66, .63, span, .16, 1.22, paint)
                trim(centre, 2.63, 1.26, span, .21, .08, bronze)
            trim(centre, 2.34, .18, span - .4, .045, .09, "#ffdb95", "glow")
            label(centre, 3.105, .36, .58, name, normal)

        if blade:
            # Double-sided enamel blade hung from two wall brackets.
            u, bottom, text, hue = blade
            top = bottom + 1.52 * len(text)
            centre = (top + bottom) / 2
            for y in (bottom + .3, top - .3):
                trim(u, y, 1.38, .17, .15, 2.8, slate)
            trim(u, centre, 1.93, .44, top - bottom, 2.08, hue)
            for side in (-1, 1):
                trim(u, centre, 1.93 + side, .48, top - bottom, .08, bronze)
                trim(u, centre + side * (top - bottom) / 2, 1.93, .5, .1, 2.1, bronze)
                for i, glyph in enumerate(text):
                    label(u + side*.25, top - 1.52*(i+.5), 1.93, 1.22, glyph, (side*nz, -side*nx))

    row("Mall/Wall_1378", (1, 0),
        [("万　年　钟　表", pine), ("照　相　馆", oxblood), ("锦　和　绸　庄", oxblood),
         ("通　远　旅　社", blue), ("春　和　茶　室", pine)],
        (1.4, 4.8, "锦和绸庄", oxblood), (2, 4))
    row("Mall/Slab_1347", (0, 1),
        [("北　仓　书　局", pine), ("海　江　饭　店", ochre), ("信　和　银　行", blue), ("储　蓄　所", blue)],
        awnings=(1,))
    row("CityEdge/Slab_3622", (-1, 0),
        [("春　晓　西　点", oxblood), ("江　滨　旅　馆", blue), ("滨　江　影　院", oxblood),
         ("售　票　处", oxblood), ("明　光　眼　镜", pine)],
        (1.6, 8.6, "滨江影院", oxblood), (0,))
    row("Mall/Slab_1396", (0, -1),
        [("大　同　文　具", pine), ("云　锦　绣　坊", oxblood), ("金　星　旅　店", blue),
         ("食　品　商　店", ochre), ("中　和　茶　行", pine)], awnings=(3,))
    row("Mall/Slab_1347", (-1, 0), [])
