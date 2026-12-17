"""Fill exposed gaps between the existing streets, not just photographed stops.

All measurements use world metres. Separate the large, solid silhouettes
from walk-over remains and from props that can be shot away individually.
"""
from collections import defaultdict
from heapq import heapify, heappop, heappush
from math import ceil, cos, floor, hypot, pi, sin, tau
from random import Random

from avenue import Mesh as Tubes
from auto_cars import cross, delta, unit
from boulevard import Mesh
from curbside import EARTH, LEAF, MOSS, RUSH, WILLOW, leaf, sheet, silt
from export_world import place_boxes
from street_detritus import PAPER, STONE, attach, fragment, leaflet, loft, ring, round_box, splinter, suitcase


# Clear corridors between the four city entrances and the station. These
# include the diagonals that cut across plazas, outside the asphalt mesh.
APPROACHES = (
    [(-394,-452),(-390,-416),(-384,-410),(-354,-406),(-314,-370),(-304,-356),
     (-274,-352),(-260,-304),(-254,-238),(-230,-208),(-228,-176),(-224,-174),(-206,-108),(-206,-35)],
    [(416,-468),(398,-440),(364,-422),(304,-362),(302,-344),(284,-340),(284,-326),
     (260,-308),(186,-284),(180,-278),(138,-258),(130,-242),(80,-216),(68,-194),(68,-170)],
    [(-414,-20),(-330,-22),(-274,-24),(-206,-35),(-170,-29)],
    [(430,-36),(408,-22),(370,-14),(286,-14),(202,-22),(170,-24)],
)


def sector_range(low, high):
    return range(floor(low/16), floor(high/16)+1)


class Pavement:
    """Spatial index for grade, headroom and per-sample nearest prop distances."""

    def __init__(self, world):
        # Ground tiles are cut around stairwells, pits and the river. Merge
        # the adjacent tile edges so narrow strips don't lose valid sites.
        self.grade = defaultdict(list)
        self.blocks = defaultdict(list)
        self.roads = defaultdict(list)
        self.grass = []
        meshes = world['meshes']
        for o in world['objects']:
            x, y, z = o['m'][9:]
            if o.get('mat') == 'ground' or (o['id'].startswith('Quay/') and y == -2):
                a, _, b = o['size']
                for j in range(round(z-b/2), round(z+b/2)):
                    self.grade[j].append((x-a/2, x+a/2))
            if o.get('mat') == 'lawn' and abs(y) < .1:
                a, _, b = o['size']
                self.grass.append((x, z, a/2, b/2))
            for shape in o['shapes']:
                if 'tri' in shape:
                    v = shape['tri']
                    if max(v[1::3]) > .12:
                        self.block(min(v[::3]), max(v[::3]), min(v[2::3]), max(v[2::3]))
                    continue
                m = shape['m']
                u, h, v = m[9:]
                a, b, d = (sum(abs(m[i+j])*s*.5 for j, s in enumerate(shape['size']))
                           for i in (0, 3, 6))
                if h+b > .09 and (h-b < 4.6 or (a > 1.2 and d > 1.2)):
                    self.block(u-a, u+a, v-d, v+d)
        for j, row in self.grade.items():
            merged = []
            for a, b in sorted(row):
                if merged and a <= merged[-1][1]:
                    merged[-1] = merged[-1][0], max(merged[-1][1], b)
                else:
                    merged.append((a, b))
            self.grade[j] = merged
        # The annex carries custom kerbs and paving above street grade.
        self.block(392, 464, -292, -207)
        for p in world['salvage']:
            if p['y'] == 0:
                self.block(p['x']-3, p['x']+3, p['z']-3, p['z']+3)
        for path in APPROACHES:
            x, z = path[0]
            self.block(x-4, x+4, z-4, z+4)

        road = meshes['Streets/Roadways']
        for i in range(0, len(road['i']), 3):
            points = [(road['v'][j*3], road['v'][j*3+2]) for j in road['i'][i:i+3]]
            xx, zz = zip(*points)
            for a in sector_range(min(xx), max(xx)):
                for b in sector_range(min(zz), max(zz)):
                    self.roads[a, b].append(points)

        # Jitter within a 3 m lattice, independently of all mesh randomisation.
        rng = Random(73411)
        self.cells = defaultdict(list)
        self.samples = []
        for j in range(-550, 122, 3):
            for i in range(-470, 471, 3):
                x, z = round(i+rng.uniform(-1, 1), 2), round(j+rng.uniform(-1, 1), 2)
                if self.clear(x, z, .38):
                    # nearest visible detail, nearest eye-level silhouette
                    p = [x, z, 24**2, 42**2]
                    self.samples.append(p)
                    self.cells[floor(x/16), floor(z/16)].append(p)
        heights = {}
        for o in world['objects']:
            x, y, z = o['m'][9:]
            if o['mesh'] and -.15 <= y < .35:
                key = o['mesh']
                if key not in heights:
                    v = meshes[key]['v']
                    # Ignore world-space batches like the road network and overhead wires.
                    heights[key] = max(v[1::3]) if v and max(map(abs, v[::3]+v[2::3])) < 24 else -1
                if heights[key]+y >= .05:
                    self.anchor(x, z, heights[key]+y >= 1.2)

    def block(self, x0, x1, z0, z1):
        for a in sector_range(x0-5, x1+5):
            for b in sector_range(z0-5, z1+5):
                self.blocks[a, b].append((x0, x1, z0, z1))

    def clear(self, x, z, r):
        if any(a-r < x < b+r and c-r < z < d+r
               for a, b, c, d in self.blocks[floor(x/16), floor(z/16)]):
            return False
        return all(any(a <= x-r and x+r <= b for a, b in self.grade[j])
                   for j in range(floor(z-r), ceil(z+r)))

    def elevation(self, x, z):
        if any(abs(x-u) <= a and abs(z-v) <= b for u, v, a, b in self.grass):
            return .031
        for (u, v), (a, b), (c, d) in self.roads[floor(x/16), floor(z/16)]:
            if min((a-u)*(z-v)-(b-v)*(x-u), (c-a)*(z-b)-(d-b)*(x-a),
                   (u-c)*(z-d)-(v-d)*(x-c)) >= 0:
                return .012
        return 0

    def anchor(self, x, z, tall):
        r = 42 if tall else 24
        for i in sector_range(x-r, x+r):
            for j in sector_range(z-r, z+r):
                for p in self.cells[i, j]:
                    dx, dz = p[0]-x, p[1]-z
                    d = dx*dx+dz*dz
                    if d < p[2]:
                        p[2] = d
                    if tall and d < p[3]:
                        p[3] = d

    def gaps(self, tall):
        # Re-score only the best remaining candidate after each placement.
        k = 3 if tall else 2
        queue = [(-p[k], i) for i, p in enumerate(self.samples)]
        heapify(queue)
        while queue:
            old, i = heappop(queue)
            p = self.samples[i]
            if -old != p[k]:
                heappush(queue, (-p[k], i))
            elif p[k] < (13 if tall else 6)**2:
                break
            elif p[2] >= 5**2 and self.clear(p[0], p[1], 4 if tall else 3.55):
                yield p[0], p[1], self.elevation(*p[:2])


