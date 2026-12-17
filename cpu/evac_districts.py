"""After the last evacuation train. All positions are in Bund plan metres."""

from math import atan2, cos, degrees, hypot, radians, sin, tau
from random import Random

from avenue import Mesh as TubeMesh, branch_frame, plane_tree
from boulevard import Mesh
from export_world import compose

IRON, TAR, ASH, OXIDE = "#45413b", "#1f292a", "#aca48e", "#95472c"
OCHRE, TEAL, LAMP, ALERT = "#c69037", "#165053", "#85deca", "#ff682e"


def pose(x, y, z, yaw=0, pitch=0, roll=0):
    a, b, c = map(radians, (yaw, pitch, roll))
    ca, sa, cb, sb, cc, sc = cos(a), sin(a), cos(b), sin(b), cos(c), sin(c)
    return [ca*cc + sa*sb*sc, sa*sb*cc - ca*sc, sa*cb,
            cb*sc, cb*cc, -sb,
            ca*sb*sc - sa*cc, sa*sc + ca*sb*cc, ca*cb, x, y, z]


def shared_meshes(meshes):
    # Reuse small irregular meshes across districts. The stains include
    # drag trails and satellite drops offset by fractions of a millimetre.
    rng = Random(967)
    stain = Mesh()
    for i in range(32):
        x, z = rng.uniform(-.5, .5), rng.uniform(-.8, 1.3)
        if i == 0:
            x = z = 0
        w, h, n = (.43, .57, 27) if not i else (
            rng.uniform(.009, .053), rng.uniform(.22, .8) if i < 9 else rng.uniform(.01, .08), 6)
        ring = []
        for j in range(n):
            a, r = tau*j/n, rng.uniform(.55, 1.24)
            ring.append((x + w*r*cos(a), z + h*r*sin(a)))
        for j in range(n):
            stain.flat(("#521c17", "#69201b", "#4a1714")[i%3], .0001*i,
                       (x, z), ring[j-1], ring[j])
    meshes["SpillTrail"] = stain.data

    chips = Mesh()
    for _ in range(41):
        x, z = rng.uniform(-1.2, 1.2), rng.uniform(-1.4, 1.4)
        r = rng.uniform(.013, .097)
        base = [(x+r*cos(a), 0, z+r*sin(a)) for a in (0, 2.3, 4.2)]
        tip = (x+r*.31, r*rng.uniform(.19, .65), z+r*.2)
        color = rng.choice(("#817061", "#605a4f", "#433d37", "#a4957c", "#69332b"))
        for j in range(3):
            chips.face(color, base[j-1], base[j], tip)
        if r>.056:
            chips.flat("#504738", .0003, (x-r, z), (x-r*.84, z-r*.52), (x+r, z), (x+r*.42, z+r*.63))
    meshes["Spalled"] = chips.data

    arrow = Mesh()
    for side in (-1, 1):
        points = [(0, .89), (side*.57, .32), (side*.39, .16), (0, .53)]
        arrow.flat("#d7b769", 0, *(points if side<0 else reversed(points)))
    for j in range(7):
        arrow.rect("#e6c878", 0, 0, .445-.146*j, .237, .134 if j!=5 else .047)
    meshes["EvacArrow"] = arrow.data

    # Folds are sewn together down to the last course, then split at the hem.
    cloth = Mesh()

    def fold(j, k):
        u = (j-8)*.1725
        y = -.64*k + .064*sin(2*j)*k
        if k==4:
            y += (.9 if j in (4, 5, 12) else -.23) + .22*sin(7*j)
        return u+.147*k, y, (.097*sin(1.15*j+.17*k)+.065)*k
    for i in range(16):
        for k in range(4):
            if (i, k) in ((3, 3), (9, 3), (14, 2)):
                continue
            quad = [fold(i, k), fold(i+1, k), fold(i+1, k+1), fold(i, k+1)]
            if k==3:
                quad[2] = (quad[2][0]-.041, quad[2][1]-.23, quad[2][2])
            cloth.face(ASH,*quad)
            cloth.face(ASH,*reversed(quad))
    meshes["TornSheet"] = cloth.data

    lens = TubeMesh()
    lens.tube((0, 0, 0), (0, .166, 0), .107, .089, ALERT, 10)
    lens.tube((0, .166, 0), (0, .187, 0), .089, .053, ALERT, 10, True)
    meshes["AmberLens"] = vars(lens)
    cage = TubeMesh()
    cage.tube((0, -.052, 0), (0, 0, 0), .144, .135, TAR, 10, True)
    cage.tube((0, .179, 0), (0, .201, 0), .112, .088, IRON, 10, True)
    for j in range(6):
        x, z = .107*cos(j*tau/6), .107*sin(j*tau/6)
        cage.tube((x, 0, z), (x, .19, z), .008, .007, TAR, 4)
    meshes["LensCage"] = vars(cage)

    # A palm and five individual trails on the wall, in local XY.
    palm = Mesh()
    for i, (x, y, length, tilt) in enumerate((
            (-.078, .032, .062, -.037), (-.049, .081, .096, -.021), (-.011, .094, .115, .007),
            (.022, .084, .106, .017), (.057, .058, .078, .025), (0, 0, .12, .01))):
        r = .017 if i!=5 else .063
        for k in range(9):
            u, v = x+tilt*k/8, y+length*k/8
            x2, y2 = x+tilt*(k+1)/8, y+length*(k+1)/8
            edge = r*rng.uniform(.67, 1.07)
            palm.face("#481414", (u-edge, v, 0), (x2-r, y2, 0), (x2+r, y2, 0), (u+edge, v, 0))
        drift = rng.uniform(.11, .46)
        palm.face("#541416", (x-.084, -drift, .001), (x-.014, y, .001), (x+.012, y, .001))
    meshes["Smear"] = palm.data

    # Repeated brick windows and roller shutters still have real reveals.
    window = Mesh()
    window.box("#553f33", 0, 0, 0, 1.6, 1.89, .12)
    window.box("#202929", 0, 0, .08, 1.48, 1.78, .07)
    for x in (-.35, .35):
        for y in (-.4, .43):
            window.box("#3b4647" if y > 0 else "#152125", x, y, .118, .65, .73, .02)
    window.box("#87735f", 0, -.95, .14, 1.86, .16, .38)
    window.box("#706456", 0, .96, .16, 1.83, .12, .34)
    meshes["LaneWindow"] = window.data

    for name, color in (("Grille", "#756856"), ("Cabinet", "#354444")):
        slats = Mesh()
        slats.box(TAR, 0, 1.55, 0, 3.1, 3.1, .12)
        for j in range(21):
            slats.box(color, 0, j*.143+.12, .09, 3, .134, .085)
        for x in (-1.48, 1.48):
            slats.box(IRON, x, 1.57, .14, .1, 3.14, .1)
        meshes[name] = slats.data


