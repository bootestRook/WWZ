"""Furnish the walkable storeys outside the street pass.

A basement collision box covers *the whole city*. Only the concourse triangles
are usable B1 floor. Upstairs the support and ceiling come from the same slab
index, so signs, lamps and spillages follow the different floor heights.
"""
from collections import defaultdict
from math import atan2, ceil, cos, degrees, floor, hypot, sin, tau
from random import Random

from boulevard import Mesh
from evac_districts import pose
from export_world import compose
from ruined_road import link
from street_detritus import PAPER, STONE, leaflet, round_box


INK, STEEL, SILVER = '#282f30', '#505756', '#a39d8a'
TEAL, BRASS, RUST = '#26766d', '#d6a349', '#ac5030'


def concourse(mesh):
    """Rasterise the actual tunnel plan on the same 2 m lattice as the decks."""
    cells = set()
    v = mesh['v']
    for i in range(0, len(mesh['i']), 3):
        (x, z), (u, w), (a, b) = [(v[3*j], v[3*j+2]) for j in mesh['i'][i:i+3]]
        for p in range(2*floor(min(x, u, a)/2)+1, ceil(max(x, u, a)), 2):
            for q in range(2*floor(min(z, w, b)/2)+1, ceil(max(z, w, b)), 2):
                sides = ((u-x)*(q-z)-(w-z)*(p-x), (a-u)*(q-w)-(b-w)*(p-u),
                         (x-a)*(q-b)-(z-b)*(p-a))
                if min(sides) >= 0 or max(sides) <= 0:
                    cells.add((p, q))
    return cells


