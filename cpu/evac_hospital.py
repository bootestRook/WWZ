"""Failed hospital cordon, north through the transfer court to the stranded bus.

The drawings use the site plan in metres. All trim is attached in the local
space of the corresponding vehicle. Only new freestanding barriers are solid.
"""
from math import atan2, cos, degrees, hypot, radians, sin, tau
from random import Random

from boulevard import Mesh
from export_world import compose

IRON, BLACK, RUST = '#414545', '#191e21', '#844532'
AMBER, CHALK, TEAL = '#da9135', '#dbd7bd', '#176360'
RED, LAMP = '#9d3225', '#ff6120'


def pose(x, y, z, yaw=0, pitch=0, roll=0):
    a, b, c = map(radians, (yaw, pitch, roll))
    u, v, s, t, p, q = cos(a), sin(a), cos(b), sin(b), cos(c), sin(c)
    return [u*p+v*t*q, v*t*p-u*q, v*s, s*q, s*p, -t,
            u*t*q-v*p, v*q+u*t*p, u*s, x, y, z]


def spill(rng, size):
    """Asymmetric pools and scattered droplets, dragged out toward the stretcher."""
    stain = Mesh()
    for n in range(44):
        x, y = (rng.uniform(-.52, .51)*size, rng.uniform(-1.22, .64)*size) if n else (0, 0)
        w, h = (.296*size, .414*size) if not n else (rng.uniform(.005, .044), rng.uniform(.012, .076))
        steps = 68 if not n else 5
        ink = rng.choice(['#3b0a06', '#480d09', '#581513']) if n else '#360d09'
        ring = []
        for k in range(steps):
            a = tau*k/steps
            r = rng.uniform(.77, 1.22) * (1+.22*cos(3*a+size)+.126*sin(7*a-size))
            ring.append((x+r*w*cos(a), y+r*h*sin(a), n*.00005))
        for k in range(steps):
            stain.face(ink, (x, y, n*.00005), ring[k], ring[k-1])
    for j in range(13):
        width = rng.uniform(.004, .052)*size
        x = rng.uniform(-.12, .15)*size
        y = -rng.uniform(.41, 1.4)*size
        end = x+.17*y+rng.uniform(-.09, .081)
        z = .0025+j*.00005
        stain.face('#4f130d', (x, -.14, z), (x+width, -.18, z),
                   (end+.002, y, z), (end, y+.074, z))
    return stain


def palm():
    """Partial contact print. Local +Y is up the panel, +Z faces out."""
    mark = Mesh()
    mark.face('#721b12', (-.054, -.023, 0), (-.05, .042, 0), (.029, .054, 0),
              (.05, .007, 0), (.021, -.049, 0), (-.029, -.049, 0))
    for j, (x, y) in enumerate(((-.062, .084), (-.047, .123), (-.015, .145),
                                 (.033, .132), (.095, .06))):
        u = j*.021-.046
        mark.face('#7b221a', (u-.01, .027, .001), (x-.008, y, .001), (x+.006, y, .001),
                  (u+.009, .03, .001), (u+.016, -.15+j*.028, .001))
    return mark


def glass(rng):
    """Broken glazing insert for the fixed vehicles only."""
    splinter = Mesh()
    center = (0, 0, 0)
    edge = []
    for k in range(25):
        a = tau*k/25
        r = rng.uniform(.056, .149)
        edge.append((cos(a)*r, sin(a)*r, 0))
    for j, (x, y, _) in enumerate(edge):
        splinter.face('#171d21', center, edge[j], edge[j-1])
        splinter.face('#90a4a6', (x, y, .002), edge[j-1], (x*.86, y*.86, .002))
        for n in range(3):
            a = tau*j/25+rng.uniform(-.09, .09)
            r = .158+n*.046+rng.uniform(-.013,.013)
            u, v = r*cos(a), r*sin(a)*.84
            splinter.face('#99b5b4', (x, y, .001), (u, v, .001),
                          (u+v*.024, v-u*.024, .001), (x+y*.035, y-x*.035, .001))
            x, y = u, v
    return splinter


