"""Upper storeys and rooflines around the department store intersection.

Only the render geometry changes. The existing blocks remain the navigable
roof and wall envelopes, and ground-floor decoration lives in frontage.py.
"""
from export_world import IDENTITY


def dress_skyline(world):
    objects = world["objects"]
    # The scene exporter numbers the original boxes across each district.
    buildings = {int(o["id"][-4:]): o for o in objects
                 if o["id"].startswith(("Mall/", "CityEdge/", "Site/"))
                 and o["id"].count("/") == 1 and o["id"][-4:].isdigit()}

    def block(index, finish):
        obj = buildings[index]
        obj["finish"] = finish
        x, y, z = obj["m"][9:]
        w, h, d = obj["size"]
        return x, z, w, d, y + h/2

    def trim(x, y, z, w, h, d, color):
        objects.append({"id": f"Skyline/Trim_{len(objects)}", "layer": 1,
                        "m": IDENTITY[:9] + [round(u, 4) for u in (x, y, z)],
                        "size": [round(u, 4) for u in (w, h, d)], "mesh": "",
                        "mat": "metal", "color": color, "shapes": []})

    def belt(part, height, thickness, lip, color):
        x, z, w, d, _ = part
        trim(x, height, z, w + 2*lip, thickness, d + 2*lip, color)

    stone, bone, sand = "#d9bf92", "#eee2c8", "#a78862"
    brass, copper, enamel = "#d3a655", "#995632", "#31605a"
    slate, carbon, steel = "#4a5760", "#26343d", "#97aab0"

    # The silk shop sits under a stepped bronze Deco hotel. The pilasters
    # wrap the sunlit corner and continue through the parapet.
    hotel = block(1379, "bronze")
    x, z, w, d, roof = hotel
    belt(hotel, 22.48, .91, .29, sand)
    belt(hotel, 22.97, .19, .38, brass)
    belt(hotel, 44.8, .84, .32, copper)
    belt(hotel, 45.2, .22, .52, stone)
    belt(hotel, roof-.64, 1.38, .55, sand)
    belt(hotel, roof+.14, .25, .78, bone)
    for direction, length in ((1, d), (-1, w)):
        # Window modules start at the low edge of each face.
        for n in range(0, int(length/2.5) + 1, 2):
            u = 2.5*n-length/2
            rise = 1.65 if n in (0, 8) else .45
            for width, offset, tone, span in ((.95, .1, stone, 35), (.32, .39, sand, 34.86)):
                if direction > 0:
                    trim(x+w/2+offset, 39.5+rise/2, z+u, .62, span+rise, width, tone)
                else:
                    trim(x+u, 39.5+rise/2, z+d/2+offset, width, span+rise, .62, tone)
    cap = block(1380, "bronze")
    belt(cap, 68.4, .67, .29, brass)
    belt(cap, 71.8, .75, .52, stone)
    for j in range(4):
        trim(386, 72.6+j, -285, 15-3*j, 1.12, 12-2*j, enamel)
    for dx in (-4, 0, 4):
        trim(386+dx, 66.1, -277.72, .94, 17.6-abs(dx)*.5, .72, stone)
    trim(386, 78.7, -285, .4, 5.8, .4, brass)

    # A tower with a copper lantern rises over the bookshop. Leave the
    # set-back between the podium and the western bays open to the sky.
    book = block(1348, "limestone")
    belt(book, 50.9, .56, .56, sand)
    belt(book, 59.1, .58, .45, stone)
    belt(book, 63.34, 1.36, .64, slate)
    belt(book, 64.12, .32, 1.02, stone)
    for j in range(5):
        trim(422+5.5*j, 44, -314.74, .64, 42, .66, bone)
    for j in range(6):
        trim(421.8, 44, -342+5.4*j, .66, 41.82, .74, stone)
    trim(431, 64.85, -325, 14, 1.5, 13, enamel)
    trim(431, 68, -325, 11, 5, 10, carbon)
    for j in range(6):
        trim(426+2*j, 68, -319.95, .44, 5.2, .68, stone)
        trim(425.42, 68, -330+2*j, .65, 5.2, .45, sand)
    trim(431, 70.7, -325, 12.6, .58, 11.5, brass)
    for j in range(5):
        trim(431, 71.66+j*1.38, -325, 11-2*j, 1.42, 10-1.8*j, enamel)
    trim(431, 80.46, -325, .48, 5.8, .48, brass)

    # Modern riverfront behind the cinema. Horizontal sunshades run into
    # two solid white service cores on the street face.
    cinema = block(3622, "ribbon")
    x, z, w, d, roof = cinema
    for floor in (5, 8, 11, 14, 17):
        belt(cinema, floor*3.8, .82, .57, bone)
        belt(cinema, floor*3.8-.51, .3, .43, slate)
    for off in (-14, 12.4):
        trim(x-w/2-.3, (19+roof)/2, z+off, .85, roof-18.8, 2.3, bone)
        trim(x-w/2-.75, (19+roof)/2, z+off, .18, roof-19, .52, sand)
    belt(cinema, roof-.15, .65, .74, steel)
    east = block(3624, "jade")
    for j in range(4):
        belt(east, 79.8+11.4*j, .58, .3, carbon)
    belt(east, east[-1]-.7, 1.45, .35, steel)
    for side in (-1, 1):
        trim(486.5, 94, -262.5+side*13.52, 30.98, 51.8, .58, slate)
        for j in range(8):
            trim(473+3.8*j, 94, -262.5+side*13.86, 1.32, 51.6, .24, steel)
    trim(484.5, 119.5, -262, 22, 5.1, 19, carbon)
    trim(485, 123, -262, 21.2, 2.25, 18.6, steel)

    # The old apartment building across the lane breaks the long flat
    # eastern wall with projecting balconies and a brick rooftop lift.
    flats = block(3628, "clay")
    x, z, w, d, roof = flats
    for j in range(1, 10):
        for k in (1, 5, 9):
            u = z-d/2+3.1*k
            trim(465.36, 3.8*j, u, 1.44, .28, 5.84, bone)
            trim(464.76, 3.8*j+.56, u, .21, .95, 5.69, sand)
            trim(464.76, 3.8*j+1.07, u, .29, .12, 5.86, carbon)
    belt(flats, roof-.32, .76, .55, bone)
    trim(483, roof+1.62, -213, 13, 3.3, 9, copper)
    trim(483, roof+3.4, -213, 13.4, .36, 9.4, slate)
    for j in range(6):
        trim(476.4, roof+1.68, -216+j*1.13, .3, 1.8, .59, carbon)

    # Two staggered office towers share a recessed bridge high above
    # the roofs to the northwest.
    block(1346, "bronze")
    base = block(1407, "jade")
    belt(base, 76.96, 1.82, .52, steel)
    belt(base, 111.2, 1.84, .55, slate)
    for index in (1408, 1409):
        wing = block(index, "jade")
        x, z, w, d, roof = wing
        for sign in (-1, 1):
            trim(x+sign*(w/2-.41), (roof+43)/2, z+d/2,
                 1.16, roof-40, 1.36, steel)
        belt(wing, roof-.65, 1.71, .31, steel)
    block(1411, "ribbon")
    block(1412, "office")
    trim(375.5, 217, -352, .86, 5, .86, slate)
    trim(375.5, 224, -352, .32, 10, .32, steel)

    # Southern street and the receding side streets. Small blocks vary
    # in both construction period and roof silhouette.
    block(1381, "brick")
    block(1382, "brick")
    block(1385, "limestone")
    block(1394, "clay")
    block(1413, "bronze")
    bank = block(1414, "office")
    for j in range(4):
        belt(bank, 64.2+22.8*j, 1.73, .51, carbon)
        belt(bank, 65.1+22.8*j, .34, .76, brass)
    for j in range(6):
        trim(418+6*j, 111.4, -209.21, .96, 124.84, .78, sand)
    block(1415, "bronze")
    block(1416, "bronze")
    for j in range(3):
        trim(433, 175+j*2, -200, 28-4*j, 2.05, 14-3*j, (slate, sand, carbon)[j])
    for index, finish in ((1356, "brick"), (1357, "clay"), (3604, "jade"),
                          (3607, "bronze"), (3610, "clay"), (3612, "ribbon"),
                          (3616, "limestone"), (3631, "brick"), (3634, "clay"),
                          (3636, "jade")):
        part = block(index, finish)
        belt(part, part[-1]-.31, .76, .42, slate if finish == "jade" else stone)
    for j in range(3):
        trim(485, 63+j*2, -381, 24-5*j, 2.3, 19-4*j, (slate, steel, carbon)[j])
    trim(481, 52.7, -425, 12.4, 4, 17, copper)

    # The partially tilted west tower uses local-frame ribbons so its
    # window bands stay parallel to the floors even along the broken edge.
    tilted = buildings[1403]
    m = tilted["m"]
    tilted["color"] = "#698390"
    for j in range(17):
        y = -32+4*j
        trim(m[9]+m[1]*y, m[10]+m[4]*y, m[11], 33.8, 1.32, 28.8, bone)
        objects[-1]["m"][:9] = m[:9]
    for j in range(-5,6):
        x = j*3
        trim(m[9]+m[0]*x, m[10]+m[3]*x, m[11]+14.12, .32, 70, .35, slate)
        objects[-1]["m"][:9] = m[:9]
    for j in (1131,1132,1133):
        block(j, "brick")

    # The far site tower keeps its open construction floors and trusses.
    # Tint its concrete cores and emphasize the temporary deck edges.
    for index in (977, 978, 979, 980):
        block(index, "jade")
    for index in range(981, 995):
        slab = buildings[index]
        slab["color"] = "#ac8057"
        x, y, z = slab["m"][9:]
        w, h, d = slab["size"]
        # The front deck edge steps back at each of the construction gaps.
        if index in (989, 991):
            continue
        base = {981: 12.96, 987: 82}.get(index)
        if base is None:
            base = buildings[index-1]["m"][10]
        for j in range(1, int(w/6)):
            trim(x-w/2+6*j, (base+y)/2, z+d/2-.64, .82, y-base, .89, slate)