def survey(world):
    """Enumerate supported sites with headroom, excluding ramps and obstacles."""
    blocks = defaultdict(list)
    sites = {(x, -6, z) for x, z in concourse(world['meshes']['Subway/Concourse'])}
    for o in world['objects']:
        if o.get('active') is False:
            continue
        for shape in o['shapes']:
            if 'tri' in shape:
                t = shape['tri']
                (x, y, z), (a, b, d) = zip(*[((min(v)+max(v))/2, (max(v)-min(v))/2)
                                                for v in (t[::3], t[1::3], t[2::3])])
                c, s = 1, 0
            else:
                m = shape['m']
                x, y, z = m[9:]
                a, b, d = (n*.5 for n in shape['size'])
                if abs(m[4]) < .99999:
                    # Conservatively reserve the full rise and run of sloped slabs.
                    a, b, d = (a*abs(m[i])+b*abs(m[i+1])+d*abs(m[i+2]) for i in (0, 3, 6))
                    c, s = 1, 0
                else:
                    c, s = m[0], m[2]
            lo, hi = round(y-b, 3), round(y+b, 3)
            if hi < -6 or lo > 32:
                continue
            width, depth = abs(c)*a+abs(s)*d, abs(s)*a+abs(c)*d
            plate = ('tri' not in shape and not o['mesh'] and o.get('mat') in ('slab','concrete','deck','wall','roof','ground')
                     and m[4] > .99999 and min(a, d) >= 1.4 and not o.get('target'))
            box = x, z, lo, hi, a, d, c, s, plate
            for i in range(floor((x-width-5)/12), floor((x+width+5)/12)+1):
                for j in range(floor((z-depth-5)/12), floor((z+depth+5)/12)+1):
                    blocks[i, j].append(box)
            if not plate or o.get('mat') == 'ground':
                continue
            # A covered ground storey, a raised dock, or an upper floor.
            levels = []
            if 3.2 <= lo <= 13.5:
                levels.append(0)
            if (b <= 1.05 or o['id'].startswith(('Park/', 'Subway/'))) and (2.45 <= hi <= 24 or -5 <= hi <= -3.5) and o['mat'] not in ('wall','roof'):
                levels.append(hi)
            for level in levels:
                for p in range(2*floor((x-width)/2)+1, ceil(x+width), 2):
                    for q in range(2*floor((z-depth)/2)+1, ceil(z+depth), 2):
                        if abs(c*(p-x)-s*(q-z))<a and abs(s*(p-x)+c*(q-z))<d:
                            sites.add((p, level, q))

    for x, y, z in sorted(sites):
        support = 1000 if y == -6 else -1
        ceiling = None
        clear = 20
        for u, v, lo, hi, a, d, c, s, plate in blocks[x//12, z//12]:
            if hi < y or lo > y+14:
                continue
            p, q = abs(c*(x-u)-s*(z-v))-a, abs(s*(x-u)+c*(z-v))-d
            if hi == y and plate:
                support = max(support, -max(p,q))
            elif lo > y+2.85 and plate and max(p,q) <= (-1.45 if y<0 else -2.5):
                if ceiling is None or lo < ceiling:
                    ceiling = lo
            elif hi > y+.05 and lo < y+2.85:
                clear = min(clear, hypot(max(0,p),max(0,q)))
                if clear < 1.3:
                    break
        if y == 0 and ceiling is None:
            continue
        radius = min(support,clear)
        if radius >= 1.3:
            yield x, y, z, radius, ceiling


def sparse(sites, distance):
    """Poisson spacing on each storey, including the mezzanines and docks."""
    used = defaultdict(list)
    for site in sites:
        x, y, z = site[:3]
        i, j = floor(x/distance), floor(z/distance)
        if any(abs(y-h)<2.6 and (x-u)**2+(z-v)**2 < distance**2 for u,h,v in used[i,j]):
            continue
        for a in (i-1, i, i+1):
            for b in (j-1, j, j+1):
                used[a,b].append((x,y,z))
        yield site


def purpose(x, y, z):
    if y < 0:
        if x < -106 or x < -55 and z < -123:
            return 'mill'
        if x > 245 and z > -127 or 242 < x < 328 and z < -386:
            return 'garage'
        if x > 191 and z < -131:
            return 'market'
        if z < -371:
            return 'clinic'
        if z > -90 or x > 34:
            return 'freight'
        return 'metro'
    if x < -125 and z > -375:
        return 'mill'
    if z < -334 and x < 164:
        return 'clinic'
    if x > 194 and z < -359 or -111 < x < -50 and -222 < z < -110:
        return 'garage'
    if x > 169 and z < -85:
        return 'market'
    if abs(x) > 95:
        return 'freight'
    return 'ferry'

def fixture(works, torn):
    """A suspended light on the cable tray or baffles above a public hall."""
    m = Mesh()
    for x in (-1.11, 1.11):
        for z in (-1.65, 1.65):
            m.box(INK, x, -.25, z, .045, .53, .045)
        m.box(STEEL, x, -.36, 0, .08, .1, 4.22)
    for z in (-1.65, 1.65):
        m.box(STEEL, 0, -.45, z, 2.36, .105, .12)
    if works:
        for i, (x, r, paint) in enumerate(((-.85, .14, RUST), (-.46, .098, SILVER), (.69, .17, TEAL))):
            # Turn supply lines upwards into the slab at the ends.
            y = -.4+r
            link(m, paint, [(x,.03,-2.21),(x,y,-2.09),(x,y,2.09),(x,.03,2.21)], r, 8)
            for z in (-1.18, 1.18):
                link(m, INK if i else BRASS, [(x,y,z-.055),(x,y,z+.055)], r+.024, 8)
    else:
        for i in range(8):
            if torn and i in (1, 6):
                continue
            m.box(TEAL if i in (0, 7) else '#93846d', i*.275-.96, -.33, 0, .22,.16,4.04)
    for z in (-1.57, 1.57):
        for x in (-.22,.22):
            m.box(INK, x,-.608,z,.045,.32,.045)
    m.box(INK,0,-.81,0,.62,.17,3.52)
    for x in (-.29,.29):
        m.box(SILVER,x,-.889,0,.056,.084,3.5)
    if torn:
        link(m, INK, [(1.12,-.36,-1.62),(.81,-.93,-.83),(.72,-1.21,-.41),
                      (.69,-1.28,.03),(.78,-1.04,.94),(1.12,-.36,1.62)],.036)
        link(m, RUST, [(-1.09,-.31,1.64),(-.83,-.96,1.36),(-.67,-1.33,.95)],.028)
    return m


def pipe_runs(sites):
    """Trace the longest straight runs first. Leave gaps over the collapsed road."""
    roof = {(x,z):r for x,y,z,r,c in sites if y == -6 and c == -.4}
    free = set(roof)
    # Prefer the middle of a narrow corridor to the strip next to its wall.
    ordered = sorted(roof, key=lambda p:(-roof[p],p))
    for count in (15,11,7,5,3):
        end = count//2
        for dx,dz in ((0,2),(2,0),(2,2),(2,-2)):
            for x,z in ordered:
                if (x,z) not in free:
                    continue
                run = [(x+i*dx,z+i*dz) for i in range(-end,end+1)]
                if not all(p in free for p in run):
                    continue
                for u,v in run:
                    for i in range(-2,3):
                        for j in range(-2,3):
                            free.discard((u+2*i,v+2*j))
                yield pose(x,-.4,z,degrees(atan2(dx,dz))), end*hypot(dx,dz)+.82


def manifold(half, lights):
    """A return and feed main on shared trapeze hangers, with a separate light rail."""
    m = Mesh()
    # Fold the ends up into the roof. Contact points stay inside the last
    # supported cell even at a diagonal or the edge of a daylight opening.
    for x,r,paint in ((-.81,.208,RUST),(-.37,.121,'#889695'),(.75,.267,TEAL)):
        y = -.64+r
        link(m,paint,[(x,.055,-half),(x,y,-half+.27),
                      (x,y,half-.27),(x,.055,half)],r,8)
        for sign in (-1,1):
            z = sign*(half-.83)
            link(m,BRASS if x<-.65 else INK,[(x,y,z-.098),(x,y,z+.098)],r+.04,8)
    m.box(STEEL,.104,-.496,0,.52,.27,half*2-.6)
    n = ceil((half*2-2)/5.4)
    for i in range(n+1):
        z = (half-1)*(2*i/n-1)
        for x in (-1.1,1.1):
            m.box(INK,x,-.343,z,.067,.73,.075)
        m.box(STEEL,0,-.693,z,2.36,.114,.13)
    for z in lights:
        for a in (-1.15,1.15):
            m.box(INK,.104,-.81,z+a,.082,.39,.105)
        m.box(INK,.104,-1.04,z,.75,.145,2.92)
        for side in (-1,1):
            m.box(SILVER,.104+side*.338,-1.122,z,.06,.096,2.92)
            m.box(BRASS,.104,-1.12,z+side*1.419,.612,.096,.083)
    if half > 5:
        # A torn lead slung between two brackets at the same end of the rack.
        a,b = 1-half, (half-1)*2/n
        link(m,INK,[(-1.1,-.67,a),(-.98,-1.24,a+b*.25),(-.84,-1.5,a+b*.48),
                    (-.93,-1.31,a+b*.74),(-1.1,-.67,a+b)],.044)
    return m


def plant_room(world,sites,put):
    meshes = world['meshes']
    rng = Random(2902)
    signs = []
    for m,half in pipe_runs(sites):
        key = f'Inside/Feed{half:.2f}'
        n = round(half/5) or 1
        lamps = [(2*i+1-n)*half/n for i in range(n)]
        if key not in meshes:
            meshes[key] = manifold(half,lamps).data
        put(key,m,'metal',surface='metal')
        x,y,z = m[9:]
        kind = purpose(x,-6,z)
        color = '#ffbf67' if kind in ('freight','mill','garage') else '#b4f0e0'
        for a in lamps:
            lamp = compose(m,pose(.104,-1.15,a))
            put('',lamp,'glow',size=[.54,.092,2.69],color='#fa633c' if rng.random()<.115 else color)
        if half>6:
            signs.append((x,y,z,m,kind,half))
            # The painted maintenance lane turns with the diagonal passages.
            # Keep the marks separate from the overhead collision bounds.
            paint = f'Inside/Stripe{half:.2f}'
            if paint not in meshes:
                floor = Mesh()
                for side in (-1,1):
                    for i in range(int(half)):
                        at = 2*i-half+1.5
                        if (i*side)%7 != 3:
                            floor.rect('#af8a4d',0,side*.998,at,.125,1.56)
                    floor.rect('#c89a4b',0,.78*side,0,.42,.16)
                meshes[paint] = floor.data
            put(paint,m[:9]+[x,-5.986,z],'marking')

    board = Mesh()
    for x in (-1.03,1.03):
        board.box(INK,x,-1.19,0,.068,1.13,.087)
    board.box(INK,0,-2,0,3.12,.75,.136)
    for s in (-1,1):
        board.box(TEAL,0,-2,.071*s,2.97,.614,.018)
        board.box(BRASS,1.491*s,-2,0,.107,.715,.16)
    meshes['Inside/Zone'] = board.data
    zone = dict(freight='转运区',metro='换乘区',mill='设备区',clinic='医疗区',garage='停车区',market='商贸区')
    # A small number of double-sided signs spread across the whole concourse.
    for x,y,z,m,kind,half in list(sparse(signs,63))[:12]:
        anchor = compose(m,pose(0,0,half-1))
        put('Inside/Zone',anchor,'metal',surface='metal')
        for side in (-1,1):
            world['signs'].append(dict(text='B1   '+zone[kind],height=.34,color='#fff0c2',
                                       m=compose(anchor,pose(0,-2,.09*side,0 if side>0 else 180))))


def booster():
    """A paired pressure vessel and control cabinet on a common steel skid."""
    m = Mesh()
    m.box(INK,0,.114,0,3.54,.228,1.27)
    m.box(STEEL,0,.259,0,3.52,.09,1.25)
    for x in (-1.18,-.1):
        link(m,TEAL,[(x,.25,0),(x,2.39,0)],.49,12)
        for y in (.38,2.31):
            link(m,INK,[(x,y-.06,0),(x,y+.06,0)],.512,12)
        for y in (.75,1.9):
            link(m,SILVER,[(x,y-.036,0),(x,y+.036,0)],.502,12)
        for y in (1.06,1.18):
            m.box(BRASS,x,y,.477,.26,.055,.034)
        # Protruding gauge with a dark needle on a porcelain dial.
        link(m,INK,[(x,1.58,.43),(x,1.58,.56)],.19,10)
        link(m,'#cfc6a8',[(x,1.58,.559),(x,1.58,.57)],.152,10)
        link(m,RUST,[(x,1.58,.576),(x+.069,1.674,.576)],.016)
    link(m,RUST,[(-1.19,2.32,0),(-1.18,2.63,0),(-.96,2.84,0),
                 (-.31,2.84,0),(-.1,2.63,0),(-.1,2.32,0)],.136,8)
    m.box(STEEL,1.103,1.23,0,1.16,1.88,1.08)
    m.box('#898877',1.103,1.21,.553,1.037,1.68,.03)
    m.box(INK,1.103,1.68,.582,.81,.46,.04)
    for i in range(5):
        m.box(INK,1.09,.68+i*.074,.579,.69,.034,.025)
        m.box(BRASS if i<3 else RUST,.82+i*.14,1.68,.61,.08,.22,.04)
    for i in range(3):
        link(m,(INK,RUST,TEAL)[i],[(.81+i*.27,2.1,.05),(.8+i*.27,2.26,.05)],.08,8)
    return m, [3.54,2.33,1.27]


def waiting():
    """One connected row, with cracked moulded backs and divider arms."""
    m = Mesh()
    for x in (-2.07, 0, 2.07):
        m.box(STEEL,x,.22,0,.096,.44,.24)
        m.box(INK,x,.044,0,.17,.085,.72)
    m.box(INK,0,.376,0,5.34,.104,.24)
    for i in range(8):
        x = (i-3.5)*.67
        if i != 5:
            paint = TEAL if i != 2 else '#976434'
            round_box(m,paint,x,.441,0,.612,.072,.64,.057)
            m.box(STEEL,x,.71,-.292,.556,.594,.058)
            m.box(paint,x,.754,-.25,.608,.53,.084)
            m.box('#62877e',x,.928,-.203,.478,.036,.016)
            for side in (-1,1):
                m.box(SILVER,x+side*.21,.528,-.214,.036,.035,.021)
        if i%2 == 0:
            m.box(STEEL,x-.33,.535,-.1,.055,.36,.08)
            m.box(INK,x-.33,.72,.036,.082,.061,.476)
    return m, [5.34,.96,.69]


def rack(works):
    """Loading cages in the service areas and ransacked retail shelves."""
    m = Mesh()
    rng = Random(160+works)
    for x in (-1.92,0,1.92):
        for z in (-.48,.48):
            m.box(STEEL,x,1.13,z,.102,2.26,.102)
            m.box(INK,x,.072,z,.21,.144,.19)
        m.box(INK,x,2.17,0,.12,.1,1.05)
    for x in (-.96,.96):
        if works:
            link(m,SILVER,[(x-.97,.1,-.48),(x+.97,2.1,-.48)],.052)
            link(m,SILVER,[(x+.97,.1,-.49),(x-.97,2.1,-.49)],.052)
        else:
            m.box('#7a7765',x,1.14,-.44,1.88,2.12,.085)
        for y in ((.22,1.19) if works else (.17,.64,1.11,1.58)):
            m.box('#615643',x,y,0,1.92,.08,1.01)
            m.box(RUST if works else TEAL,x,y,.515,1.89,.11,.048)
            for i in range(3 if works else 7):
                if rng.random() < .39:
                    continue
                u = x+((i-1)*.583 if works else (i-3)*.249)
                h = rng.uniform(.49,.83) if works else rng.uniform(.19,.37)
                paint = rng.choice(('#977453','#bb955e','#897156') if works else
                                   ('#e1c09a','#7e3d29','#8c9753','#336158','#dc9336'))
                m.box(paint,u,y+.04+h*.5,0,.548 if works else .208,h,.79 if works else .51)
                m.box('#efe1bd',u,y+.048+h*.65,.4 if works else .261,
                      .208 if works else .126,.112 if works else .052,.024)
    m.box(RUST if works else TEAL,0,2.115,0,3.89,.257,1.079)
    for i in range(7):
        m.box(BRASS,i*.194-1.78,2.11,.547,.107,.196,.022)
    return m, [3.92,2.22,1.04]


def grit(m, rng, x, y, z, radius, kind):
    """Printed forms, floor hardware and spilled fragments in small local fans."""
    reach = min(3.6, radius-.18)
    angle = rng.random()*tau
    ink = BRASS if kind in ('freight','mill','garage') else '#b49053'
    choice = rng.randrange(6)
    if choice == 0:
        # Recessed drain, rim, broken grille.
        m.rect(STEEL,y,x,z,1.15,.66)
        m.rect(INK,y+.004,x,z,1.06,.59)
        for i in range(10):
            if i != 2:
                m.rect('#7b7769',y+.008,x-.465+.104*i,z,.039,.585)
    elif choice == 1 and radius > 2.8:
        if kind in ('ferry','metro','clinic'):
            # Chipped tactile strips.
            for k in range(7):
                if rng.random() > .16:
                    m.rect(ink,y,x-2.07+k*.69,z,.68,.435)
                    for j in (-1, 0, 1):
                        m.rect('#f2c473',y+.006,x-2.07+k*.69,z+.104*j,.59,.041)
        else:
            for k in range(8):
                u = x-2.1+.53*k
                if rng.random() > .14:
                    m.flat(ink,y,(u-.07,z-.4),(u+.206,z-.4),(u-.03,z+.4),(u-.306,z+.4))
    elif choice == 2 and radius > 2:
        # Part of an old bay line under a spill.
        for j in (-1, 1):
            m.rect(ink,y,x+1.33*j,z,.106,2.58)
            m.rect(ink,y,x+1.08*j,z-1.27,.4,.11)
    for i in range(18):
        a = angle + rng.uniform(-.65,.65)
        r = rng.uniform(-.75,1)*reach
        u,v = x+cos(a)*r, z+sin(a)*r
        if i < 3:
            leaflet(m,rng,u,y+.009+i*.001,v,.24,.31,rng.random()*tau,int(i==0))
            continue
        t = rng.uniform(.035,.162)
        m.face(rng.choice(PAPER+STONE+(RUST,INK,TEAL)), (u-t,y+.002,v-.14*t),
               (u+t*.6,y+.005,v-t), (u+t,y+t*.38,v+.74*t))


def furniture(world):
    """Measured alcoves only. Give all waist-height furniture a real hull."""
    from evac_districts import District

    models = {'Seats': waiting(), 'Stock': rack(False), 'Cargo': rack(True), 'Pump': booster()}
    for name,(mesh,_) in models.items():
        world['meshes']['Inside/'+name] = mesh.data
    dressing = District(world)

    def row(name, y, yaw, *places):
        mesh, size = models[name]
        for x, z in places:
            m = pose(x,y,z,yaw)
            obj = dict(id=f"Inside/{name}_{len(world['objects'])}", layer=1, mat='detail', surface='metal',
                       mesh='Inside/'+name, m=m,
                       shapes=[dict(m=compose(m,pose(0,size[1]/2,0)),size=size)])
            world['objects'].append(obj)

    # The ferry lounge above the boarding hall, ticket wings and left luggage.
    for x in (-43, -36.5, -20, 21, 37, 43.5):
        row('Seats',6,0,(x,22),(x,33.5))
        row('Seats',6,180,(x,23),(x,34.5))
    row('Seats',6,90,(-88,19),(-88,25),(-88,31),(-89,-39),(-89,-33),(-89,-27))
    row('Seats',6,-90,(91,-45),(91,-39),(91,-33),(91,-27),(91,27),(91,33))
    row('Stock',6,180,(-69,45),(-73.4,45),(-77.8,45),(70,45),(74.5,45))
    row('Seats',0,180,(-89,42),(-83,42),(-65,42),(61,41),(67,41),(73,41))
    row('Seats',0,0,(-87,16),(-81,16),(-71,16),(57,11),(63,11),(69,11))
    row('Cargo',0,90,(-93,27),(-93,31.2),(-93,35.4))
    row('Stock',0,-90,(93,20),(93,24.3),(93,28.6),(93,33),(93,37.4))
    row('Seats',0,90,(-86,-72),(-86,-66))
    row('Seats',0,-90,(88,-71),(88,-65),(88,-59))
    row('Cargo',-5.99,0,(67,-77.7),(71.2,-77.7),(75.5,-77.7),(79.7,-77.7),(84,-77.7))
    row('Cargo',-5.99,180,(64,-16.5),(68.2,-16.5),(83,-16.5),(87.2,-16.5),
        (-64,-16.5),(-68.2,-16.5),(-46,-16.5),(-41.6,-16.5))
    # Raised platform and waiting rooms by the interchange.
    row('Seats',-4.2,-90,(-8.5,-300),(-8.5,-288))
    row('Seats',-5.99,0,(-16,-329),(9,-329),(15,-329))
    row('Seats',-5.99,180,(10,-260),(16,-260))
    row('Seats',-5.99,90,(-15,-225),(-15,-213))
    row('Seats',-5.99,-90,(26,-235),(26,-229),(26,-223))
    row('Seats',-5.99,0,(-54,-461),(-36,-461))
    row('Seats',-5.99,180,(-43,-430),(-27,-430))
    # Unloaded goods along the east basements and the old mill.
    row('Stock',-5.99,0,*[(x,-245) for x in (281,285.3,289.6,294,298.3,302.6,307)])
    row('Stock',-5.99,180,*[(x,-185) for x in (286.3,290.6,301,305.3,309.6,326,330.3,334.6,348)])
    row('Stock',-5.99,90,(278,-227),(278,-218),(278,-209))
    row('Cargo',-5.99,0,(-242.8,-213),(-227,-213),(-222.8,-213),
        (-177.8,-94),(-160,-155),(-155.8,-155),(-151.6,-155),
        (59,-244),(63.3,-244),(67.6,-244))
    row('Cargo',-5.99,180,(-247,-173),(-242.8,-173),(-238.6,-173),(-234.4,-173),
        (-189,-110),(-184.8,-110),(405.2,-200))
    row('Cargo',-5.99,90,(-252,-201),(-252,-196.8),(-252,-192.6),(-252,-188.4),
        (-104,-162),(-104,-151),(136,-39.8))

    # At the broken roadway the daylight gap rules out hanging any equipment.
    # Follow the solid edges of the pump house and the exposed service islands.
    row('Pump',-5.99,90,(-84.4,-137.4),(-85,-151),(-188,-118),(-188,-122.2),(-188,-126.4))
    row('Pump',-5.99,0,(-83.5,-164),(-74,-164),(-70,-164),
        (-153,-148),(-146,-148),(-249,-211),(-103,-120))
    row('Pump',-5.99,180,(-66,-136),(-70,-136),(-215,-198))
    row('Cargo',-5.99,180,(-73,-150),(-68.8,-150))
    row('Cargo',-5.99,0,(-21,-143),(-16.8,-143),(-12.6,-143),(49,-134))
    row('Cargo',-5.99,90,(-92,-73),(-92,-68.8),(-92,-64.6),(-92,-60.4))
    row('Cargo',-5.99,180,(-86,-19),(-81.8,-19),(-77.6,-19),(-73.4,-19),(32,-19),(36.2,-19))
    row('Cargo',-5.99,-90,(52,-64),(52,-68.2),(52,-72.4))
    row('Cargo',-5.99,0,(-42,-76),(-37.8,-76),(-33.6,-76),(-29.4,-76))
    # Halls and ticketing islands leave the centre line between the two stairs free.
    row('Seats',-5.99,90,(-7,-199),(-7,-204.7),(-7,-232),(-7,-237.7))
    row('Seats',-5.99,-90,(-8,-199),(-8,-204.7),(-8,-232),(-8,-237.7))
    row('Seats',-5.99,180,(8,-225),(13.7,-225),(19.4,-225))
    row('Seats',-5.99,0,(8,-224),(13.7,-224),(19.4,-224))
    row('Stock',-5.99,0,(-11,-242),(-6.8,-242),(11,-242),(15.2,-242))

    # Use the road vehicles' existing boxes, including the smaller cabin.
    for x, z, key, yaw in ((259,-113,'van',184),(266,-113,'sedan',179),(275,-113,'taxi',164),
                          (341,-115,'sedan',178),(351,-114,'van',181),(355,-111,'taxi',189),
                          (369,-84,'sedan',91),(368,-78,'van',94),(366,-66,'crushed',73),
                          (267,-42,'sedan',-4),(278,-42,'taxi',8),(287,-42,'van',2),
                          (263,-88,'open_grey',91),(263,-82,'sedan',87),(263,-76,'van',93),
                          (285,-103,'crushed',6),(289,-100,'taxi',29),(286,-91,'open_hold',10),
                          (309,-104,'van',83),(321,-104,'sedan',93),(332,-102,'crushed',59),
                          (346,-95,'van',4),(354,-95,'sedan',-6),(352,-84,'taxi',76),
                          (343,-77,'open_car',13),(352,-71,'van',-8),(345,-45,'crushed',-17),
                          (302,-43,'sedan',174),(307,-43,'taxi',179),(318,-43,'van',-179),
                          (260,-57,'taxi',-89),(270,-62,'van',116),(278,-57,'crushed',87)):
        dressing.prop(key,x,-5.99,z,yaw,mat='wreckage',anchor=pose(0,0,0))

    def props(key,*places):
        for x,z,yaw in places:
            dressing.prop(key,x,-5.99,z,yaw,mat='detail',anchor=pose(0,0,0))

    props('forklift',(-205.5,-209,123),(-135,-48,-21),(-74.4,-137,146),(-86,-58,-53),
          (46,-63,10),(-153,-74,70),(159,-41,145),(-180,-129,43),(56,-227,-119))
    props('handcart',(-96,-157,-58),(-86,-159,25),(64,-232,17))
    props('spool',(-75,-141,43),(-72.7,-141,32),(-83.5,-134.3,-21),(-186,-125,15),(-186,-122,8))
    props('barrel',(-83,-139,4),(-82.1,-138.6,6),(-83,-138,20),(-74,-144,0),(-73,-143,5))
    props('booth',(-6,-190,180),(7,-238,180),(-20,-319,0),(304,-228,90),(346,-219,0))
    props('queue',(-6,-193,0),(-4,-191,90),(-4,-188.4,90),(-8,-191,90),
          (-8,-188.4,90),(9,-234,90),(9,-231.4,90),(5,-234,90),(5,-231.4,90))
    props('bin',(-11,-193,180),(-11,-206,120),(22,-228,130),(13,-187,90),(-18,-317,-21),
          (307,-225,-11),(322,-205,-34),(-20,-130,90))
    props('trolley',(80,-64,35),(304,-210,-13),(306,-209,22),(309,-189,16),(348,-211,-18))
    props('case',(-5,-201,21),(-6,-204,-43),(-9,-233,32),(16,-226,18),(17,-226,4),(19,-226,29))
    props('aid_box',(-51,-430,-21),(-51,-431.3,7),(-29,-448,18),(-12,-187,28))
    props('gurney',(-21,-325,12),(-30,-437,157),(-42,-434,-152))
    props('screen',(-31,-442,-90),(-31,-445,-90),(-39,-434,-90))
    props('cot',(-29,-442,90),(-29,-444,90),(-29,-446,90),(-43,-431,90))
    for x,z in ((-85,-72),(-87,-65),(-89,-69),(-86,-22),(-38,-20),(44,-60),(49,-70),
                (25,-74),(35,-66),(71,-71),(60,-236),(64,-239),(-171,-132)):
        props('freight',(x,z,0),(x+1.35,z,0),(x,z+1.27,8))
    for x,z in ((310,-235),(310,-204),(320,-214),(350,-214),(280,-217)):
        props('fishbox',(x,z,-5),(x+1.39,z,3),(x+1.55,z+1.18,-11))


def dress_inside(world):
    furniture(world)
    objects, meshes = world['objects'], world['meshes']
    sites = list(survey(world))
    rng = Random(92077)
    rng.shuffle(sites)

    def put(key, m, mat='detail', **extra):
        objects.append(dict(id=f'Inside/{key}_{len(objects)}',layer=1,mesh=key,m=m,mat=mat,shapes=[],**extra))

    plant_room(world,sites,put)
    # Large, sparse marks are folded into local batches. Keep the lit tubes
    # independent: the renderer only illuminates the six closest live fixtures.
    for name, works in (('Tray',True),('Baffles',False)):
        for torn in (0,1):
            meshes[f'Inside/{name}{torn}'] = fixture(works,torn).data
    # B1 already has continuous pipe runs. Retain lighting in every covered
    # district, including the waiting gallery and the upper parking decks.
    ceilings = [s for s in sites if s[1]>=0 and s[4] and 4.35 < s[4]-s[1] < 8.4 and s[3] >= 2.5]
    for x,y,z,r,ceiling in sparse(ceilings,15):
        kind = purpose(x,y,z)
        works = kind in ('freight','garage','mill')
        model = 'Tray' if works else 'Baffles'
        m = pose(x,ceiling,z,90 if abs(x) < 59 and z > -91 else 0)
        put('Inside/'+model+str(int(rng.random() < .34)),m,'metal')
        warm = works or kind == 'market'
        color = rng.choice(('#faac58','#fedba1') if warm else ('#98e5d8','#d6efe8'))
        put('',compose(m,pose(0,-.928,0)),'glow',size=[.42,.074,3.2],color=color)

    # Tiny litter stays under the capsule. Paper and the painted floor
    # belong to the floor batch; luggage can disappear without erasing them.
    tiles = defaultdict(Mesh)
    spills = list(sparse(sites,10))
    for x,y,z,r,_ in spills:
        tile = tiles[x//64,z//64]
        grit(tile,rng,x,y+(.021 if y == 0 else .017 if y == -6 else .006),z,r,purpose(x,y,z))
    for i,mesh in enumerate(tiles.values()):
        key = 'Inside/Tile'+str(i)
        meshes[key] = mesh.data
        put(key,pose(0,0,0))

    # Visible luggage and litter share the regular breakable prop library.
    supplies = [(a['x'],a['y'],a['z']) for a in world['salvage']]
    for a in world.get('outposts',[]):
        supplies.extend(((a['x'],a['y'],a['z']),(a['gx'],a['y'],a['gz'])))
    candidates = [s for s in spills if s[3] > 1.83 and not any(
        abs(s[1]-h) < 2 and (s[0]-u)**2+(s[2]-v)**2 < 25 for u,h,v in supplies)]
    for x,y,z,r,_ in sparse(candidates,15):
        kind = purpose(x,y,z)
        if kind in ('ferry','metro'):
            keys = ('lost','lost','Debris/lost_2','down_rail','bags')
        elif kind == 'clinic':
            keys = ('spilled_kit','lost','Debris/cartons_1','down_rail')
        elif kind == 'garage':
            keys = ('down_rail','pallet','lost','bags')
        else:
            keys = ('pallet','cartons','Debris/cartons_2','bags')
        key = rng.choice(keys)
        m = pose(x,y+(.01 if y == -6 else .012 if y == 0 else .001),z,rng.uniform(-180,180))
        if key in ('pallet','down_rail','spilled_kit'):
            put(key,m,fragile='wood' if key == 'pallet' else 'trash')
        else:
            put(key,m)
