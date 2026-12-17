"""Tree canopies and street furniture at the department store crossing."""

from math import cos, sin, hypot, tau
from random import Random

from export_world import IDENTITY


class Mesh:
    def __init__(self):
        self.v, self.i, self.c = [], [], []

    def vertex(self, x, y, z):
        self.v.extend((round(x, 4), round(y, 4), round(z, 4)))
        return len(self.v) // 3 - 1

    def face(self, color, *indices):
        for i in range(1, len(indices) - 1):
            self.i.extend((indices[0], indices[i], indices[i + 1]))
            self.c.append(color)

    def tube(self, a, b, r, end, color, sides=6, cap=False):
        # Clockwise winding, parallel cross sections, tapered as needed.
        x, y, z = (t - s for s, t in zip(a, b))
        length = hypot(x, y, z)
        h = hypot(y, x)
        u, v = ((y / h, -x / h) if h else (1, 0))
        rings = [[], []]
        for i in range(sides):
            angle = tau * i / sides
            c, s = cos(angle), sin(angle) / length
            dx, dy, dz = c*u - z*v*s, c*v + z*u*s, (x*v - y*u)*s
            for ring, point, radius in zip(rings, (a, b), (r, end)):
                ring.append(self.vertex(point[0]+dx*radius, point[1]+dy*radius, point[2]+dz*radius))
        lower, upper = rings
        for j in range(sides):
            self.face(color, lower[j-1], upper[j-1], upper[j], lower[j])
        if cap:
            self.face(color, *lower)
            self.face(color, *reversed(upper))


# The near silhouette is made of individual folded leaves. The same small
# library of woody shoots is instanced in different local frames along the tree.
SHOOT_LENGTHS = (.69, .88, 1.08, 1.32, 1.56, 1.84, 2.07)
VARIANTS = 6


