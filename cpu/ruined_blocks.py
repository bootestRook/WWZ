"""Weathered upper storeys, remnants of the industrial district and torn slabs.

The shell meshes stay in each source box's local frame. Its collision shapes
remain the level designer's walkable envelope. Small details are instanced.
"""
from math import pi, sin, cos, sqrt, radians
from random import Random

from boulevard import Mesh
from export_world import IDENTITY, compose, place_boxes, segment_box


TAR = '#2c2926'
RUST = '#714333'
IRON = '#514943'
ZINC = '#9d9988'
MORTAR = '#a69e8e'
CHAR = '#373637'
BAR = '#462d22'


def pose(x, y, z, yaw=0, tilt=0):
    a, b = radians(yaw), radians(tilt)
    c, s, u, v = cos(a), sin(a), cos(b), sin(b)
    return [c*u, -c*v, s, v, u, 0, -s*u, s*v, c, x, y, z]


def beam(mesh, color, p, q, width, depth=None, *, solid=False):
    """Rectangular extrusion, keeping one axis horizontal."""
    if solid:
        mesh.shapes.append(segment_box(p, q, width))
    x, y, z = (b-a for a, b in zip(p, q))
    horizontal = sqrt(x*x + z*z)
    length = sqrt(horizontal**2 + y*y)
    a, b = (z/horizontal, -x/horizontal) if horizontal else (1, 0)
    # U x V points in the direction of the extrusion.
    U = (a, 0, b)
    V = (b*y/length, horizontal/length if horizontal else 0, -a*y/length)
    def section(point):
        return [tuple(t + u*i*width/2 + v*j*(depth or width)/2
                      for t, u, v in zip(point, U, V))
                for i,j in ((-1,-1),(1,-1),(1,1),(-1,1))]
    lo, hi = section(p), section(q)
    mesh.join(color, lo, hi)
    mesh.face(color, *lo)
    mesh.face(color, *reversed(hi))


def cable(mesh, a, b, sag, w=.029, color=TAR, count=8):
    """Two crossing strips keep the hose visible from below and in profile."""
    for step in range(count+1):
        t = step/count
        x, y, z = (p+(q-p)*t for p,q in zip(a,b))
        y -= 4*sag*t*(1-t)
        ring = [(x+w,y,z), (x,y+w,z+w), (x-w,y,z), (x,y-w,z-w)]
        if step:
            for i in (0, 1):
                pts = prev[i], prev[i+2], ring[i+2], ring[i]
                mesh.face(color, *pts)
                mesh.face(color, *reversed(pts))
        prev = ring


def plate(size, rng, color, wreck):
    """Fracture the perimeter and expose the stone between two cement faces.

    Each point belongs to a radial fan, so even deep notches in a dropped
    slab stay closed on both the bed and soffit. The broken lip is recessed
    inside the support plane along the most badly damaged edge.
    """
    m = Mesh()
    w, h, d = size
    sx, sy, sz = w/2, h/2, d/2
    crush = min(.42*min(w,d), 1.15 if not wreck else 2.45)
    pits = ('#5c554a','#726659','#978a79','#6a6258','#88786b','#484441','#7c7469')
    top, upper, lower, bottom = [], [], [], []
    axes = ((-sx,-sz,1,0,w), (sx,-sz,0,1,d), (sx,sz,-1,0,w), (-sx,sz,0,-1,d))
    for side, (x0, z0, ux, uz, length) in enumerate(axes):
        n = min(16, max(4, round(length/1.4)))
        pit = rng.randrange(1,n)
        radius = rng.uniform(1.1, 2.7)
        for i in range(n):
            u = (i+rng.uniform(-.26,.26) if i else 0)*length/n
            x, z = x0+u*ux, z0+u*uz
            missing = max(0,1-abs(i-pit)/radius)
            inset = min(.35, .3*crush) if i==0 else crush*(missing*rng.uniform(.42,1.) + rng.random()*.24)
            def vertex(extra, y):
                f = 1-(inset+extra)/max(1.5,sqrt(x*x+z*z))
                return (x*f,y,z*f)
            rim = min(.21, h*.125)
            top.append(vertex(rim*rng.uniform(.25,1.4), sy))
            upper.append(vertex(-rim*rng.random(), sy-rim*rng.uniform(.45,1.9)))
            lower.append(vertex(rim*rng.uniform(-.5,1.5), -sy+rim*rng.uniform(.7,1.9)))
            bottom.append(vertex(rim*rng.uniform(.18,1.85), -sy))
            if i==pit and length > 4.6 and h>.65:
                # The exposed ends of the internal bars twist away from the
                # original plane. Their roots remain buried in the core.
                for j in (-1,0,1):
                    v = j*rng.uniform(.18,.28)
                    root = vertex(.4,rng.uniform(-sy*.5, sy*.5))
                    px, py, pz = x+v*ux, root[1], z+v*uz
                    elbow = (px-uz*.12,py+rng.uniform(-.12,.12),pz+ux*.12)
                    tip = (px+uz*rng.uniform(.12,.86)+ux*rng.uniform(-.2,.2),
                           py-rng.uniform(.14,.72), pz-ux*rng.uniform(.12,.86)+uz*rng.uniform(-.2,.2))
                    beam(m, BAR, (root[0]+v*ux,py,root[2]+v*uz), elbow, .054)
                    beam(m, RUST, elbow, tip, .054)
    for i in range(len(top)):
        m.face(color,(0,sy,0),top[i-1],top[i])
        m.face('#817b74',(0,-sy,0),bottom[i],bottom[i-1])
        m.face(MORTAR, top[i-1],upper[i-1],upper[i],top[i])
        m.face(rng.choice(pits), upper[i-1],lower[i-1],lower[i])
        m.face(rng.choice(pits), upper[i-1],lower[i],upper[i])
        m.face('#8b8176', lower[i-1],bottom[i-1],bottom[i],lower[i])
    return m


