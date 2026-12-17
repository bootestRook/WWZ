"""The failed street checkpoint south of Beian Department Store.

All poses use the WebGPU scene's metres. The two lanes through (420, -242)
and the west colonnade stay open. Even the collapsed fence is a separate
street object, so taking the annex down cannot leave floating decorations.
"""

from math import atan2, cos, degrees, hypot, sin, tau, radians
from random import Random

from boulevard import Mesh
from export_world import compose, point


def pose(x, y, z, yaw=0, roll=0, pitch=0):
    a, b, c = map(radians, (yaw, roll, pitch))
    u, v, r, s, j, k = cos(a), sin(a), cos(b), sin(b), cos(c), sin(c)
    return [u*r, v*k-u*s*j, u*s*k+v*j, s, r*j, -r*k,
            -v*r, v*s*j+u*k, u*j-v*s*k, x, y, z]


def hull(m, x, y, z, w, h, d):
    return {"m": compose(m, pose(x, y, z)), "size": [w, h, d]}


def wire_panel():
    """A double-sided chain-link panel with concertina wire along its crest."""
    mesh = Mesh()
    def ribbon(a, b, color, width):
        x, y, z = a
        u, v, w = b
        p = [(x-width, y, z), (u-width, v, w), (u+width, v, w), (x+width, y, z)]
        mesh.face(color, *p)
        mesh.face(color, *reversed(p))

    for direction in (-1, 1):
        for k in range(-6, 14):
            x = k * .225 - 1.575
            a, b = max(0., -1.575-x), min(1.575, 1.575-x)
            ribbon((direction*(x+a), .42+a*1.25, .006*direction),
                   (direction*(x+b), .42+b*1.25, .006*direction),
                   "#4e504a" if direction > 0 else "#847867", .009)
    # The wire coils around the upper rail.
    for i in range(97):
        a = tau*i/8
        p = (i*3.15/96-1.575, 2.57+.216*sin(a), .216*cos(a))
        if i:
            ribbon(previous, p, "#474541", .014)
        previous = p
    return mesh.data


def splatter(rand):
    """Pool, droplets and the parallel streaks of a dragged heel."""
    mesh = Mesh()
    def stain(x, z, a, b, n, color):
        ring = []
        for i in range(n):
            t = tau*i/n
            f = rand.uniform(.61, 1.31)
            ring.append((x + a*cos(t)*f, z + b*sin(t)*f))
        for i in range(n):
            mesh.flat(color, 0, (x,z), ring[i-1], ring[i])

    stain(0, 0, .47, .73, 47, "#441210")
    for i in range(34):
        t = rand.random()*tau
        r = rand.uniform(.43, 1.13)
        a = rand.uniform(.009, .054)
        stain(cos(t)*r, sin(t)*r*1.14, a, a*1.34, 6, "#471210")
    for i in range(8):
        x = .07*i-.24
        z = rand.uniform(.32, .66)
        tip = rand.uniform(1.2, 2.61)
        mesh.flat("#491415", 0, (x,z), (x+.05,z), (x+.17,tip*.8), (x+.22,tip), (x+.14,tip*.8))
    return mesh.data


def glass_shards(rand):
    """Broken glass near the impact; infrequent large flakes catch the sky."""
    mesh = Mesh()
    for i in range(136):
        t, r = rand.uniform(0,tau), rand.uniform(.02,1.83)
        x, z = r*cos(t), r*sin(t)*.782
        a, b = rand.uniform(.011,.159), rand.uniform(.015,.138)
        c = rand.choice(("#437274","#242728","#5a645d","#715d46","#9dbbbc","#9a9681"))
        mesh.face(c,(x,.005,z),(x+a,.006,z-.012),(x-a*.21,b*.32,z+b))
        mesh.face("#354343",(x,.005,z),(x-a*.21,b*.32,z+b),(x-a*.34,.006,z+b*.18))
    return mesh.data


