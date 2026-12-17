"""Street, gallery and concourse fittings against the actual support planes.

Local X runs along each wall and +Z points out of it. Keep the mass behind
the player's shoulder radius and use shared meshes for repeated treatments.
"""
from collections import defaultdict, namedtuple
from math import floor, sin, cos, tau
from random import Random

from avenue import Mesh as Tubes
from boulevard import Mesh
from export_world import IDENTITY, point
from ruined_blocks import cable
from street_detritus import attach, PAPER, CLAY
from ruined_entry import broken_opening
from low_exits import low_opening
from high_exits import high_opening
from wall_openings import OPENINGS
from exit_interiors import interior


INK, IRON, ZINC, RUST = '#242728', '#524f47', '#bcb49e', '#9a5136'
RED, OCHRE, GREEN, BLUE = '#b7392b', '#dfb451', '#326b63', '#36556a'


def plate(mesh, color, x, y, z, w, h, rise=0):
    """Thin paint or a panel inside a physical frame."""
    a, b = x-w/2, x+w/2
    mesh.face(color, (a,y-h/2-rise,z), (a,y+h/2-rise,z),
              (b,y+h/2+rise,z), (b,y-h/2+rise,z))


def notices(mesh, rng, x, y, n, z=.004):
    """Faded announcement sheets pinned over earlier notices."""
    for j in range(n):
        cx = x+(j%3-1)*.38+rng.uniform(-.064,.064)
        cy = y-(j//3)*.51+rng.uniform(-.082,.082)
        w, h = rng.uniform(.26,.46), rng.uniform(.37,.62)
        depth = z+j*.0016
        color = rng.choice(PAPER)
        plate(mesh, color, cx, cy, depth, w, h, rng.uniform(-.055,.055))
        plate(mesh, rng.choice((RED,INK,BLUE)), cx, cy+.29*h, depth+.001, w*.81,.051)
        for i in range(rng.randint(2,5)):
            plate(mesh, IRON, cx, cy+h*(.12-.089*i), depth+.001, w*rng.uniform(.41,.82), .009)
        if j%2:
            mesh.face('#e0d7bc', (cx-w*.43,cy-h*.21,depth), (cx+w*.48,cy-h*.34,depth),
                      (cx+w*.42,cy-h*.49,depth+.048), (cx-w*.39,cy-h*.37,depth+.043))


def board(mesh, rng, variant):
    """Ferry timetables, a transit diagram and a wall of missing-person notices."""
    color = (GREEN,BLUE,RUST,INK)[variant]
    mesh.box(IRON, 0,1.57,.044, 4.8,1.94,.088)
    mesh.box('#b9b19a', 0,1.57,.102, 4.69,1.84,.04)
    plate(mesh,color,0,2.31,.125,4.66,.35)
    for u in (-2.29,2.29):
        mesh.box(ZINC,u,1.59,.148,.062,1.75,.072)
    mesh.box(color,0,2.57,.121,5.07,.096,.29)
    if variant == 1:
        for i, paint in enumerate((RUST,GREEN,BLUE)):
            y = 1+i*.385
            for j in range(7):
                x = .56*(j-3)
                p = y+(.12 if j==2+i else 0)
                plate(mesh, paint, x,p,.134, .55,.051)
                plate(mesh, INK, x,p,.136,.104,.104)
                plate(mesh, '#e7dabc', x,p,.138,.065,.065)
                if p>y:
                    for dx in (-.28,.28):
                        plate(mesh,paint,x+dx,y+.06,.134,.055,.17)
    elif variant == 2:
        for x in (-1.49,0,1.49):
            plate(mesh, IRON,x,1.4,.125,1.45,1.44)
            notices(mesh,rng,x,1.75,6,.128)
    else:
        for i in range(7):
            y = 1.982-i*.188
            plate(mesh, color if variant==3 else '#998f7d',0,y,.125,4.41,.17)
            for j in range(4):
                plate(mesh, '#e3d1a7', j*.71-1.75,y,.127, rng.uniform(.11,.54),.049)
        notices(mesh,rng,1.53,1.66,5,.131)
    notices(mesh,rng,-3.22,1.73,5)
    if variant in (0,2):
        cable(mesh, (-2.21,2.52,.19), (2.29,2.55,.19),.68,.017,count=7)


def hose(mesh, rng, variant):
    """Shattered red hydrant case. The coil unwinds behind the nozzle."""
    tube = Tubes()
    x = -1.17
    for color,z,w,h,d in ((IRON,.057,1.14,1.53,.12),(RED,.126,1.1,1.49,.13),
                          ('#491f1b',.187,.93,1.04,.024)):
        mesh.box(color,x,1.45,z,w,h,d)
    for j in range(6):
        r = .11+.046*j
        ring = [(x+.047+r*cos(i*tau/16),1.39+r*sin(i*tau/16),.21) for i in range(16)]
        for k in range(16):
            a,b = ring[k-1],ring[k]
            p,q = [(u-.046*(u-x-.047)/r, v-.046*(v-1.39)/r,.212) for u,v,_ in (a,b)]
            mesh.face(rng.choice(PAPER),a,p,q,b)
    tube.tube((x+.047,1.39,.187),(x+.047,1.39,.246),.097,.097,RED,10,True)
    tube.tube((x-.39,1.97,.205),(x-.32,1.62,.214),.055,.038,ZINC,6,True)
    for w,h in ((.044,.19),(.19,.044)):
        plate(mesh,ZINC,x,2.078,.197,w,h)
    # Two bends anchor the riser into the masonry, each with a wall flange.
    for y in (.36,2.49):
        tube.tube((x-.89,y,0),(x-.89,y,.128),.073,.073,RUST,8,True)
        tube.tube((x-.89,y,.05),(x-.89,y,0),.136,.136,IRON,8)
    tube.tube((x-.89,.36,.128),(x-.89,2.49,.128),.071,.071,RED,8,True)
    for y in (.55,1.24,2.26):
        mesh.box(IRON,x-.89,y,.105,.25,.075,.21)
    attach(mesh,tube)
    for i in range(3):
        mesh.face('#8faca7',(x-.45+i*.23,1.97,.232),(x-.21+i*.23,1.97,.232),
                  (x-.28+i*.23,rng.uniform(1.55,1.91),.235))
    louvers(mesh,rng,1.08,1.47,2.36, GREEN if variant%2 else IRON)
    notices(mesh,rng,.92,2.22,3)


def louvers(mesh,rng,x,y,w,color):
    mesh.box(color,x,y,.049,w,.82,.1)
    plate(mesh,INK,x,y,.103,w-.103,.716)
    for j in range(9):
        v = y-.294+j*.077
        lip = rng.uniform(.128,.19)
        mesh.face(ZINC if j==8 else color, (x-w/2+.06,v-.045,lip),
                  (x-w/2+.06,v+.019,.102), (x+w/2-.06,v+.019,.102), (x+w/2-.06,v-.045,lip))


def valves(mesh,rng,variant):
    """Paired mains with cast iron elbows, in-line gate valve and pressure gauge."""
    rods = Tubes()
    paint = (BLUE,'#ac763a',GREEN,'#716252')[variant]
    for i, x in enumerate((.84,1.28)):
        radius = .079 if i else .056
        for y in (.34,2.48):
            rods.tube((x,y,0),(x,y,.101),radius,radius,paint,8)
            rods.tube((x,y,0),(x,y,.031),.145,.145,IRON,8,True)
        rods.tube((x,.34,.101),(x,2.48,.101),radius,radius,paint,8,True)
        for y in (.51,1.13,1.46,2.23):
            rods.tube((x,y,.101),(x,y+.046,.101),radius+.021,radius+.021,IRON,8,True)
    rods.tube((.84,1.91,.12),(.84,1.91,.212),.155,.155,IRON,14,True)
    rods.tube((.84,1.91,.21),(.84,1.91,.219),.126,.126,ZINC,14,True)
    plate(mesh,INK,.85,1.94,.224,.1,.019,.041)
    rods.tube((1.28,1.315,.135),(1.28,1.315,.223),.056,.056,RUST,7,True)
    for j in range(12):
        a = (1.28+.216*cos(j*tau/12),1.315+.216*sin(j*tau/12),.228)
        b = (1.28+.216*cos((j+1)*tau/12),1.315+.216*sin((j+1)*tau/12),.228)
        rods.tube(a,b,.028,.028,RED,5)
        if j%3==0:
            rods.tube(a,(1.28,1.315,.216),.022,.022,RUST,5)
    attach(mesh,rods)
    if variant in (2,3):
        louvers(mesh, rng,-.91,1.99,2.29,paint)
    else:
        notices(mesh,rng,-.82,1.68,4)
    cable(mesh,(-1.78,2.41,0),(.83,2.37,.119),.41,.016,count=6)


def plant(mesh, rng, variant):
    """Service main, bolted straps, breaker boxes and a partly torn air return."""
    rods = Tubes()
    color = (GREEN, OCHRE, RED, BLUE)[variant]
    for y,r,paint in ((2.55,.075,color),(2.37,.04,IRON)):
        rods.tube((-3.71,y,.116),(3.71,y,.116),r,r,paint,8,True)
        for x in (-3.64,-1.76,.32,2.38,3.64):
            mesh.box(IRON,x,y,.097,.061,.218,.21)
    for i in range(3):
        x = -2.91+i*.74
        rods.tube((x,1.75,.067),(x,2.37,.067),.038,.038,IRON,6)
        mesh.box(IRON,x,1.43,.068,.71,1.32,.145)
        mesh.box('#84918a',x,1.43,.145,.638,1.23,.059)
        for j in range(5):
            plate(mesh,INK,x,1.088-j*.04,.178,.45,.017)
        plate(mesh,INK,x,1.81,.18,.415,.172)
        for j in range(3):
            plate(mesh,(ZINC,color,RED)[j],x+.096*(j-1),1.81,.183,.044,.045)
        mesh.face(OCHRE,(x-.154,1.28,.181),(x,1.58,.181),(x+.154,1.28,.181))
        plate(mesh,INK,x,1.39,.183,.126,.037,.067)
        mesh.box(IRON,x+.244,1.38,.199,.044,.186,.064)
    attach(mesh,rods)
    cable(mesh,(-3.05,.81,.141),(-1.59,.81,.155),.58,.018,count=6)
    for x in (.91,2.5):
        louvers(mesh, rng, x,1.59,1.54, IRON)
    notices(mesh, rng, .93,.91,3)


def casements(mesh,rng,variant):
    """Paired casements with ragged panes, blinds, iron bars and a sloped sill."""
    paint = (GREEN, '#73463a',BLUE, '#797168')[variant]
    w = 3.1
    panes = []
    for side in (-1,1):
        glass = Mesh()
        x = side*1.81
        mesh.box('#89806e',x,1.61,.038,w+.26,1.92,.088)
        mesh.box('#191b19',x,1.61,.063,w,1.765,.075)
        plate(mesh,'#3e3b34',x,.885,.105,w,.25)
        for dx in (-1.36,.542):
            plate(mesh,'#37332e',x+dx,1.58,.107,.073,1.61)
        mesh.box(ZINC,x,.668,.118,w+.38,.128,.233)
        mesh.box(paint,x,2.57,.126,w+.39,.125,.272)
        for i in range(4):
            u = x+(i-1.5)*.755
            shade = rng.choice(('#364e58','#426270','#28404d','#334956'))
            plate(glass,'#446371',u,2.28,.14,.739,.34)
            if rng.random() < .29 and i!=variant:
                for j in range(6):
                    a = u+j*.121-.363
                    glass.face(shade,(a,2.06,.141),(a+.123,2.06,.141),
                              (a+.05,rng.uniform(1.21,2.02),.147))
                    glass.face('#9bb1ad',(a,.775,.141),(a+.018,rng.uniform(.84,1.25),.147),
                              (a+.122,.775,.141))
            else:
                plate(glass,shade,u,1.4,.141,.737,1.29)
                if i==variant:
                    for j in range(13):
                        plate(glass,'#bfb399',u,2.03-j*.062,.145,.732,.051,-.006*j)
            mesh.box(paint,u-.373,1.61,.156,.052,1.749,.056)
        mesh.box(paint,x+1.51,1.61,.156,.052,1.749,.056)
        # Keep the pane's pivot at the glass for the host's radial damage test.
        glass.data['v'] = [round(v-(x,1.61,.14)[k%3],5) for k,v in enumerate(glass.data['v'])]
        panes.append(glass.data)
        mesh.box(paint,x,2.075,.155,w,.068,.062)
        if variant in (0,3):
            for k in range(9):
                mesh.box(IRON, x+.334*(k-4),1.345,.193,.027,1.24,.035)
            mesh.box(IRON,x,1.65,.199,w,.038,.038)
        elif side<0:
            for j in range(3):
                plate(mesh,('#74503b','#95765a','#997858')[j],x,1.15+j*.411,.201+.003*j,
                      w+.24,.179,rng.uniform(-.29,.29))
    if variant==1:
        cable(mesh,(-3.4,2.548,.237),(3.4,2.521,.251),.86,.02,count=8)
    return panes


def sealed(mesh,rng,variant):
    """Roller shutter held down with timber or emergency tape."""
    paint = (BLUE, GREEN, '#884533', '#777052')[variant]
    mesh.box(INK,0,1.25,.035,4.62,2.5,.078)
    for j in range(25):
        y = .11+j*.096
        z = .097+rng.uniform(0,.01)
        plate(mesh,paint if j not in (11,12) else ZINC,0,y,z,4.46,.091)
        plate(mesh,IRON,0,y-.038,z+.002,4.46,.009)
    for x in (-2.32,2.32):
        mesh.box(IRON,x,1.26,.078,.136,2.52,.184)
    for j in range(2):
        z = .173+j*.011
        slope = .5-j*.93
        if variant in (1,2):
            plate(mesh,OCHRE,0,1.28,z,4.78,.139,slope)
            for k in range(-9,10):
                x = .25*k
                plate(mesh,INK,x,1.28+slope*x/2.39,z+.001,.11,.139,slope*.024)
        else:
            plate(mesh,'#966648' if j==0 else '#70523a',0,1.28,z,4.78,.221,slope)
            for x in (-2.3,2.3):
                plate(mesh,ZINC,x,1.28+slope*x/2.39,z+.001,.041,.042)
    mesh.box(paint,0,2.494,.123,4.95,.305,.265)
    mesh.box(IRON,0,2.639,.135,5.16,.079,.31)
    notices(mesh,rng,-3.13,2.03,8)
    louvers(mesh,rng,3.16,1.11,1.19,IRON)


def spall(mesh,rng,variant):
    """Missing render exposes staggered brick courses and a twisted mesh tie."""
    x = -.8
    rows = [int(rng.uniform(6,9)-abs(7-i)*.54) for i in range(13)]
    for i,n in enumerate(rows):
        y = .327+.175*i
        left, right = -n//2,n//2-1
        for j in range(left,right+1):
            u = x+(j+.5*(i%2))*.391
            l = u-.185+rng.uniform(0,.125 if j==left else .01)
            r = u+.185-rng.uniform(0,.137 if j==right else .01)
            z = rng.uniform(.022,.053)
            t = y+rng.uniform(.053,.083)
            mesh.face(IRON,(l-.015,y-.091,.01),(l-.03,y+.092,.01),
                      (r+.02,y+.09,.01),(r+.014,y-.09,.01))
            mesh.face(rng.choice(CLAY),(l,y-.078,z),(l-.012,t,z),
                      (r+.014,y+.076,z+.003),(r,y-.068,z))
            mesh.face('#bc8b6f',(l-.012,t,z),(l-.03,y+.09,.01),
                      (r+.02,y+.09,.01),(r+.014,y+.076,z+.003))
            if j in (left,right):
                p = l if j==left else r
                k = -1 if j==left else 1
                a = (p,y-.082,.014)
                b = (p,y+.093,.014)
                c = (p+k*rng.uniform(.06,.34),y+rng.uniform(-.17,.17),.004)
                mesh.face('#957c65',*( (b,a,c) if k<0 else (a,b,c) ))
    for i in range(4):
        u = 1.24+i*.146
        a,b = rng.uniform(.62,1.28),rng.uniform(1.34,1.81)
        plate(mesh,RUST,u,(2.54+b)/2,.073,.036,2.54-b)
        mesh.face(IRON,(u-.37,a,.185),(u-.018,b,.073),(u+.018,b,.073),(u-.334,a,.185))
    mesh.box(IRON,1.48,2.47,.031,.793,.128,.134)
    notices(mesh,rng,2.45,1.63,5)


def cells(x, z, w, d):
    for i in range(floor((x-w)/16), floor((x+w)/16)+1):
        for j in range(floor((z-d)/16), floor((z+d)/16)+1):
            yield i, j


def obstruction_grid(world):
    """Include existing non-solid windows, lettering and shattered shopfronts."""
    grid = defaultdict(list)

    def index(m, size, floor_surface=False):
        a, b, d = (v/2 for v in size)
        x, y, z = m[9:]
        # Rotated subway walls need tight local bounds even on diagonal runs.
        if abs(m[4]-1) > .0001:
            a, b, d = (abs(m[j])*a+abs(m[j+1])*b+abs(m[j+2])*d for j in (0, 3, 6))
            c, s = 1, 0
        else:
            c, s = m[0], m[6]
        box = x, z, y-b, y+b, c, s, a, d, floor_surface
        for key in cells(x, z, abs(c)*a+abs(s)*d, abs(s)*a+abs(c)*d):
            grid[key].append(box)

    extents = {}
    for o in world['objects']:
        m, name = o['m'], o['mesh']
        if not name:
            index(m, o['size'], m[4] > .9999 and bool(o['shapes']) and
                  o['mat'] in ('ground', 'deck', 'concrete', 'slab', 'basement', 'roof', 'wall'))
            continue
        # Floor litter batches may contain several levels in one city block.
        if name.startswith(('Twig', 'Leaves', 'Streets/', 'Boulevard/', 'Strand/lines','Inside/Tile')):
            continue
        if name not in extents:
            v = world['meshes'][name]['v']
            bounds = [(min(v[j::3]), max(v[j::3])) for j in range(3)]
            extents[name] = ([(a+b)/2 for a,b in bounds], [b-a for a,b in bounds])
        center, size = extents[name]
        if size[1] > .3:
            index(m[:9]+point(m, *center), size)
    for sign in world['signs']:
        h = sign['height']
        index(sign['m'], (h*len(sign['text']), h*1.27, .15))
    return grid


def concourse(world):
    """The basement collision slab extends outside the finished corridors."""
    mesh = world['meshes']['Subway/Concourse']
    coords = list(zip(mesh['v'][::3], mesh['v'][2::3]))
    triangles = defaultdict(list)
    for i in range(0, len(mesh['i']), 3):
        pts = [coords[k] for k in mesh['i'][i:i+3]]
        xs, zs = zip(*pts)
        a, b, c, d = min(xs), max(xs), min(zs), max(zs)
        for key in cells((a+b)/2, (c+d)/2, (b-a)/2, (d-c)/2):
            triangles[key].append(list(zip(pts, pts[1:]+pts[:1])))

    def paved(x, z):
        return any(all((u-a)*(z-b)-(v-b)*(x-a) >= -.0001 for (a,b),(u,v) in tri)
                   for tri in triangles[floor(x/16),floor(z/16)])
    return paved


Run = namedtuple('Run', 'wall m start end brick_repair depth highrise')


def exposed_runs(world):
    grid, paved = obstruction_grid(world), concourse(world)
    for wall in world['objects']:
        if (wall['mesh'] or not wall['shapes'] or wall.get('target') or
                wall['mat'] not in ('slab', 'concrete', 'wall')):
            continue
        m = wall['m']
        w, h, d = wall['size']
        bottom = round(m[10] - h/2, 3)
        if h < 2.95 or bottom > 18 or abs(m[4]-1) > .0001:
            continue
        # The window atlas already dresses these towers. Only their ground
        # floor gets broken storefronts, never cabinets over upper windows.
        highrise = wall.get('finish') or (h > 10 and min(w,d) > 6)
        # wallFinish shades the mill's exposed running bond and the cold
        # store's insulated sheets directly from the building origin.
        px,py,pz = m[9:]
        brick_repair = not ((px < -164 and pz < -172) or
                            (py < -1.8 and px > 364 and pz < -133))
        for ux, uz, span, depth in ((1,0,w,d),(-1,0,w,d),(0,1,d,w),(0,-1,d,w)):
            if span < 4:
                continue
            c, s = ux*m[0]+uz*m[2], ux*m[6]+uz*m[8]
            x, z = m[9]-s*depth/2, m[11]+c*depth/2
            obstacles = []
            floors = defaultdict(list)
            keys = cells(x, z, abs(c)*span/2+2, abs(s)*span/2+2)
            for px,pz,lo,hi,a,b,u,v,walk in set(box for key in keys for box in grid[key]):
                if hi < bottom-.015 or lo > bottom+h:
                    continue
                along, across = abs(a*c+b*s), abs(a*s-b*c)
                r = (pz-z)*c-(px-x)*s
                reach = across*u+along*v
                if r+reach < .006 or r-reach > 1.4:
                    continue
                center = (px-x)*c+(pz-z)*s
                half = along*u+across*v
                obstacles.append((center-half-.32,center+half+.32,lo,hi))
                if walk and r+reach > .85 and r-reach < .85 and hi <= min(18,bottom+h-2.94):
                    floors[round(hi,3)].append((center-half,center+half))

            # Intersect each deck with the wall and remove occupied intervals.
            # In particular, a fitting never bridges a gap between walls.
            for y, decks in sorted(floors.items()):
                if highrise and y!=0:
                    continue
                frame = [c,0,-s,0,1,0,s,0,c,x,y,z]
                taken = sorted((a,b) for a,b,lo,hi in obstacles if hi > y+.28 and lo < y+2.94)
                lengths = []
                for a,b in sorted(decks):
                    if lengths and a <= lengths[-1][1]+.016:
                        lengths[-1][1] = max(lengths[-1][1],b)
                    else:
                        lengths.append([a,b])
                for a,b in lengths:
                    start, end = max(-span/2+.32,a), min(span/2-.32,b)
                    for left,right in taken+[(end,end)]:
                        if start >= end:
                            break
                        stop = min(end,left)
                        if stop-start >= 3.3:
                            mid = (start+stop)/2
                            if y != -6 or paved(x+c*mid-s*.85,z+s*mid+c*.85):
                                yield Run(wall['id'], frame, start, stop, brick_repair, depth, highrise)
                        start = max(start,right)


def skirting(mesh,m,a,b):
    for color,low,high in ((IRON,(0,.038),(.186,.056)),('#918a7e',(.186,.056),(.213,0))):
        mesh.face(color, *(tuple(point(m,x,*p)) for x,p in
                           ((a,low),(a,high),(b,high),(b,low))))


def courses(mesh, run, paint, rng):
    """Bake long, low-poly profiles together by district, including narrow bays."""
    a, b, m = run.start, run.end, run.m
    def strip(color, low, high, l=a, r=b):
        mesh.face(color, *(tuple(point(m,x,*p)) for x,p in
                           ((l,low),(l,high),(r,high),(r,low))))

    if b-a < 5.8:
        skirting(mesh,m,a,b)
        # A small duct grille above a lintel or between two close doorways.
        x = rng.uniform(a+1.25,b-1.25)
        strip(INK,(1.86,.016),(2.46,.016),x-1.16,x+1.16)
        for i in range(5):
            y = 1.92+i*.117
            strip(paint,(y-.022,.104),(y+.065,.014),x-1.13,x+1.13)
    else:
        depth = rng.uniform(.066,.195)
        strip(IRON,(2.732,0),(2.732,depth))
        strip(paint,(2.732,depth),(2.858,depth))
        strip(ZINC,(2.858,depth),(2.902,0))


def ground_bay(mesh,run,u,paint,hole):
    """Replace the tower's ground-floor glazing behind a damaged shop bay."""
    left,right = max(run.start,u-2.66),min(run.end,u+2.66)
    def band(color,a,b,y,h,front,back):
        # Street face, upper edge and two jambs.
        def face(c,*vertices):
            mesh.face(c,*(tuple(point(run.m,*v)) for v in vertices))
        face(color,(a,y,front),(a,y+h,front),(b,y+h,front),(b,y,front))
        face(color,(a,y+h,back),(a,y+h,front),(b,y+h,front),(b,y+h,back))
        for x,z,w in ((a,back,front),(b,front,back)):
            face(IRON,(x,y,z),(x,y+h,z),(x,y+h,w),(x,y,w))
    l,b,r,t = hole
    band('#817e73',left,u+l,0,3.55,.012,0)
    band('#817e73',u+r,right,0,3.55,.012,0)
    band('#817e73',u+l,u+r,t,3.55-t,.012,0)
    if b:
        band('#817e73',u+l,u+r,0,b,.012,0)
    band('#514e49',left,right,3.29,.25,.068,.012)
    band('#a39984',left,right,3.50,.11,.285,.012)
    band(paint,left,right,3.22,.08,.115,.012)
    for x in (left,right-.19):
        band('#afa892',x,x+.19,0,3.29,.118,.012)
        band(IRON,x-.039,x+.229,0,.32,.15,.012)
        band('#6d675b',x-.026,x+.216,3.06,.16,.159,.012)


def programme(run):
    area = run.wall.split('/')[0]
    if run.m[10] < 0:
        return BLUE, (plant,plant,board,spall,hose,sealed)
    if area in ('Hospital','Triage','EmergencyWard','AmbulanceCourt'):
        return '#63988b', (casements,casements,board,hose,sealed)
    if area in ('FerryExchange','NorthBalcony','Terminal','Quay'):
        return '#397478', (board,board,hose,plant,casements,sealed)
    if area in ('Mill','Depot','DyeHouse','BaleExchange','CustomsShed','PrintWorks',
                'TextileRow','PortDispatch','Site','MillApproach','WestParking'):
        return '#aa7537', (plant,plant,spall,hose,sealed,sealed,casements)
    if area in ('Shikumen','HotelCourt','LaneMarket','NorthShops'):
        return '#814839', (casements,casements,casements,sealed,board,spall)
    return '#766a58', (board,plant,spall,hose,sealed,casements,casements)


# Four damaged doors, four ground-level gaps and four raised openings.
LANE, SHUTTER, BRICK, FIRE, DRAIN, AWNING, PIPES, CORDON, WINDOW, VENT, DOCK, OFFICE = range(12)


def opening_styles(run):
    area = run.wall.split('/')[0]
    # The adjoining hotel roof projects into the lower metre of this bay.
    if run.wall=='HotelCourt/Slab_1895':
        return (WINDOW,)
    if run.m[10] < 0:
        return FIRE, PIPES, VENT, DRAIN, BRICK, SHUTTER
    if area in ('Hospital','AmbulanceCourt','EmergencyWard'):
        return CORDON, OFFICE, FIRE, BRICK, VENT
    if area in ('Shikumen','HotelCourt','LaneMarket','NorthShops'):
        return LANE, WINDOW, BRICK, AWNING, SHUTTER
    if area in ('Mall','BreachArcade','ProduceHall','CinemaAnnex','Square'):
        return AWNING, SHUTTER, BRICK, OFFICE, CORDON, DOCK
    if area in ('FerryExchange','FishExchange','Terminal','Quay','PortDispatch','Park'):
        return DRAIN, DOCK, PIPES, FIRE, SHUTTER
    if area in ('WorksOffices','CityEdge'):
        return OFFICE, FIRE, VENT, SHUTTER, BRICK
    return VENT, DOCK, SHUTTER, PIPES, BRICK, FIRE


def dress_walls(world):
    runs = list(exposed_runs(world))
    objects, meshes = world['objects'], world['meshes']
    rng = Random(73286)
    for kind in (plant,hose,casements,spall,sealed,board,valves,broken_opening):
        for version in range(4):
            mesh = Mesh()
            panes = kind(mesh,rng,version)
            if kind==broken_opening:
                interior(mesh,version)
            meshes[f'Fittings/{kind.__name__}{version}'] = mesh.data
            if panes:
                for side, pane in enumerate(panes):
                    meshes[f'Pane/Sash{version}/{side}'] = pane
    for offset, build in ((DRAIN,low_opening),(WINDOW,high_opening)):
        for index in range(4):
            mesh = Mesh()
            build(mesh,index)
            interior(mesh,offset+index)
            meshes[f'Fittings/broken_opening{offset+index}'] = mesh.data

    trim = defaultdict(Mesh)
    boards = []
    # Fixed one-way openings share the parent wall's solid collision. A thin
    # tunnel lining can only feed a pack if there is no corridor behind it.
    paved = concourse(world)
    openings = world['entrances'] = []
    styles = []
    variants = Random(472)
    decks = defaultdict(list)
    for o in objects:
        if not o['mesh'] and o['shapes'] and o['m'][4]>.9999:
            w,h,d = o['size']
            decks[round(o['m'][10]+h/2,3)].append((o['m'],w/2,d/2))
    def can_open(run, pose):
        x,y,z = point(pose,0,0,.91)
        if abs(x)<=110 and -110<=z<=25 or abs(x)>472 or z < -545 or z>110:
            return False
        # Keep the trailing legs inside the structure. Only perimeter
        # basement walls can have an inaccessible void on their far side.
        if run.depth < 2 and (y!=-6 or paved(x-2.5*pose[2],z-2.5*pose[8])):
            return False
        if y==-6 and not paved(x,z):
            return False
        # A rotated deck's projection on the facade may extend beyond its
        # actual rim. Test the exit against the local axes of the floor.
        if y>0 and not any(abs((x-m[9])*m[0]+(z-m[11])*m[6])<u-.45 and
                           abs((x-m[9])*m[2]+(z-m[11])*m[8])<v-.45
                           for m,u,v in decks[y]):
            return False
        # Opposite streets can share a building, but their rooms need
        # separate floors and back walls even on a very narrow block.
        for p in openings:
            dx,dz = p['x']-x,p['z']-z
            if abs(p['y']-y)>=2.5 or dx*dx+dz*dz>=21**2:
                continue
            if p['nx']*pose[2]+p['nz']*pose[8]>-.9:
                return False
            if -5.6 < dx*pose[2]+dz*pose[8] < 0 and abs(dx*pose[0]+dz*pose[6])<5.4:
                return False
        return True
    rng = Random(27341)
    for run in runs:
        m, width = run.m, run.end-run.start
        paint, kinds = programme(run)
        px, y, pz = point(m, (run.start+run.end)/2,0,0)
        if not run.highrise:
            courses(trim[floor(px/104),floor(pz/104)],run,paint,rng)
        if width < 5.8:
            continue
        # Keep the fittings irregularly spaced, particularly in long service
        # tunnels, with a clear shoulder at either end of the support.
        count = max(1,round(width/15.5))
        spacing = width/count
        if spacing < 8.4:
            kinds = (hose,spall,valves) if spacing > 6.5 else (hose,valves)
        if not run.brick_repair:
            kinds = tuple(k for k in kinds if k != spall)
        previous = None
        trim_start = run.start
        for j in range(count):
            kind = rng.choice([k for k in kinds if k != previous])
            previous = kind
            inset = 2.43 if kind in (hose,valves) else 3.23 if kind==spall else 4.09
            u = run.start+j*spacing+rng.uniform(inset,spacing-inset)
            version = rng.randrange(4)
            pose = m[:9]+point(m,u,0,0)
            if can_open(run,pose):
                kind = broken_opening
                x,y,z = point(pose,0,0,.91)
                choices = opening_styles(run)
                nearby = {k for k,p in zip(styles,openings) if abs(p['y']-y)<2 and
                          (p['x']-x)**2+(p['z']-z)**2<50**2}
                version = variants.choice([k for k in choices if k not in nearby] or choices)
                styles.append(version)
                hole = OPENINGS[version]
                if run.highrise:
                    ground_bay(trim[floor(px/104),floor(pz/104)],run,u,paint,hole)
                elif not hole[1]:
                    skirting(trim[floor(px/104),floor(pz/104)],m,trim_start,u+hole[0])
                    trim_start = u+hole[2]
                entrance = dict(x=x,y=y,z=z,nx=m[2],nz=m[8])
                if hole[1]:
                    entrance['sill'] = hole[1]
                openings.append(entrance)
                if version in (SHUTTER, FIRE, PIPES, WINDOW, VENT, DOCK, OFFICE):
                    lamp = m[:9]+point(pose,.32,hole[1]+1.09,-.96)
                    objects.append(dict(id=f'StreetProps/RoomLamp_{len(objects)}',layer=1,
                                        m=lamp,mat='glow',mesh='',size=[.57,.038,.11],shapes=[],
                                        color='#afdcd3' if version in (PIPES,VENT,OFFICE) else '#ffbc76'))
            elif run.highrise:
                continue
            key = f'Fittings/{kind.__name__}{version}'
            objects.append({'id': f'StreetProps/WallBay_{len(objects)}','layer':1,
                            'mesh':key,'m':pose,'mat':'metal','shapes':[]})
            if kind == board:
                boards.append((pose,version))
            elif kind == casements:
                for side, dx in enumerate((-1.81,1.81)):
                    objects.append({'id':f'StreetProps/Sash_{len(objects)}','layer':1,
                                    'mesh':f'Pane/Sash{version}/{side}', 'mat':'wreckage',
                                    'm':m[:9]+point(m,u+dx,1.61,.14),
                                    'fragile':'glass','shapes':[]})
        if not run.highrise:
            skirting(trim[floor(px/104),floor(pz/104)],m,trim_start,run.end)

    for (i,j), mesh in trim.items():
        key = f'Fittings/Courses_{i}_{j}'
        meshes[key] = mesh.data
        objects.append({'id':'StreetProps/'+key,'layer':1,'mesh':key,'m':IDENTITY,
                        'mat':'metal','shapes':[]})

    # Signs have a separate 256-layer budget. Spread them across districts.
    rng.shuffle(boards)
    used = set()
    for m,version in boards:
        cell = floor(m[9]/96), floor(m[11]/96)
        if cell in used:
            continue
        used.add(cell)
        name = ('临时安置登记','转运路线调整','寻 人 启 事','末班船次变更' if
                abs(m[9])<100 and m[11]>-80 else '物资领取时间')[version]
        world['signs'].append({'m':m[:9]+point(m,0,2.315,.13),
                               'text':name,'height':.265,'color':'#ffedc4'})
        if len(used)==30:
            break
