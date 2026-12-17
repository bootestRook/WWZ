"""The last ferry. Coordinates follow the original station plan, in metres."""

from math import cos, sin, radians, tau, hypot, atan2
from random import Random

from boulevard import Mesh
from export_world import IDENTITY, compose


IRON = "#303d40"
RAIL = "#778481"
OCHRE = "#d99b3c"
ENAMEL = "#1b4344"
WHITE = "#e8e2c9"
EXIT = "#70dfb4"
AMBER = "#f04b22"


def _pose(x, y, z, yaw=0, roll=0, pitch=0):
    c, s = cos(radians(yaw)), sin(radians(yaw))
    m = [c, 0, s, 0, 1, 0, -s, 0, c, x-480, y, z-560]
    if roll:
        c, s = cos(radians(roll)), sin(radians(roll))
        m = compose(m, [c, -s, 0, s, c, 0, 0, 0, 1, 0, 0, 0])
    if pitch:
        c, s = cos(radians(pitch)), sin(radians(pitch))
        m = compose(m, [1, 0, 0, 0, c, -s, 0, s, c, 0, 0, 0])
    return [round(n, 6) for n in m]


def _net():
    """Welded mesh, with open diamonds rather than a solid textured panel."""
    m = Mesh()
    for x in (-2.2, 2.2):
        m.box(IRON, x, 1.4, 0, .096, 2.8, .098)
    for y in (.055, 2.745):
        m.box(RAIL, 0, y, 0, 4.4, .078, .083)
    for slope in (1, -1):
        for k in range(-9, 10):
            u = k*.35
            a, b = max(-2.2, u-1.35), min(2.2, u+1.35)
            if b-a < .15:
                continue
            h, j = 1.4+slope*(a-u), 1.4+slope*(b-u)
            pts = [(a, h-.015, slope*.002), (b, j-.015, slope*.002),
                   (b, j+.015, slope*.002), (a, h+.015, slope*.002)]
            m.face(RAIL, *pts)
            m.face(IRON, *reversed(pts))
    m.box(IRON, 0, .64, 0, 4.41, .29, .06)
    for i in range(11):
        x = .4*i-2.
        for d in (-.031, .031):
            pts = [(x-.18,.495,d), (x,.495,d), (x+.18,.785,d), (x,.785,d)]
            m.face(OCHRE, *(pts if d < 0 else reversed(pts)))
    return m.data


def _quarantine_flag():
    """A ragged canvas with a stencilled, three-lobed biohazard mark."""
    m = Mesh()
    for i in range(18):
        a = i*.2-1.8
        b = a+.2
        # The hem is torn into strips, still tied down along its top edge.
        low = -4.88 + .28*sin(i*7.13) + (1.3 if i in (2, 14) else 0)
        def hem(x):
            return (x, low, .14*cos(6*x)+.16)
        cloth = ["#c48230", "#e19b39", "#dda048", "#c58635"][i%4]
        for pts in ([(a, -3.45, 0), (b, -3.45, 0), (b, 0, 0), (a, 0, 0)],
                    [hem(a), hem(b), (b, -3.45, 0), (a, -3.45, 0)]):
            m.face(cloth, *pts)
            m.face(cloth, *reversed(pts))
    # The mark is printed on both sides. Origin lies on the hanging rail.
    for sign in (1, -1):
        def ribbon(points):
            for (a,b), (c,d) in zip(points,points[1:]):
                pts = [(x,y-1.8,.009*sign) for x,y in (a,c,d,b)]
                m.face("#282d2a", *(pts if sign>0 else reversed(pts)))

        for lobe in range(3):
            theta = tau*lobe/3
            c, s = cos(theta), sin(theta)
            def ring(t, r, center):
                x, y = r*sin(t), center+r*cos(t)
                return (x*c-y*s, y*c+x*s)

            # Break the centre ring at each connecting spoke.
            ribbon([(ring(.14+1.81*i/10,.67,0), ring(.14+1.81*i/10,.54,0)) for i in range(11)])
            ribbon([(ring(.2+(tau-.4)*i/20,.68,.69), ring(.22+(tau-.44)*i/20,.51,.88))
                    for i in range(21)])
    return m.data