def leaflets(rand):
    """Folded boarding passes, forms and strips of torn tape."""
    mesh = Mesh()
    for i in range(28):
        t, r = rand.uniform(0,tau), rand.uniform(.42,2.51)
        m = pose(r*cos(t),.004,r*sin(t),rand.uniform(-180,180))
        a, b = rand.uniform(.037,.11), rand.uniform(.074,.156)
        c = rand.choice(("#e9d29e","#ada39c","#c5c0a9","#87b4ad","#7e6b4a"))
        h = rand.uniform(.014,.039)
        def slip(color, y, z, size, width, lift):
            mesh.face(color,tuple(point(m,-size,y,z)),tuple(point(m,size,y,z)),
                      tuple(point(m,size,y+lift,z+width)),tuple(point(m,-size,y+lift,z+width)))
        slip(c,0,-b,a,b,h)
        slip(c,h,0,a,b,-h)
        slip("#434e48",h+.002,0,.78*a,b*.182,-h*.182)
    return mesh.data


def dress_annex(world):
    objects, meshes = world["objects"], world["meshes"]
    # Reuse the source props' actual local collisions, including the two
    # traversable openings and the benches in the evacuation coach.
    prototypes = {}
    for obj in objects:
        key = obj["mesh"]
        if not key or key in prototypes or not obj["id"].startswith("StreetProps/"):
            continue
        m = obj["m"]
        inverse = [m[0], m[3], m[6], m[1], m[4], m[7], m[2], m[5], m[8], 0, 0, 0]
        inverse[9:] = point(inverse, *(-v for v in m[9:]))
        prototypes[key] = [(compose(inverse, s["m"]), s["size"]) for s in obj["shapes"]]
    rand = Random(7053)
    iron, galvanized, yellow = "#34383a", "#817a69", "#cd8826"
    white, teal, rust = "#e0d5b7", "#11655b", "#793c27"

    def put(key, m, mat, shapes, **fields):
        objects.append({"id": f"Annex/{key or mat}_{len(objects)}", "m": m, "mesh": key,
                        "mat": mat, "layer": 1, "shapes": shapes, **fields})

    def box(base, color, x, y, z, w, h, d, roll=0, yaw=0, pitch=0, mat="metal", solid=False):
        m = compose(base, pose(x, y, z, yaw, roll, pitch))
        size = [w, h, d]
        put("", m, mat, [{"m": m, "size": size}] if solid else [], size=size, color=color)

    def sign(base, text, x, y, z, height, color=white):
        world["signs"].append({"m": compose(base, pose(x,y,z)), "height": height,
                               "color": color, "text": text})

    def prop(key, x, z, yaw, y=.036):
        m = pose(x, y, z, yaw)
        shapes = [{"m": compose(m, local), "size": size} for local,size in prototypes[key]]
        put(key, m, "wreckage" if shapes else "prop", shapes)
        return m

    meshes["AnnexSpill"] = splatter(rand)
    meshes["AnnexWire"] = wire_panel()
    meshes["AnnexGlass"] = glass_shards(rand)
    meshes["AnnexLeaflets"] = leaflets(rand)

    def pool(x, z, yaw, y=.062, oil=False):
        m = pose(x,y,z,yaw)
        if oil:
            put("AnnexSpill", m, "marking", [], color="#1c1718")
        else:
            put("AnnexSpill", m, "blood", [])

    def link(x, z, yaw, pavement=True, fallen=False):
        y = .064 if pavement else .036
        m = pose(x, y + (.229 if fallen else 0), z, yaw, pitch=90 if fallen else 0)
        # The fallen panel is passable, just like a dropped queue rail.
        put("AnnexWire", m, "prop", [] if fallen else [hull(m,0,1.23,0,3.18,2.46,.12)])
        for side in (-1,1):
            box(m, iron, 1.575*side, 1.24, 0, .078, 2.48, .078)
            if not fallen:
                box(m, "#9a9485", 1.41*side, .14, 0, .32, .28, .91, mat="concrete")
        for h in (.42,2.406):
            box(m, galvanized, 0,h,0,3.16,.065,.065)
        box(m, iron, 0,.94,0,3.19,.27,.09)
        for j in range(-4,5):
            box(m, yellow, .346*j,.94,0,.158,.282,.102,-26)
        return m

    # Oil spill and skids under the overturned saloon.
    pool(416.59,-246.58,117,oil=True)
    prop("smash",415.61,-244.16,31)
    prop("scree",413.18,-248.08,138,.06)
    prop("down_rail",416.96,-245.18,59)
    prop("lost",417.77,-243.16,-31)
    prop("papers",418.41,-244.02,-17)
    pool(417.99,-244.69,-21)
    # A skid from the western approach curls towards the overturned car.
    tracks = Mesh()
    for lane in (-.73, .73):
        for groove in (-.062, 0, .062):
            for i in range(13):
                x = 400 + i
                z = -245.33 + .018*(i-4)**2 + lane + groove
                end = z + .018*(2*i-7)
                if rand.random()>.09:
                    tracks.flat("#292726",.057,(x,z),(x+1,end),(x+1,end+.055),(x,z+.048))
    tracks.add(world, "skids", "prop")

    # A temporary pickup point along the curb. The truss does not touch
    # the department store and its steel uprights stand on weighed feet.
    gate = pose(433.68,.064,-248.74,-2)
    for side in (-1,1):
        x = 5.81*side
        box(gate,"#88837a",x,.305,0,1.14,.61,1.12,mat="concrete",solid=True)
        box(gate,iron,x,2.38,0,.21,4.16,.27,solid=True)
        for z in (-.21,.21):
            box(gate,galvanized,x,2.31,z,.106,4.37,.102)
        for i in range(4):
            box(gate,yellow,x,.84+i*.29,0,.238,.14,.445)
        box(gate,iron,x-side*.73,3.33,0,.114,2.02,.128,-side*45)
        box(gate,iron,x,4.58,0,.51,.11,.51)
        box(gate,"#ff4f1e",x,4.76,0,.21,.255,.21,mat="beacon")
        box(gate,iron,x,4.916,0,.23,.062,.23)
        for z in (-.21,.21):
            box(gate,galvanized,0,4.23+.301*side,z,11.78,.092,.096)
        for j in range(20):
            box(gate,iron,-5.51+.58*j,4.222,.21*side,.065,.85,.065,45 if j%2 else -45)
    for j in range(0,7):
        x = -3.+j
        box(gate,iron,x,3.91,0,.07,.61,.081)
    box(gate,iron,0,3.374,.1,7.33,1.32,.24)
    box(gate,teal,0,3.374,.238,7.16,1.215,.061)
    for y in (2.82,3.927):
        box(gate,white,0,y,.279,7.02,.032,.019)
    for x in (-3.48,3.48):
        box(gate,white,x,3.37,.279,.032,1.106,.019)
    sign(gate,"←  7 号 客 运 站",0,3.544,.278,.642,"#e4f5d2")
    sign(gate,"步 行 撤 离    /    EVACUATION",0,3.024,.278,.254)
    for x in (-2.57,0,2.57):
        box(gate,iron,x,4.105,.42,.085,.07,.48)
        box(gate,iron,x,4.063,.635,.565,.154,.282,pitch=-26)
        box(gate,"#91cdae",x,4.004,.608,.491,.091,.236,pitch=-26,mat="glow")
    left = link(425.73,-248.95,7)
    box(left,"#85321b",0,1.66,.046,1.78,.63,.046)
    sign(left,"禁 止 进 入",0,1.674,.077,.325)
    link(441.7,-248.15,-1)
    link(444.93,-248.23,5)
    link(449.91,-248.39,1)
    link(453.17,-247.82,-26)
    link(436.99,-247.76,-7,False,True)
    # Out of the flow of traffic, a second run trails off into the coach
    # crash, interrupted by a panel folded against the sidewalk.
    link(411.58,-248.77,-6)
    link(408.39,-248.58,-2)
    link(405.17,-248.63,4)
    link(412.13,-246.81,63,False,True)
    prop("divider",428.11,-247.09,-5)
    prop("divider",445.44,-246.98,4)
    prop("gate",430.5,-249.75,4,.064)
    prop("down_rail",434.24,-249.78,16,.064)
    prop("papers",432.52,-248.65,34,.064)
    prop("lost",432.23,-250.58,9,.064)
    prop("trolley",437.56,-250.01,51,.064)
    prop("queue",439.17,-251.7,-6,.064)
    prop("down_rail",438.84,-253.02,13,.064)
    prop("case",435.8,-249.55,49,.064)
    pool(434.55,-248.4,19,.078)
    pool(437.63,-252.45,-17,.079)
    prop("booth",444.29,-249.77,188,.064)
    prop("case",440.83,-249.4,22,.064)
    prop("bags",446.93,-249.68,7,.064)

    prop("cone",430.11,-244.04,33)
    prop("lost",429.55,-242.66,22)
    prop("smash",432.96,-241.25,72)
    prop("down_rail",429.99,-241.11,20)
    pool(431.73,-242.82,-27)
    prop("crushed",435.14,-240.94,30)
    prop("scree",436.66,-243.27,22)
    prop("cartons",433.13,-238.86,-17)
    # Collisions match the burst side and open door of the evac bus.
    bus = prop("bus_shell",441.55,-241.42,61)
    for side in (-1,1):
        for j in range(8):
            box(bus,"#431612",side*1.336,1.15-j*.067,side*(2.5+.108*j),
                .078,rand.uniform(.051,.49),.072,mat="blood")
    sign(compose(bus,pose(-1.35,2.843,-1.13,-90)), "7 路  /  末 班 车",0,0,0,.225)
    prop("papers",438.82,-245.64,149)
    prop("case",442.5,-237.48,162)
    prop("lost",444.34,-236.87,116)
    pool(444.76,-237.45,63)
    prop("scree",440.63,-239.26,-13)
    prop("smash",452.29,-242.67,-17)
    prop("open_car",451.49,-238.57,102)
    prop("cartons",454.78,-238.48,9)
    prop("bent",456.04,-241.45,-61)
    prop("wreck",459.16,-242.02,116)

    # The centre of the northbound lane stays open between both queues.
    prop("ambulance",413.06,-256.94,198)
    prop("fallen_gurney",412.1,-260.83,145)
    prop("spilled_kit",413.8,-262.16,44)
    prop("papers",411.1,-262.61,66)
    pool(413.24,-261.11,-64)
    prop("van",411.07,-267.45,185)
    prop("crushed",408.09,-273.32,224)
    prop("smash",410.21,-272.11,51)
    prop("scree",404.81,-244.03,20)
    prop("open_car",409.06,-244.96,97)
    prop("lost",411.96,-244.39,23)
    prop("papers",410.55,-243.45,23)
    prop("bus",400.48,-245.57,75)
    prop("scooter",413.21,-239.64,47)
    prop("down_rail",415.02,-238.07,-11)
    prop("case",415.44,-239.54,-11)
    prop("papers",423.21,-238.64,-6)
    prop("lost",425.47,-239.18,38)
    prop("down_rail",426.67,-236.89,65)
    pool(424.16,-238.3,151)
    prop("aid_box",406.94,-237.38,-2)
    prop("scree",414.7,-231.63,12,.064)
    prop("divider",426.44,-232.49,29,.064)
    prop("queue",429.14,-233.68,8,.064)
    prop("van",431.88,-232.56,-19,.064)
    prop("papers",430.23,-230.51,49,.064)
    prop("trolley",433.46,-229.93,-152,.064)
    prop("scree",448.19,-233.56,12,.064)
    prop("rubble",444.9,-231.63,12,.064)
    prop("bent",442.81,-234.88,41,.064)

    # Power cables follow the temporary truss and sag over the traffic.
    def cable(a,b,sag,thickness):
        x,y,z = a
        dx,dy,dz = (u-v for u,v in zip(b,a))
        length = hypot(dx,dz)
        frame = pose(x,y,z,degrees(atan2(-dz,dx)))
        prev = 0.
        for j in range(1,15):
            t = j/14
            h = dy*t - 4*sag*t*(1.-t)
            box(frame, "#222425", length*(j-.5)/14,(h+prev)*.5,0,
                hypot(length/14,h-prev)+.011,thickness,thickness,
                degrees(atan2(h-prev,length/14)))
            prev = h
    cable((410.3,5.91,-247.92),(423.42,5.64,-250.58),1.34,.052)
    cable((410.3,5.88,-247.92),(423.42,5.58,-250.58),1.65,.029)
    cable((423.42,5.64,-250.58),point(gate,-5.81,4.42,0),1.23,.048)
    cable(point(gate,5.81,4.42,0),(450.75,5.79,-248.18),.86,.04)
    cable((450.75,5.79,-248.18),(463.93,10.21,-251.42),1.81,.046)
    cable((410.3,5.91,-247.92),(396.01,8.42,-262.58),.84,.035)

    for x,y,z in ((414.74,.058,-244.19),(416.76,.058,-247.01),(422.36,.056,-240.1),
                  (432.86,.058,-242.38),(436,.059,-244.15),(446.66,.058,-238.83),
                  (444.9,.081,-232.4),(452.62,.057,-242.3),(426.9,.082,-250.4),
                  (452.31,.082,-220.39),(461.7,.082,-254.69),(411.34,.058,-263.1)):
        put("AnnexGlass",pose(x,y,z,rand.uniform(-180,180)),"metal",[])
    for x,y,z in ((420.72,.057,-237.76),(425.32,.058,-244.19),(430.89,.057,-242.3),
                  (438.24,.081,-251.64),(428.8,.082,-232.91),(446.75,.082,-232.38),
                  (462.27,.082,-244.83),(397.65,.081,-262.31),(416.61,.057,-250.3)):
        put("AnnexLeaflets",pose(x,y,z,rand.uniform(-180,180)),"prop",[])

    # The four stationary shopping rows alternate jammed steel shutters and
    # salvaged timber. They are outside of the detachable annex facade.
    for s in world["signs"]:
        if s["text"] == "今  日  放  映    ·    江  上  晚  风":
            s.update(text="停  止  放  映    ·    紧  急  疏  散",color="#e3b883")
    row = [(396.36,-262,90),(396.36,-278,90),(396.36,-286,90),
           (430.25,-291.64,0),(437.75,-291.64,0),
           (463.64,-254.1,-90),(463.64,-261.5,-90),(463.64,-246.7,-90),
           (425.7,-217.36,180),(441.3,-217.36,180),(449.1,-217.36,180)]
    for k,(x,z,yaw) in enumerate(row):
        wall = pose(x,0,z,yaw)
        a,b,c = point(wall,rand.uniform(-1,1),.064,1.87)
        prop(("bags","scree","cartons","papers")[k%4],a,c,yaw+rand.randrange(-21,21),b)
        if k in (1,4,5,9):
            for u in (-3.24,3.24):
                box(wall,iron,u,1.32,.093,.14,2.4,.189)
            for i in range(14):
                # Lower slats pull free of the left channel.
                f = max(0,i-9)
                box(wall, "#666356" if i%3 else "#746e62", 0,2.31-i*.131+.028*f,
                    .069+.064*f,6.42,.137,.073,-.648*f,mat="wreckage")
            box(wall,iron,0,.552,.344,6.46,.128,.133,-2.62,solid=True)
            continue
        for u in (-2.72,-.13,2.51):
            box(wall,"#513a2a",u,1.38,-.069,.138,2.18,.138,rand.uniform(-6,6),solid=True)
        for i in range(6):
            length, angle = rand.uniform(2.95,4.01), rand.uniform(-8,8)
            box(wall,rand.choice(("#78563a","#93734c","#59432d","#95714e")),
                (-1 if i%2 else 1)*1.43,.75+(.475*(i//2)),.036+.065*(i%2),length,.257,.086,angle)
        for u in (-1.45,1.45):
            angle = rand.choice((-22,23,18))
            box(wall,"#725639",u,1.33,.182,3.68,.203,.081,angle,solid=True)
            for dx in (-1.43,1.43):
                box(wall,iron,u+dx*cos(radians(angle)),1.33+dx*sin(radians(angle)),.227,.04,.04,.015)
        if z in (-261.5,-286,-291.64) or x==425.7:
            box(wall,"#983a1f",-.24,1.42,.235,.77,.75,.065)
            sign(wall,"封",-.24,1.42,.277,.57)