def reserved(x, z):
    if abs(x) < 184 and -336 < z < 52:
        return True
    # Both gangways open onto this strip. Keep the turning space free of winches.
    if 92 < z < 103 and 39 < abs(x) < 57:
        return True
    for path in APPROACHES:
        for (a, b), (c, d) in zip(path, path[1:]):
            u, v = c-a, d-b
            t = min(1, max(0, ((x-a)*u+(z-b)*v)/(u*u+v*v)))
            if hypot(x-a-u*t, z-b-v*t) < 6:
                return True
    return False


IRON, TAR, RUST, FADED = '#5e5b50', '#282a29', '#91472e', '#cfbe99'
PAINT = ('#c48233', '#38776e', '#9c412d', '#426377')


def hose(m, path, radius, shade):
    """Share rings across bends so the inside of a curved hose stays closed."""
    rim = None
    for i,p in enumerate(path):
        axis = unit(delta(path[min(i+1,len(path)-1)], path[max(i-1,0)]))
        u = unit(cross((0,1,0),axis))
        v = cross(axis,u)
        section = [tuple(x+radius*(a*cos(j*tau/7)+b*sin(j*tau/7)) for x,a,b in zip(p,u,v))
                   for j in range(7)]
        if rim:
            m.join(shade,rim,section)
        else:
            m.face(shade,*section)
        rim = section
    m.face(shade,*reversed(rim))


def scatter(m, rng, organic=False):
    """Wrappings and pebbles concentrated near one support, trailing away."""
    side = rng.choice((-1, 1))
    for j in range(11):
        x, z = side*rng.uniform(.4, 2.1), rng.uniform(-1, 1.9)
        if j < 4:
            silt(m, rng, x, z, .34, .28, .026, MOSS if organic else EARTH)
        for i in range(5):
            u, v = x+rng.uniform(-.52, .52), z+rng.uniform(-.52, .52)
            a, r = rng.uniform(0, tau), rng.uniform(.034, .145)
            if organic and i < 3:
                leaf(m, rng, LEAF, u, .004, v, a, r*1.4, .01, True)
            elif not i:
                leaflet(m, rng, u, .006+j*.00035, v, r*1.63, r*2.51, a, j%3)
            else:
                h, k = r*cos(a), r*sin(a)
                m.face(rng.choice(PAPER+STONE+EARTH), (u-h,.007,v-k), (u+k*.63,.019,v-h*.63),
                       (u+h,.012,v+k), (u-k*.51,.004,v+h*.51))