def _smear():
    """A pool narrowing into a drag mark, broken streaks and outlying droplets."""
    m, rng = Mesh(), Random(274)
    oxblood = "#481611"
    def spot(x, z, r, n, y):
        rim = []
        for i in range(n):
            a = tau*i/n
            b = r*rng.uniform(.77, 1.17)
            rim.append((x+b*cos(a), z+.73*b*sin(a)))
        for i in range(n):
            m.flat(oxblood, y, (x,z), rim[i-1], rim[i])
    spot(0, 0, .78, 48, .001)
    spot(-.36, .51, .52, 24, .0015)
    for i in range(38):
        spot(rng.uniform(-1.22,1.06), rng.uniform(-.89,3.48),
             rng.uniform(.008,.076), 6, .002)
    for i in range(10):
        x, z = rng.uniform(-.5,.35), rng.uniform(.11,.56)
        w = rng.uniform(.01,.08)
        for j in range(rng.randint(4,10)):
            u, v = x+rng.uniform(-.05,.095), z+rng.uniform(.13,.48)
            radius = rng.uniform(.3,1.35)*w
            if rng.random() > .12:
                m.flat("#5e1b16", .0002*i, (x-w,z), (x+w,z), (u+radius,v), (u-radius,v))
            x,z,w = u,v,min(.088,radius)
    return m.data


def _sole():
    """Boot tread, with a dry gap under the arch."""
    m = Mesh()
    for i, width in enumerate((.077,.092,.095,.083,0,0,.089,.101,.113,.12,.116,.107,.091,.06)):
        if width:
            for side in (-1,1):
                x,z = width*side*.25,.023*i
                m.rect("#541817",0,x,z,width*.45,.017)
    return m.data


def _reader():
    m = Mesh()
    m.box(IRON, 0,.49,0,.48,.98,1.74)
    m.box(RAIL, 0,1.,0,.52,.1,1.8)
    for side in (-1,1):
        m.box(ENAMEL, 0,.55,.877*side,.4,.72,.027)
        m.box(OCHRE, 0,.74,.894*side,.4,.068,.02)
        m.box("#111917", 0,1.09,.61*side,.34,.09,.38)
        m.box("#6bb5ab", 0,1.143,.61*side,.23,.025,.25)
        m.box(RAIL, .24*side,.44,0,.03,.56,1.43)
        for i in range(5):
            m.box(IRON, .26*side,.37+i*.04,.4,.018,.019,.39)
    return m.data


def _coil():
    """Concertina along a single fence span. Small bends catch the light."""
    m = Mesh()
    def turn(k):
        a = k*tau/12
        x, r = k*4.45/132-2.225, .31+.03*sin(.18*k)
        return [(x+t, .29-r*cos(a), r*sin(a)) for t in (-.018,.018)]
    for i in range(132):
        a,b = turn(i)
        c,d = turn(i+1)
        m.face(IRON,a,b,d,c)
        m.face(RAIL,a,c,d,b)
    return m.data