def bay(rng, frame, missing, facade):
    """One storey of a breached window wall with recessed partitions."""
    m = Mesh()
    steel,rim = frame, '#766e5f'
    # Back wall and dark transom form an actual recess behind the curtain wall.
    m.box('#272525',0,1.6,-.01,3.68,3.2,.05)
    m.box('#524f47',0,.24,.18,3.72,.48,.41)
    m.box(facade,0,.17,.433,3.74,.34,.13)
    m.box(rim,0,.45,.469,3.78,.098,.168)
    m.box('#7c7264',0,3.04,.17,3.69,.32,.41)
    m.box(steel,0,2.87,.425,3.74,.13,.17)
    m.box(frame,0,2.26,.405,3.67,.065,.06)
    for j in range(5):
        x = -.92*2 + .92*j
        if not (missing and j==2):
            m.box(steel,x,1.638,.399,.074,2.39,.145)
        if j==4: continue
        glass = rng.choice(('#536365','#3e5155','#58717b','#343f3f','#484d4e'))
        if missing and j in (1,2):
            m.box('#473d33',x+.34,1.52,.07,.16,2.11,.075)
            for k in range(4):
                start = x+k*.23
                y = rng.uniform(1.79,2.52)
                m.face(glass,(start,2.82,.357),(start+.23,2.82,.357),(start+.1,y,.357))
                m.face('#87968d',(start,2.82,.358),(start+.015,2.8,.358),(start+.1,y,.358))
                m.face('#53635e',(start,.482,.357),(start+.17,rng.uniform(.54,.83),.357),(start+.23,.482,.357))
            if j==1:
                beam(m,rim,(x+.92,2.84,.385),(x+1.49,1.34,.98),.086,.053)
        else:
            m.face(glass, (x,.485,.37),(x,2.82,.37),(x+.92,2.82,.37),(x+.92,.485,.37))
            if j%2==0:
                m.face('#6e7c79',(x+.03,2.29,.372),(x+.03,2.8,.372),(x+.89,2.8,.372),(x+.89,2.29,.372))
            if j==3 and missing:
                for i in range(8):
                    beam(m,'#a29d8b',(x+.013,2.172-i*.093,.395),
                         (x+.89,2.18-i*.11,.4+i*.008),.076,.017)
    return m


def balcony(fallen):
    m = Mesh()
    m.box(MORTAR,0,.09,.51,3.82,.23,1.35)
    m.box('#706352',0,.2,1.181,3.84,.08,.07)
    # Segments share their end posts. A torn section slopes towards the street.
    def tip(i,h=1):
        f = max(0, i-5)/6 if fallen else 0
        return (-1.84+.333*i,.24+h*(1.05-1.76*f),1.145+1.33*f*h)
    for i in range(12):
        beam(m,IRON,tip(i,0),tip(i),.034)
        if i:
            for h in (1,.28):
                beam(m, RUST if h==1 else IRON, tip(i-1,h),tip(i,h),.053)
    for i in (0,11):
        if i and fallen: continue
        x = tip(i)[0]
        beam(m,IRON,(x,1.29,.05),tip(i),.056)
        m.box(IRON,x,.77,.56,.049,1,.043)
    if fallen:
        cable(m,(-.98,1.29,1.15),tip(10),1.25,.024)
    else:
        m.box('#65503a',-1.26,.48,.63,.73,.56,.48)
        m.box('#433526',-1.26,.72,.63,.77,.07,.52)
    return m


def chiller():
    m = Mesh()
    m.box('#a79f8e',0,0,.225,1.19,.78,.44)
    m.box('#554e43',.407,0,.454,.264,.688,.036)
    for j in range(8):
        m.box(ZINC,.407,.27-.078*j,.489,.26,.033,.03)
    for i in range(22):
        a,b = ((-.165+.309*cos(t*pi/11),.309*sin(t*pi/11),.459) for t in (i,i+1))
        m.face('#2b2b29',(-.165,0,.459),b,a)
        beam(m,IRON,a,b,.033,.025)
    for i in range(-5,6):
        x = sqrt(.309**2-(i*.052)**2)
        m.box('#7a786e',-.165,i*.052,.476,2*x,.014,.018)
    for x in (-.5,.5):
        m.box(IRON,x,-.42,.23,.043,.07,.58)
        beam(m,IRON,(x,-.425,.47),(x,-.79,0),.049)
    cable(m,(.59,-.26,.24),(.93,.23,-.04),.54,.051,'#70685b')
    return m


def shutter(rng):
    m = Mesh()
    m.box('#302c28',0,1.52,.037,3.6,3,.08)
    for x in (-1.81,1.81):
        m.box(IRON,x,1.54,.11,.136,3.1,.22)
    m.box('#655246',0,3.13,.18,3.89,.3,.47)
    for j in range(16):
        y = 2.9-j*.16
        skew = max(j-7,0)/8
        m.box('#4e504a',0,y,.11,3.53,.15,.054)
        p = (-1.77,y+.057,.15)
        for k in range(4):
            st = (k+1)%4
            q=(-.89+k*.88,y+.057-skew*st*.138,.17+skew*st*rng.uniform(.11,.18))
            beam(m, '#777b70' if j>1 else RUST, p,q,.092,.033)
            p=q
    return m


def pipework(vent):
    m = Mesh()
    for x,w in ((0,.109),(.203,.052)):
        m.box('#685844',x,0,.115,w,5.96,w)
        for i in (-1,0,1):
            m.box(IRON,x,i*2.51,.067,w+.04,.087,.25)
    if vent:
        m.box('#816a4b',.41,-.63,.163,.65,.95,.32)
        for i in range(4):
            m.box(TAR,.39,-.36-i*.057,.332,.455,.031,.039)
        m.box('#ad8638',.41,-.849,.326,.25,.148,.016)
    return m


def wire_truss(span, depth, rng):
    m = Mesh()
    points = []
    n = round(span/2.4)
    for i in range(n+1):
        x = span*(i/n-.5)
        y = -depth+rng.uniform(-.018,.018)
        points.append(((x,0,.05),(x,y,.09)))
    for i,(top,bot) in enumerate(points):
        m.box(RUST,top[0],-depth/2,.063,.085,depth,.08)
        if i:
            a,b = points[i-1]
            beam(m,IRON,a,top,.124,.184)
            beam(m,'#725040',b,bot,.148,.128)
            beam(m,'#845438',a if i%2 else b,bot if i%2 else top,.093)
        if i and i%5==0:
            m.box('#373131',bot[0],bot[1]-.119,.08,.81,.205,.335)
            m.box('#95714a',bot[0],bot[1]-.221,.08,.62,.037,.291)
    cable(m,points[0][1],points[-1][1],.091*span,.042,count=12)
    return m