def window_shards(rng):
    """Pieces left in the bus transom, visible from either side."""
    facets = Mesh()
    for j in range(15):
        x = -.881+j*.117
        points = [(x, .024, 0), (x+.117, .024, 0),
                  (x+rng.uniform(-.14,.28), -rng.uniform(.034,.26), .016)]
        tint = rng.choice(['#829b9b','#42565c','#44595d'])
        facets.face(tint, *points)
        facets.face(tint, *reversed(points))
    return facets


def rubber_track(rng):
    """Tyre traces divided into grooves with a common curved centreline."""
    marks = Mesh()
    for j in range(28):
        for k in range(4):
            def point(t, dx):
                return (.923*(t/28)**2+.036*k+dx, 0, -3.827+t*.353)
            width = rng.uniform(.018, .034)
            t = j+rng.uniform(.78,1)
            marks.face(rng.choice(['#47413b','#413a37','#3b3b36']),
                       point(j,0), point(j,width),point(t,width), point(t,0))
    return marks


def fencing():
    """A portable steel fence with diagonal mesh and reflective feet."""
    frame = Mesh()
    for s in (-1, 1):
        frame.box(IRON, s*1.485, 1.16, 0, .077, 2.32, .077)
        frame.box(BLACK, s*1.33, .083, 0, .54, .166, .64)
        frame.box(AMBER, s*1.33, .115, 0, .18, .11, .66)
        for j in range(1, 25):
            a, b = max(0, j*.2-2), min(j*.2, 3)
            x, y = a-1.5, .23+s*(1-j*.2+a)+1
            u, v = b-1.5, .23+s*(1-j*.2+b)+1
            q = [(x, y, 0), (x, y+.017, 0), (u, v+.017, 0), (u, v, 0)]
            frame.face('#676b64', *q)
            frame.face('#676b64', *reversed(q))
    for y in (.21, 1.15, 2.24):
        frame.box(IRON, 0, y, 0, 3, .068, .063)
    return frame


def warning():
    """Three crescent lobes and central broken ring on a hazard plate."""
    logo = Mesh()
    for i in range(3):
        a = tau*i/3
        points = []
        for j in range(25):
            b = radians(14+332*j/24)
            for r, shift in ((.252, .233), (.178, .302)):
                x, y = sin(b)*r, shift+cos(b)*r
                points.append((x*cos(a)-y*sin(a), y*cos(a)+x*sin(a), 0))
            if j:
                logo.face(BLACK, points[-4], points[-2], points[-1], points[-3])
        for j in range(12):
            b, c = a+radians(j*6-36), a+radians(j*6-30)
            logo.face(BLACK, (.18*sin(b), .18*cos(b), .002), (.18*sin(c), .18*cos(c), .002),
                      (.143*sin(c), .143*cos(c), .002), (.143*sin(b), .143*cos(b), .002))
    return logo


def debris(rng):
    """Curled paperwork, shards and loose packets scattered out of a vehicle."""
    litter = Mesh()
    for i in range(85):
        x, z = rng.uniform(-1.8, 1.8), rng.uniform(-1.24, 1.24)
        a = rng.uniform(0, tau)
        w = rng.uniform(.045, .12) if i < 12 else rng.uniform(.009, .059)
        y = .0005*i
        x1, z1 = w*cos(a), w*sin(a)
        v = (x-x1, y, z-z1)
        u = (x+x1, y, z+z1)
        if i < 12:
            shade = rng.choice([CHALK, '#c1c0a9', '#ad8e61', '#8b897f'])
            litter.face(shade, v, u, (x+x1-z1*2, y+.014, z+z1+x1*2),
                        (x-x1-z1*2, y+.008, z-z1+x1*2))
        else:
            shade = rng.choice([BLACK, RUST, IRON, '#86a5a1', '#b0c4c0', '#545552'])
            litter.face(shade, v, u, (x-z1, y+w*.59, z+x1))
    return litter


