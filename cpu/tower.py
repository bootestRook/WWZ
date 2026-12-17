"""Breakable east annex. Each floor bay owns its post, slab and facade."""

from export_world import IDENTITY


# The four characters are raised metal strokes on a 15 x 15 square.
# They belong to the floor behind them so no screen-space label survives a fall.
LETTERS = {
    "北": [(4, 0, 2, 15), (0, 5, 4, 2), (0, 12, 2, 2), (2, 11, 2, 2),
          (8, 0, 2, 13), (10, 6, 2, 2), (12, 5, 2, 2), (13, 4, 2, 2),
          (8, 13, 7, 2), (13, 10, 2, 3)],
    "岸": [(6, 0, 2, 4), (1, 1, 2, 3), (12, 1, 2, 3), (1, 3, 13, 2),
          (1, 6, 14, 1), (1, 7, 2, 6), (0, 12, 2, 3), (4, 8, 10, 1),
          (3, 11, 12, 1), (8, 9, 2, 6)],
    "百": [(0, 0, 15, 2), (6, 2, 2, 1), (5, 3, 2, 1),
          (1, 4, 13, 2), (1, 6, 2, 7), (12, 6, 2, 7), (3, 8, 9, 2), (1, 13, 13, 2)],
    "货": [(4, 0, 2, 2), (2, 1, 2, 2), (0, 2, 2, 2), (3, 2, 2, 4),
          (7, 0, 2, 5), (9, 2, 3, 1), (11, 1, 2, 1), (13, 0, 2, 1), (7, 4, 8, 2),
          (2, 7, 11, 1), (2, 8, 2, 4), (11, 8, 2, 4), (6, 9, 2, 3),
          (4, 12, 4, 1), (2, 13, 3, 1), (0, 14, 3, 1), (8, 12, 3, 1),
          (10, 13, 3, 1), (12, 14, 3, 1)],
}