def attic(rng, burned):
    """Demolished rooftop room, open on one side. Origin is on its floor."""
    m = Mesh()
    mortar = '#72695d' if burned else '#aba394'
    m.box(CHAR,0,.065,0,6.13,.15,4.37)
    m.box(mortar,0,1.35,-2,6.07,2.7,.26)
    m.box(mortar,-2.89,1.55,0,.28,3.1,4.16)
    for x in (-2.83, .22, 2.79):
        m.box('#736657',x,1.49,-1.805,.22,2.98,.25)
        m.box('#7d6e5e',x,1.48,1.86,.3,2.96,.3)
    # Crumbling stepped masonry between the surviving supports.
    for i in range(12):
        n = max(1,int(13-i+rng.uniform(-2,1)))
        for j in range(n):
            col = rng.choice(('#85624d','#6f4c3a','#8b6859','#a78472','#99705c'))
            m.box(col,-2.81+.395*j+.19*(i%2),.24+.189*i,2.03,.388,.18,.229)
    for x in (-1.74, .95):
        m.box('#44352e',x,1.01,-1.815,1.15,2,.05)
        m.box('#302924',x,1.1,-1.759,.97,1.96,.093)
        m.box('#715643',x,2.07,-1.786,1.24,.124,.19)
    for x in (-2.86,.22,2.79):
        beam(m,IRON,(x,2.92,-2.15),(x,2.94,2.17),.196)
    for z in (-1.97,1.867):
        m.box('#5a4a3d',0,2.99,z,6.01,.17,.13)
    if burned:
        beam(m,'#5d493d',(-2.92,2.91,1.66),(-.06,.21,.43),.12,.24)
        beam(m,RUST,(.22,2.91,-1.61),(2.59,.15,1.8),.11,.15)
        cable(m,(-2.81,2.97,1.84),(2.73,2.98,1.88),2.05)
        for i in range(4):
            beam(m,IRON,(2.79,3,1.89),(2.82+rng.uniform(-.5,.5),3+rng.uniform(.32,1.16),
                                        1.89+rng.uniform(-.3,.3)),.046)
    # Torn, curling sheets still screwed to the surviving joist.
    step=.14
    for i in range(45):
        x = -3.03+step*i
        h = 3.09+(i%2)*.057
        if i<13 or i>36:
            t = 2.22 + rng.uniform(-.32,.08)
        else:
            t = min(2.24,max(-1.7, -1+abs(25-i)*.24+rng.uniform(-.62,.69)))
        fall = (.35+rng.random()*.47) if burned and 14<i<26 else 0
        pair = ((x,h,-2.13),(x,h-fall,t))
        if i:
            panel = last[0], pair[0], pair[1], last[1]
            m.face(rng.choice(('#615041','#6b5a47','#53483e')), *panel)
            m.face('#3c352e', *reversed(panel))
        last = pair
    return m


def eaves(rng):
    """Shikumen ridge, burnt clay tiles and split rafters."""
    m = Mesh()
    for x in (-3,-1.47,0,1.47,3):
        beam(m, '#473d32',(x,-.04,-4.25),(x,1.55,-.54),.135)
        beam(m, '#473d32',(x,1.55,-.54),(x,-.09,3.57),.135)
    m.box('#69483a',0,1.62,-.54,6.16,.142,.19)
    m.box(IRON,0,.042,3.51,6.12,.24,.143)
    for side in (1,-1):
        for i in range(55):
            x = -3+i/9
            low = rng.uniform(.31,.61) if side>0 and 16<i<24 else 1.
            y = 1.61+.066*(i%2)
            pair = ((x,y,-.54),(x,y-1.536*low,-.54+side*4.131*low))
            if i:
                p = last[0],pair[0],pair[1],last[1]
                m.face(rng.choice(('#894e39','#633e31','#734837','#714133')),*p)
                m.face('#402d25', *reversed(p))
            last=pair
    return m


def post(rng):
    """Delaminated concrete corner, edges exposing vertical ties."""
    m = Mesh()
    m.shapes.append({'m':pose(-.02,0,.075), 'size':[.7,2.94,.12]})
    for j in range(5):
        x = j*.124-.263
        a,b = rng.uniform(-1.7,-.4),rng.uniform(.6,1.71)
        m.face('#4d4438',(x,-.71,.022),(x-.11,b,.031),
               (x+.11,b-.24,.036),(x+.17,a,.032))
        m.box(RUST,x,0,.075,.036,2.94,.037)
        for end in (1,-1):
            y = end*rng.uniform(1.12,1.53)
            p = ((x-.16,1.69*end,-.06),(x-.064,y,.23),(x+.056,1.71*end,.11))
            m.face(MORTAR,*p)
            m.face('#7c6f59',*reversed(p))
    for k in range(7):
        m.box(BAR,-.02,-1.31+k*.45,.102,.71,.039,.036)
    return m