def sheet(rng):
    """A strapped, irregular, zippered transport cover for the abandoned bed."""
    mesh = Mesh()
    prev = None
    for z, w, h in [(-.915,.15,.08),(-.68,.206,.15),(-.57,.2,.126),(-.29,.23,.182),
                    (.04,.24,.177),(.23,.298,.219),(.37,.299,.247),(.495,.215,.119),
                    (.59,.177,.217),(.73,.155,.245),(.852,.134,.169),(.946,.106,.05)]:
        # Each row wraps from bottom left to top, then around the other side.
        row = [(w*cos(-tau*i/16), h*sin(-tau*i/16)+rng.uniform(0, .022)+(.106 if z >= .495 else 0), z)
               for i in range(8, 17)]

        if prev:
            for j in range(8):
                shade = rng.choice(['#655e4b', '#666156', '#6e6a5b', '#655f52'])
                mesh.face(shade, prev[j], prev[j+1], row[j+1], row[j])
            mesh.face('#262724', (-.012, prev[4][1]+.004, prev[4][2]),
                      (.012, prev[4][1]+.004, prev[4][2]), (.012, row[4][1]+.004, z),
                      (-.012, row[4][1]+.004, z))
        else:
            mesh.face('#544f42', *reversed(row))
        prev = row
    mesh.face('#544f42', *row)
    return mesh