def dress_terminal(world):
    """Clad the existing station and keep the centre and both bypasses open."""
    objects, signs, meshes = world["objects"], world["signs"], world["meshes"]
    meshes["EvacNet"] = _net()
    meshes["EvacFlag"] = _quarantine_flag()
    meshes["EvacDrag"] = _smear()
    meshes["EvacReader"] = _reader()
    meshes["EvacCoil"] = _coil()
    meshes["EvacSole"] = _sole()
    for obj in objects:
        if not obj["id"].startswith(("Terminal/", "FerryExchange/", "NorthBalcony/")):
            continue
        if obj.get("mat") == "core":
            if obj["size"][1] < .1:
                obj.update(mat="paving", color="#877f6f")
            else:
                obj.update(mat="metal", color="#344646")
        if obj.get("mat") == "dark":
            obj["color"] = ENAMEL
    for sign in signs:
        if sign["text"] == "↑   北门广场":
            sign.update(text="北门广场    ↑", height=1.26, color=WHITE)
        elif sign["text"] == "07    售票":
            sign.update(text="07    临时登记处", height=.89, color=WHITE)
        elif sign["text"] == "07   登船闸厅":
            sign.update(text="登船闸厅     BOARDING", height=1.29, color=WHITE)

    def add(m, mat, mesh="", size=None, color=None, solid=None):
        item = {"id":f"EvacHall/{len(objects)}", "m":m, "layer":1,
                "mat":mat, "mesh":mesh, "shapes":[]}
        if size:
            item.update(size=size, color=color)
        if solid:
            y, w, h, d = solid
            item["shapes"].append({"m":compose(m, IDENTITY[:9]+[0,y,0]), "size":[w,h,d]})
        objects.append(item)

    def box(x,y,z,w,h,d,color,mat="metal",yaw=0,roll=0,pitch=0,solid=False):
        add(_pose(x,y,z,yaw,roll,pitch), mat, size=[w,h,d], color=color,
            solid=(0,w,h,d) if solid else None)

    def label(x,y,z,yaw,text,height,color=WHITE):
        signs.append({"m":_pose(x,y,z,yaw),"text":text,"height":height,"color":color})

    def wire(x1,x2,y,z,sag,thickness=.047,lean=0):
        """Loose canopy cables, both ends attached, using a parabolic drop."""
        for n in range(12):
            a,b = n/12,(n+1)/12
            x = x1+(x2-x1)*(a+b)*.5
            ya = y+lean*a-4*sag*a*(1-a)
            yb = y+lean*b-4*sag*b*(1-b)
            dx = (x2-x1)/12
            box(x,(ya+yb)*.5,z,hypot(dx,yb-ya)+thickness*.5,thickness,thickness,
                "#202525","rubber",roll=atan2(yb-ya,dx)*360/tau)

    def panel(x,y,z,yaw=0,pitch=0):
        add(_pose(x,y,z,yaw,0,pitch), "metal", "EvacNet",
            solid=(1.4,4.44,2.8,.1) if abs(pitch)<82 else None)

    def banner(x,y,z,yaw=0):
        add(_pose(x,y,z,yaw), "marking", "EvacFlag")
        box(x,y,z,3.88,.097,.11,IRON,yaw=yaw)

    def stain(x,z,yaw=0,y=.04,steps=False):
        m = _pose(x,y,z,yaw)
        add(m, "blood", "EvacDrag")
        if steps:
            for i in range(9):
                side = .135*(-1)**i
                local = _pose(480.44+side+.045*i,.003,560.59+.55*i,6+84*side)
                add(compose(m,local), "blood", "EvacSole")

    def scatter(*placements, y=0):
        # Small fallen items remain traversable. Upright props use their
        # existing dimensions, so they cannot be walked through.
        hulls = {"case":(.38,.55,.75,.36), "fallen_gurney":(.4,.9,.8,1.94),
                 "gurney":(.53,.8,1.05,2.0), "trolley":(.37,.8,.73,1.4),
                 "divider":(.47,3.2,.94,.68), "aid_box":(.43,1.2,.86,.85),
                 "freight":(.63,1.2,1.25,1.), "ambulance":(1.29,2.25,2.57,5.7),
                 "rubble":(.5,3.3,1.,1.9), "bags":(.36,1.52,.72,1.)}
        for name,x,z,yaw in placements:
            mat = "wreckage" if name=="ambulance" else "metal"
            add(_pose(x,y,z,yaw), mat, name, solid=hulls.get(name))

    def beacon(x,y,z):
        box(x,y,z,.35,.14,.36,IRON)
        box(x,y+.2,z,.26,.27,.26,AMBER,"beacon")

    # Concourse. Tie the islands together with a slotted iron roof and torn
    # glazing. Individual rafters have been thrown off their original pitch.
    for x in range(456,505,4):
        box(x,13.42,529,.19,.34,58,IRON)
        box(x,13.24,529,.38,.06,58,RAIL)
    for z in (502,510,518,526,535,542,550,558):
        box(480,13.52,z,48,.17,.16,RAIL)
    for x,z,n in ((458,505,2),(462,506,7),(502,504,4),(498,508,2),(458,554,5),
                  (502,542,6),(466,557,2),(498,555,2),(494,555,1),(478,504,1)):
        box(x,13.47,z,3.89,.07,n,"#495d5e","glass")
    for x,z,roll in ((464,553,32),(476,555,-28),(488,520,-21),(500,548,53)):
        a = radians(roll)
        dx = -2*cos(a) if roll>0 else 2*cos(a)
        box(x+dx,13.38-2*abs(sin(a)),z,4.08,.1,.15,RAIL,roll=roll)
    for x in (454,506):
        for z in (501,538,564):
            for h,y,color in ((1.15,.58,IRON),(.24,1.28,OCHRE),(.11,1.55,IRON),
                              (.59,11.7,ENAMEL),(.24,12.15,RAIL)):
                box(x,y,z,4.08,h,4.08,color)
            for side in (-1,1):
                box(x+side*1.78,6.3,z, .18,11.7,4.18,RAIL)
    # The main portal. Retain the north/south wayfinding plates from Godot.
    for z in (543.96,548.04):
        for h,y,col in ((.12,8.65,OCHRE),(.12,11.16,RAIL),(.28,11.42,IRON)):
            box(480,y,z,40.14,h,.27,col)
        for x in (467,493):
            box(x,9.94,z,5.7,1.49,.2,"#252e30")
            box(x,9.94,z,5.11,.14,.25,OCHRE)
        for x in (461.9,498.1):
            box(x,9.94,z,3.02,2.38,.21,"#b48236")
            label(x,9.95,z+(.13 if z>546 else -.13),0 if z>546 else 180,"07",1.72)
    for x in (462,498):
        for y,h,w,col in ((.58,1.16,4.19,IRON),(1.35,.32,4.21,OCHRE),
                          (1.67,.09,4.22,OCHRE),(7.7,.86,4.28,IRON),(8.24,.21,4.46,RAIL)):
            box(x,y,546,w,h,w,col)
        for s in (-1,1):
            box(x+s*1.8,4.4,546,.15,5.8,4.16,RAIL)
        beacon(x,11.64,546)
    banner(466.4,8.37,547.65)
    banner(493.6,8.37,547.1,167)
    wire(464,496,8.26,546,2.23,.073)
    wire(464,496,8.26,546.18,1.27)
    wire(464,476,8.4,544.65,1.69,.055,-.2)
    for x in range(464,497,4):
        box(x,8.17,546,.11,.47,4.1,IRON)
    for x in (472,480,488):
        for dx in (-1.6,1.6):
            box(x+dx,7.4,544.65,.055,2,.061,IRON)
        box(x,6.35,544.65,4.25,.68,.27,IRON)
        box(x,5.98,544.65,3.85,.09,.24,EXIT if x==480 else "#6d3930","glow" if x==480 else "metal")
        label(x,6.36,544.49,180,"↑  登船" if x==480 else "暂停放行",.44,EXIT if x==480 else "#fa9161")
        if x!=480:
            box(x,6.34,544.81,1.91,.095,.042,AMBER,"beacon")
    label(480,6.36,544.81,0,"禁　止　折　返",.37,"#ff8866")
    # Two bent leaves open towards the objective. Leave a wide centre lane.
    for x,yaw in ((466.3,0),(470.76,0),(475.11,-17),(493.7,0),(489.24,0),(485.1,31)):
        panel(x,.032,546.77 if yaw==0 else 546.77+abs(sin(radians(yaw)))*2.2,yaw)
    panel(486.1,.13,559,47,90)
    for x in (469.7,473.45,486.55,490.3):
        scatter(("divider",x,545.96,0))
    for x in (474,477.74,482.8,486):
        add(_pose(x,.032,553.9),"metal","EvacReader",solid=(.53,.52,1.06,1.8))
    stain(482.26,550.1,-13)
    stain(477.84,558.36,-17,steps=True)
    stain(483.67,563.75,-24)
    scatter(("lost",477.6,561.5,-51),("papers",479.7,560,30),("papers",481.9,565.1,-82),
            ("papers",474.4,562,14),("papers",482.3,551,46),("spilled_kit",482.9,564.6,65),
            ("fallen_gurney",484.2,565.8,37),("case",475.9,563.3,22),
            ("scree",470.7,558,71),("bags",490.9,556.9,36),("cartons",491.4,558.1,6),
            y=.033)
    # A scuffed, painted passenger corridor from the gate to the pier.
    for x in (477.85,482.15):
        for z in range(542,609,3):
            box(x,.036 if 548<=z<=571 else .023,z,.113,.006,2.62,OCHRE,"marking")
    for z in (550,556,562,568,576,588,600):
        for s in (-1,1):
            box(480+s*.66,.043,z,1.62,.006,.24,WHITE,"marking",yaw=s*32)
    # The pier is the sole goal beyond the portal. Make its doors a second,
    # smaller frame, with quarantine overflow corralled to the sides.
    for z in (576.84,599.84):
        box(480,4.87,z,30,.98,1.82,IRON)
        box(480,4.32,z,30,.11,1.82,OCHRE)
        label(480,4.86,z-.95,180,"↑    7 号 泊 位     PIER   07" if z<580 else "登 船 口   ↑",.68)
        for x in (465.8,493.8):
            box(x,1.05,z,1.74,2.1,1.78,ENAMEL)
            box(x,2.23,z,1.8,.24,1.8,OCHRE)
        for x in (471,489):
            beacon(x,3.91,z-.95)
            box(x,4.17,z-.88,.21,.51,.3,IRON)
    for x in (469,475,485,491):
        for z in (573,581,586,591,596,604):
            box(x,5.27,z,.52,.29,3.77,IRON)
            box(x,5.1,z,.32,.08,3.42,EXIT if x==485 else WHITE,"glow" if (x+z)%3 else "metal")
    for x in (471,489):
        for z in (577,590,600):
            panel(x,0,z)
    for x in (473.8,476,484,486.2):
        add(_pose(x,0,577),"metal","EvacReader",solid=(.53,.52,1.06,1.8))
    stain(477,575,14)
    scatter(("freight",469.7,574,4),("freight",471.1,574,4),("pallet",472.6,573.8,17),
            ("lost",487,572.7,48),("aid_box",488.5,574.3,12),("gurney",486.8,583.4,51),
            ("case",481.2,581.7,25),("cartons",483.1,581.8,22),("papers",477,571.8,30),
            ("bags",467.7,591,32),("fallen_gurney",475,601,19),("spilled_kit",475.8,603,65))

    # Two rows of emergency screening desks were installed under the old
    # ticket-office mezzanine. Some roller shutters are crooked or jammed.
    for x in (471.11,474.37,477.57,480.75,483.93):
        box(x,1.7,507.89,.16,3.4,.28,IRON)
        box(x,1.38,507.71,.115,2.76,.09,RAIL)
    for i,(x,h) in enumerate(((472.73,2.6),(475.97,.91),(479.16,.52),(482.34,1.46))):
        box(x,3.41-h*.5,507.83,3.08,h,.08,"#747770")
        for j in range(int(h/.15)):
            box(x,3.33-.15*j,507.76,3.08,.026,.07,IRON)
        box(x,3.39-h,507.71,3.11,.08,.13,IRON,roll=-8 if i==3 else 0)
        box(x,.85,507.89,3.18,.18,.54,RAIL)
        if i in (2,3):
            for roll in (-19,23):
                box(x,1.6,507.64,2.85,.15,.063,"#a58156","brick",roll=roll)
    for y,col in ((3.43,OCHRE),(5.12,RAIL)):
        box(477.5,y,507.36,13.12,.115,.19,col)
    for x in (472.17,482.83):
        box(x,4.26,507.32,1.69,1.59,.193,"#ad4732")
        for w,h in ((1.1,.35),(.35,1.1)):
            box(x,4.26,507.19,w,h,.088,WHITE)
    for x in (468.9,486.3):
        banner(x,5.68,505.79)
        box(x,5.65,505.93,3.94,.21,.25,IRON)
    for x in range(467,494,2):
        box(x,4.32,491.84,.12,.17,1.93,RAIL)
        if x%4==1:
            box(x,4.12,491.85,1.12,.34,.52,IRON)
            box(x,3.94,491.85,.84,.07,.4,WHITE,"glow")
    # Sign and lighting rails suspended from the north gallery.
    for z in (497.56,505.95):
        for y,h,col in ((5.86,.54,IRON),(6.18,.094,OCHRE)):
            box(479.5,y,z,42 if z<500 else 24,h,.245,col)
    wire(465.8,493.8,4.29,491.4,.78)
    wire(467.7,491,5.5,497.68,1.46,.044,-.4)
    wire(474.2,490,5.4,497.77,1.98,.057)
    for x in (472.93,487.07):
        for s in (-1,1):
            box(x+s*2.36,4.75,496.4,.09,1.3,.082,IRON)
        box(x,3.96,496.4,6.3,1.1,.37,ENAMEL)
        box(x,3.39,496.4,6.28,.067,.4,EXIT,"glow")
        label(x,3.97,496.19,180,"7 号闸   →" if x<480 else "←   7 号闸",.6,EXIT)
    for x in (467.22,477.83,483.35,487.67):
        for z in (492,499.01,505):
            box(x,.041,z,.103,.009,5.4,OCHRE,"marking")
    for x in (467.9,489.98):
        beacon(x,1.27,502.96)
        box(x,.615,502.96,.13,1.24,.127,IRON,solid=True)
        box(x,.114,502.96,.51,.23,.51,IRON)
    scatter(("fallen_gurney",482.01,495.99,40),("spilled_kit",481.91,494.7,90),
            ("papers",478,493,43),("papers",478,498,64),("papers",482,500,13),
            ("papers",475.64,503.9,91),("papers",470.33,498.23,169),
            ("lost",483.1,495.5,11),("bags",472.5,502.55,16),("scree",485.4,506.36,3),
            ("aid_box",485.4,501.2,61),("lost",483.7,502.18,31),("papers",483.75,489.35,53),
            ("trolley",473.37,489.08,25),("cartons",474.66,490.16,112),
            ("spilled_kit",476.2,491.86,29),("scree",487.73,494.3,143),("lost",478.8,491.36,30))
    stain(481.6,495.16,172,steps=True)
    stain(476.5,497.54,-28)
    stain(482.42,506.79,214)
    stain(479.21,489.55,-149)
    panel(474.13,.11,499,15,90)
    # Sloping rails, guide strips and steel nosings follow the surviving
    # ramp to the mezzanine. Keep its broken western neighbour exposed.
    incline = atan2(6,17)*360/tau
    for x in (476.13,483.87):
        for n in range(6):
            box(x,6.54-1.2*n,522+n*3.4,.11,1.12,.11,IRON,solid=True)
        for h,col in ((3.07,RAIL),(3.62,IRON),(4.1,OCHRE)):
            box(x,h,530.5,.125,.13,18.03,col,pitch=incline,solid=h>3.1)
        box(x+(.22 if x<480 else -.22),3.02,530.5,.17,.027,17.9,OCHRE,"marking",pitch=incline)
    for j in range(24):
        box(480,5.895-j*.25,522.34+j*17/24,7.18,.021,.051,IRON,"metal",pitch=incline)
    for x in (470.55,489.56):
        box(x,9.48,511.12,2.07,3.31,.31,IRON)
        for h in (8.26,8.84,9.43,10.02,10.61):
            box(x,h,511.32,1.59,.14,.11,OCHRE)
    for y,z in ((11.33,514.1),(5.66,522.12)):
        box(480,y,z,22,.9,.33,ENAMEL)
        box(480,y-.46,z,22,.109,.39,RAIL)
    label(480,11.35,514.29,0,"北 外 滩     N O R T H    B U N D",.53)
    for z in (513.91,520):
        for x in (465.7,493.4):
            box(x,4.88,z,8,.58,.27,ENAMEL)
            box(x,4.55,z,6.76,.089,.33,EXIT,"glow")
            for dx in (-3.6,3.6):
                box(x+dx,5.22,z,.12,.25,.17,IRON)
    # Debris from the first roof bay slid down the ramp towards the queue.
    scatter(("rubble",473.5,535.13,90),("scree",474.1,537,33),
            ("scree",472.8,537.16,60),("scree",485.77,535.96,-32),("papers",478.5,541,64),
            ("papers",486,539.1,-13),("case",487.4,536.65,73),("lost",488.24,537.8,29))
    stain(473.5,541.3,97)

    # Second-floor control booth and the overturned queue on the balcony.
    box(480.5,8.16,505.94,4.65,3.52,.17,IRON)
    box(480.5,8.53,505.83,4.45,1.81,.11,"#405660","glass")
    for x in (478.41,479.71,481.02,482.53):
        box(x,8.53,505.74,.09,1.84,.09,RAIL)
    for y in (7.46,9.62):
        box(480.5,y,505.68,4.78,.13,.48,RAIL)
    box(480.5,6.91,505.76,4.68,.86,.33,ENAMEL)
    label(480.5,6.95,505.56,180,"港务调度",.53)
    box(480,11.58,506.88,22.05,.69,.33,ENAMEL)
    for x in (474,480,486):
        box(x,11.01,506.65,3.12,.19,.53,IRON)
        box(x,10.91,506.65,2.96,.05,.39,WHITE,"glow")
        box(x,11.21,506.72,.34,.24,.14,RAIL)
    scatter(("lost",474.54,506.77,15),("case",475.78,507.32,124),("papers",473.16,507,85),
            ("aid_box",485.01,507.38,35),("bags",485.91,509.07,21),
            ("scree",470.3,510.47,84),("papers",475.16,516.49,42),
            ("scree",483.56,519.98,33),("trolley",482.08,517.86,93),
            ("down_rail",478.5,515.85,108),("case",477.25,515.86,72), y=6.01)
    stain(481.05,516.65,-26,6.022)
    # The command light masts rise from the two existing concrete abutments.
    # Mounting yokes and uprights sit outside the balcony's central sightline.
    for side in (-1,1):
        x = 480+19*side
        z = 460.7
        box(x,11.12,z,2.86,.37,2.57,IRON)
        for dx in (-.83,.83):
            box(x+dx,14.8,z,.2,7.08,.23,RAIL)
            box(x+dx,11.71,z,.43,1.01,.52,IRON)
            box(x+dx,12.1,z,.47,.18,.55,OCHRE)
        for j in range(6):
            box(x,11.85+j*1.12,z,2.01,.114,.12,IRON,roll=34*(-1)**j)
        for y in (18.06,19.16):
            box(x,y,z,4.7,.29,.24,RAIL)
            for j in range(-2,3):
                xx = x+j*.91
                box(xx,y,z-.34,.82,.82,.58,IRON,pitch=-17)
                box(xx,y-.102,z-.64,.666,.65,.071,WHITE,
                    "glow" if (j+side)%3 and y<19 else "metal",pitch=-17)
                for dy in (-.1,.1):
                    box(xx,y-.102+dy,z-.69-.31*dy,.695,.022,.045,RAIL)
        box(x,18.97,z,.25,2.03,.3,IRON)
        beacon(x,20.04,z)
        box(x,14.6,z+.54,.07,6.95,.06,IRON)
        for y in (11.31,14.61,18.01):
            box(x,y,z+.3,.08,.1,.65,IRON)
        for h,y,col in ((1.1,.55,IRON),(.33,1.31,OCHRE),(.12,1.63,OCHRE),(.21,8.14,RAIL)):
            box(x,y,460.5,4.08,h,3.08,col)
        box(x,7.85,458.89,3.95,.27,.35,IRON)
        banner(x,7.81,458.73)
        for u in (-1.64,1.64):
            box(x+u,4.7,458.91,.12,7,.19,RAIL)
        # Turn the white review parapet into a cover line the player can read.
        for n in range(3):
            u = 480+side*(3.7+4.45*n)
            panel(u,10.44 if n==0 else 10.88,458.29,pitch=-108 if n==0 and side>0 else 0)
            if n:
                add(_pose(u,13.68,458.29),"metal","EvacCoil")
            if n:
                for dx in (-2.21,2.21):
                    box(u+dx,11.5,458.29,.114,3.12,.14,IRON)
        box(x-side*.21,10.53,458.41,6.63,1.1,.77,IRON,solid=True)
        for n in range(8):
            u = x-side*.21+.79*(n-3.5)
            box(u,10.55,458.013,.28,.95,.041,OCHRE,roll=-28)
        for n in range(3):
            xx = 480 + side*(14.33 - n*4.5)
            panel(xx,.054,469.16)
            add(_pose(xx,2.854,469.16),"metal","EvacCoil")
            if n==2:
                beacon(xx-side*2.11,2.9,469.16)
        box(480+side*11.35,5.52,469.16,8.38,1.42,.36,ENAMEL)
        for dx in (-2.91,2.91):
            box(480+side*11.35+dx,7.2,469.16,.112,2.15,.116,RAIL)
        label(480+side*11.35,5.51,468.96,180,"禁止通行",.88,"#f3b46d")
    # The transverse electrical trunk is ripped off one mast. Only the
    # thinner cable still bridges the two sides of the observation deck.
    wire(461,499,17.35,460.62,2.89,.084,-.7)
    wire(461,474,17.61,460.83,.96,.063,-7.38)
    wire(463,480,8.02,458.04,1.18,.068)
    wire(480,497,8.02,458.04,3.28,.058)
    wire(471.4,497,8.18,458.31,1.13,.034)
    for x in (480,471.4):
        box(x,8.18,458.04,.2,.43,.87,IRON)
    for x in (463,497):
        box(x,8.11,458.7,.21,.4,1.69,IRON)
    for y,h,col in ((8.19,.18,OCHRE),(9.88,.12,RAIL)):
        box(480,y,457.14,32.31,h,.23,col)
    for x in (468,492):
        box(x,9.02,457.11,6.26,1.29,.32,IRON)
        box(x,9.02,456.91,5.97,.115,.085,OCHRE)
        for i in (-2.36,-1.2,0,1.2,2.36):
            box(x+i,8.03,457.61,.58,.2,.77,RAIL)
            box(x+i,7.91,457.61,.43,.08,.58,WHITE,"glow")
    box(480,10.44,458.3,11.93,.08,.62,IRON)
    for n in range(8):
        box(477.2+.8*n,10.48,458.3,.26,.023,.54,OCHRE,yaw=-29)
    for x in (475,485):
        box(x,6.45,461,8.58,1.47,.47,ENAMEL)
        box(x,5.67,461,8.37,.12,.42,EXIT,"glow")
        for dx in (-3.06,3.06):
            box(x+dx,7.67,461,.129,1.25,.115,IRON)
        label(x,6.46,460.74,180,"↑   检 疫" if x>480 else "↑   疏 散",.84)
    # Fragments of the cordon between the bridge and the line of vehicles.
    for x,z,yaw in ((466.03,455.71,6),(470.46,455.31,5),(491.63,454.67,-11),
                    (496.03,455.38,-8),(503.71,456.85,-12),(508.12,457.31,0)):
        panel(x,.05,z,yaw)
        add(_pose(x,2.85,z,yaw),"metal","EvacCoil")
    panel(473.91,.126,455.57,-15,90)
    scatter(("case",484.14,460.88,12),("papers",481.46,465,83),
            ("scree",488.4,464.3,40),("aid_box",489.1,465.7,6),
            ("ambulance",489.25,476.5,-19),("fallen_gurney",486.34,478.94,44),
            ("spilled_kit",486.56,477.9,33),("papers",484.45,478.23,59),
            ("lost",485.82,480.86,67),("cartons",486.44,474.74,17),
            ("divider",475.62,468.29,7),("scree",470.86,467.6,11),
            ("rubble",471.1,474.8,110),("lost",473.78,480.36,15),
            ("case",478.38,479.79,18),("papers",478.06,480.73,172),
            ("papers",477,465.73,4),("bags",468,457.2,12),("scree",479.5,455.45,67),
            ("scree",493.59,452.32,19),("cartons",464.7,449.16,27))
    stain(484.05,478.31,-37,.059)
    stain(480.4,465.5,-79,.059)
    scatter(("aid_box",474.41,460.14,-11),("spilled_kit",475.5,460.57,37),
            ("papers",477.8,460.63,81),("papers",481.74,461.15,2),
            ("pallet",488.6,462.2,8),("freight",489.7,460.35,6),("bags",490.4,462,19),
            ("lost",486.96,463.12,-17),("papers",479.2,470.77,11),y=10.01)
    stain(483.93,461.97,-21,10.019,steps=True)

    # The northern pediment has snapped. Follow its original cantilever
    # angles rather than adding a new blockage to the balcony ramp below.
    for x,y,length,angle,half in ((464.85,18.92,37.1,-14.04,5),(506.08,23.3,18.11,6.34,5.5)):
        for side in (-1,1):
            box(x,y,484+half*side,length,.77,.12,IRON,roll=angle)
            box(x,y+.33,484+(half+.08)*side,length,.117,.08,OCHRE,roll=angle)
        for j in range(1,int(length/3)):
            d = j*3-length*.5
            box(x+d*cos(radians(angle)),y+d*sin(radians(angle))-.64,484,.16,.27,half*2+.3,RAIL,
                roll=angle)
    for n in range(12):
        z = 479.33+n*.82
        box(483.63,14.29+.22*cos(n*2),z,2.28+.79*sin(n*3),.091,.081,
            "#8c603e",yaw=sin(n)*17,roll=-26+13*sin(n*7))
        box(496.24,22.26+.28*sin(n*4),z,2.6+.62*cos(n*8),.094,.079,
            "#7c523d",yaw=cos(n)*11,roll=19+21*cos(n*3))
    wire(482.31,497.6,14.48,481.12,3.96,.067,7.64)
    wire(482.31,497.6,14.48,481.32,2.12,.041,7.64)
    for x in (473.22,486.78):
        for n in range(8):
            box(x,10.48-n*4/7,476+n*2,.138,1.03,.138,IRON,solid=True)
        for y,color in ((8.35,IRON),(8.95,OCHRE)):
            box(x,y,483,.14,.12,14.56,color,pitch=atan2(4,14)*360/tau,solid=True)
    scatter(("scree",484.5,474.15,30),("lost",481.51,473.01,48),
            ("trolley",476.23,471.43,79),("scree",476.04,473.02,59),
            ("cartons",474.44,474.28,83),("papers",482.69,472.09,112),y=10.01)