def gutter(rng):
    """Torn exterior edge of a transfer slab with bent galvanized guards."""
    m = Mesh()
    for i in range(17):
        x = (i-8)*.54
        y = rng.uniform(-.16,.09)
        p = (x,y,-.31)
        q = (x,y-.051,.23 if i<7 or i>13 else rng.uniform(-.48,-.24))
        r = (x,y-rng.uniform(.19,.68),q[2]+rng.uniform(-.1,.17))
        s = (x,-.74,-.25)
        if i:
            a,b,c,d = last
            m.face(MORTAR,a,p,q,b)
            m.face('#897462',b,q,r)
            m.face('#665549',b,r,c)
            m.face('#6e6457',c,r,s,d)
        last = p,q,r,s
    for i in range(7):
        x = -3.97+1.34*i
        sag = max(0,i-2)/3
        a = (x,-.28,-.13)
        b = (x,1.14-sag*sag*1.72,.85*sag)
        c = (x,.53-sag*sag*.92,.51*sag)
        beam(m,IRON,a,b,.066,solid=True)
        m.box('#51443b',x,-.23,-.055,.17,.44,.19)
        if i:
            beam(m,RUST,last[0],b,.083,solid=True)
            if i!=4:
                beam(m,IRON,last[1],c,.057,solid=True)
        last=b,c
    for i in range(8):
        x = -.6 + .38*i
        p=(x,-.28,-.41)
        j=(x,-.26,.64)
        beam(m,RUST,p,j,.038)
        beam(m,BAR,j,(x+rng.uniform(-.28,.21),rng.uniform(-1.31,-.51),.77),.038)
    cable(m,(-2,-.33,-.11),(3.72,-.32,-.17),1.63,.043)
    return m