class Court:
    def __init__(self, world):
        self.world = world
        self.rng = Random(740)
        self.orig = tuple(world['objects'])
        self.root = pose(-480, 0, -560)
        self.assets = {}
        for key, m in [('spill', spill(self.rng,.8)), ('drag', spill(self.rng,1.39)),
                       ('spray', spill(self.rng,.52)), ('palm', palm()), ('glass', glass(self.rng)),
                       ('shards', window_shards(self.rng)), ('tyre', rubber_track(self.rng)),
                       ('fence', fencing()), ('hazard', warning()), ('litter', debris(self.rng)),
                       ('cover', sheet(self.rng))]:
            self.assets[key] = 'Triage/' + key
            world['meshes'][self.assets[key]] = m.data

    def add(self, base, x, y, z, mat, color=None, size=None, mesh='', yaw=0, pitch=0, roll=0, solid=None):
        m = compose(base, pose(x, y, z, yaw, pitch, roll))
        group = self.world['objects']
        o = dict(id='Triage/' + str(len(group)), layer=1, mesh=mesh, mat=mat, m=m, shapes=[])
        if size:
            o.update(color=color, size=size)
        if solid:
            offset, extent = solid
            o['shapes'].append(dict(m=compose(m, pose(*offset)), size=extent))
        group.append(o)
        return m

    def part(self, base, color, x, y, z, w, h, d, mat='metal', solid=False, **angles):
        size = (w, h, d)
        return self.add(base, x, y, z, mat, color, size,
                        solid=((0, 0, 0), size) if solid else None, **angles)

    def place(self, base, key, x, y, z, yaw=0, pitch=0, roll=0):
        mat = {'spill':'blood', 'drag':'blood', 'spray':'blood', 'palm':'blood', 'fence':'metal'}.get(key, 'detail')
        solid = ((0, 1.14, 0), (3, 2.24, .16)) if key == 'fence' else None
        return self.add(base, x, y, z, mat, mesh=self.assets[key], yaw=yaw, pitch=pitch,
                        roll=roll, solid=solid)

    def text(self, base, content, height, x, y, z, yaw=0, color='#f4e1b5'):
        self.world['signs'].append(dict(text=content, height=height, color=color,
                                        m=compose(base, pose(x, y, z, yaw))))

    def bar(self, base, color, x1, y1, x2, y2, z, w=.09, d=.09, mat='metal'):
        dx, dy = x2-x1, y2-y1
        self.part(base, color, (x1+x2)/2, (y1+y2)/2, z, hypot(dx,dy), w, d, mat,
                  roll=degrees(atan2(dy,dx)))

    def ambulance(self, base, north):
        # Only emissive elements, ink and blood sit above the vehicle mesh.
        for side in (-1, 1):
            self.part(base, LAMP, side*.766, 2.339, 2.807, .236, .087, .014, 'beacon')
            if north:
                self.part(base, RED, side*.54, 2.638, -1.559, .42, .106, .258, 'beacon')
        self.place(base, 'glass', .531, 1.552, 2.794)
        self.place(base, 'palm', -.385, 1.5, 2.795, roll=19)
        self.place(base, 'palm', -.632, 1.392, 2.795, roll=-17)
        self.place(base, 'palm', 1.079, 1.48, .78, 90, roll=28)
        self.text(base, '急 救  120', .206, 0, 2.216, -1.909, 180)
        if north:
            self.part(base, '#73281f', 0, 2.156, 2.822, 1.246, .24, .032)
            self.text(base, '急 救 转 运', .193, 0, 2.149, 2.844)
            self.text(base, '仁济路医院', .166, 1.092, 1.797, 2.078, 90)

    def bus(self, base):
        face = compose(base, pose(-1.33, 0, 0, -90))
        self.part(face, LAMP, 2.699, 2.879, .061, .205, .061, .042, 'beacon')
        for x in (-2.53, 1.31):
            self.place(face, 'glass', x, 1.81, -.056)
            self.place(face, 'palm', x+.31, 1.636, -.055, roll=-14)
            self.place(face, 'palm', x+.5, 1.751, -.055, roll=23)
            self.bar(face, '#7c7461', x-.79, 1.375, x+.84, 2.21, .017, .084, .063)
        for x in (-4.45, -.61):
            self.place(face, 'shards', x, 2.52, -.059)
        self.part(face, '#171d21', 3.59, 2.865, .086, 2.442, .319, .095)
        self.text(face, '07   应急接驳', .216, 3.59, 2.85, .15, color='#ffb354')
        self.place(face, 'spill', .726, .862, .037)
        self.place(base, 'spill', -.317, .063, 3.71, 58, -90)
        self.place(base, 'litter', .009, .063, -.224, 90)
        for j in range(6):
            self.part(face, '#bf8233', .186+j*.392, 2.843, .064, .103, .227, .012, 'marking', roll=-30)

    def gate(self):
        part, bar = self.part, self.bar
        # West and east towers straddle the bus lane. The message board still
        # hangs at the west end. The roof lattice has buckled behind its east end.
        frame = compose(self.root, pose(479.75, 0, 286.7))
        for s in (-1, 1):
            x = 10*s
            part(frame, '#716b5f', x, .63, 0, 1.53, 1.26, 2.11, 'concrete', True)
            part(frame, BLACK, x, .98, 0, 1.584, .384, 2.166)
            part(frame, AMBER, x, .96, 0, 1.612, .181, 2.188)
            for dx in (-.464, .464):
                for dz in (-.427, .427):
                    part(frame, IRON, x+dx, 4.161, dz, .196, 5.803, .187, solid=True)
            for j in range(5):
                k = 1 if j%2 else -1
                y = 1.32+j*1.101
                bar(frame, RUST, x-.46*k, y, x+.46*k, y+1.1, .44, .126, .12)
                part(frame, IRON, x, y, 0, 1.13, .083, 1.069)
            part(frame, BLACK, x, 7.066, 0, 1.446, .277, 1.353)
            part(frame, LAMP, x, 7.379, 0, .324, .39, .324, 'beacon')
            part(frame, BLACK, x, 7.603, 0, .339, .083, .339)
            part(frame, AMBER, x, 4.08, .529, 1.416, 1.42, .08)
            self.place(frame, 'hazard', x, 4.08, .573)
        for z in (-.5, .5):
            for y in (5.4, 6.97):
                bar(frame, IRON, -9.9, y, 4.8, y, z, .203, .209)
                bar(frame, IRON, 4.8, y, 8.41, y-1.35, z, .203, .209)
                bar(frame, RUST, 7.918, y-1.125, 10, y, z, .203, .209)
        path = [(-10+1.8125*j, 5.43+1.52*(j%2)) for j in range(9)]
        path.extend([(6.44, 6.31), (7.612, 4.42), (8.646, 5.93), (9.721, 5.59)])
        for a, b in zip(path, path[1:]):
            bar(frame, IRON, *a, *b, .479, .134, .151)
        part(frame, BLACK, -1.25, 6.245, .658, 13.31, 2.121, .265)
        part(frame, '#9b3722', -1.25, 6.245, .799, 12.827, 1.92, .053)
        part(frame, '#c47729', -6.654, 6.245, .862, 1.957, 1.899, .064)
        self.place(frame, 'hazard', -6.654, 6.25, .9)
        self.text(frame, '感染区   禁止进入', 1.188, -.304, 6.348, .846)
        self.text(frame, 'Q U A R A N T I N E    /    K E E P    O U T', .304, -.304, 5.58, .846)
        for j in range(9):
            x = 4.11-j*.193
            length = self.rng.uniform(.272, .959)
            part(frame, self.rng.choice([RED, '#763021', RUST]), x, 5.226-length/2,
                 .82, .182, length, .043, pitch=self.rng.uniform(-15,-6))
        for j in (-7.15, -1.22, 4.64):
            part(frame, IRON, j, 7.364, .881, .176, .148, 1.64)
            part(frame, BLACK, j, 7.359, 1.687, 1.244, .433, .281, pitch=32)
            part(frame, '#ffb85c', j, 7.294, 1.816, 1.134, .323, .083,
                 'glow' if j < 0 else 'metal', pitch=32)
        for j, (start, end, sag) in enumerate([(-9.81, 2.61, 1.61),(-7.74, -2.84, .81),
                                               (1.41, 10, 2.972),(3.65, 8.95, 2.358)]):
            def route(t):
                return start+t*(end-start), 5.656-sag*4*t*(1-t)
            for k in range(10):
                bar(frame, BLACK, *route(k/10), *route((k+1)/10), -.73, .054, .057)
        part(frame, TEAL, -3.788, 6.134, -.691, 10.73, 1.631, .226)
        self.text(frame, '七号客运站    ↑', .951, -3.788, 6.1, -.82, 180, '#d8ebcb')
        for x, z, yaw in [(471.8,285.17,33),(474.477,283.932,17),(492.16,286.73,-2),
                          (466.8,286.02,-12),(465,298.92,31),(497,287.13,17)]:
            self.place(self.root, 'fence', x, 0, z, yaw)

    def pharmacy(self):
        part = self.part
        west = compose(self.root, pose(491, 0, 299.5, -90))
        part(west, IRON, 0, 4.14, .28, 14.77, 1.305, .58)
        part(west, '#23524e', 0, 4.127, .597, 14.594, 1.124, .107)
        self.text(west, '仁 济 路 大 药 房', .79, 1.716, 4.111, .67)
        for y in (4.591, 3.674):
            part(west, '#9cb3a3', -3.98, y, .69, 5.738, .03, .043)
        for x in (-6.8, -2.5, 2.5, 6.7):
            part(west, IRON, x, 3.063, .76, .117, .134, 1.416)
            part(west, '#e3c386', x+.341, 3.136, .69, .461, .046, .119, 'glow')
        blade = compose(west, pose(-2.876, 5.39, 2.083, 90))
        part(blade, IRON, 1.167, -.92, 0, 2.5, .157, .181)
        part(blade, IRON, 1.167, -1.337, 0, 2.5, .157, .181)
        for w, h in [(2.736, 1.044), (1.044, 2.736)]:
            part(blade, '#2a3734', 0, 0, 0, w, h, .414)
            for s in (-1, 1):
                part(blade, '#b0cab5', 0, 0, s*.218, w-.161, h-.161, .059)
                part(blade, '#2a7357', 0, 0, s*.253, w-.269, h-.269, .029)
        part(west, '#712521', 5.09, 3.32, 1.514, 4.404, .541, .071)
        self.text(west, '停  止  接  诊', .344, 5.09, 3.315, 1.564)
        for x in (-5, -1.42, 2.751, 6.25):
            part(west, BLACK, x, 3.345, 1.485, 2.288, .184, .037)
            part(west, '#adad8c', x, 3.355, 1.523, 2.206, .083, .033)
        # The unbroken end wall holds shelves. They stay clear of the
        # breakable east wall and glass. Keep the original side door open.
        counter = compose(self.root, pose(497.65, 0, 306.387, 180))
        part(counter, IRON, 0, 1.444, 0, 1.56, 2.888, .252, solid=True)
        for j in range(6):
            y = .253+j*.432
            part(counter, '#ad9f81', 0, y, .215, 1.56, .06, .291)
            for k in range(7):
                if self.rng.random() < .23:
                    continue
                color = self.rng.choice([TEAL, CHALK, '#ccc3a1', '#9a5635', '#648779'])
                h = self.rng.uniform(.164, .346)
                part(counter, color, -.66+k*.22, y+.033+h/2, .215, .161, h, .147)
                part(counter, '#c5b596', -.66+k*.22, y+.065+h/2, .296, .163, .041, .017)
        part(west, '#604834', -.75, 1.111, -1.749, .54, .017, .351, yaw=15)
        part(west, '#d0c2a3', -.75, 1.128, -1.749, .46, .015, .318, yaw=15)
        for j in range(7):
            part(west, '#53514b', -.826+j*.038, 1.138, -1.73-j*.009, .012, .009, .194, yaw=15)
        # The cabinet by the west lobby. No decals on any removable glass.
        self.place(west, 'palm', 6.768, 1.539, .004, roll=20)
        self.place(west, 'palm', 6.491, 1.407, .004, roll=-10)
        self.place(west, 'spill', 6.747, .953, .007, roll=4)
        part(west, '#912b1d', 6.803, 2.548, .034, .688, .699, .037)
        self.text(west, '封', .494, 6.803, 2.54, .057)
        for z in (296.88, 300.81, 304.72):
            part(self.root, BLACK, 495.12, 3.381, z, 2.37, .129, .42)
            part(self.root, '#b4c5aa', 495.12, 3.308, z, 2.271, .046, .308,
                 'glow' if z != 300.81 else 'metal')

    def triage(self):
        part, bar = self.part, self.bar
        wall = compose(self.root, pose(457.5, 6, 197, 180))
        part(wall, '#292924', 0, 3, .012, 16.816, 5.844, .04)
        part(wall, '#2d3431', 0, .23, .96, 17.49, .426, 1.966, 'concrete')
        part(wall, '#7d7563', 0, 5.916, .28, 17.134, .331, .697, 'concrete')
        for j in range(9):
            x = -7.48+1.862*j
            part(wall, '#62665d', x-.915, 3.153, .21, .164, 5.297, .324)
            part(wall, '#4a473f', x, .935, .161, 1.793, .954, .307)
            if j not in (1,2,5,7):
                part(wall, '#263a43', x, 3.411, .092, 1.753, 3.976, .111, 'glass')
                part(wall, IRON, x, 4.594, .246, 1.851, .109, .207)
            else:
                part(wall, BLACK, x, 3.411, .081, 1.763, 3.977, .081)
                part(wall, '#3f453e', x+.333, 1.724, .581, 1.361, .507, .24, pitch=40)
                for i in range(7):
                    h = self.rng.uniform(.25, 1.418)
                    part(wall, '#40392e', x-.737+i*.243, 5.536-h*.5, .228, .094, h, .086)
                bar(wall, '#573928', x-.806, 1.352, x+.84, 4.61, .51, .149, .138)
        for y in (1.455, 5.435):
            part(wall, '#62594e', 0, y, .234, 16.998, .171, .318)
        # The east end of the roof has dropped onto the ledge. Four buckled
        # beams connect it to the smoke-darkened opening on the second floor.
        for j in range(4):
            bar(wall, '#69604d', -8.047+j*1.32, 1.486, -7.4+j*1.07, 4.923,
                1.554+j*.17, .227, .216)
        part(wall, '#554b3e', -5.931, 2.4, 1.521, 5.853, .92, 3.102,
             'concrete', roll=-32, pitch=18)
        for j in range(18):
            w = self.rng.uniform(.34, .969)
            part(wall, self.rng.choice([IRON, '#827765', '#443c35']), -7.889+self.rng.random()*5.3,
                 .387+.15*w, .845+self.rng.random()*1.21, w, w, w*.729, 'concrete',
                 roll=self.rng.uniform(-45,45), yaw=self.rng.uniform(-45,45))
        part(wall, BLACK, -9.2, 5.739, .652, .185, 1.291, .735)
        part(wall, BLACK, -8.571, 5.957, .312, 1.33, .22, .34)
        for i in range(2):
            for j in range(14):
                def cable(t):
                    return -9.2+t*16.5, 6.146-t*1.267-(2.776+i)*4*t*(1-t)
                bar(wall, BLACK, *cable(j/14), *cable((j+1)/14), .925, .062, .062)
        part(wall, AMBER, 6.045, 2.823, .62, 2.65, 3.659, .239)
        part(wall, BLACK, 6.045, 1.593, .775, 2.599, .891, .072)
        self.text(wall, '隔 离', .533, 6.045, 1.568, .821, color='#efaf55')
        self.place(wall, 'hazard', 6.045, 3.32, .746)
        for j in range(5):
            x = -6.5+j*3.672
            part(wall, '#282928', x, -.754, 3.209, 2.542, .237, .528)
            part(wall, '#ccaf83', x, -.776, 3.494, 2.044, .092, .07, 'glow' if j%2 else 'metal')
        for x in (-7.61, 9.112):
            part(wall, IRON, x, -.11, 3.114, .119, 1.546, .111)
            part(wall, '#302a25', x, .634, 3.127, .603, .156, .524)
            part(wall, LAMP, x, .901, 3.126, .395, .442, .331, 'beacon')
        part(wall, IRON, 1.412, -4.541, 2.111, 11.452, 2.87, .071)
        for j in range(18):
            part(wall, '#5f5e53', 1.412, -5.77+j*.149, 2.182, 11.45, .047, .058)
        self.text(wall, '暂 停 收 治', .601, -.556, -4.034, 2.263)
        for item in [(446.14,188.036,18),(445.101,191.122,91),(458.745,187.43,0),
                     (461.863,187.43,0),(464.87,187.514,-3),(464.47,179,26),
                     (457.5,176.92,0),(460.58,176.92,0)]:
            x,z,angle = item
            self.place(self.root,'fence',x,0,z,angle)

    def intake(self):
        frame = compose(self.root, pose(451, 0, 140))
        part, bar = self.part, self.bar
        # The walkway above the ambulance bay carries the old second checkpoint.
        part(frame, IRON, -1.2, 5.733, .118, 31.6, .672, .316)
        for x in (-10,-6,-2,2,6,10,14):
            part(frame, IRON, x, 6.54, -.18, .085, 1.08, .085, solid=True)
        for y in (6.391, 7.045):
            part(frame, '#885f32', 2, y, -.18, 24.11, .083, .083, solid=True)
        part(frame, '#82301f', 5.008, 5.886, .396, 13.739, 1.949, .424)
        part(frame, '#bf7d30', 5.008, 5.063, .63, 13.671, .106, .089)
        self.text(frame, '02  /  紧急转运通道', 1.039, 5.008, 5.986, .621)
        for x in (-1.433, 11.491):
            part(frame, BLACK, x, 6.977, .268, .442, .243, .484)
            part(frame, LAMP, x, 7.314, .268, .328, .463, .337, 'beacon')
        for x in (9.186, 12.819):
            part(frame, BLACK, x, 2.236, 1.01, .268, 4.465, .268, solid=True)
            part(frame, '#706958', x, .566, 1.01, .826, 1.132, .974, 'concrete', True)
        for j in range(5):
            part(frame, AMBER, 9.186, 1.385+j*.613, 1.01, .281, .261, .281)
        for k in range(25):
            x = 9.35+k*.133
            part(frame, '#6e705f', x, 2.26, 1, .049, 4.476, .045)
        for y in (1, 3, 4.5):
            part(frame, IRON, 11, y, 1, 3.73, .113, .146)
        # One thin proxy covers all the bars in the fixed grille.
        part(frame, AMBER, 11, 2.87, 1.108, 1.467, 1.54, .044)
        self.place(frame, 'hazard', 11, 2.87, 1.143)
        part(frame, IRON, 11, 2.236, .934, 3.681, 4.465, .069, solid=True)
        for j in range(10):
            x = 2.344+j*.696
            bar(frame, BLACK, x, 4.838, x+.1, self.rng.uniform(3.22,4.582), .315, .053, .053)
        for x, z, yaw in [(460.6,154.11,0),(457.52,154.11,0),(454.11,154.57,13),
                          (454.87,158.816,35),(459.637,158.54,-20),(464.7,153.32,-19),
                          (438.1,152.3,90),(441.467,145.54,53)]:
            self.place(self.root, 'fence', x, 0, z, yaw)
        plate = compose(self.root, pose(454.841, 0, 158.816, 35))
        part(plate, '#e0ac58', 0, 1.31, .085, 1.324, 1.464, .084)
        self.place(plate, 'hazard', 0, 1.31, .133)
        plate = compose(self.root, pose(458.688, 0, 154.22))
        part(plate, '#952d22', 0, 1.414, 0, 4.554, .989, .064)
        self.text(plate, '通 道 封 闭', .596, 0, 1.415, .043)

    def approach(self):
        # These pooled stains and the three-way splinter fans stay below
        # shin height. They are cues, not additional blockers in the detours.
        for x,z,yaw in [(480.185,303.472,159),(481.52,301.611,154),(482.794,297.441,166),
                        (477.093,300.012,47),(487.96,301.935,61),(488.62,302.844,56),
                        (490.883,303.831,77),(494.44,302.446,19),(493.76,292.608,114),
                        (451.629,177.225,-53),(452.837,182.919,22),(454.664,186.38,0),
                        (456.14,188.158,11),(446.892,159.392,18),(446.919,161.228,125),
                        (447.52,147.51,125),(442.27,185.349,28),(449.47,175.611,61),
                        (450.95,174.033,-26),(447.934,179.87,117),(450.35,188.62,28),
                        (472.752,266.255,117),(475.455,272.78,161),
                        (473.994,283.844,57),(476.785,291.997,0)]:
            variant = ('spray', 'spill', 'drag')[round((x+z)*10) % 3]
            self.place(self.root, variant, x, .032, z, yaw, -90)
        for x,z in [(449.81,174.9),(454.71,187.46),(449.614,185.626),(443.759,194.668),
                    (447.262,161.347),(454.864,155.058),(441.99,164.048),(481.965,303.271),
                    (479.178,304.454),(483.524,297.313),(488.424,304.611),(493.37,302.827),
                    (485.22,300.698),(477.42,300.257),(483.45,288.971),(475.522,270.762)]:
            self.place(self.root,'litter',x,.028,z,self.rng.uniform(-180,180))
        for x, z, yaw in [(479.055,303.049,32),(449.69,157.567,-17),(446.403,175.651,22)]:
            base = compose(self.root, pose(x, 0, z, yaw))
            for s in (-1, 1):
                self.place(base, 'tyre', s*.804, .019, 0)

    def vehicles(self):
        for o in self.orig:
            m = o['m']
            x, z = m[9]+480,m[11]+560
            if not (425 <= x <= 492 and 135 <= z <= 308):
                continue
            if o['mesh'] == 'ambulance' and z < 195:
                self.ambulance(m, z<170)
            if o['mesh']=='bus_shell':
                self.bus(m)
            if o['mesh']=='gurney' and abs(x-445.5)<.1:
                self.place(m, 'cover', 0, 1.042, -.026)
                for k in (-.47, .171):
                    self.part(m, '#241e1c', 0, 1.235, k, .634, .021, .065)
                    for s in (-1, 1):
                        self.part(m, '#322e28', .316*s, 1.103, k, .018, .28, .065)


def dress_hospital(world):
    court = Court(world)
    court.gate()
    court.pharmacy()
    court.triage()
    court.intake()
    court.vehicles()
    court.approach()