def twig(index):
    rnd = Random(1799+index*813)
    vary = rnd.uniform
    length = SHOOT_LENGTHS[index//VARIANTS]
    wood, leaves = Mesh(), Mesh()
    def leaf(base, theta, tilt, length):
        # The petiole and tip are opposite corners of the texture. The wings
        # fold about this diagonal, so each half has its own normal.
        c, s = cos(theta), sin(theta)
        h, r = sin(tilt), cos(tilt)
        direction = (c*r,h,s*r)
        roll = vary(-1.02,1.02)
        u, v = cos(roll), sin(roll)
        across = (-s*u-c*h*v, v*r, c*u-s*h*v)
        normal = (s*v-c*h*u, r*u,-c*v-s*h*u)
        width = vary(.37,.56)
        fold = vary(-.095,.16)
        def point(t,w,bend):
            return leaves.vertex(*(base[i]+length*(direction[i]*t+across[i]*w+normal[i]*bend)
                                   for i in range(3)))
        a = leaves.vertex(*base)
        b = point(vary(.43,.59),width,fold+vary(-.07,.07))
        tip = point(1,0,0)
        d = point(vary(.43,.59),-width,fold+vary(-.07,.07))
        tone = min(255, int(vary(182,235)+base[1]*26))
        leaves.face(f'#{rnd.randrange(4):02x}{tone:02x}00',a,b,tip,d)

    # Alternate branchlets along a kinked leader. Avoid a flat fan when
    # viewed from the side, and let the outermost tips droop a little.
    leader = (0,0,0)
    n = int(4+2.7*length)
    offset = vary(0,tau)
    leaf_size = .17+min(length,1.6)*.072
    for i in range(n):
        t = (i+1)/n
        p = (vary(-.07,.07)*length, t*length*.95, (.1*t*t+vary(-.04,.04))*length)
        wood.tube(leader,p,.013-.009*t,.011-.009*t,'#6d5834',3)
        leader = p
        angle = offset + i*2.399 + vary(-.4,.4)
        span = length*vary(.33,.55)*(1-.48*t*t)
        reach = span*vary(.54,.97)
        end = (p[0]+cos(angle)*reach, p[1]+span*(.91-.74*t), p[2]+sin(angle)*reach)
        wood.tube(p,end,.006,.0019,'#796330',3)
        count = int(5+span*9)
        for j in range(count):
            f = (j+.5)/count
            base = tuple(a+(b-a)*f for a,b in zip(p,end))
            theta = angle + (1 if j%2 else -1)*vary(.68,1.6)
            leaf(base,theta,vary(-.86,1.15)+.34-f*.46,leaf_size*vary(.79,1.17))
        leaf(end,angle,vary(-.7,.58),leaf_size*.9)
    return wood,leaves


def branch_frame(base, theta, tilt, twist):
    # Local Y follows the shoot. X and Z rotate about it independently.
    c, s = cos(theta), sin(theta)
    h, r = sin(tilt), cos(tilt)
    u, v = cos(twist), sin(twist)
    return [-s*u-c*h*v, c*r, s*v-c*h*u,
            v*r, h, u*r,
            c*u-s*h*v, s*r, -c*v-s*h*u, *base]


def plane_tree(seed, full, tall=False):
    wood, shoots = Mesh(), []
    rand = Random(seed)
    uniform = rand.uniform
    bark = ('#65523f', '#826b52', '#594b3a', '#78664f')
    scale = 1.19 if tall else 1.0 if full else .79
    # Share rings between the trunk segments. Buttress roots continue
    # into the wood and the limewash has a slightly uneven upper edge.
    reach = 1.19 if tall else 1
    trunk = [(0,.038,0), (.015,.22,.03), (.062,1.08,.048), (.092,1.97,-.03),
             (.18,2.34,-.02), (.15,2.79,.04), (.32,3.34,.086), (.26,4.1,.12)]
    girth = [.359, .242, .195, .184, .208, .181, .127, .069]
    ring = None
    for k,(x,y,z) in enumerate(trunk):
        row = []
        for j in range(18):
            t = tau*j/18
            flare = (.5+.5*cos(6*t+.5*sin(t)))**2
            r = girth[k]*reach*(1+.048*sin(t*5+k*.55))
            r += flare*(.197 if k==0 else .056 if k==1 else .016)
            lift = .022*sin(j*2.4) if k==2 else 0
            row.append(wood.vertex(x+cos(t)*r,y+lift,z-sin(t)*r))
        if ring:
            for j in range(18):
                hue = ('#92806b','#cdc8b3','#625646','#6f604f','#625241','#73624d','#675843')[k-1]
                wood.face(hue,ring[j-1],row[j-1],row[j],ring[j])
        ring = row
    wood.face(bark[2],*reversed(ring))

    def shoot(root,azimuth,tilt,length):
        bucket = min(range(len(SHOOT_LENGTHS)),key=lambda k:abs(SHOOT_LENGTHS[k]-length))
        kind = bucket*VARIANTS + rand.randrange(VARIANTS)
        shoots.append((kind,root,azimuth,tilt,uniform(-1.7,1.7)))

    n = 9 if tall else 8 if full else 6
    for i in range(n):
        theta = i*2.40 + uniform(.27,.76)
        r = uniform(1.72,2.43)*scale if i<n-3 else uniform(.31,1.35)*scale
        y = (uniform(6.55,7.56) if tall else uniform(4.41,5.29)) + i*.125
        if i>=n-3:
            y += 1.56 if tall else .87
        base = trunk[min(4+i//2,7)]
        x,z = .24+r*cos(theta), r*sin(theta)
        # A slight bend at each fork, with secondary branches growing
        # sideways as well as up. Avoid an open ring under the canopy.
        knot = (base[0]+r*.34*cos(theta+.23), base[1]+(y-base[1])*.26,
                base[2]+r*.34*sin(theta+.23))
        fork = (x*.73+uniform(-.29,.29), base[1]+(y-base[1])*.70, z*.77)
        # A short overlapping joint keeps light from leaking through a bend.
        a = tuple(u+(u-v)*.052 for u,v in zip(knot,base))
        b = tuple(u+(u-v)*.034 for u,v in zip(knot,fork))
        wood.tube(base,a,.117*scale,.087*scale,bark[i%4],8)
        wood.tube(b,fork,.094*scale,.063*scale,bark[(i+1)%4],7)
        for j in range(6 if full else 4):
            angle = theta+j*2.39+uniform(-.34,.34)
            length = uniform(.36,1.18)*scale
            px,pz = x+cos(angle)*length,z+sin(angle)*length
            py = y+uniform(-.4,.71) - (.63 if j==2 and i<n-3 else 0)
            elbow = ((fork[0]+px)*.5+.11*cos(angle+1), (fork[1]+py)*.5-.14,
                     (fork[2]+pz)*.5+.14*sin(angle+1))
            tip = (px,py,pz)
            wood.tube(fork,elbow,.049*scale,.029*scale,bark[(j+1)%4],5,True)
            wood.tube(elbow,tip,.032*scale,.011,bark[j%4],4)
            for k in range(5):
                azimuth = angle+k*2.4+uniform(-.4,.4)
                tilt = uniform(-.76,.22) if k<2 else uniform(.22,1.48)
                shoot(tip,azimuth,tilt,uniform(.94,1.69)*scale)
            if j%2==0:
                shoot(elbow,angle+.84,uniform(-.94,.06),uniform(.74,1.34)*scale)
    return wood,shoots


IRON, BRONZE, BRASS = '#263439', '#735639', '#d5ad64'


def boulevard_lamp():
    # Tapered cast iron post with a swan neck, brace and flared lantern.
    m = Mesh()
    for low, high, r, end, color in (
        (0, .23, .31, .31, IRON), (.23, .32, .30, .21, BRONZE),
        (.32, 1.18, .21, .18, IRON), (1.18, 1.25, .20, .20, BRASS),
        (1.25, 1.41, .20, .115, IRON), (1.41, 6.10, .115, .082, IRON),
        (5.77, 5.89, .096, .096, BRASS), (6.07, 6.18, .102, .087, BRONZE)
    ):
        m.tube((0, low, 0), (0, high, 0), r, end, color, 8)
    arch = [(0, 6.15), (.23, 6.59), (.87, 7.07), (1.62, 7.33),
            (2.53, 7.47), (3.04, 7.44), (3.43, 7.28), (3.43, 7.04)]
    for (x, y), (u, v) in zip(arch, arch[1:]):
        m.tube((x, y, 0), (u, v, 0), .077, .074, IRON, 6)
    m.tube((0, 5.82, 0), (1.96, 7.38, 0), .039, .039, IRON, 5)
    for low, high, r, end, color in (
        (7.04, 7.15, .15, .12, BRASS), (6.80, 7.05, .435, .16, IRON),
        (6.74, 6.80, .435, .435, BRONZE), (6.49, 6.74, .16, .395, '#ffefc0'),
        (6.43, 6.49, .08, .17, IRON)
    ):
        m.tube((3.43, low, 0), (3.43, high, 0), r, end, color, 8)
    return m


def signal():
    m = Mesh()
    black = '#152026'
    m.tube((0,0,0), (0,.84,0), .174, .15, IRON, 8, True)
    m.tube((0,.83,0), (0,5.96,0), .116, .084, '#495966', 8, True)
    m.tube((0,4.91,0), (-1.2,5.8,0), .044, .044, '#495966')
    m.tube((.13,5.8,0), (-4.34,5.8,0), .092, .076, '#495966', 8, True)
    for x in (-3.78, -2.92):
        m.tube((x,5.49,0), (x,5.82,0), .04, .04, black, 5)
    for i, color in enumerate(('#ff3931', '#6d5332', '#10493c')):
        x = -3.83 + i*.48
        m.tube((x,5.19,.14), (x,5.19,.22), .216, .196, black, 10, True)
        m.tube((x,5.19,.221), (x,5.19,.236), .157, .157, color, 10, True)
    return m


def flowerbed():
    # A low ribbon of warm geraniums above the metal planter rim.
    m = Mesh()
    rand = Random(215)
    colors = ('#345637', '#689544', '#8eaa3d', '#3d713e')
    for j in range(66):
        x, z = rand.uniform(-1.05, 1.05), rand.uniform(-.30, .30)
        y, h = .57, rand.uniform(.16,.42)
        w, t = cos(j*2.4)*.16, sin(j*2.4)*.16
        a = m.vertex(x, y, z)
        b = m.vertex(x+w, y+h, z+t)
        c = m.vertex(x-t, y+.2, z+w)
        m.face(colors[j%4], a, b, c)
        m.face(colors[(j+1)%4], c, b, a)
        if j%2:
            d = m.vertex(x, y+h+.02, z+.08)
            e = m.vertex(x+.11, y+h+.12, z-.06)
            m.face(('#ffc745', '#f3482d', '#e94025')[j%3], b, d, e)
    return m


def dress_avenue(world):
    objects, meshes = world["objects"], world["meshes"]

    def place(name, x, z, facing=0, radius=0, material="metal"):
        c, s = cos(facing), sin(facing)
        m = [c, 0, s, 0, 1, 0, -s, 0, c, x, 0, z]
        shapes = []
        if radius:
            shapes.append({"m": IDENTITY[:9]+[x,1,z], "size": [radius*2,2,radius*2]})
        objects.append({"id": f"Avenue/{name}_{len(objects)}", "mesh": name,
                        "mat": material,
                        "m": m, "layer": 1, "shapes": shapes})

    for k in range(len(SHOOT_LENGTHS)*VARIANTS):
        twig_wood,blades = twig(k)
        meshes[f"Twig{k}"] = vars(twig_wood)
        meshes[f"Leaves{k}"] = vars(blades)
    crowns = {}
    for name,seed,full,tall in (("OldPlane",8500,True,True),("PlaneTree",4512,True,False),
                                ("Sapling",207,False,False)):
        wood,crowns[name] = plane_tree(seed,full,tall)
        meshes[name] = vars(wood)
    for name,x,z,angle in (("OldPlane",411.2,-250,0),("PlaneTree",448.85,-251.5,2.06),
                           ("Sapling",419.8,-264.5,3.7),("Sapling",416,-277,.7),
                           ("Sapling",405.3,-261,.4)):
        place(name,x,z,angle,.19,"foliage")
        c,s = cos(angle),sin(angle)
        for kind,(a,b,d),theta,tilt,twist in crowns[name]:
            pos=(x+c*a+s*d, b, z-s*a+c*d)
            m = [round(v,5) for v in branch_frame(pos,theta-angle,tilt,twist)]
            for prefix,material in (("Twig","foliage"),("Leaves","leaves")):
                objects.append({"id": f"Avenue/{prefix}_{len(objects)}","mesh": f"{prefix}{kind}",
                                "mat": material, "m": m, "layer": 1, "shapes": []})

    def box(x, y, z, w, h, d, color, solid=False):
        m, size = IDENTITY[:9]+[x,y,z], [w,h,d]
        objects.append({"id": f"Avenue/Trim_{len(objects)}", "mesh": "", "m": m,
                        "layer": 1, "shapes": [{"m": m, "size": size}] if solid else [],
                        "size": size, "color": color, "mat": "metal"})

    meshes["BoulevardLamp"] = vars(boulevard_lamp())
    # Move the two existing posts out of the re-paved carriageway.
    positions = {"StreetProps/lamp_1826": (410.3, -247.92),
                 "StreetProps/lamp_1704": (402.0, -248.20)}
    for o in objects:
        if o["id"] in positions:
            x, z = positions[o["id"]]
            # These curved lamp arms must not turn into distant box proxies.
            o["id"] = o["id"].replace("StreetProps/", "Avenue/")
            o["mesh"] = "BoulevardLamp"
            o["m"] = IDENTITY[:9]+[x,0,z]
            o["shapes"][0]["m"] = IDENTITY[:9]+[x,3.7,z]
    place("BoulevardLamp", 450.75, -248.18, tau*.5, .13)
    place("BoulevardLamp", 418.63, -269.64, tau*.5, .13)

    meshes["Signal"] = vars(signal())
    x, z = 423.42, -250.58
    place("Signal", x, z, radius=.13)
    box(x-3.35, 5.19, z, 1.57, .66, .32, '#161d23')
    box(x-3.35, 5.54, z+.09, 1.60, .08, .49, '#232f32')
    for i in range(3):
        box(x-3.83+i*.48, 5.39, z+.29, .434, .035, .27, '#15292d')
    # Double-sided road name, with all text on the renderer's depth-tested sign layer.
    a, b = x-1.34, z+.17
    box(a, 3.84, b, 2.92, .86, .10, '#f2f0d9')
    box(a, 3.84, b, 2.83, .77, .12, '#006488')
    for orientation in (1, -1):
        for text, size, y in (("滨 江 东 路", .364, 3.96), ("BINJIANG E. RD", .168, 3.64)):
            world['signs'].append({"text": text, "height": size, "color": '#ffffff',
                "m": [orientation,0,0,0,1,0,0,0,orientation,a,y,b+orientation*.068]})
    for y in (.88, 1.03):
        box(x, y, z, .236, .071, .236, '#f7b747')

    for x,z in ((411.2, -250), (448.85, -251.5), (419.8, -264.5), (416, -277), (405.3, -261)):
        box(x, .066, z, 1.43, .026, 1.43, '#594f42')
        for j in (-1,1):
            box(x+j*.73,.098,z,.11,.095,1.54,'#978d7e')
            box(x,.098,z+j*.73,1.54,.095,.11,'#b7aea5')

    meshes["Geranium"] = vars(flowerbed())
    for x in (430.2, 441.8):
        z = -250.72
        box(x,.31,z,2.34,.53,.72,'#27423c',True)
        box(x,.54,z,2.38,.055,.77,BRASS)
        box(x,.19,z,2.37,.05,.75,IRON)
        place("Geranium", x, z, material="foliage")
    for x,z in ((426.52,-251.36), (445.46,-251.36), (406.32,-249.46)):
        box(x,.435,z,2.34,.17,.59,IRON,True)
        for i in range(4):
            box(x,.536,z+.213-i*.14,2.42,.058,.12,'#9c6945')
        for i in range(3):
            box(x,.67+i*.147,z-.282,2.42,.12,.062,'#b77847')
        for side in (-1,1):
            box(x+side*.94,.245,z,.088,.34,.48,IRON)
            box(x+side*.94,.744,z-.342,.068,.63,.067,IRON)
            box(x+side*.94,.732,z,.08,.059,.59,IRON)
            box(x+side*.94,.619,z+.24,.059,.21,.048,IRON)