def planter(rng, style):
    """Fractured kerbstone, a staked tree or broken fork and new growth."""
    m, rods = Mesh(), Tubes()
    m.box('#504430', 0,.163,0, 2.96,.335,1.48, True)
    for side in (-1, 1):
        for j in range(5):
            x = (j-2)*.606
            if j == style and side == 1:
                fragment(m, rng, x, -.025, 1, .68, .29, .4, '#867960', .46, chipped=True)
                continue
            m.box(rng.choice(STONE), x,.224,side*.71, .597,.45,.163)
            m.box('#b4a892', x,.46,side*.71, .61,.063,.212)
        m.box('#7b756a', side*1.42,.22,0, .18,.44,1.38)
        m.box('#b1a58e', side*1.42,.463,0, .235,.067,1.25)
    x = rng.uniform(-.73, .51)
    h = (4.4, 3.5, 1.74, 4.05)[style]
    for j in range(5):
        def stem(t):
            return x+t*t*.32, .31+h*t, -.19*t
        rods.tube(stem(j/5), stem((j+1)/5), .122-j*.017, .105-j*.017, '#574025', 8)
    if style != 2:
        m.shapes.append({'m':[1,0,0,0,1,0,0,0,1,x+.05,1.26,-.06], 'size':[.26,1.92,.26]})
        for sign in (-1, 1):
            rods.tube((x+sign*.59, .32, .38), stem(.43), .043, .038, '#8e7048', 5)
    # Leaf sprays branch out from the broken tips, with bare wood beneath.
    for j in range(12):
        a = 2.399*j
        start = stem(.38+j*.05)
        span = 1.5-.065*j
        end = (start[0]+cos(a)*span, start[1]+rng.uniform(.16, .88), start[2]+sin(a)*span)
        rods.tube(start, end, .057, .021, '#65462e', 5)
        for k in range(3):
            mid = tuple(b+(c-b)*(.47+.246*k) for b,c in zip(start,end))
            to = (mid[0]+rng.uniform(-.44,.44),mid[1]+rng.uniform(.2,.57),mid[2]+rng.uniform(-.44,.44))
            rods.tube(mid, to, .026, .009, '#735938', 4)
            if style == 1 and j%3:
                continue
            for i in range(6):
                source = [b+(c-b)*(.18+.16*i) for b,c in zip(mid,to)]
                leaf(m, rng, WILLOW if style != 3 else LEAF, *source, i*2.39+a,
                     rng.uniform(.19,.4), rng.uniform(-.2,.22))
    for j in range(18):
        a, b = rng.uniform(-1.22, 1.22), rng.uniform(-.57,.57)
        for k in range(8):
            sheet(m, rng.choice(RUSH), (a,.32,b), (a+.054,.32,b+.045),
                  (a+rng.uniform(-.36,.36),rng.uniform(.47,.91),b+rng.uniform(-.42,.33)))
    attach(m, rods)
    scatter(m, rng, True)
    return m