class Quarter:
    def __init__(self,world):
        self.world=world
        self.colliders={}
        self.rng=Random(7064)
        self.parts={int(o['id'][-4:]):o for o in world['objects']
                    if o['id'].count('/')==1 and o['id'][-4:].isdigit()
                    and 'size' in o and o['shapes'] and not o.get('target')
                    and o['id'].split('/')[0] in {
                        'Shikumen','NorthBalcony','Hospital','Mill','Terminal','Site',
                        'BreachArcade','Mall','Park','WorksOffices','AmbulanceCourt','ProduceHall',
                        'Depot','PrintWorks','FishExchange','CustomsShed','WestParking','CinemaAnnex',
                        'PortDispatch','EmergencyWard','ShearedFloors','DyeHouse','MillApproach',
                        'FerryExchange','TextileRow','HotelCourt','NorthShops','LaneMarket','BaleExchange',
                    }}
        for key, mesh in (
                ('Window',bay(self.rng,'#554337',False,'#735743')),
                ('Casement',bay(self.rng,'#393839',True,'#bbac8d')),
                ('Frame',bay(self.rng,'#425251',True,'#686955')),
                ('Balcony',balcony(False)),('Drop',balcony(True)),('AC',chiller()),
                ('Pipes',pipework(False)),('Meter',pipework(True)),
                ('Truss',wire_truss(14,1.18,self.rng)), ('Shutter',shutter(self.rng)),
                ('Remnant',attic(self.rng,True)), ('Room',attic(self.rng,False)),
                ('Roof',eaves(self.rng)),('Post',post(self.rng)), ('Verge',gutter(self.rng))):
            self.register(key,mesh)

    def register(self,name,mesh):
        self.world['meshes']['Blocks/'+name] = mesh.data
        if mesh.shapes:
            self.colliders[name]=mesh.shapes

    def put(self,name,x,y,z,yaw=0,tilt=0,anchor=IDENTITY,mat='detail'):
        objs=self.world['objects']
        m=compose(anchor,pose(x,y,z,yaw,tilt))
        objs.append({'id':'Blocks/'+name+'_'+str(len(objs)), 'mesh':'Blocks/'+name,
                     'mat':mat,'m':m, 'layer':1, 'shapes':place_boxes(m,self.colliders.get(name,()))})

    def fracture(self):
        # Do not add the framing to the playable ramps. The low beams,
        # displaced floors and overhanging roofs use the original hulls.
        dropped={267,268,269,270,271,272,327,419,421,422,423,424,425,654,655,
                 657,658,659,727,729,792,793,794,820,822,831,835,836,839,840,841,842,
                 1172,1174,1176,1183,1326,1329,1332,1334,1335,1337,1338,1339,
                 1826,1828,1849,1930,2075,2553,2556,2674,2675,2688}
        tilted={2649,2650,2652,2654,2655,2656,2658,2659,2660,2661,2663}
        for i in sorted(dropped|tilted):
            o=self.parts[i]
            w,h,d=o.pop('size')
            rubble=h>=1.35 and o['m'][10]<3.5
            key='Spall'+str(i)
            color=o.pop('color')
            if color=='#646361': color='#877e70'
            self.register(key,plate((w,h,d),self.rng,color,rubble))
            o.update(mesh='Blocks/'+key,mat='concrete')
            if i in tilted:
                self.put('Verge',-w/2+7.2,h/2,d/2-.46,anchor=o['m'])
                if i<2660:
                    self.put('Verge',-w/2+.59,h/2,6.7,-90,anchor=o['m'])
                # Broken partitions between slab and the glass core.
                for j in (0,1,2):
                    if self.rng.random()<.36:continue
                    x = -w/2+3.8+3.7*j
                    self.put('Frame',x,h/2,d/2-1.21,anchor=o['m'])
                if i in (2655,2659,2663):
                    self.put('Remnant',-w/2+4.43,h/2,d/2-4.03,anchor=o['m'])
            if i in (267,419,655,792,820,836,840,1326,1338,2553,2556,2674,2688):
                self.put('Verge',-w/2+.55,h/2,.55,-90,anchor=o['m'])
                if d>19:
                    self.put('Verge',w/2-.72,h/2,4.56,90,anchor=o['m'])
        for i in (2648,2689,2692,2693,819,821,1403):
            self.parts[i]['finish'] = 'office' if i in (2648,821,2693) else 'jade'

    def wall(self,index,yaw,base,bays,rows=1,offset=0,home=False):
        """Lay out fixed-pitch window frames on an oriented support surface."""
        o=self.parts[index]
        w,h,d=o['size']
        side = abs(yaw)==90
        thick = w if side else d
        anchor=compose(o['m'],pose(0,-h/2,0,yaw))
        for row in range(rows):
            y=base+row*3.6
            for j in range(bays):
                x=offset+3.72*(j-(bays-1)*.5)
                a=self.rng.random()
                if a<.14 and bays>2: continue
                key='Window' if a>.59 else ('Casement' if home else 'Frame')
                self.put(key,x,y,thick/2,anchor=anchor)
                if home and a<.36 and base>=2.5:
                    self.put('Balcony' if a>.24 else 'Drop',x,y,thick/2+.1,anchor=anchor)
                elif .73<a<.91:
                    self.put('AC',x-1.04,y+.45,thick/2+.44,tilt=-8 if a<.78 else 0,anchor=anchor)
        if h>=6 and .5*(d if side else w)-1.86*bays>1.03:
            self.put('Pipes',offset+1.86*bays+.2,3,thick/2,anchor=anchor)


    def highrise(self):
        # A floor wraps the back wall with a suspended ceiling and services.
        # The missing outer corner shows rooms, columns and the torn slab
        # underneath rather than a black mark painted across the facade.
        rng=self.rng
        self.register('Cap',plate((11.66,.51,4.16),rng,'#bdb4a4',False))
        for style in range(3):
            m=plate((11.66,.46,4.16),rng,'#bdb4a4',False)
            for x in (-4.57,-.67,3.23):
                m.box('#907f6e',x,1.95,-1.13,.35,3.9,.47)
                if x<0 or style==2:
                    m.box('#676863',x,1.92,.01,.15,3.69,2.85)
            m.box('#34322f',0,1.87,-1.84,11.12,3.625,.27)
            m.box('#453c37',0,3.61,-.23,10.92,.22,.4)
            for x in (-4.61,-1.01,2.71):
                m.box('#897a68',x,1.96,1.36,.32,3.77,.285)
                if rng.random()>.41:
                    m.box('#63524a',x+1.6,1.01,-1.53,1.91,1.75,.41)
                    for t in range(4):
                        m.box('#3e352e',x+1.6,.56+.4*t,-1.31,1.9,.06,.07)
            for j in range(10):
                u = j*1.13-5.24
                drop=1.-abs(j-4)/6
                beam(m,IRON,(u,3.72,.5),(u+.2*style,3.76-drop*rng.uniform(.13,1.7),
                                         1.88+drop*.67),.094)
            p=(.354,3.67,.86)
            for i in range(12):
                q=(p[0]+.18,p[1]-.27,p[2]+rng.uniform(-.17,.43))
                beam(m,'#655041',p,q,.064)
                p=q
            if style==0:
                beam(m,'#594539',(-1.21,.25,.17),(3.28,3.71,1.51),.18,.25)
                beam(m,TAR,(-4.64,3.66,1.61),(-1.39,.23,.61),.15,.18)
            elif style==1:
                cable(m,(-3.74,3.73,1.42),(.34,3.73,1.41),2.03,.037)
            else:
                beam(m,'#795e4e',(-4.58,.23,1.21),(3.66,3.64,1.8),.22,.28)
            self.register('Floor'+str(style),m)
        for i,yaw,rows,base,bays in (
            (795,0,4,42,3), (819,0,4,4,3), (783,0,3,1,2), (2680,0,4,2,2),
            (2683,0,5,3,1), (2692,0,12,0,1), (2693,0,8,18,1),
            (2621,90,4,3,2), (1398,0,6,8,2), (1359,180,4,4,2),
            (321,-90,4,2,2), (492,-90,3,1,2), (1346,0,3,4,3),
            (1414,180,7,24,2), (2557,180,3,0,2), (1394,-90,3,0,1)):
            o=self.parts[i]
            w,h,d=o['size']
            thick=w if abs(yaw)==90 else d
            anchor=compose(o['m'], pose(0,-h/2,0,yaw))
            for n in range(bays):
                offset=(n-(bays-1)*.5)*11.18
                for r in range(rows):
                    y = base+3.8*r
                    self.put('Floor'+str(rng.randrange(3)),offset,y,thick/2+1.73,anchor=anchor)
                    for k in (-1,0,1):
                        if rng.random()<.48 and not (r==1 and n==0):
                            self.put(rng.choice(('Casement','Frame','Window')),offset+3.7*k,
                                     y+.22,thick/2+3.1,anchor=anchor)
                    if rng.random()<.22:
                        self.put('Verge',offset,y+.22,thick/2+3.76,anchor=anchor)
                # A broken cap and its guard rail are supported by the last
                # row of columns, not by the window frame below.
                self.put('Cap',offset,base+rows*3.8,thick/2+1.73,anchor=anchor)
                self.put('Verge',offset,base+rows*3.8,thick/2+3.55,anchor=anchor)

    def pharmacy(self):
        # The pharmacy doorway and the player-facing end of its signs stay open.
        # The shell over it draws the eye to the building rather than the sign.
        self.put('Remnant',13.01,4.8,-261.83,-90)
        self.put('Room',13.13,4.8,-255.88,-90)
        self.put('Verge',11.46,4.8,-261.71,-90)
        self.put('AC',10.99,5.54,-257.38,-90,4)
        self.put('Meter',11.01,3.,-267.4,-90)
        self.wall(1846,-90,3.94,4,1)
        self.wall(1847,-90,.52,2)
        self.wall(1847,0,.43,3)
        self.wall(1829,0,.64,3)
        self.wall(1830,0,.54,3)
        self.put('Remnant',20.2,13,-274.89,-90)
        self.put('Verge',17.08,12.65,-272.5,-90)
        self.put('Room',-47.13,11,-269.33)
        self.put('Shutter',-39.35,.05,-258.99)
        # Tie the cables along the street face to the surviving corner posts.
        # Use world axes here. The attic kits above have already turned 90°.
        m=Mesh()
        for x,left,right in ((.25,-5.15,.47),(.37,.8,6.42)):
            m.box(IRON,x-.26,2.62,left,.68,.14,.21)
            m.box(IRON,x-.26,.72,right,.68,.13,.21)
            for t in range(3):
                d=x-.52+t*.066
                cable(m,(d,2.62,left),(d,.72,right),.92+.24*t,.026)
        beam(m,TAR,(.36,.21,6.42),(.27,3.37,6.42),.17)
        beam(m,RUST,(.27,3.34,6.42),(-.04,3.07,4.56),.11)
        self.register('Hook',m)
        self.put('Hook',10.9,4.57,-259.51)
        # Exposed top floor of the urgent care wing.
        self.put('Remnant',-20.23,18,-359.7,180)
        self.wall(1810,180,.71,2)
        self.wall(1810,-90,.83,2)
        self.wall(1818,180,1.06,1,2)
        self.wall(1818,-90,3.21,3,2)
        self.put('Verge',-22.,12.04,-362.87,180)
        self.wall(1815,0,1.08,2,2)
        self.wall(1816,0,1.24,1)
        self.wall(1824,-90,4.84,7)
        self.put('Room',-10.78,12,-408.6)
        self.put('Remnant',-4.84,12,-408.64)
        self.put('Verge',-7.4,11.93,-405.)
        self.put('Post',-44.,2.69,-411.98)
        self.put('Meter',-43.02,2.56,-413.15,90)
        self.put('Verge',-1.0,5.99,-405.08,tilt=1.52)
        self.put('Truss',-37.,5.56,-422.86)
        self.put('Truss',-9.,5.57,-422.86)
        self.put('Frame',-10.27,6.,-412.9,90)
        self.wall(1863,-90,.89,2,2)
        self.put('Shutter',-2.07,.08,-417.)
        self.put('Shutter',3.26,.06,-417.)
        self.put('AC',-4.62,4.33,-417.06,tilt=-7)
        self.put('Pipes',-10.43,2.93,-416.01)
        self.put('Verge',-45.4,5.98,-410.17)

    def lilong(self):
        # Clay-tiled rows face across a service alley. Original ground-floor
        # shutters and doorways have already been placed by evac_districts.
        for idx,yaw,count,x0 in ((226,0,3,-343.),(227,0,3,-324.8),(250,180,5,-341.3),
                                 (248,180,6,-385.2),(246,180,5,-423.4),(230,0,2,-389.)):
            obj=self.parts[idx]
            y=obj['m'][10]+.5*obj['size'][1]
            z=obj['m'][11]+(1 if yaw==0 else -1)*(obj['size'][2]/2-3.18)
            for k in range(count):
                self.put('Roof',x0+6.016*k,y,z,yaw)
        for idx,yaw,n in ((246,180,7),(248,180,9),(230,0,4),(232,0,4),(244,180,5),
                          (214,0,9),(220,0,9),(223,0,9),(241,90,7),(237,180,8)):
            self.wall(idx,yaw,3.74,n,home=True)
        self.wall(250,180,3.62,3,offset=-8.61,home=True)
        self.wall(227,0,3.61,4,home=True)
        for x,y,z,yaw in ((-344.31,3.72,-467.,0),(-329.66,4.08,-467.,0),
                          (-338.56,3.9,-453.,180),(-319.2,3.83,-453.,180)):
            self.put('AC',x,y,z,yaw,self.rng.uniform(-11,6))
        for x,z,yaw in ((-344.33,-453.,180),(-331.72,-453.,180),(-345.53,-467.,0),(-333.79,-467.,0)):
            self.put('Meter',x,3.,z,yaw)
        self.put('Drop',-339.07,3.2,-467.,0)
        self.put('Balcony',-328.34,3.29,-453.1,180)
        self.put('Remnant',-333.08,9,-472.)
        self.put('Remnant',-320.11,11,-451.,180)

    def factory(self):
        # Textile mill, freight shed and loading gallery.
        self.wall(400,0,7.14,18,2)
        self.wall(409,-90,6.71,3,2)
        for x in (-336.,-322.,-308.,-294.,-280.,-266.):
            self.put('Truss',x,13.95,-284.17)
            self.put('Truss',x,13.95,-295.)
        for x in (-325.,-319.,-313.,-307.,-301.,-295.,-289.):
            self.put('Room' if x<-310 else 'Remnant',x,18.,-287.)
        for x,z in ((-322.,-278.),(-280.,-288.)):
            self.put('Post',x,9.38,z)
            self.put('Pipes',x+.66,9.01,z)
        self.put('Verge',-302.56,6,-267.97)
        self.put('Verge',-289.,6,-267.94)
        for idx in (591,592,633,634):
            self.wall(idx,-90,8.45,4)
            o=self.parts[idx]
            for offset in (-4.09,0,4.09):
                self.put('Shutter',o['m'][9]-1,.043,o['m'][11]+offset,-90)
        self.put('Meter',-315.,3.08,-115.6,-90)
        self.put('Meter',-315.,3.08,-96.44,-90)
        self.put('Post',-315.,4.94,-116.43,-90)
        self.put('Post',-315.,5.07,-95.63,-90)
        self.put('Post',-308.,7.05,-114.54,-90)
        self.put('Post',-308.,6.91,-97.42,-90)
        self.put('Truss',-308.05,10.11,-106.,-90)
        self.put('Truss',-294.05,10.16,-106.,-90)
        self.put('Pipes',-308.,4.9,-116.63,-90)
        self.put('Pipes',-308.,4.92,-95.47,-90)
        self.wall(594,-90,.78,4)
        self.put('Shutter',-320.33,0,-92.,180)
        self.put('Shutter',-324.3,0,-92.,180)
        self.put('Pipes',-316.16,2.5,-92.,180)
        # Customs passage and printing plant.
        self.wall(2290,180,6.75,1,2)
        self.wall(2275,0,6.81,2,2)
        self.wall(2290,-90,7.26,3)
        self.put('Post',-148.98,8.98,-102.)
        self.put('Meter',-149.75,9,-101.98)
        self.put('AC',-150.13,10.48,-93.,180,-6.)
        self.put('Post',-138.,9.25,-94.,-90)
        self.put('Verge',-142.,14,-93.03)
        self.put('Verge',-142.,14,-103.99,180)
        self.put('Verge',285.,20.,-338.01)
        self.put('Truss',283.,18.93,-339.43)
        self.wall(1966,0,1.32,1)
        self.wall(1962,0,12.61,2)
        self.put('Pipes',274.,8.,-340.44,90)
        self.put('Post',272.5,5.91,-339.)
        self.put('Post',289.,9.26,-320.42,-90)
        self.put('Verge',276.,12,-335.97)
        self.put('Remnant',285.,20,-340.48)


    def concourse(self):
        # Fallen retail mezzanine. The moulding and ribs of the ceiling
        # are modelled from below as that's the angle seen by pedestrians.
        m=Mesh()
        for x in (-4.86,4.86):
            m.box('#52463d',x,.005,0,.51,.45,27.53)
            m.box('#735646',x,.39,0,.23,.7,27.5)
            m.box('#755641',x,-.82,0,.27,.24,26.41)
        for x in (-4.54,-2.92,1.91,4.34):
            m.box(IRON,x,-.798,0,.27,.27,26.61)
            m.box('#a08b6d',x,-.974,0,.38,.13,26.66)
        for j in range(10):
            z=j*2.69-12.04
            m.box('#544940',0,-.789,z,9.39,.28,.21)
            if j not in (3,4,7):
                m.box('#86765f',-.49,-.89,z+.14,4.56,.29,.49)
                m.box('#635344',-.49,-1.05,z+.14,4.39,.049,.4)
        for x in (-2.84,-2.71,4.12):
            m.box(IRON,x,-1.13,0,.077,.13,25.98)
            cable(m,(x,-1.17,-8),(x,-1.17,2),self.rng.uniform(1.8,3.08),.046)
        for x in (-2.77,-.38,1.81):
            beam(m,'#6e5d4c',(x,-.87,-3.83),(x+.52,-3.18,-1.1),.097)
        self.register('Soffit',m)
        self.put('Soffit',0,0,0,anchor=self.parts[1338]['m'])
        self.put('Post',262.07,2.04,-225.98,180)
        self.put('Post',264.,2.31,-224.08,90)
        self.put('Verge',276.,3,-221.02,180)
        for x in (255.,269.,283.,297.):
            self.put('Truss',x,5.41,-190.27,180)
        self.wall(1263,180,5.47,11,2)
        for x in (284.,290.11,296.21,302.3):
            self.put('Remnant' if x<292 else 'Room',x,24,-190.34,180)
        # Station gate. Pipes turn around the four end piers, clear of the
        # entry net, lettering, searchlight bases and the balcony viewpoints.
        for side in (-1,1):
            self.put('Meter',side*21,3.68,-99.54,90*side)
            self.put('Post',side*20.61,4.74,-101.02,180)
            self.put('Pipes',side*17,4.67,-99.84,-90*side)
            self.put('Post',side*34.28,3.58,-96.01,180)
            self.put('Truss',side*27.7,8.63,-95.8,180,tilt=side*8.1)
            self.put('Pipes',side*34.,3.2,-96.,180)
            self.put('Post',side*18.67,5.39,-87.99,180)
        self.wall(2550,90,1.42,5,2)
        self.wall(2552,-90,1.42,5,2)
        self.wall(2550,180,.86,2,2)
        self.wall(2552,180,.86,2,2)
        self.put('Remnant',-32.,24,-72.,90)
        self.put('Room',32.,24,-71.,-90)
        self.put('Remnant',32.,24,-77.,-90)
        self.put('Truss',-23.,18.12,-79.94,180,tilt=14.1)

    def harbour(self):
        for i,yaw,bays in ((2401,0,2),(2403,0,2),(2402,0,1),(2434,180,3),
                           (2423,-90,2),(2439,-90,3),(2045,180,1),(2044,180,2),
                           (2048,90,2),(2093,90,3),(2095,90,3),(2045,-90,3),
                           (1800,-90,2),(1799,-90,3),(1798,0,2)):
            self.wall(i,yaw,min(self.parts[i]['size'][1]-3.39,4.51),bays)
        self.put('AC',110.,4.15,-247.57,-90,-5)
        self.put('AC',112.58,3.26,-245.,0,11)
        self.put('Meter',117.34,3,-245.)
        self.put('Meter',118.41,3,-227.,180)
        self.put('Shutter',113.8,0,-245.)
        self.put('Shutter',126.07,0,-245.)
        self.put('Post',110.,6.06,-248.75,-90)
        self.put('Verge',131.,11.95,-244.)
        self.put('Verge',144.,11.89,-244.)
        self.put('Remnant',112.01,9,-247.66)
        self.put('Room',116.71,6,-224.71,180)
        self.put('Verge',243.95,12.3,-137.23,90)
        self.put('Pipes',244.,9.44,-113.51,90)
        self.put('Post',244.,9.3,-121.81,90)
        self.put('AC',244.,12.94,-121.87,90,-4)
        self.put('Remnant',241.23,23,-118.45,90)
        self.put('Room',270.32,9.,-85.39,90)
        self.put('Remnant',270.06,3.,-91.43,90)
        self.put('Post',281.73,2.01,-390.01)
        self.put('Pipes',292.01,3,-386.,-90)
        self.put('Verge',288.,4.,-390.)
        self.put('Remnant',288.7,4.,-393.9)
        self.put('Verge',279.,13.12,-413.49)
        self.put('Verge',301.,12.07,-413.56)
        for x in (264.,278.,292.,306.):
            self.put('Truss',x,10.,-414.7)

    def park(self):
        # The sunken garden's broken tram canopy, seated on the concrete rim.
        # Slumped rafters and folded tin break the skyline behind the tent.
        rng=self.rng
        m=Mesh()
        def line(x,z):
            sag = max(0,4.3-abs(x))*.49
            return (x, 4.08 + z*.21 - sag + .16*sin(x) + .36*sin(.44*x), z)
        for x in (-9,-4.5,0,4.5,9):
            tip=line(x,0)
            m.box('#564934',x,tip[1]/2,0,.17,tip[1],.18,solid=True)
            m.box('#5b5a4a',x,.13,0,.4,.31,.37,solid=True)
            for side in (-1,1):
                beam(m,RUST,(x,tip[1]-.96,0),line(x,side*1.56),.114,solid=True)
                beam(m,IRON,tip,line(x,side*1.77),.137)
            for y in (.49,.62):
                m.box('#a97f3f',x,y,0,.185,.061,.198)
        for z in (-1.67,.0,1.67):
            for j in range(8):
                x=2.25*j-9
                if z>1 and j==4:
                    beam(m,'#704833',line(x,z),(x+1.1,.42,z+.44),.11,solid=True)
                    continue
                beam(m,'#695340',line(x,z),line(x+2.25,z),.11,.14)
        for i in range(135):
            x=(i-67)*.14
            def edge(z):
                _,y,_=line(x,z)
                return (x,y+.061+.074*(i%2),z)
            torn=max(0,1-abs(x-1.18)*.43)
            back=edge(-1.73)
            front=edge(1.77-(.14+2.7*torn)*rng.random())
            if i:
                shade=rng.choice(('#7d7160','#6c6f60','#736252','#765547'))
                corners=pair[0],back,front,pair[1]
                m.face(shade,*corners)
                m.face('#4f493a',*reversed(corners))
            pair=back,front
        cable(m,line(-9,1.66),line(0,1.66),1.19,.035)
        cable(m,line(-9,1.66),line(4.5,1.66),1.32,.037)
        cable(m,line(0,-1.66),line(9,-1.66),1.16,.041)
        self.register('Canopy',m)
        self.put('Canopy',317.42,1.05,-120.5,180)
        self.put('Canopy',297.92,1.05,-59.47)
        self.put('Canopy',343.51,1.05,-90.13,-90)
        # Rigging of a second canopy sheared from the far end of the promenade.
        m=Mesh()
        for i in range(9):
            x=i*2.64
            h=1.42+1.3*abs(sin(i*.41))
            m.box('#4e453c',x,h/2,0,.114,h,.114,solid=True)
            p=(x,h,0)
            if i:
                beam(m,RUST,prev,p,.11,solid=True)
                cable(m,(prev[0],prev[1]-.26,0),(x,h-.26,0),.51)
                if i in (1,2,6,7):
                    for k in range(7):
                        a=prev[0]+.38*k
                        beam(m,'#665545',(a,.022,0),(a-.25,h-.31,.03),.054,solid=True)
            prev=p
        self.register('GardenFence',m)
        self.put('GardenFence',310.33,1.05,-59.51)
        self.put('GardenFence',280.51,1.05,-66.41,90)
        self.put('GardenFence',280.51,1.05,-92.,90)
        self.put('GardenFence',343.5,1.05,-99.51,90)
        self.put('Verge',398.,6.,-101.,180)
        self.wall(1460,-90,1.72,8)
        self.wall(1461,-90,1.73,5)
        self.wall(1460,180,1.54,5)

    def overlook(self):
        # Tie the previously free edges of the hanging facade to one another,
        # running the metal and service lines in the leaning tower's frame.
        rng=self.rng
        m=Mesh()
        for x in (-12.18,-9.21,-4.7,6.91,9.61,12.53):
            p=(x,.11,10.94)
            for j in range(1,10):
                z=10.94
                a=(x+.11*sin(j),6*j-.03,z)
                if rng.random()<.18:
                    beam(m,IRON,p,(x+.94,p[1]+2.46,13.13),.17,.21)
                    beam(m,RUST,(x-.61,a[1]-1.05,11.38),a,.13,.19)
                else:
                    beam(m,'#57595a',p,a,.183,.22)
                    if rng.random()<.28:
                        cable(m,p,a,2.7,.044)
                p=a
        for j in (1,2,4,6,8):
            y = j*6
            for k in range(7):
                x = -.41-1.56*k
                a=(x,y,11.82)
                b=(x+1.53,y,11.81)
                mid=(x+.79,y-rng.uniform(.56,2.15),12.393)
                m.face('#485659',a,b,mid)
                m.face('#313935',b,a,mid)
                beam(m,IRON,a,(x-.28,y-rng.uniform(.62,2.73),12.53),.081)
            cable(m,(-13.,y,11.5),(-4.11,y,11.5),3.34,.046)
            cable(m,(-7.98,y,11.6),(4.13,y,11.6),4.27,.042)
        self.register('Ribs',m)
        self.put('Ribs',0,0,0,anchor=self.parts[2649]['m'])
        self.wall(2670,0,4.24,3)
        self.wall(2670,-90,.66,5,2)
        self.wall(2672,-90,2.24,2,3)
        self.wall(2673,-90,1.52,2)
        self.wall(2669,-90,2.16,2,13)
        self.put('Remnant',53.,8,-194.54)
        self.put('Room',47.,8,-194.54)
        self.put('Verge',49.,8.,-190.)
        self.put('Post',44.,3.83,-192.46,-90)
        self.put('Post',31.,2.06,-185.)

        # The last strip of split flashing on the outer lip of the parapet.
        # Keep the centre below the player's line of sight.
        m=Mesh()
        for i in range(6):
            x=-2.35+i*.94
            m.box('#716c5f',x,.014,0,.927,.027,.57)
            m.box('#938678',x,.022,-.266,.913,.033,.036)
            for j in (-1,1):
                for side in (-1,1):
                    m.box('#38312a',x+j*.393,.042,side*.172,.042,.024,.041)
            for k in range(19):
                a=x+rng.uniform(-.4,.4)
                b=rng.uniform(-.19,.19)
                u=rng.uniform(.006,.053)
                y=.029+rng.random()*.004
                m.face(rng.choice(('#625446','#8b826e','#483827','#434c43')),(a,y,b),
                       (a+u,y,b-u*.38),(a+.78*u,y+.003,b+.45*u),(a+.15*u,y,b+u*.56))
        for j in range(7):
            x=-1.43-j*.114
            elbow=(x,.068+rng.uniform(-.017,.048),-.17)
            beam(m,IRON,(x,.014,-.155),elbow,.019)
            beam(m,'#73543c',elbow,(x-.09,.023+rng.uniform(-.08,.047),-.38),.019)
        beam(m,RUST,(-2.22,.107,-.23),(-1.37,.038,-.174),.033,.039)
        cable(m,(-1.44,.083,-.19),(-2.21,.03,-.14),.047,.013)
        self.register('Lintel',m)
        self.put('Lintel',0,9.938,-102.64)


def dress_blocks(world):
    quarter=Quarter(world)
    quarter.fracture()
    quarter.highrise()
    quarter.pharmacy()
    quarter.lilong()
    quarter.factory()
    quarter.concourse()
    quarter.harbour()
    quarter.park()
    quarter.overlook()

