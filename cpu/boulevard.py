"""Dress the east annex intersection without changing the level's damage list."""

from math import cos, sin, tau
from export_world import IDENTITY


class Mesh:
    """Batch coplanar markings and detail triangles by material, in Godot winding."""

    def __init__(self):
        self.data = {"v": [], "i": [], "c": []}
        self.vertices = {}
        self.shapes = []

    def face(self, color, *points):
        ids = []
        for p in points:
            if p not in self.vertices:
                self.vertices[p] = len(self.vertices)
                self.data["v"].extend(round(f, 5) for f in p)
            ids.append(self.vertices[p])
        for i in range(2, len(ids)):
            self.data["i"].extend((ids[0], ids[i - 1], ids[i]))
            self.data["c"].append(color)

    def flat(self, color, height, *points):
        self.face(color, *((x, height, z) for x, z in points))

    def rect(self, color, height, x, z, w, d):
        a, b = w / 2, d / 2
        self.flat(color, height, (x-a,z-b), (x+a,z-b), (x+a,z+b), (x-a,z+b))

    def join(self, color, a, b):
        for i in range(len(a)):
            self.face(color, a[i-1], b[i-1], b[i], a[i])

    def box(self, color, x, y, z, w, h, d, solid=False):
        if solid:
            self.shapes.append({"m": IDENTITY[:9]+[x,y,z], "size": [w,h,d]})
        ring = [(x+w*i/2, y+h*j/2) for i, j in ((-1,-1),(1,-1),(1,1),(-1,1))]
        a = [(u, v, z-d/2) for u, v in ring]
        b = [(u, v, z+d/2) for u, v in ring]
        self.join(color, a, b)
        self.face(color, *a)
        self.face(color, *reversed(b))

    def add(self, world, name, mat, m=IDENTITY, shapes=()):
        key = "Boulevard/" + name
        world["meshes"][key] = self.data
        world["objects"].append({"id": key, "m": m, "layer": 1, "mat": mat,
                                 "mesh": key, "shapes": list(shapes)})


def intersection(world):
    road, paving, lines, iron = Mesh(), Mesh(), Mesh(), Mesh()
    asphalt, granite, white, gold = "#474c50", "#c7bca9", "#f1ede2", "#f2bb4c"
    # Existing diagonal road, in two straight stretches either side of the stop.
    north, south = -247.5, -235.7
    road.rect(asphalt, .035, 428, (north+south)/2, 72, south-north)
    # Place the actual pavement as four trapezoids that leave both roads exposed.
    for start, end, slope, half in ((-292, north, 4/13, 5.23), (south, -207, -.5, 5.59)):
        def u(z, offset=0):
            return 420 + (z+242)*slope + offset

        def strip(mesh, color, y, x, w, a=start, b=end):
            mesh.flat(color, y, (u(a,x-w/2),a), (u(a,x+w/2),a),
                      (u(b,x+w/2),b), (u(b,x-w/2),b))

        strip(road, asphalt, .035, 0, half*2)
        paving.flat(granite, .064, (392,start), (u(start,-half),start),
                    (u(end,-half),end), (392,end))
        paving.flat(granite, .064, (u(start,half),start), (464,start),
                    (464,end), (u(end,half),end))
        a, b = (start, end-6.05) if end==north else (start+6.05, end)
        for side in (-1, 1):
            strip(lines, gold, .05, side*.13, .12, a, b)
            strip(lines, white, .05, side*(half-.45), .13, a, b)
            strip(paving, "#b0a693", .094, side*(half+.13), .26)
            strip(paving, "#756f67", .047, side*(half-.11), .22)
        near = north-1.6 if end==north else south+1.6
        far = near-3.35 if end==north else near+3.35
        for i in range(10):
            strip(lines, white, .055, (i-4.5)*.95, .48, min(near,far), max(near,far))
        stop = far-1.14 if end==north else far+1.14
        lines.rect(white, .055, u(stop, -2.6 if end==north else 2.6), stop, 4.7, .32)

        z = end if end==north else start
        for side in (-1, 1):
            x = u(z, side*half)
            a, b = (392, x) if side<0 else (x, 464)
            ramp = -1 if z==north else 1
            # Stone edging, shallow drainage channel, tactile yellow strip.
            paving.rect("#716e6a", .047, (a+b)/2, z-ramp*.12, b-a, .24)
            paving.box("#c4baa7", (a+b)/2, .046, z+ramp*.14, b-a, .092, .28)
            lines.rect(white, .05, (a+b)/2, z-ramp*.46, b-a, .12)
            for n in range(3):
                lines.rect("#cda75f", .076, (a+b)/2, z+ramp*(1.78+n*.12), b-a, .082)
            for gutter in range(int(a+3), int(b), 7):
                t = z-ramp*.23
                iron.rect("#242b30", .059, gutter, t, .86, .36)
                for k in range(9):
                    iron.rect("#707275", .065, gutter+(k-4)*.092, t, .041, .32)

    for x in (408.4, 427.8):
        for j in range(12):
            lines.rect(white if j%4 else "#dedacc", .055, x, -246.77+.94*j, 3.5, .51)
    for a, b in ((392, 405.3), (430.9, 464)):
        for side in (-1, 1):
            lines.rect(gold, .05, (a+b)/2, -241.6+side*.13, b-a, .12)
        for x in range(int(a)+2, int(b)-1, 6):
            for z in (-244.55,-238.65):
                lines.rect(white, .05, x, z, 2.32, .135)
    lines.rect(white, .055, 405.3, -239, .35, 4.63)
    lines.rect(white, .055, 430.9, -244.2, .35, 4.63)
    for x, z, direction in ((401,-240,1), (436,-243.1,-1), (449,-243.1,-1)):
        lines.rect(white, .055, x, z, 2.6, .2)
        lines.flat(white, .055, (x+1.3*direction,z-.56*direction),
                   (x+2.65*direction,z), (x+1.3*direction,z+.56*direction))
    for x, z in ((420.8,-243.2), (432,-237.4), (450.1,-239.5), (413,-262)):
        for r, y, color in ((.45,.046,"#222629"),(.41,.05,"#6f6a63"),(.36,.055,"#3e3a36")):
            iron.flat(color, y, *((x+r*cos(i*tau/18),z+r*sin(i*tau/18)) for i in range(18)))
        for j in range(-2, 3):
            iron.rect("#726f68", .06, x, z+.108*j, .64-.08*abs(j), .035)
    road.add(world, "asphalt", "asphalt")
    paving.add(world, "paving", "paving")
    lines.add(world, "marking", "marking")
    iron.add(world, "drains", "metal")


def build_boulevard(world):
    intersection(world)
    # The review camera occupied the truck cab. Move the delivery and its
    # matching solids together into the loading apron to the west.
    delivery = ("truck_0842", "freight_0843", "forklift_0844", "freight_0845", "freight_0846",
                "freight_0847", "pallet_0848", "barrel_0849", "barrel_0850")
    by_id = {o["id"]: o for o in world["objects"]}
    for name in delivery:
        item = by_id["StreetProps/" + name]
        item["m"][9] -= 14
        for shape in item["shapes"]:
            shape["m"][9] -= 14