def stall(rng, style):
    """Shuttered market handcart, or a stripped mobile first-aid counter."""
    m, rods = Mesh(), Tubes()
    shade = PAINT[style]
    medical = style in (1, 3)
    m.box(TAR, 0,.26,0, 2.51,.17,1.1)
    m.box(shade, 0,.681,0, 2.48,.748,1.08, True)
    m.box('#a59678', 0,1.094,0, 2.72,.094,1.24)
    for side in (-1,1):
        for x in (-.97,.97):
            rods.tube((x,.201,side*.426), (x,.201,side*.523), .2,.2,TAR, 12, True)
            rods.tube((x,.201,side*.523), (x,.201,side*.542), .128,.128,IRON, 9, True)
            rods.tube((x,.201,side*.542), (x,.201,side*.556), .061,.061,RUST, 7, True)
        if medical:
            m.box(FADED, 0,.71,side*.546, .132,.481,.015)
            m.box(FADED, 0,.71,side*.548, .487,.131,.016)
        for x in (-1.14,1.14):
            m.box(IRON, x,1.54,side*.469, .062,2.42,.066)
            m.box(FADED, x,2.33,side*.46, .086,.115,.098)
            m.box('#806648', x*.79,.648,side*.554, .09,.62,.046)
    # Racks, labels, and the remaining bundles under a wind-torn canopy.
    for i in range(3):
        x = (i-1)*.81
        m.box('#57402d', x,1.181,.05, .77,.079,.73)
        for j in range(2):
            m.box('#997552', x,1.246,.05+(.5-j)*.76, .74,.16,.042)
            m.box('#ae9772', x+(.5-j)*.785,1.239,.05, .036,.166,.82)
        for j in range(rng.randint(3, 8)):
            a, b = x+(j%3-1)*.229, -.235+(j//3)*.25
            if medical:
                m.box(rng.choice(PAPER), a,1.296,b, .186,.17,.225)
                m.box(shade, a,1.383,b, .184,.009,.042)
            else:
                rods.tube((a,1.202,b), (a,1.321,b), .107,.081,
                          rng.choice(('#986132','#818139','#c78936','#8d4025')), 7, True)
    for side in (-1,1):
        rods.tube((-1.51,2.687,side*.831),(1.51,2.687,side*.831),.041,.041,IRON,6)
        for x in (-1.14,1.14):
            rods.tube((x,2.987,0), (x,2.646,side*.942),.043,.04,IRON,5)
        for j in range(14):
            if j in (style+3, 10+style) and side == 1:
                continue
            a, b = (j-7)*.222, (j-6)*.222
            tone = shade if j%3 else FADED
            u, v = (a,2.657,side*.987),(b,2.657,side*.987)
            sheet(m,tone,(a,3.04,0),(b,3.04,0),v,u)
            sheet(m,tone,u,v,(b, rng.uniform(2.16,2.49),side*.97),
                  (a, rng.uniform(1.83 if j == 7 else 2.31,2.52),side))
    m.shapes.append({'m':[1,0,0,0,1,0,0,0,1,0,2.77,0], 'size':[3.08,.291,1.82]})
    attach(m, rods)
    scatter(m, rng)
    return m


def cistern(rng, style):
    """Dusty IBC tank on skids, with lifting cage, valve and hose."""
    m, rods = Mesh(), Tubes()
    for x in (-.79, 0,.79):
        m.box('#675036', x,.092,0, .221,.184,1.64)
    for j in range(7):
        m.box('#998060', 0,.208,j*.235-.705, 2.12,.064,.217)
    tank = (FADED,'#939778','#7e9490','#a19575')[style]
    loft(m, [ring(0,y,0,w,d,.13) for y,w,d in
             ((.233,1.78,1.22),(.34,1.969,1.38),(1.68,1.969,1.38),(1.79,1.74,1.21))], [tank]*3)
    m.shapes.append({'m':[1,0,0,0,1,0,0,0,1,0,.904,0], 'size':[2.054,1.808,1.47]})
    for j in range(5):
        y = .27+.359*j
        for side in (-1,1):
            m.box(IRON, 0,y,side*.717, 2.043,.041,.04)
            m.box(IRON, side*1.003,y,0, .047,.041,1.416)
    for side in (-1,1):
        for j in range(9):
            m.box(rng.choice((IRON,IRON,RUST)), (j-4)*.25,.992,side*.724, .035,1.519,.039)
        for j in range(5):
            m.box(IRON, side*1.01,.992,(j-2)*.255, .036,1.508,.038)
        m.box(FADED, -.25,1.17,side*.756, .91,.46,.025)
        m.box(PAINT[style], -.25,1.269,side*.772, .76,.129,.019)
        for k in range(3):
            m.box(IRON, -.39,1.124-.051*k,side*.773, .462,.024,.016)
    rods.tube((0,1.77,0),(0,1.88,0),.196,.196,TAR,12,True)
    rods.tube((.61,.442,.69),(.61,.442,.969),.088,.088,IRON,9,True)
    rods.tube((.61,.442,.953),(.61,.569,.953),.034,.034,IRON,6)
    rods.tube((.61,.569,.953),(.61,.61,.953),.142,.142,RUST,9,True)
    # The hose runs from its clamp to the ground and doubles back.
    hose(m, [(.61-2.31*t+.39*sin(6.2*t), .046+.395*max(0,1-t*5)**2, .969+1.45*sin(pi*t))
             for t in (i/24 for i in range(25))], .046, TAR)
    attach(m, rods)
    scatter(m, rng)
    return m


def winch(rng, style):
    """Wharf hauling drum, bent jib and a frayed crane pennant."""
    m, rods = Mesh(), Tubes()
    shade = PAINT[style]
    m.box(IRON,0,.134,0, 2.76,.268,1.55, True)
    m.box(TAR,0,.461,0, 2.41,.397,1.23, True)
    for side in (-1,1):
        x = side*1.055
        m.box(shade,x,.844,0, .223,1.258,1.14, True)
        rods.tube((x*.74,1.03,0),(x*.81,1.03,0),.748,.748,IRON,16,True)
        rods.tube((x,1.03,0),(x*1.24,1.03,0),.161,.155,TAR,10,True)
        m.box(FADED,x,1.088,.572,.204,.074,.02)
    m.shapes.append({'m':[1,0,0,0,1,0,0,0,1,0,1.019,0], 'size':[1.75,1.09,1.12]})
    for i in range(20):
        x = i*.078-.78
        r = min(.666,.46+abs(i-7)*.023)
        rods.tube((x,1.03,0),(x+.078,1.03,0),r,r*.983,rng.choice(('#654d39','#9c7a53','#846043')),12)
    end = (-.26,3.38,-.54)
    for x in (-1.05,1.05):
        rods.tube((x,.62,-.492),end,.075,.066,RUST,5)
    rods.tube(end,(1.12,1.1,-.5),.034,.028,IRON,5)
    for j in range(6):
        h = 3.32-.053*j
        x = -.27+j*.237
        a = -.52+.104*sin(j)
        b = -.52+.104*sin(j+1)
        sheet(m,shade if j < 5 else FADED,(x,h,a),(x+.237,h-.053,b),
              (x+.237,h-rng.uniform(.26,.59),b),(x,h-.4,a))
    attach(m,rods)
    scatter(m,rng)
    return m


def tower(rng, style):
    """Portable generator, outrigger feet and a damaged telescoping light mast."""
    m, rods = Mesh(), Tubes()
    paint = PAINT[style]
    m.box(TAR, 0,.37,0,2.12,.283,1.22, True)
    round_box(m,paint,0,.969,0,1.887,.969,1.15,.061)
    m.shapes.append({'m':[1,0,0,0,1,0,0,0,1,0,.97,0], 'size':[1.887,.97,1.15]})
    for side in (-1, 1):
        z = side*.583
        m.box('#393b38', -.293,.931,z,1.07,.669,.021)
        for j in range(9):
            m.box(IRON, -.293,.674+j*.063,z+side*.017,.942,.029,.036)
        m.box(FADED,.57,1.134,z,.433,.171,.018)
        for j in range(3):
            m.box(TAR,.58,1.088+j*.036,z+side*.012,.384-j*.047,.019,.015)
        rods.tube((-.43,.325,z*.837),(-.43,.325,z*1.38),.326,.326,TAR,12,True)
        rods.tube((-.43,.325,z*1.38),(-.43,.325,z*1.42),.204,.204,IRON,12,True)
        for x in (-1.09,1.09):
            rods.tube((x,.041,z),(x,.664,z),.073,.062,IRON,6)
            rods.tube((x,0,z),(x,.08,z),.148,.148,RUST,7,True)
            m.box(IRON,x*.96,.373,z,.257,.14,.243)
    h = (5.88,4.57,3.63,5.12)[style]
    m.box(IRON,0,(1.41+h)/2,0,.155,h-1.41,.155,True)
    for y in (1.66,h*.72,h-.22):
        m.box(RUST,0,y,0,.238,.119,.222)
    m.box(TAR,0,h,0,2.27,.109,.13)
    for i in range(4):
        if i == style:
            continue
        x = (i-1.5)*.558
        m.box(IRON,x,h+.17,0,.079,.335,.075)
        round_box(m,'#47483e',x,h+.376,0,.491,.373,.327,.052)
        m.box(TAR,x,h+.376,.167,.456,.331,.047)
        for j in range(4):
            m.box(FADED,x,h+.274+j*.067,.194,.387,.038,.009)
        for j in range(6):
            m.box(IRON,x+.067*(j-2.5),h+.376,-.169,.031,.304,.044)
    hose(m, [(.11+.322*sin(t*pi),1.41+t*(h-1.41),.03+.07*t)
             for t in (i/12 for i in range(13))],.024,TAR)
    attach(m,rods)
    scatter(m,rng)
    return m


def bulwark(rng, style):
    """Ferry rail module with gaps between the runs for boarding and mooring."""
    m = Mesh()
    for i in range(5):
        x = (i-2)*1.74
        m.box(IRON,x,.641,0,.109,1.282,.109,True)
        m.box(RUST,x,.145,0,.174,.29,.175)
        m.box(FADED,x,1.18,0,.124,.113,.124)
    for y,w in ((.64,.061),(1.29,.097)):
        m.box(FADED if y > 1 else IRON,0,y,0,7.056,w,w,True)
    if style == 0:
        # Painted bands run around a torus mounted on the inboard side.
        m.box(RUST,0,1.184,.088,.114,.255,.222)
        def section(a):
            return [((.414+.093*cos(t))*sin(a),.823+(.414+.093*cos(t))*cos(a),.166+.093*sin(t))
                    for t in (i*tau/8 for i in range(8))]
        for j in range(28):
            m.join(FADED if j%7 in (0,1) else '#c44f28',section(j*tau/28),section((j+1)*tau/28))
    elif style == 1:
        m.box('#2a565e',.88,.931,.073,1.304,.467,.051)
        for i in range(9):
            m.box(FADED,.367+i*.132,.93,.104,.072,.244,.018)
    return m


def parcel(rng, style):
    """Independent taped parcel or shipping crate. Its pivot is the footprint."""
    m = Mesh()
    w, d, h = rng.uniform(.65,1.03), rng.uniform(.49,.74), rng.uniform(.42,.74)
    if style%2:
        m.box('#805d3a',0,h/2,0,w,h,d)
        for side in (-1,1):
            for i in range(5):
                m.box(rng.choice(('#926d47','#9b7954','#794d31')), (i-2)*w/5,h/2,side*d*.5,
                      w/5-.008,h,.025)
            for y in (.055,h-.055):
                m.box('#b38856', 0,y,d*.524*side, w+.06,.087,.049)
            m.box('#b28856', w*.5*side,h/2,0, .065,h,d+.02)
            m.box(TAR, side*w*.342,h+.004,0, .036,.011,d)
    else:
        round_box(m,'#a77e50',0,h/2,0,w,h,d,.018)
        for side in (-1,1):
            m.box('#c99d65',0,h/2,side*d*.501,.13,h,.006)
        m.rect('#c99d65', h+.002,0,0,.129,d)
        m.rect('#714c2f', h+.004,0,0,.008,d-.003)
    m.rect('#d8cfb3', h+.006, .22,0,.176,.259)
    for j in range(12):
        m.rect(TAR,h+.008,.154+j*.012,.073,.004+j%3*.002,.063)
    for j in range(4):
        m.rect(IRON,h+.008,.22,-.086+j*.031,.13-.008*j,.01)
    return m


def sack(rng, style):
    m = Mesh()
    h = rng.uniform(.59,.81)
    dye = ('#3e4542','#303338','#5c675d','#665342')[style]
    ribs = [rng.uniform(.79,1.03) for _ in range(16)]
    tilt = rng.uniform(-.126,.16)
    loops = []
    for t,w in ((0,.29),(.12,.41),(.36,.55),(.65,.426),(.81,.226),(.88,.062),(.93,.071),(1,.173)):
        rim = []
        for i,r in enumerate(ribs):
            a = i*tau/16+.47*t
            radius = r*w*h*(1 if i%2 else .88)
            rim.append((tilt*t+radius*cos(a),h*t*rng.uniform(.97,1.025),radius*sin(a)))
        loops.append(rim)
    loft(m,loops,[dye]*5+[FADED,dye],True)
    return m


def shore(rng, style):
    """Steel deck bitt with flaked markings, tarred rope and a dragging tail."""
    m, rods = Mesh(), Tubes()
    m.box(TAR,0,.041,0, 1.33,.082,.68)
    for side in (-1,1):
        x = side*.354
        rods.tube((x,.07,0),(x,.416,0), .138,.155,IRON,10)
        rods.tube((x,.416,0),(x,.474,0), .187,.181,RUST,10,True)
        for z in (-.24,.24):
            rods.tube((x*1.54,.072,z),(x*1.54,.122,z),.04,.04,FADED,6,True)
    for j in range(8):
        x = (j-3.5)*.327
        m.flat('#b68a41',.003,(x-.1,.46),(x+.063,.46),(x+.16,.66),(x,.66))
    tone = ('#5f4e37','#977246','#907452','#433d32')[style]
    line = []
    for i in range(49):
        t = i/48
        a = tau*t*3
        line.append((.571*cos(a), .164+.178*t,.257*sin(a)))
    for i in range(1,15):
        t = i/14
        line.append((.572+1.87*t,.036+.306*(1-min(1,2.4*t))**2, .32*sin(8*t)))
    hose(m, line, .035, tone)
    attach(m,rods)
    return m


def utility(rng, style):
    """Buckled repair seam, drain or manhole and a web of hairline splits."""
    m = Mesh()
    for k in range(9):
        a = rng.random()*tau
        x, z = cos(a)*.46, sin(a)*.46
        size = rng.uniform(.04,.107)
        for i in range(7):
            b = a+rng.uniform(-.76,.76)
            length = rng.uniform(.153,.316)
            u, v = x+cos(b)*length,z+sin(b)*length
            kx, kz = -sin(b)*size, cos(b)*size
            m.flat('#3c3730',.0028,(x,z),(u,v),(u+kx*.83,v+kz*.83),(x+kx,z+kz))
            m.flat('#897155',.0032,(x+kx,z+kz),(u+kx*.83,v+kz*.83),
                   (u+kx,v+kz),(x+kx*1.26,z+kz*1.26))
            if i%2 == 0:
                fragment(m,rng,x,-.009,z,size*2.6,.03+size*.47,size*1.7,rng.choice(STONE),a)
            x, z, size = u,v,size*.81
    if style==1:
        m.box(IRON,0,.014,0,1.86,.034,.771)
        m.rect(TAR,.033,0,0,1.733,.677)
        for i in range(19):
            if i in (3,4):
                continue
            m.box('#6c635b', (i-9)*.09,.044,0,.047,.022,.691)
        m.box(RUST,0,.044,0,1.747,.024,.087)
    elif style == 3:
        for j in range(17):
            size = rng.uniform(.17,.63)
            u, v = rng.uniform(-.83,.93),rng.uniform(-.47,.47)
            fragment(m,rng,u,-.034,v,size,size*.39,size*.65,rng.choice(STONE),u,
                     chipped=j<4)
            for i in range(4):
                sheet(m,rng.choice(RUSH),(u,.004,v),(u+.031,.01,v+.043),
                      (u+rng.uniform(-.17,.17),rng.uniform(.13,.44),v+rng.uniform(-.14,.14)))
    else:
        def disc(tone, radius, lift):
            m.flat(tone,lift,*[(cos(i*tau/27)*radius,sin(i*tau/27)*radius) for i in range(27)])
        disc('#696059',.53,.005)
        disc(TAR,.475,.009)
        disc('#4c4843',.439,.014)
        for j in range(-4,5):
            m.rect('#6d6353',.018,0,j*.091,(.428**2-(j*.091)**2)**.5*1.84,.022)
        for side in (-1,1):
            m.rect(TAR,.019,.251*side,0,.104,.054)
        if style == 2:
            for j in range(12):
                r = rng.uniform(.064,.17)
                leaf(m,rng,LEAF,rng.uniform(-.42,.49),.021,rng.uniform(-.46,.41),
                     rng.uniform(0,tau),r,.01,True)
    return m


def bicycle(rng, style):
    """Fallen delivery bike. The front fork and basket lie over the kerb."""
    m, rods = Mesh(), Tubes()
    shade = PAINT[style]
    for x,y in ((-.623,.044),(.626,.061)):
        for i in range(20):
            def wheel(t,r):
                a = tau*t/20
                return (x+cos(a)*r, y, sin(a)*r)
            rods.tube(wheel(i,.34),wheel(i+1,.34),.038,.038,TAR,6)
            rods.tube(wheel(i,.309),wheel(i+1,.309),.019,.019,IRON,4)
            rods.tube((x,y+.023,0),wheel(i,.301),.005,.005,'#9a988b',3)
        rods.tube((x,.004,0),(x,.146,0),.036,.036,IRON,7,True)
    for a,b in [((-.623,0),(-.18,1)), ((-.623,0),(-.32,-4)), ((-.18,1),(-.32,-4)),
                ((-.18,1),(.41,-4)), ((-.32,-4),(.41,-4)), ((.626,0),(.377,-5))]:
        rods.tube((a[0],.108,a[1]*.11),(b[0],.108,b[1]*.11),.029,.03,shade,6)
    rods.tube((.377,.04,-.55),(.376,.482,-.55),.027,.028,IRON,5)
    rods.tube((.376,.482,-.55),(.19,.49,-.49),.039,.039,TAR,5,True)
    round_box(m,TAR,-.35,.113,-.523,.242,.134,.148,.041)
    m.box(IRON,-.188,.17,.105,.036,.135,.033)
    m.box(TAR,-.188,.246,.105,.094,.025,.069)
    for j in range(5):
        x = .486+j*.075
        rods.tube((x,.052,-.443),(x,.287,-.443),.01,.01,IRON,4)
        for side in (-1,1):
            y = .17+.118*side
            rods.tube((x,y,-.45),(x+.01,y,-.71),.008,.008,IRON,4)
            m.box(IRON,.639,y,-.46-j*.063,.323,.016,.014)
    attach(m,rods)
    scatter(m,rng)
    return m


def consignment(rng, style):
    """A dropped load leaves a broken timber frame, cans, or escaped produce."""
    m, rods = Mesh(), Tubes()
    shade = PAINT[style]
    for j in range(2):
        m.box('#79563b',.39-j*.78,.057,0,.103,.114,.882)
    for j in range(6):
        splinter(m,rng,0,.116,j*.162-.44,1.13,rng.uniform(-.05,.05),0,.143)
    for side in (-1,1):
        m.box(shade,.49*side,.224,0,.042,.274,.923)
        for j in range(3):
            m.box('#af8a57',0,.171+j*.096,side*.438,.972,.064,.026)
    for j in range(19):
        if j < 9:
            x,y,z = (j%3-1)*.293,.131,(j//3-1)*.237
        else:
            x,y,z = rng.uniform(-1.54,1.33),.003,rng.uniform(.71,1.82)
        if style == 0:
            dye = rng.choice(('#847936','#c57226','#a54723'))
            rods.tube((x,y,z),(x,y+.074,z),.043,.091,dye,7,True)
            rods.tube((x,y+.074,z),(x,y+.146,z),.091,.04,dye,7,True)
            rods.tube((x,y+.145,z),(x+.025,y+.192,z),.013,.01,'#594c2d',4)
        elif style == 1:
            splinter(m,rng,x,y,z,rng.uniform(.17,.82),rng.uniform(-.62,1.6),.01,.105)
        elif j >= 9 and j%3:
            dx, dz = cos(j)*.225, sin(j)*.225
            rods.tube((x,.072,z),(x+dx,.072,z+dz),.071,.071,shade,8,True)
            rods.tube((x+dx,.072,z+dz),(x+dx*1.036,.072,z+dz*1.036),.072,.072,FADED,8,True)
        else:
            rods.tube((x,y,z),(x,y+.207,z),.069,.069,shade,8,True)
            rods.tube((x,y+.208,z),(x,y+.219,z),.068,.066,FADED,8,True)
    attach(m,rods)
    scatter(m,rng)
    return m


def bay(rng, style):
    """Loading space outlines obscured by tyre scrubs and discarded straps."""
    m, rods = Mesh(), Tubes()
    stripe = ('#c2994a', '#bca265', '#ad9e82', '#ceb389')[style]
    for side in (-1,1):
        for j in range(13):
            if rng.random() > .19:
                m.rect(stripe,.002,side*1.42,-2.06+j*.359,rng.uniform(.07,.144),rng.uniform(.26,.358))
        for j in range(4):
            m.rect(stripe,.002,side*(.95+.134*j),-2.19,.132,.111)
        for k in range(3):
            for j in range(9):
                if rng.random() > .18:
                    m.rect(rng.choice(('#393632','#48443c','#37322d')),.003,
                           side*.969+k*.057,(j-4)*.274,rng.uniform(.026,.053),rng.uniform(.14,.32))
        for j in range(4):
            m.rect('#705635', .008,side*.85,-1.68+j*.113,.363,.063)
    for k in range(style+1):
        x, z = rng.uniform(-.83,.68),rng.uniform(-1.45,1.62)
        splinter(m,rng,x,.01,z,rng.uniform(.9,1.63),rng.uniform(-1.5,1.5),.02)
    prev = (-.4,.012,0)
    for j in range(22):
        a = tau*j/21
        p = (.85*sin(a),.019+sin(a*4)*.011,.523*cos(a)-.53+j*.029)
        rods.tube(prev,p,.012,.012,'#8f683d',4)
        prev = p
    attach(m,rods)
    scatter(m,rng)
    return m


def verge(rng, style):
    """Weeds follow the joints in the paving, with a few lifted stones."""
    m = Mesh()
    for j in range(10):
        x, z = (j-4.5)*.407,rng.uniform(-.15,.15)
        tone = rng.choice(STONE)
        silt(m,rng,x,z,.438,.398,.083,MOSS if style else EARTH)
        fragment(m,rng,x,-.024,z-.21,.5,.159,.371,tone,.04, tilt=rng.uniform(-.139,.098))
        for i in range(13):
            u, v = x+rng.uniform(-.204,.204), z+rng.uniform(.025,.26)
            p = (u+.027,.004,v-.033)
            q = (u+rng.uniform(-.14,.14), rng.uniform(.083,.32), v+rng.uniform(-.051,.117))
            sheet(m,rng.choice(RUSH), (u-.029,.005,v),p,q)
            if i%3 == 0:
                leaf(m,rng,WILLOW,*q,rng.uniform(0,tau),rng.uniform(.103,.225),-.062)
    scatter(m,rng,True)
    return m


def luggage(rng, style):
    return suitcase(rng, False, PAINT[style])


def dress_streets(world):
    objects, meshes = world['objects'], world['meshes']
    initial = len(objects)
    grid = Pavement(world)
    prototypes = {}
    rng = Random(38017)
    for make in (planter, stall, cistern, winch, sack, parcel, shore, utility, bicycle,
                 consignment, bay, verge, tower, bulwark, luggage):
        for style in range(3 if make == bulwark else 4):
            name = f'StreetLife/{make.__name__}{style}'
            mesh = make(rng,style)
            meshes[name] = mesh.data
            prototypes[make, style] = name, mesh.shapes

    def put(kind, style, x, y, z, angle):
        name, boxes = prototypes[kind, style]
        c, s = cos(angle), sin(angle)
        m = [c,0,-s, 0,1,0, s,0,c, x,y,z]
        obj = {'id':f'StreetProps/StreetLife_{len(objects)}', 'm':m, 'layer':1,
               'mesh':name, 'mat':'detail', 'shapes':place_boxes(m, boxes)}
        if kind in (sack, parcel, luggage):
            obj['fragile'] = 'wood' if kind == parcel and style%2 else 'trash'
        objects.append(obj)
        height = max(meshes[name]['v'][1::3])+y
        grid.anchor(x, z, height >= 1.2)

    rng = Random(719714)
    # The stern has only four metres of open deck. Keep the bitts aligned
    # with its edge, outside the through-route and clear of the ferry wall.
    for i in range(-10, 9):
        put(shore, rng.randrange(4), 9*i-8, 0, 120.4, pi*(i%2))
    for i in range(-11,10):
        x = 9*i-3.5
        put(bulwark, i%3, x, 0, 121.66, pi)
        # The landing bridges span [-56,-41] and [40,55] on the near side.
        if abs(x) < 36 or abs(x) > 60:
            put(bulwark, (i+1)%3, x, 0, 94.36, 0)
            grid.block(x-3.55,x+3.55,94.2,94.67)

    # A tall silhouette gives structure at the scale of a plaza. Avoid
    # repeating it on neighbouring sites, and leave live lanes unobstructed.
    tall = []
    for x, z, y in grid.gaps(True):
        if y == .012 or reserved(x,z):
            continue
        quay = z > 43
        industrial = (x < -134 and z > -342) or (x > 184 and z < -308)
        if quay:
            family = [winch,winch,cistern,tower]
        elif y == .031:
            family = [planter]
        elif industrial:
            family = [cistern,cistern,planter,stall,tower]
        else:
            family = [planter,planter,stall,cistern,tower]
        close = {k for a,b,k in tall if (a-x)**2+(b-z)**2 < 23**2}
        kind = rng.choice([k for k in family if k not in close] or family)
        tall.append((x,z,kind))
        angle = (rng.randrange(2)*pi if quay else rng.randrange(4)*pi/2)+rng.uniform(-.104,.104)
        style = rng.choice((1,3)) if kind == stall and abs(x)<165 and z<-351 else rng.randrange(4)
        put(kind,style,x,y,z,angle)
        # The load rests alongside the cart, rather than being welded into
        # its mesh. Shooting it leaves the surrounding scatter intact.
        n = rng.choice((0,1,1,2))
        side = rng.choice((-1,1))
        for j in range(n):
            u, v = side*rng.uniform(2.18,2.46), j*1.19-.48
            a, b = x+u*cos(angle)-v*sin(angle), z+u*sin(angle)+v*cos(angle)
            loose = sack if kind == planter or rng.random()<.39 else parcel
            put(loose,rng.randrange(4),a,grid.elevation(a,b),b,angle+rng.uniform(-.73,.73))

    # Smaller sites fill the remaining gaps, including road surfaces. Save
    # a few compact pieces for narrow passageways and landing corners.
    for x, z, y in grid.gaps(False):
        if len(objects)-initial >= 1710:
            break
        if y == .012:
            kinds = (utility,utility,luggage,consignment,bicycle)
        elif y == .031:
            kinds = (verge,)
        elif z > 55:
            kinds = (shore,utility,consignment,bay)
        elif (x < -130 and z > -338) or (x > 189 and z < -307):
            kinds = (bay,bay,utility,verge,consignment,parcel,bicycle)
        else:
            kinds = (utility,utility,bicycle,verge,verge,consignment,luggage,parcel)
        kind = rng.choice(kinds)
        angle = rng.randrange(4)*pi/2 if kind in (utility,bay,shore) else rng.uniform(0,tau)
        put(kind,rng.randrange(4),x,y,z,angle)
    for radius in (1.4,.76):
        for x,z,d,_ in sorted(grid.samples,key=lambda p:-p[2]):
            if len(objects)-initial >= 1800:
                return
            if d > 11**2 and grid.clear(x,z,radius):
                kind = rng.choice((sack,parcel,luggage)) if radius > 1 else sack
                put(kind,rng.randrange(4),x,grid.elevation(x,z),z,rng.uniform(0,tau))