def add_tower(world):
    objects = world["objects"]
    anchor = "Mall/Wall_1397"
    index = next(i for i, obj in enumerate(objects) if obj["id"] == anchor)
    original = objects[index]
    if (original["m"] != IDENTITY[:9] + [436, 9.5, -265]
            or original["size"] != [22, 19, 22] or not original["shapes"]):
        raise ValueError(f"Check annex location after level change: {anchor}")

    parts = []
    posts = (.5, 8.25, 13.75, 21.5)
    glass = ("#457b8a", "#6796a0", "#417483", "#55858c", "#365465")
    stone, lintel = "#ead9b8", "#cfbfa3"
    metal, enamel, teal = "#243a39", "#11514c", "#1a7060"
    brass, lamp = "#dfb36b", "#ffdfaa"

    # Coordinates in metres from the north-west corner and the floor below.
    def box(part, name, mat, color, x, y, z, w, h, d, solid=True):
        m = IDENTITY[:9] + [round(425 + x, 4), round(base + y, 4), round(-276 + z, 4)]
        size = [round(w, 4), round(h, 4), round(d, 4)]
        parts.append({
            "id": f"{anchor}/{cell}_{len(parts)}", "cell": cell, "part": part,
            "target": {"kind": "tower", "name": f"{level + 1}层{name}"},
            "m": m, "mesh": "", "layer": 1, "size": size, "mat": mat, "color": color,
            "shapes": [{"m": m, "size": size}] if solid else [],
        })

    def signboard():
        start = len(parts)
        u = 18.77
        box("trim", "店招", "metal", "#0c4745", u, 1.9, 22.54, 2.94, 3.8, .56)
        for side in (-1, 1):
            box("trim", "包铜", "metal", brass, u + 1.45 * side, 1.9, 22.78,
                .13, 3.8, .21, False)
            box("trim", "灯管", "metal", "#9b8d6b", u + 1.30 * side, 1.9, 22.846,
                .054, 3.5, .065, False)
            box("trim", "支架", "metal", metal, u + .86 * side, 3.53, 22.13,
                .14, .17, .26, False)
        box("trim", "店招", "metal", teal, u, 3.76, 22.84, 2.72, .08, .08, False)
        if level == 4:
            for i in range(3):
                box("trim", "招牌冠饰", "metal", brass if i != 1 else enamel, u,
                    3.89 + i * .18, 22.59, 3.22 - i * .68, .18, .78, False)
        letter = "北岸百货"[4 - level]
        for x, y, w, h in LETTERS[letter]:
            box("trim", "店招", "enamel", "#ccb281", u + (x + w / 2 - 7.5) * .145,
                1.9 - (y + h / 2 - 7.5) * .145, 22.87, w * .145, h * .145, .1, False)
        for part in parts[start:]:
            part["sign"] = True

    def shopfront(bay, panel):
        # Recess the glazing behind the colonnade. The two sliding leaves
        # are parked to the sides of a clear 3.04 m entrance on each face.
        def shop(name, color, u, y, inset, w, h, d, mat="metal", solid=False):
            panel(name, color, 5.5 - u if bay >= 2 else u, y, inset, w, h, d, mat, solid)

        corner = bay in (0, 3)
        start, end = (2.08, 5.5) if corner else (0, 2.86)
        centre, width = (start + end) / 2, end - start
        shop("橱窗", "#487e91" if corner else "#6398a8",
             centre, 1.56, 2.08, width, 2.16, .13, "glass", True)
        shop("窗下墙", enamel, centre, .24, 2.08, width, .48, .26, "metal", True)
        shop("勒脚", "#584c41", centre, .085, 1.875, width, .17, .16, "concrete")
        shop("镶边", brass, centre, .465, 1.93, width, .07, .08)
        shop("窗框", enamel, start, 1.56, 1.99, .13, 2.16, .28)
        shop("横档", brass, centre, 2.26, 1.98, width, .055, .10)
        shop("气窗", "#887249", centre, 2.43, 1.965, width, .048, .10)
        u, span = (start + 5.5) / 2, 5.5 - start
        shop("门楣", enamel, u, 3.04, 2.08, span, .8, .36)
        shop("门楣饰带", brass, u, 2.72, 1.88, span, .07, .08)
        shop("门楣饰带", teal, u, 3.3, 1.86, span, .11, .14)
        if corner:
            shop("竖档", brass, centre, 1.56, 1.98, .07, 2.16, .10)
        else:
            shop("玻璃门", "#336572", 3.38, 1.32, 2.08, 1.04, 2.64, .13, "glass", True)
            for jamb in (2.86, 3.90):
                shop("门框", teal, jamb, 1.32, 1.98, .16, 2.64, .31)
            shop("拉手", brass, 3.65, 1.19, 1.89, .08, 1.03, .11)
            shop("门灯", lamp, 4.75, 3.02, 1.87, 1.5, .15, .12, "glow")
            shop("灯座", brass, 3.90, 2.72, 1.75, .34, .92, .26)
            shop("壁灯", lamp, 3.90, 2.72, 1.57, .23, .68, .18, "glow")

            # The central canopy projects beyond the two display bays.
            shop("门篷", enamel, 4.21, 3.48, -1.41, 2.58, .33, .98)
            shop("檐带", brass, 4.15, 3.67, -1.49, 2.70, .09, 1.11)
            shop("门篷", metal, 4.38, 3.24, -1.33, 2.24, .16, 1.00)
            shop("檐灯", lamp, 4.42, 3.15, -1.59, 2.16, .06, .17, "glow")
            shop("檐灯", lamp, 4.73, 3.46, -1.94, 1.54, .095, .08, "glow")

    def crown(bay, panel):
        # Stepped central crest and lower corner piers, split at bay seams.
        def cap(name, color, u, y, inset, w, h, d, mat="metal"):
            panel(name, color, 5.5 - u if bay >= 2 else u, y, inset, w, h, d, mat)

        cap("压檐", brass, 2.75, 4.28, .09, 5.50, .09, .4)
        if bay in (0, 3):
            cap("角墩", stone, .86, 4.38, .11, 1.72, 1.16, .46, "concrete")
            cap("角墩饰板", enamel, .86, 4.45, -.16, 1.34, .69, .10)
            cap("角墩饰带", brass, .86, 4.94, .08, 1.87, .13, .61)
            cap("角墩压顶", lintel, .86, 5.09, .09, 1.38, .19, .42, "concrete")
        else:
            cap("冠墙", stone, 3.25, 4.41, .11, 4.5, .80, .52, "concrete")
            cap("冠饰", teal, 3.29, 4.42, -.20, 4.42, .46, .16)
            cap("压檐", brass, 3.25, 4.86, .06, 4.5, .10, .68)
            for i, h in enumerate((1.4, 1.67, 1.94)):
                u = 4.15 + i * .54
                cap("冠顶", stone, u, 3.8 + h / 2, -.09, .54, h, .60, "concrete")
                cap("铜肋", brass, u, 3.98 + h / 2, -.435, .12, h - .28, .1)

    def facade(bay, along_x, positive):
        # Horizontal position along the bay, height and recess from the slab edge.
        def panel(name, color, u, y, inset, w, h, d, mat="metal", solid=False):
            along = bay * 5.5 + u
            normal = 22 - inset if positive else inset
            part = "glass" if mat == "glass" else "trim"
            if along_x:
                box(part, name, mat, color, along, y, normal, w, h, d, solid)
            else:
                box(part, name, mat, color, normal, y, along, d, h, w, solid)

        # The north/south bands continue through the corners to meet the returns.
        def band(name, color, y, h, depth, solid=False, mat="metal"):
            extension = ((bay == 3) - (bay == 0)) * depth if along_x else 0
            panel(name, color, 2.75 + extension / 2, y, -depth / 2,
                  5.5 + abs(extension), h, depth, mat, solid)

        if level == 0:
            band("雨棚", enamel, 3.49, .32, .94, True)
            band("雨棚饰带", teal, 3.73, .16, 1.02)
            band("雨棚包边", brass, 3.38, .07, .98)
            band("雨棚铜线", brass, 3.68, .065, 1.07)
            panel("灯槽", lamp, 2.75, 3.31, -.74, 4.96, .06, .14, "glow")
            shopfront(bay, panel)
            return
        if level == 4:
            band("檐口", enamel, 3.51, .32, .42)
            band("压顶", stone, 3.74, .14, .56, mat="concrete")
            band("檐线", brass, 3.45, .065, .48)
            panel("女儿墙", stone, 2.75, 4.03, .12, 5.5, .46, .24, "wall", True)
            crown(bay, panel)
        else:
            band("挑檐", stone, 3.66, .22, .24, mat="concrete")
            band("阴线", "#886d4c", 3.49, .12, .14)

        # Corner bays have a post at one end, middle bays have it in the centre.
        # Split the glazing into individual panes, leaving each post exposed.
        if bay in (0, 3):
            centre = 3.23 if bay == 0 else 2.27
            panes = (centre - 1.165, centre + 1.165)
            panel("窗框", metal, centre, 2.04, .58, .12, 2.22, .22)
        else:
            panes = (1.145, 4.355)
        for i, u in enumerate(panes):
            seed = 11 * bay + 7 * level + 3 * i + along_x + 2 * positive
            tint = "#edbc79" if seed % 13 == 0 else glass[seed % len(glass)]
            panel("玻璃", tint, u, 2.04, .62, 2.24, 2.22, .14, "glass", True)
            panel("窗下墙", stone, u, .42, .48, 2.24, .84, .36, "wall", True)
            panel("釉面饰板", enamel, u, .44, .26, 2.06, .57, .10)
            panel("窗楣", enamel, u, 3.295, .44, 2.24, .29, .52)
            panel("窗台", lintel, u, .885, .395, 2.24, .11, .89, "concrete")
            panel("横档", "#5c5245", u, 2.67, .505, 2.24, .08, .12)
            panel("竖档", metal, u, 2.04, .49, .085, 2.22, .11)
            if (7 * bay + 3 * level + 5 * i + along_x + 2 * positive) % 11 == 9:
                for j in range(4):
                    panel("百叶", "#c3ae8e", u, 2.57 - .18 * j, .46, 2.16, .11, .18)
        if bay < 3:
            panel("窗间翼", teal, 5.5, 1.90, .20, .34, 3.80, .94)
            panel("铜肋", brass, 5.5, 1.90, -.32, .13, 3.80, .11)

    def roof(x, z):
        if iz == 1:
            box("trim", "风机", "metal", "#8798a2", x, 4.28, z, 4.1, .96, 2.7)
            for side in (-1, 1):
                box("trim", "风口", "metal", metal, x + side, 4.78, z, 1.62, .04, 1.85, False)
            for i in range(5):
                box("trim", "百叶", "metal", lintel, x, 4.825, z - .72 + .36 * i,
                    3.66, .05, .08, False)
            box("trim", "风管", "metal", lintel, x - 1.25, 4.12, z + 2.05, .95, .64, 1.4)
        else:
            box("trim", "顶窗框", "metal", metal, x, 3.96, z, 4.7, .32, 3.4)
            for i in range(4):
                box("trim", "天窗", "glass", glass[i], x - 1.65 + i * 1.1, 4.18, z,
                    1.02, .12, 3.05, False)

    for level in range(5):
        base = 3.8 * level
        for iz in range(4):
            for ix in range(4):
                cell = (level * 4 + iz) * 4 + ix
                x, z = 5.5 * ix + 2.75, 5.5 * iz + 2.75
                box("post", "立柱", "concrete", stone, posts[ix], 1.72, posts[iz], .92, 3.44, .92)
                if level == 0 and (ix in (0, 3) or iz in (0, 3)):
                    box("trim", "柱础", "concrete", "#857263", posts[ix], .19, posts[iz],
                        1.04, .38, 1.04, False)
                    box("trim", "柱头", "concrete", lintel, posts[ix], 3.25, posts[iz],
                        1.18, .38, 1.18, False)
                box("deck", "楼板", "roof" if level == 4 else "slab", lintel,
                    x, 3.62, z, 5.5, .36, 5.5)
                if iz in (0, 3):
                    facade(ix, True, iz == 3)
                if ix in (0, 3):
                    facade(iz, False, ix == 3)
                if ix == iz == 3 and level:
                    signboard()
                if level == 4 and ix in (1, 2) and iz in (1, 2):
                    roof(x, z)

    objects[index:index + 1] = parts