class District:
    def __init__(self, world):
        self.world = world
        self.source = {o["id"]: o for o in world["objects"]}
        self.props = {o["mesh"]: o for o in world["objects"] if o["id"].startswith("StreetProps/")}
        self.origin = pose(-480, 0, -560)
        self.rng = Random(497)

    def put(self, m, name, mat, color=None, size=None, shapes=()):
        objects = self.world["objects"]
        obj = {"id": f"EvacDistrict/{name or mat}_{len(objects)}", "layer": 1,
               "mesh": name, "mat": mat, "m": m, "shapes": shapes}
        if color:
            obj["color"] = color
        if size:
            obj["size"] = size
        objects.append(obj)

    def box(self, x, y, z, w, h, d, color=IRON, yaw=0, pitch=0, roll=0,
            mat="metal", solid=False, anchor=None):
        m = compose(anchor or self.origin, pose(x, y, z, yaw, pitch, roll))
        size = [w, h, d]
        self.put(m, "", mat, color, size, [{"size": size, "m": m}] if solid else [])
        return m

    def prop(self, name, x, y, z, yaw=0, pitch=0, roll=0, color=None, mat="concrete", anchor=None):
        m = compose(anchor or self.origin, pose(x, y, z, yaw, pitch, roll))
        shapes = []
        if name in self.props:
            # Retain the source colliders, including open doors and aisles.
            src = self.props[name]
            base = src["m"]
            inverse = [base[c*3+r] for r in range(3) for c in range(3)] + [0, 0, 0]
            relative = compose(inverse, pose(*(-a for a in base[9:])))
            for sh in src["shapes"]:
                shapes.append({"m": compose(m, compose(relative, sh["m"])), "size": sh["size"]})
        self.put(m, name, mat, color, shapes=shapes)
        return m

    def beam(self, a, b, diameter, color=IRON, solid=False, anchor=None):
        dx, dy, dz = (v-u for u, v in zip(a, b))
        self.box(*((v+u)/2 for u, v in zip(a, b)), diameter, diameter, hypot(dx, dy, dz)+.015,
                 color, degrees(atan2(dx, dz)), -degrees(atan2(dy, hypot(dx, dz))), solid=solid, anchor=anchor)

    def cable(self, a, b, drop, width=.032):
        prev = a
        for j in range(1, 9):
            t = j/8
            x, y, z = (u+(v-u)*t for u, v in zip(a, b))
            end = (x, y-4*drop*t*(1-t), z)
            self.beam(prev, end, width, TAR)
            prev = end

    def amber(self, x, y, z):
        self.prop("AmberLens", x, y, z, mat="beacon")
        self.prop("LensCage", x, y, z, mat="metal")

    def sign(self, x, y, z, yaw, text, h, paint=TEAL, width=None):
        width = width or (len(text)+.85)*h
        anchor = self.box(x, y, z, width, 1.63*h, .13, paint, yaw)
        self.world["signs"].append({"text": text, "height": h, "color": "#f0e6c8",
                                    "m": compose(anchor, pose(0, 0, .072))})
        for side in (-1, 1):
            self.box(0, h*.77*side, .073, width, .035, .028, ASH, anchor=anchor)
        return anchor

    def spill(self, x, y, z, yaw, anchor=None):
        self.prop("SpillTrail", x, y+.02, z, yaw, mat="blood", anchor=anchor)
        self.prop("Spalled", x-.33, y+.013, z-.14, yaw+37, anchor=anchor)
        self.prop("papers", x+.42, y+.012, z+.53, yaw-60, anchor=anchor)

    def ramp(self, key, paint, steel, reverse=False):
        slab = self.source[key]
        slab["color"] = paint
        w, t, d = slab["size"]
        top = compose(slab["m"], pose(0, t*.5, 0, 180 if reverse else 0))
        # The load-bearing ramp remains continuous. Each lane has its own
        # seams, a bent or missing run of handrail and a trailing stain.
        count = round(d/2.2)
        for j in range(1, count):
            z = d*(j/count-.5)
            self.box(0, .004, z, w, .01, .022, TAR, anchor=top)
            if j%3:
                self.box(.14, .009, z+.055, w-.56, .014, .061, steel, anchor=top)
        for s in (-1, 1):
            x = s*(w*.5-.12)
            self.box(x, .06, 0, .21, .17, d, steel, anchor=top)
            self.box(x-s*.26, .012, 0, .094, .016, d, OCHRE, mat="marking", anchor=top)
            for j in range(1, count+1):
                z = d*(j/count-.5)
                if s<0 and j in (2, 3):
                    continue
                self.box(x, .52, z, .088, 1.04, .088, IRON, solid=True, anchor=top)
                if j==count or (s<0 and j==1):
                    continue
                for y in (.55, 1.04):
                    self.box(x, y, z+d/count*.5, .072, .072, d/count, steel, solid=True, anchor=top)
        for j in (-1, 1):
            self.prop("EvacArrow", 0, .021, j*d*.29, mat="marking", anchor=top)
        if key!="Depot/Ramp_0660":
            self.spill(-w*self.rng.uniform(.11, .33), 0, -d*self.rng.uniform(.15, .31),
                       self.rng.uniform(-39, 46), top)
        self.prop("Spalled", .94, .008, d*.18, 82, anchor=top)
        self.prop("lost", w*.5-1.19, .016, d*.315, 16, anchor=top)
        self.prop("papers", .24, .013, d*.23, 34, anchor=top)
        return top

    def lane(self):
        top = self.ramp("Shikumen/Ramp_0276", "#716456", "#524033")
        self.box(0, .003, 0, .03, .014, 16.14, TAR, anchor=top)
        # Two inhabited facades flank a hastily built timber bridge.
        for side, z, angle in ((-1, 93.02, 0), (1, 106.98, 180)):
            self.box(144.5, 3.27, z, 17.8, .24, .35, IRON)
            self.box(144.5, 7.83, z, 17.8, .23, .56, TAR)
            for j in range(5):
                x = 137.28 + 3.6*j
                self.prop("LaneWindow", x, 5.03, z, angle)
                if j%2 == (side>0):
                    for k in (-1, 1):
                        self.box(x, 5.05, z-side*.2, 1.94, .19, .082, "#876546", roll=k*23)
                if side>0 and j in (0, 2):
                    self.prop("Grille", x, 0, z, angle)
                    for k in (-1, 1):
                        self.box(x, 1.64, z-.26, 3.2, .22, .09, "#876546", roll=k*27)
                self.box(x+1.69, 3.86, z, .109, 7.8, .21, IRON)
                self.box(x, 7.38, z-side*.49, 3.73, .15, 1.14, "#673d32", pitch=-side*16)
        for x in (139, 146.55, 154):
            self.cable((x, 7.16, 93), (x+.43, 7.1, 107), .71)
            self.cable((x+.14, 7.15, 93), (x+.62, 7.1, 107), 1.14, .021)
        for x, z, color in ((139.1, 95.1, ASH), (146.9, 105, "#713124"), (154.3, 102, "#92846d")):
            self.prop("TornSheet", x, 6.72, z, -90, color=color)
        self.box(141.9, 2.21, 105.89, .13, 4.42, .14, TAR, solid=True)
        self.sign(141.82, 3.78, 105.82, -90, "永 和 里", .43, OXIDE, 2.01)
        self.amber(141.9, 4.45, 105.88)
        self.box(145.36, 4.01, 97.96, .15, 1.42, .16, TAR, solid=True)
        self.sign(145.23, 4.46, 97.94, -90, "↑ 7 号站", .29, TEAL, 1.84)
        self.prop("Smear", 137.46, 2.09, 106.831, 180, roll=-14, mat="blood")
        self.prop("Smear", 137.59, 2.16, 106.831, 180, roll=5, mat="blood")
        self.prop("down_rail", 139, .012, 105.53, 25)
        self.prop("bags", 137.46, .012, 105.8)
        self.spill(137.8, .015, 103.93, 110)
        self.prop("Spalled", 136, .014, 95.65)
        self.prop("SpillTrail", 137, .023, 95.73, 28, color="#331d12", mat="blood")

    def site(self):
        # A toppled triangular jib lies across the site shed and the fence.
        a, b = (750.5, 2.36, 162.35), (766.1, 4.16, 168.58)
        chords = ((-.31, 0, .79), (.31, 0, -.79), (0, 1.48, 0))

        def node(k, j):
            return tuple(v+(w-v)*j/10 + t for v, w, t in zip(a, b, chords[k]))
        self.box(750.51, 2.23, 162.37, .22, .24, 2.01, OXIDE, yaw=-21)
        for k in range(3):
            self.beam(node(k, 0), node(k, 10), .19, OCHRE, solid=True)
            for j in range(10):
                self.beam(node(k, j), node(k-1, j), .086, OXIDE)
                self.beam(node(k, j+j%2), node(k-1, j+1-j%2), .11, OCHRE)
        self.cable(node(2, 0), node(2, 10), 2.8, .052)
        # The snapped outer boom rests on the rubble pile.
        for k in (0, 2):
            self.beam(node(k, 10), (769.12+.5*k, 1.45, 172.1), .18, OXIDE, True)
        self.box(765.8, 4.36, 167.28, 1.72, 1.2, 2.95, "#815037")
        self.box(765.7, 4.65, 168.773, 1.23, .49, .06, "#202b2b")
        self.cable((765.36, 4.15, 169), (761.9, 4.1, 169.6), 2.57, .06)
        self.sign(762.7, 2.95, 170.09, 0, "基坑塌陷　禁入", .49, "#812e1e", 4.65)
        for j in range(8):
            self.box(760.3+j*1.55, .57, 170.033, .24, .87, .11, OCHRE, roll=-19)
        self.box(760.02, 2.06, 169.94, .22, 4.16, .24, IRON)
        for j in range(5):
            self.box(760.3, 1.47+j*.22, 170.06, .88, .053, .15, OXIDE)
        self.prop("barrel", 758.03, .33, 165.14, -15, 90)
        self.prop("SpillTrail", 758.03, .018, 165.14, 27, color="#211917", mat="blood")
        self.prop("Spalled", 754.5, .012, 169.99, 40)
        self.spill(759.88, .012, 170.84, -62)
        self.prop("lost", 758.6, .014, 171.47, 27)
        self.prop("Smear", 761.47, 1.63, 170.004, 0, roll=-13, mat="blood")
        self.prop("Smear", 761.11, 1.17, 170.004, 0, roll=13, mat="blood")
        self.prop("Smear", 759.99, 1.39, 168.68, -90, roll=12, mat="blood")
        for x, y, w, h in ((761.62, 2.18, .48, .39), (762.16, 2.02, .34, .46), (762.62, 2.14, .46, .59)):
            post = self.box(x, y, 170.01, w, h, .012, "#c9b98e", roll=self.rng.uniform(-12, 12), mat="wreckage")
            self.box(0, .31*h, .011, w*.85, .046, .013, "#672922", anchor=post)
            for j in range(4):
                self.box(0, h*(.12-.115*j), .015, w*(.6+.06*(j%3)), .014, .011, TAR, anchor=post)
        self.world["signs"].append({"text": "疫区", "height": .089, "color": "#761d16",
                                    "m": compose(post, pose(0, -.202, .025))})
        self.amber(761.38, 1.36, 172.64)
        self.box(761.38, 1.28, 172.64, .23, .08, .23, TAR)
        self.prop("EvacArrow", 756.7, .023, 172.16, -90, mat="marking")

    def mill(self):
        self.ramp("Mill/Ramp_0428", "#625c54", "#8a4128")
        # Twin rolling textile lines. The one on the east side has folded
        # down into the yard, leaving bolts of fabric torn across the tie.
        for x in (175.66, 184.34):
            self.box(x, 5.76, 293.5, .31, 11.52, .36, OXIDE, solid=True)
            self.box(x, 9.49, 300.5, .4, .66, 17.2, IRON)
            self.box(x, 9.16, 300.5, .53, .086, 17.2, OXIDE)
            self.box(x, 4.84, 308.8, .38, 9.68, .4, IRON, solid=True)
            for h in (1, 1.6, 2.3):
                self.box(x, h, 308.8, .39, .31, .412, OCHRE)
            self.beam((x, 9.1, 305.6), (x, 6.14, 308.8), .18, OXIDE)
            self.box(x, 5.67, 309.05, .29, .47, .19, ALERT, mat="beacon")
        self.box(179, 10.16, 298.2, 42, .94, .66, OXIDE)
        self.box(179, 9.7, 298.2, 42, .091, .89, IRON)
        self.sign(180, 9.16, 298.7, 0, "三 号 织 机 厅", .82, OXIDE, 8.45)
        self.box(179.8, 9.88, 298.71, 8.8, .12, .31, TAR)
        for x in (176.5, 182.8):
            self.box(x, 9.82, 298.92, 1.53, .082, .1, LAMP, mat="glow")
        for x in (170.8, 173.62, 186.23, 189.22, 192.43):
            for j in range(2):
                self.prop("TornSheet", x+.47*j, 9.68-1.47*j, 298.52+j*.28, 2*j,
                          color=("#c3b396" if x<180 else "#873329"))
        self.beam((184.31, 8.9, 308.74), (192.22, .21, 304.6), .44, OXIDE, True)
        self.beam((184.31, 7.92, 308.32), (192.04, .08, 303.43), .19, TAR, True)
        self.cable((175.71, 8.8, 308.74), (184.31, 8.34, 308.74), 1.73, .072)
        self.cable((184.31, 7.92, 308.32), (200, 8.54, 308.13), 3.39, .068)
        self.prop("frame", 191, 0, 303.46, 32)
        self.prop("spill", 176.2, .016, 312.54, 52)
        self.spill(177.9, .01, 312.39, 126)
        self.prop("Spalled", 184.6, .015, 311.3)
        self.prop("papers", 180, .015, 313.65)
        self.box(177.24, 1.63, 311.27, .13, 3.23, .13, TAR, solid=True)
        self.sign(177.28, 2.73, 311.42, 0, "7 号站 →", .28, TEAL, 1.78)

    def mall(self):
        self.ramp("Mall/Ramp_1221", "#837765", "#65331e")
        # Metal reveal and broken balustrade follow the fallen concrete,
        # not an upright projection of the tilted pavement.
        wreck = self.source["Mall/Break_1338"]["m"]
        self.box(4.99, .18, 0, .23, .87, 27.61, OXIDE, anchor=wreck)
        self.box(5.09, .64, 0, .13, .13, 27.61, OCHRE, anchor=wreck)
        for j in range(16):
            z = -13.12+1.73*j
            if j in (6, 9, 13):
                continue
            self.box(4.92, 1.47, z, .11, 1.47, .12, IRON, roll=11 if j%4==0 else 0, solid=True, anchor=wreck)
            self.box(4.92, 1.89, z, .08, .073, 1.77, OXIDE, pitch=-19 if j in (5, 12) else 0, solid=True, anchor=wreck)
            if j%3:
                self.box(4.88, 1.34, z, .06, .86, 1.61, "#3b4746", solid=True, anchor=wreck)
        for j in range(12):
            self.box(self.rng.uniform(-4.6, 4.6), .08, 14.31, .068, .069,
                     self.rng.uniform(1.32, 3), IRON, pitch=self.rng.uniform(-25, 25), anchor=wreck)
        # Bent sign supports above the row of stranded cars.
        self.beam((741.69, 6.1, 333.8), (744, 4.87, 328.55), .089, TAR)
        self.beam((744.48, 5.46, 331.46), (749.27, 4.86, 328.55), .089, TAR)
        self.sign(746.6, 4.18, 328.56, 180, "北 岸 百 货", .95, "#5c2823", 8.85)
        self.box(746.6, 3.31, 328.53, 9.3, .19, .42, OXIDE, roll=4)
        self.box(746.6, 4.99, 328.48, 9.08, .17, .45, TAR)
        self.cable((742.45, 4.96, 328.49), (750.8, 4.96, 328.49), 2.36, .041)
        self.prop("TornSheet", 749.42, 3.46, 328.46, 177, color="#8c6d49")
        self.prop("panel", 742.2, .02, 325.75, 19)
        self.spill(741.15, .023, 322.76, 23)
        self.prop("Spalled", 738.73, .02, 321.72, 87)
        self.prop("Spalled", 739.21, .02, 322.48, 1)
        self.prop("SpillTrail", 742.51, .028, 320.22, -38, color="#311b18", mat="blood")
        self.prop("papers", 737.68, .014, 320.4, 25)
        self.prop("lost", 738.6, .014, 321.02, -33)
        # Dark infill and jutting steel on the visible face of the failed pier.
        for i in range(6):
            self.box(741.4+i*.44, 2.26, 333.94, .13, 4.42, .16, OXIDE,
                     pitch=self.rng.uniform(-3, 3), roll=self.rng.uniform(-8, 8))

    def depot(self):
        top = self.ramp("Depot/Ramp_0660", "#565c59", "#b77c2d")
        # A cargo box has landed nose-first on the south shoulder. The ramp
        # is still open between its torn door and the opposite rail.
        hold = self.prop("open_hold", -1.66, .025, -1.14, 2, mat="wreckage", anchor=top)
        self.prop("Smear", .55, 1.37, -3.04, 180, mat="blood", anchor=hold)
        self.prop("Smear", .66, 1.16, -3.04, 180, roll=-16, mat="blood", anchor=hold)
        self.prop("cartons", -.83, .035, -4.81, 11, anchor=top)
        self.prop("pallet", -1.13, .04, -6.66, 21, anchor=top)
        self.prop("Spalled", -1.27, .004, -7.02, 35, anchor=top)
        self.prop("SpillTrail", -.25, .024, -6.53, 24, mat="blood", anchor=top)
        for z in (444, 464):
            self.box(165.93, 10.76, z, 1.14, .88, 1.48, OXIDE)
            self.box(166.09, 12.16, z, .77, 4.53, 1.47, TAR)
        self.box(165.74, 11.26, 454, .64, .72, 20.17, OCHRE)
        self.box(165.74, 11.65, 454, .81, .11, 20.17, TAR)
        self.box(165.74, 10.82, 454, .92, .14, 20.17, OXIDE)
        self.sign(165.3, 10.07, 454, -90, "07   救 灾 物 资 转 运", .56, "#463625", 8.22)
        for z in (450.23, 457.77):
            self.box(165.5, 10.69, z, .51, .56, .09, IRON)
        for z in (450.25, 457.75):
            self.box(165.52, 9.49, z, .41, .29, .42, ALERT, mat="beacon")
        self.cable((166, 10.5, 444), (166, 10.5, 451), 4, .054)
        self.cable((166, 10.5, 457), (166, 10.5, 464), 3.4, .054)
        self.box(162.3, 3.91, 455.67, .16, 7.82, .16, IRON, solid=True)
        self.box(162.3, 7.69, 454.4, .17, .21, 2.81, TAR)
        self.sign(162.14, 7.29, 454.36, -90, "↑　7 号站", .43, TEAL, 2.84)
        self.prop("down_rail", 154, .01, 447.2, -42)
        self.prop("lost", 151, .01, 447.9, 47)
        self.prop("Spalled", 151, .012, 457.92, 67)
        self.spill(150.54, .013, 449.2, 12)

    def park(self):
        # A transfer tent at the outer edge of the spiral and an overturned
        # stretcher frame a clear east turn into the underground route.
        self.box(778.51, -.19, 447.62, .99, .38, 6.64, IRON, solid=True)
        for z in (444.62, 447.62, 450.62):
            self.beam((778.08, -.36, z), (779.39, -.44, z), .16, OXIDE)
        self.prop("aid_tent", 780.98, 0, 447.72, 180)
        self.prop("cot", 780.5, 0, 447.52, 170)
        self.prop("aid_box", 782.75, 0, 450.14, 87)
        self.prop("fallen_gurney", 781.33, 0, 443.42, 71)
        self.prop("spilled_kit", 782.83, 0, 444.47, 149)
        self.prop("screen", 781.44, 0, 450.13, 172)
        self.prop("down_rail", 785.31, 0, 449.26, 21)
        self.prop("case", 785.88, 0, 449.9, 25)
        self.prop("lost", 786.64, .01, 447.59, 25)
        self.spill(782.3, 0, 442.31, -28)
        self.prop("papers", 785.04, .009, 441.53, -72)
        self.prop("EvacArrow", 785.32, .018, 445.65, 58, mat="marking")
        self.box(786.95, 1.86, 442.82, .17, 3.72, .17, IRON, solid=True)
        self.sign(786.95, 2.96, 442.69, 180, "← B1　7 号站", .38, TEAL, 3.28)
        self.amber(786.94, 3.76, 442.82)
        self.sign(780.98, 2.45, 444.65, 180, "临 时 救 护", .41, "#8c3327", 3.75)
        self.box(780.98, 2.98, 444.66, 2.25, .066, .12, LAMP, mat="glow")
        self.box(779.2, .57, 442.08, .085, 1.14, 4.12, OCHRE, solid=True)
        for x in (779.2, 787.72):
            self.box(x, 2.31, 440.1, .16, 4.62, .16, IRON, solid=True)
            self.box(x, 4.61, 440.1, .34, .21, .34, OXIDE)
        self.cable((779.2, 4.61, 440.1), (787.72, 4.61, 440.1), .97, .052)
        self.cable((779.2, 4.53, 440.1), (787.72, 4.57, 440.1), 1.18)
        self.prop("TornSheet", 780.36, 4.07, 440.1, 180, color="#785749")
        # Only the uppermost shoots still carry leaves. Reuse the avenue
        # tree and the same woody shoots, while keeping a sparse silhouette.
        _, shoots = plane_tree(8500, True, True)
        for x, z, yaw in ((789, 468, -15), (795, 471, 117), (790, 474, -149)):
            trunk = compose(self.origin, pose(x, -3.74, z, yaw))
            self.put(trunk, "OldPlane", "foliage", shapes=[
                {"size": [.46, 2.81, .46], "m": compose(trunk, pose(.062, 1.44, 0))}
            ])
            for kind, p, angle, tilt, twist in shoots[::8]:
                branch = compose(trunk, branch_frame(p, angle, tilt, twist))
                self.put(branch, f"Twig{kind}", "foliage")
                if p[1]>6.44:
                    self.put(branch, f"Leaves{kind}", "leaves")
        for j in range(12):
            o = self.source[f"Park/Ramp_{1424+2*j:04d}"]
            o["color"] = "#827d72"
            self.box(-3.69, .214, 0, .17, .048, o["size"][2]-.28, OCHRE, anchor=o["m"], mat="marking")

    def fish_market(self):
        bridge = self.source["FishExchange/Concrete_2050"]["m"]
        for side in (-1, 1):
            x = side*3.86
            self.box(x, .45, 0, .17, .2, 30.64, OXIDE, anchor=bridge)
            for j in range(12):
                z = (j-5.5)*2.54
                if (side == -1 and j in (4, 5, 8)) or (side == 1 and j in (0, 3, 6, 9)):
                    continue
                self.box(x, 1.02, z, .094, 1.23, .096, IRON, solid=True, anchor=bridge)
                for y in (1.02, 1.59):
                    self.box(x, y, z, .071, .076, 2.55, OXIDE, solid=y>1, anchor=bridge)
            self.box(x-side*.27, .376, 0, .12, .023, 30.61, OCHRE, mat="marking", anchor=bridge)
        self.prop("down_rail", 1.94, .36, -4.87, 39, anchor=bridge)
        self.prop("spill", 2.53, .36, 2.7, 11, anchor=bridge)
        self.prop("Spalled", .9, .36, .2, 26, anchor=bridge)
        self.spill(-.77, .36, -10.74, -39, bridge)
        self.prop("EvacArrow", 0, .377, -5.31, mat="marking", anchor=bridge)
        self.box(724.17, 11.66, 425.66, .41, .49, 20.8, OXIDE)
        self.box(724.31, 11.16, 425.66, .13, .53, 20.8, IRON)
        self.sign(724.49, 11.27, 426.13, 90, "东 平 水 产", .92, TEAL, 7.65)
        for z in (415.9, 418.16, 420.42, 432.02, 434.28):
            self.prop("TornSheet", 724.42, 11.06, z, 90, color="#774333" if z>428 else "#405755")
        for x in (729.3, 735.1):
            for z in (423.16, 430.98):
                pz = z-(x-729.3)*.345
                self.box(x, 8.09, pz, .109, 4.18, .109, IRON, solid=True)
            self.cable((x, 10.13, 423.16-(x-729.3)*.345), (x, 10.13, 430.98-(x-729.3)*.345), .61)
        self.box(735.1, 9.47, 425.07, .57, .1, .57, TAR)
        self.box(735.1, 9.34, 425.07, .36, .17, .36, LAMP, mat="glow")

    def press(self):
        ramp = self.ramp("PrintWorks/Concrete_1971", "#857768", "#63362a", True)
        for x, z in ((-2.49, 6.9), (-1.88, 8.37)):
            self.prop("freight", x, .014, z, 2, anchor=ramp)
        for j in range(15):
            self.prop("papers", self.rng.uniform(-2.8, 2.8), .008,
                      self.rng.uniform(-7.85, 8.36), j*27, anchor=ramp)
        self.box(762.44, 14.46, 223.62, .19, 4.94, .21, IRON, solid=True)
        self.box(755.54, 14.46, 223.62, .19, 4.94, .21, IRON, solid=True)
        self.box(759, 16.91, 223.62, 7.13, .28, .23, OXIDE)
        self.sign(759, 16.31, 223.81, 0, "↑　疏 散 通 道", .53, TEAL, 5.99)
        self.cable((762.44, 16.14, 223.62), (755.54, 16.03, 223.62), 1.38, .042)
        self.prop("TornSheet", 761.54, 16.7, 224.04, 0, color="#803228")

    def produce(self):
        # The old market canopy is held to the shop walls by stay wires.
        for j, x in enumerate((591.8, 595.6, 599.4)):
            self.cable((x, 5.89, 315), (x-.26, 5.51, 333), 1.45, .054)
            self.cable((x+.27, 5.64, 315), (x+.02, 5.31, 333), 1.75)
            self.beam((x-.13, 4.25, 324), (x, 3.95, 324), .04, TAR)
            self.box(x, 3.88, 324, .52, .16, .52, TAR)
            self.box(x, 3.73, 324, .33, .25, .33, LAMP if j!=1 else TAR, mat="glow" if j!=1 else "metal")
        for side, z in ((-1, 315.92), (1, 332.02)):
            self.box(595.6, 4.96, z, 9.34, .18, .18, IRON)
            for x in (591.2, 595.6, 600.0):
                self.box(x, 4.99, z+.9*side, .1, .17, 2.2, IRON)
            for j in range(12):
                x = 591.4+j*.747
                if j in (2, 9):
                    continue
                self.box(x, 4.48, z-1.43*side, .76, .092, 3.08,
                         "#84392a" if j%2 else "#b4a68a", pitch=-side*18)
        self.prop("TornSheet", 591.62, 4.95, 331.91, -90, color="#883f2c")
        self.prop("Cabinet", 589.88, 0, 332.99, 180)
        self.sign(589.86, 3.55, 332.84, 180, "停 业 封 存", .31, OXIDE, 2.69)
        self.prop("down_rail", 593.8, .012, 320.18, 9)
        self.prop("cartons", 594.8, .021, 328.56, 52)
        self.prop("Spalled", 592.7, .013, 324.04, -15)
        self.spill(588.95, .023, 327.75, 109)
        self.prop("papers", 586.61, .013, 329.31, 18)
        self.prop("EvacArrow", 591.2, .027, 325.96, -56, mat="marking")

    def subway(self):
        # The shutters no longer meet the floor. Emergency lighting marks
        # the route underneath the buckled ceiling and up the side platform.
        for x in range(460, 492, 5):
            self.box(x, -.66, 242, .12, .53, 8, TAR)
            for z in (240, 244):
                self.box(x, -.99, z, .44, .19, 2.44, IRON)
                self.box(x, -1.11, z, .28, .08, 2.29, LAMP if x!=475 else ALERT,
                         mat="glow" if x!=475 else "beacon")
        for z in range(246, 260, 3):
            self.box(460.1, -4.22, z, .15, 3.56, 2.67, "#465455", solid=True)
            self.box(460.22, -3.31, z, .1, .39, 2.68, OXIDE)
            self.box(460.27, -2.43, z, .22, .19, 2.8, TAR)
        self.box(466, -1.8, 245.66, 8.46, .38, .36, TAR)
        for x in (462.25, 469.75):
            self.box(x, -1.21, 245.68, .125, 1.71, .17, IRON)
        self.sign(466, -2.07, 245.48, 180, "2 号出口　↑　客运站", .44, TEAL, 6.25)
        self.box(466, -2.433, 245.43, 6.34, .058, .1, LAMP, mat="glow")
        for x in (462.22, 469.76):
            self.box(x, -2.07, 245.41, .23, .36, .22, ALERT, mat="beacon")
        for j in range(4):
            self.box(474, -.97, 241.34+j*.36, 13.2, .08, .14, OXIDE if j==2 else IRON, roll=-3)
        self.cable((478.8, -1.35, 241.5), (471, -.8, 241.5), 1.29, .061)
        self.beam((475.92, -.55, 239.4), (479.33, -3.54, 245.9), .22, TAR)
        self.beam((475.72, -.63, 239.46), (479.12, -3.66, 245.96), .11, ASH)
        self.prop("frame", 480.28, -6, 244.16, 165)
        self.prop("down_rail", 468.1, -6, 242.45, -8)
        self.prop("lost", 467.92, -6, 243.76, -33)
        self.prop("papers", 476.31, -5.989, 239.07, -39)
        self.spill(474.51, -5.989, 241.49, 93)
        self.prop("EvacArrow", 470, -5.975, 240.09, -57, mat="marking")
        self.prop("Spalled", 477.35, -5.988, 243.19, -7)
        self.ramp("Subway/Under_3401", "#766e5f", "#ac672e")


def dress_districts(world):
    shared_meshes(world["meshes"])
    district = District(world)
    district.lane()
    district.site()
    district.mill()
    district.mall()
    district.depot()
    district.park()
    district.fish_market()
    district.press()
    district.produce()
    district.subway()

