"""Passenger cars. Metres, +Y up, -Z towards the headlamps.

A shared section layout keeps the wheel wells, window openings and boot lid
on the original collision proxies. Finish and damage vary between models.
"""

from math import copysign, cos, exp, hypot, pi, sin, tau
from random import Random

from boulevard import Mesh
from evac_annex import hull, pose
from export_world import compose, point


INK = "#1b1c1b"
RUBBER = "#2b2a28"
DARK = "#383733"
IRON = "#62615c"
RIM = "#99978c"
CHROME = "#c6c5b9"
BLUE = "#324855"
LAMP = "#dfd8b9"
RED = "#a32921"
AXLES = (-1.392, 1.372)


def mix(a, b, t):
    return a + (b-a)*t


def shade(color, level):
    return "#" + "".join(f"{min(255,round(int(color[i:i+2],16)*level)):02x}" for i in (1,3,5))


def delta(a, b):
    return tuple(x-y for x,y in zip(a,b))


def cross(a, b):
    x,y,z = a
    u,v,w = b
    return y*w-z*v, z*u-x*w, x*v-y*u


def unit(a):
    length = hypot(*a)
    return tuple(x/length for x in a)


class Coachwork(dict):
    """Assembly notes are Python-only. The inspection build exports a single mesh."""
    def __init__(self, data):
        super().__init__(data)
        self.parts = {}


class Panels(Mesh):
    """Orient mirrored panels in the renderer's clockwise convention."""
    def __init__(self):
        super().__init__()
        self.data = Coachwork(self.data)

    def mark(self, start, part):
        # Tags follow triangle indices through paint damage and vertex deformation.
        for i in range(start, len(self.data['c'])):
            self.data.parts[i] = part

    def panel(self, normal, color, *p):
        n = cross(delta(p[2],p[0]),delta(p[1],p[0]))
        self.face(color, *(p if sum(u*v for u,v in zip(n,normal))>=0 else reversed(p)))

    def strip(self, normal, color, a, b):
        for i in range(1,len(a)):
            self.panel(normal,color,a[i-1],a[i],b[i],b[i-1])

    def pipe(self, color, a, b, r, n=6):
        axis = unit(delta(b,a))
        u = unit(cross(axis,(0,1,0) if abs(axis[1])<.95 else (1,0,0)))
        v = cross(axis,u)
        rings = []
        for origin in (a,b):
            rings.append([tuple(c+r*(x*cos(tau*i/n)+y*sin(tau*i/n))
                                for c,x,y in zip(origin,u,v)) for i in range(n)])
        self.join(color,*rings)
        self.face(color,*rings[0])
        self.face(color,*reversed(rings[1]))


def wheel(mesh, side, z, style, flat, rolled):
    n = 20
    def rim(r, x):
        return [(side*x,max(0.,(.285 if flat else .33)+r*cos(i*tau/n)),z+side*r*sin(i*tau/n))
                for i in range(n)]

    prev = rim(.281,.68)
    mesh.face(DARK,*prev)
    for r,x,color in [(.33,.709,RUBBER),(.33,.869,RUBBER),(.314,.897,DARK),
                      (.275,.913,RUBBER),(.218,.91,RUBBER),(.209,.916,RIM),
                      (.193,.921,CHROME),(.184,.873,IRON)]:
        ring = rim(r,x)
        mesh.join(color,prev,ring)
        prev = ring
    mesh.face(INK,*reversed(prev))
    for i in range(0,n,4):
        # Recessed split spokes or a broader steel wheel.
        def spoke(index,r,x):
            a = (index+i)*tau/n
            return side*x, (.285 if flat else .33)+r*cos(a), z+side*r*sin(a)
        for j in ((-1,1) if style else (1,)):
            a,b = (.32,1.04) if style else (-.61,.61)
            mesh.panel((side,0,0),RIM if j>0 else IRON,spoke(0,.052,.932),spoke(j*a,.204,.918),
                       spoke(j*b,.204,.919),spoke(j*.71,.054,.928))
            mesh.panel((side,0,0),CHROME,spoke(0,.052,.933),spoke(j*a,.201,.921),
                       spoke(j*(a+.15),.201,.921),spoke(.14*j,.055,.933))
        mesh.panel((side,0,0),RUBBER,spoke(-.59,.037,.939),spoke(.59,.037,.939),
                   spoke(.41,.055,.939),spoke(-.41,.055,.939))
    mesh.join(IRON,rim(.067,.899),rim(.064,.936))
    mesh.face(RIM,*reversed(rim(.064,.936)))
    mesh.face(DARK,*reversed(rim(.031,.941)))
    if rolled:
        # Tread becomes visible across the full width when cars are on a side.
        for k in range(n):
            def tread(x,t):
                return side*x,.33+.332*cos(t*tau/n),z+side*.332*sin(t*tau/n)
            a,b,c,d = (tread(.716,k),tread(.861,k+.31),tread(.861,k+.46),tread(.716,k+.15))
            mesh.panel((0,a[1]-.33,a[2]-z),INK,a,b,c,d)


def underfloor(m):
    """Pressed floor pan, lateral arms, drive shafts and an offset exhaust."""
    m.box(DARK,0,.31,.05,1.325,.204,4.01)
    for s in (-1,1):
        m.box("#524e47",.57*s,.211,0,.079,.094,3.89)
        m.box("#483e34",.749*s,.214,0,.151,.138,1.899)
        m.box("#2c2c28",.44*s,.208,.648,.18,.053,.209)
        for j in range(6):
            m.box("#4f4b44",.69*s,.142,-.752+j*.301,.049,.023,.044)
        for x in (.3,.396,.479):
            m.box("#373631",s*x,.203,-.08,.043,.044,1.79)
        for z in AXLES:
            m.pipe(IRON,(s*.279,.245,z),(s*.797,.324,z),.056)
            for k in (-1,1):
                m.pipe(DARK,(s*.369,.187,z+.262*k),(s*.722,.218,z),.04)
    m.box("#262523",0,.212,-1.422,.96,.152,.353)
    m.box("#403a32",0,.191,-1.722,.989,.14,.301)
    for i in range(18):
        m.box(IRON,-.434+i*.05,.114,-1.737,.015,.028,.266)
    m.box(IRON,-.12,.19,-1.167,.541,.124,.57)
    for j in range(7):
        m.box("#43413e",-.111,.118,-1.39+j*.066,.407,.026,.025)
    m.box("#302e29",-.095,.19,1.049,.762,.104,.531)
    m.pipe("#55493d",(.22,.174,-1.62),(.161,.16,-.66),.038)
    m.pipe("#917560",(.161,.16,-.66),(.133,.161,-.278),.092,10)
    m.pipe("#634f40",(.133,.161,-.278),(.16,.167,.593),.041)
    m.pipe("#817769",(.16,.167,.593),(.467,.151,.994),.042)
    m.pipe("#76685a",(.467,.151,.994),(.467,.173,1.509),.04)
    m.pipe("#675d52",(.467,.18,1.49),(.47,.192,1.99),.125,10)
    m.pipe(IRON,(.47,.192,1.99),(.566,.216,2.273),.048,10)
    m.pipe(INK,(.566,.216,2.273),(.566,.216,2.28),.037,10)


def waist(z):
    return .945 + z*.031 - .108*max(0,-z-1.28)**2 - .031*max(0,z-1.45)**2


def width(z):
    return .922-.006*z*z-.178*(max(0,abs(z)-1.823)/.45)**2


def shoulder(z):
    return width(z)-.051


def flank(s,y,z,offset=0):
    top = waist(z)
    side = width(z) - .075*max(0.,(.39-y)/.259) - .017*max(0.,(.525-y)/.35)
    side -= .051*max(0.,(y-top+.174)/.174)
    return s*(side+offset),y,z


def fender(m,s,paint,taxi,open_door,rolled):
    # The lower silhouette follows two hollow arches, including the folded
    # edge of the wing and the dark liner behind the tyre.
    normal = (s,0,0)
    stations = [(-2.25,.209),(-2.209,.183),(-2.096,.158),(-1.951,.146)]
    for z in AXLES:
        arch = [(z-.397,.145)]
        arch.extend((z-.374*cos(j*pi/14), .332+.367*sin(j*pi/14)) for j in range(15))
        arch.append((z+.397,.145))
        stations.extend(arch)
        inner = [(s*.621,y,q) for q,y in arch]
        lip = [flank(s,y,q,.012) for q,y in arch]
        outer = [flank(s,y+.032,q+copysign(.02,q-z)) for q,y in arch]
        m.strip(normal,shade(paint,.86),lip,outer)
        m.panel(normal,INK,*inner)
        for j in range(1,len(arch)):
            q,y = arch[j]
            m.panel((0,.29-y,z-q),RUBBER,lip[j-1],lip[j],inner[j],inner[j-1])
        if z<0:
            stations.extend([(q,.142) for q in (-.9,-.67,-.48,-.31,-.07,.16,.2,.37,.56,.74,.91)])
    stations.extend([(1.892,.16),(2.08,.169),(2.212,.208),(2.25,.239)])
    rows = []
    for z,base in stations:
        top = waist(z)
        rows.append([flank(s,y,z) for y in (
            base, mix(base,top-.183,.18),mix(base,top-.183,.53),
            top-.183,top-.108,top-.047,top)])
    for i in range(1,len(rows)):
        if open_door and -.9 <= stations[i-1][0] and stations[i][0]<=.2:
            continue
        a,b = rows[i-1],rows[i]
        for j in range(1,len(a)):
            m.panel(normal,shade(paint,.74) if j==1 else paint,a[j-1],b[j-1],b[j],a[j])
        if stations[i][1]<.25 and stations[i-1][1]<.25:
            m.panel((0,-1,0),DARK,a[0],b[0],(s*.61,.18,b[0][2]),(s*.61,.18,a[0][2]))
    m.box(RUBBER,.815*s,.175,0,.123,.079,2.044)
    m.box(shade(paint,.75),.864*s,.211,0,.041,.048,1.951)

    def seam(color,pts,dz=0,dy=0):
        m.strip(normal,color,[flank(s,y,z,.019) for z,y in pts],
                [flank(s,y+dy,z+dz,.019) for z,y in pts])
    seam(INK,[(.191,.944),(.183,.791),(.172,.68),(.157,.529),(.14,.411),(.134,.369),(.12,.226)],.015)
    seam(INK,[(1.278,.981),(1.161,.697),(1.009,.482),(.959,.315),(.875,.228)],.012)
    if not open_door:
        seam(INK,[(-.889,.912),(-.899,.767),(-.913,.502),(-.907,.402),(-.906,.275),(-.853,.224)],.012)
    lo = .2 if open_door else -.866
    for y,dy,color in [(.232,.009,RIM),(.405,.016,shade(paint,.73)),(.424,.008,shade(paint,1.12))]:
        seam(color,[(lo,y),(.341,y+.012),(.924,y+.036)],dy=dy)
    for z in ((.936,) if open_door else (-.027,.936)):
        y = waist(z)-.148
        m.box(DARK,.916*s,y,z,.012,.049,.198)
        m.box(CHROME,.931*s,y+.012,z,.034,.027,.16)
    if taxi:
        seam("#19534e",[(lo,.553),(.294,.583),(.925,.611)],dy=.104)
        seam("#e7d2a4",[(lo,.659),(.293,.689),(.925,.717)],dy=.016)
    if not open_door and not rolled:
        m.pipe(INK,(s*.85,.942,-.756),(s*.984,1.011,-.81),.038)
        def mirror(z,w,h,x):
            return [(s*(x+w*cos(tau*i/10)),1.022+s*h*sin(tau*i/10),z) for i in range(10)]
        a,b,c = mirror(-.908,.057,.021,1.019),mirror(-.821,.132,.069,1.006),mirror(-.77,.118,.057,1.006)
        m.face(paint,*a)
        m.join(paint,a,b)
        m.join(INK,b,c)
        m.face(RIM,*reversed(c))


def smear(m,s,z):
    # A slipped print with a few narrow downward trails, following the door.
    rng = Random(178)
    def mark(color,*points,lift=.017):
        m.panel((s,0,0),color,*(flank(s,.735+y-.27*u,z+u+.27*y,lift) for u,y in points))
    mark("#601611",(-.047,.043),(.039,.057),(.055,-.011),(.034,-.05),(.012,-.042),
         (-.018,-.058),(-.046,-.039))
    for k,(x,y) in enumerate([(-.068,.112),(-.034,.137),(.006,.159),(.042,.143),(.096,.055)]):
        u,v = (-.042+k*.024,.044) if k<4 else (.042,-.018)
        for j in range(4):
            a,b = j*.25,j*.25+rng.uniform(.191,.261)
            x1,y1 = mix(u,x,a),mix(v,y,a)
            x2,y2 = mix(u,x,b),mix(v,y,b)
            r = rng.uniform(.007,.012)
            mark("#70221a",(x1-r,y1),(x2-r*.62,y2),(x2,y2+.004),(x2+.008,y2-.001),
                 (x1+r,y1),lift=.022)
        mark("#5e1a14",(u-.006,-.019),(u+.004,-.019),(u-.028,-.121-.051*(k%3)),lift=.019)
    for j in range(31):
        u,h,r = rng.uniform(-.118,.11),rng.uniform(-.182,.08),rng.uniform(.002,.007)
        mark("#601611",(u-r,h+r),(u+r,h),(u-r*.47,h-r*1.645),lift=.024)


def top_point(x,z):
    return (x*shoulder(z),waist(z)+.056*(1-x*x)+.018*exp(-((abs(x)-.765)*12)**2),z)


def deck(m,paint,opened,damage):
    # The front-impact versions have one buckled fender and bonnet. The
    # rear drain gutter stays exposed under a raised luggage lid.
    for front in (False,True):
        a = [-2.25,-2.184,-2.03,-1.86,-1.68,-1.51,-1.286,-1.113] if front else [1.586,1.73,1.956,2.15,2.25]
        if not front and opened:
            m.box(INK,0,.632,1.837,1.385,.039,.769)
            m.box(RUBBER,0,.767,1.595,1.197,.307,.042)
            for s in (-1,1):
                m.box(DARK,s*.582,.805,1.902,.063,.378,.638)
            m.box("#594c3a",-.187,.758,1.88,.574,.191,.387)
            for x in (-.3,-.062):
                m.box("#817560",x,.853,1.88,.065,.027,.396)
        for s in (-1,1):
            prev = None
            for z in a:
                def pt(u):
                    x,y,t = top_point(s*u,z)
                    if front and damage:
                        buckling = (1.15+s*.42)*exp(-((z+1.683+s*.062)*6.4)**2)
                        y += buckling*max(0,.24-u**4*.25)
                    return x,y,t
                row = [pt(u) for u in (0,.38,.683,.7,.755,.81,.937,1)]
                if prev:
                    for j in range(1,len(row)):
                        if opened and not front and j<3:
                            continue
                        color = INK if j==3 else paint
                        m.panel((0,1,0),color,row[j-1],row[j],prev[j],prev[j-1])
                prev = row
    if opened:
        for s in (-1,1):
            m.pipe(IRON,(s*.509,.845,1.927),(s*.498,1.43,1.776),.016)
        def lid(x,t,d=0):
            return .622*x,1.002+t*.545,1.596+.249*t+.022*(1-x*x)+d
        for u,v in [(-1,-.94),(-.94,-.517),(-.517,.517),(.517,.94),(.94,1)]:
            m.panel((0,1,-1),paint,lid(u,0),lid(v,0),lid(v,1),lid(u,1))
            m.panel((0,-1,1),DARK,lid(u,0,.032),lid(v,0,.032),lid(v,1,.032),lid(u,1,.032))
            m.panel((0,1,0),paint,lid(u,1),lid(v,1),lid(v,1,.032),lid(u,1,.032))
        for s in (-1,1):
            m.panel((s,0,0),paint,lid(s,0),lid(s,1),lid(s,1,.032),lid(s,0,.032))
            m.pipe(IRON,lid(s*.91,.9,.048),lid(s*.38,.19,.048),.017)

def cabin(m,paint,style,cracked,open_door,seed):
    rng = Random(77+seed)
    # Low notchback and longer touring roof use the same door sills.
    roof = [(-1.113,waist(-1.113),shoulder(-1.113)),(-.449,1.367,.697),
            (-.271,1.416,.682),(.175,1.436,.681),(.567,1.426,.677),
            (.989 if style else .823,1.378,.685),(1.586,waist(1.586),shoulder(1.586))]
    def surface(i,u,v):
        (a,h,w),(b,k,l) = roof[i:i+2]
        x = u*mix(w,l,v)
        z = mix(a,b,v)
        crown = (.056 if i==0 else .046) if i!=5 else .051
        y = mix(h,k,v)+crown*(1-u*u)+.018*exp(-((abs(u)-.765)*12)**2)*(
            1-v if i==0 else v if i==5 else 0)
        return x,y,z

    cuts = (-1,-.951,-.937,-.754,-.53,-.25,0,.25,.53,.754,.937,.951,1)
    for i in range(6):
        glass = i in (0,5)
        vs = [0,.046,.073,.49,.91,.943,1] if glass else [0,1]
        for j,(a,b) in enumerate(zip(vs,vs[1:])):
            for k,(u,t) in enumerate(zip(cuts,cuts[1:])):
                tint = paint
                if glass and 0<j<5 and 0<k<11:
                    tint = INK if j in (1,4) or k in (1,10) else BLUE
                pts = surface(i,u,a),surface(i,t,a),surface(i,t,b),surface(i,u,b)
                start = len(m.data['c'])
                m.panel((0,1,0),tint,*pts)
                if cracked:
                    m.panel((0,-1,0),DARK if not glass else "#242724",*pts)
                if tint == BLUE:
                    m.mark(start, 'front' if i == 0 else 'rear')
    for s in (-1,1):
        # Roof rail and the three pillars. A missing pane is modelled with
        # an irregular fringe of safety glass that reveals the seat behind.
        normal = (s,0,0)
        def pane(z,h,push=.0):
            x = .868-.378*(h-waist(z))-.012*z*z
            return s*(x+push),h,z
        for k in range(1,5):
            p,q = roof[k:k+2]
            m.panel(normal,paint,surface(k,s,0),surface(k,s,1),
                    pane(q[0],q[1]-.065),pane(p[0],p[1]-.065))
        for i,z,x in ((0,-1.02,-.408),(5,1.248,roof[5][0]-.1)):
            a,b = (0,1) if not i else (1,0)
            m.panel(normal,paint,surface(i,s,a),surface(i,s,b),pane(x,1.292),pane(z,waist(z)))
        for k in range(2):
            a,b = [(-1.02,.156),(.226,1.248)][k]
            c,d = [(-.408,.157),(.217,roof[5][0]-.1)][k]
            def window(u,v,push=0):
                z = mix(mix(a,b,u),mix(c,d,u),v)
                return pane(z,mix(waist(z)+.033,mix(1.29 if not k else 1.364,1.36 if not k else 1.291,u),v),push)
            if open_door and s==-1 and not k:
                continue
            side = ('left' if s<0 else 'right') + str(k)
            for j in range(6):
                u,v = j/6,(j+1)/6
                start = len(m.data['c'])
                if cracked and (k==0 if s==-1 else k==1):
                    lo,hi = rng.uniform(.03,.143),rng.uniform(.77,.989)
                    m.panel(normal,BLUE,window(u,0),window(v,0),window(v,lo),window(u,.066))
                    m.panel(normal,"#44575f",window(u,1),window(v,1),window(v,hi),window(u,.96))
                    m.panel(normal,"#a0aaa6",window(u,.066),window(v,lo),window(v,lo+.019))
                else:
                    m.panel(normal,BLUE,window(u,0),window(v,0),window(v,1),window(u,1))
                m.mark(start, side)
                m.panel(normal,CHROME,window(u,0,.007),window(v,0,.007),window(v,-.039,.007),window(u,-.039,.007))
            for u,v in ((0,.049),(.976,1)):
                m.panel(normal,INK,window(u,0,.007),window(v,0,.007),window(v,1,.007),window(u,1,.007))
            if seed==5 and k==0 and s<0:
                start = len(m.data['c'])
                def web(x,y):
                    return window(x,y,.016)
                ring = []
                for j in range(21):
                    ang = tau*j/21
                    dx,dy = .111*cos(ang),.219*sin(ang)
                    r = rng.uniform(.52,1.)
                    edge = web(.598+dx*r,.528+dy*r)
                    ring.append(edge)
                    q = rng.uniform(1.14,1.931)
                    m.panel(normal,RIM,edge,web(.599+dx*q,.524+dy*q),web(.601+dx*r,.547+dy*r))
                m.panel(normal,INK,*ring)
                m.mark(start, side)
        m.panel(normal,INK,pane(.156,waist(.16)),pane(.228,waist(.226)),pane(.219,1.38),pane(.154,1.38))
        lower = [-1.113,-.9,.2,1.26,1.586]
        for z,q in zip(lower,lower[1:]):
            if open_door and s==-1 and z==-.9:
                continue
            m.panel(normal,paint,top_point(s,z),top_point(s,q),pane(q,waist(q)+.039),pane(z,waist(z)+.039))
        # The weather strip follows the curved lip, stopping at each pillar.
        lip = [pane(z,h-.063,.002) for z,h,_ in roof[1:6]]
        m.strip(normal,INK,lip,[pane(z,h) for z,h in [
            (-.411,1.284),(-.268,1.297),(.172,1.353),(.565,1.314),(roof[5][0]-.096,1.286)]])
        if cracked and not (open_door and s<0):
            m.box(RUBBER,s*.697,.674,.238,.058,.453,2.061)
        # Pair of wiper arms resting along the bottom seal.
        a,b = (-.83,-.041) if s<0 else (-.041,.816)
        m.pipe(INK,surface(0,a,.102),surface(0,b,.154),.011,5)
        m.pipe(DARK,surface(0,b-.12,.031),surface(0,(a+b)/2,.154),.013,4)
    # Recessed rear wiper, tail glass inspection permits, and a deteriorating
    # adhesive border. Layer small cutouts instead of using projected text.
    def rear(u,v,lift):
        x,y,z = surface(5,u,v)
        return x,y+lift,z+.006
    if style:
        m.pipe(DARK,rear(.067,.887,.025),rear(-.381,.756,.032),.015)
        m.pipe(INK,rear(-.742,.691,.021),rear(.084,.839,.025),.013)
        m.pipe(RUBBER,rear(.067,.864,.024),rear(.066,.899,.044),.028)
    start = len(m.data['c'])
    for k in range(1+seed%2):
        u,v = -.689+.155*k,.229-.022*k
        def sticker(c,w,h,x,y,t):
            m.panel((0,1,0),c,rear(x-w,y-h,t),rear(x+w,y-h,t),
                    rear(x+w,y+h,t),rear(x-w,y+h,t))
        sticker("#dbceae",.07,.071,u,v,.014)
        sticker("#91632a" if not k else "#487365",.061,.034,u,v-.021,.017)
        sticker("#474740",.035,.006,u-.011,v+.035,.02)
    m.mark(start, 'rear')
    if cracked:
        # Hairline fracture fans conform to the curved glass. A narrow
        # reflected edge shares a dark root at the centre of each impact.
        for i,center in [(0,(-.34,.49)),(5,(.377,.439))]:
            start = len(m.data['c'])
            u,v = center
            def crack(x,y):
                a,b,c = surface(i,x,y)
                return a,b+.019,c
            for r,tint,h in ((.057,"#a1a79b",0),(.044,"#171d21",.003)):
                rim = []
                for j in range(17):
                    a = j*tau/17
                    length = r*(1+.27*cos(a*7))
                    x,y,z = crack(u+cos(a)*length,v+sin(a)*length*1.13)
                    rim.append((x,y+h,z))
                m.panel((0,1,0),tint,*rim)
            for j in range(13):
                ang = j*tau/13
                length = rng.uniform(.101,.406)
                x,y=u,v
                for k in range(3):
                    a,b=x,y
                    x+=cos(ang)*length/3
                    y+=sin(ang)*length/2.5
                    ang+=rng.uniform(-.49,.49)
                    if not .09<y<.906:
                        break
                    r=.012 if not k else .0058
                    m.panel((0,1,0),CHROME if j%2 else RIM,crack(a,b),
                            crack(a-r*sin(ang),b+r*cos(ang)),crack(x,y))
            m.mark(start, 'front' if i == 0 else 'rear')
        start = len(m.data['c'])
        interior(m)
        m.mark(start, '$seats')


def interior(m):
    m.box(INK,0,.673,.106,1.516,.044,2.688)
    m.box(DARK,0,.934,-.67,1.48,.178,.339)
    ring = [(-.373+.178*cos(a*tau/12),.981+.144*sin(a*tau/12),-.364-.092*sin(a*tau/12)) for a in range(12)]
    for j in range(12):
        m.pipe(RUBBER,ring[j-1],ring[j],.021,4)
    m.box(DARK,-.373,.968,-.363,.289,.065,.046)
    m.box(INK,-.373,.968,-.344,.153,.101,.049)
    for s in (-1,1):
        m.box(RUBBER,.38*s,.802,-.16,.53,.126,.468)
        m.box("#483e34",.38*s,.887,.076,.469,.52,.144)
        m.box(RUBBER,.38*s,1.227,.092,.297,.164,.129)
        m.box("#4b423a",.36*s,.981,.926,.579,.361,.186)
        m.box(RUBBER,.36*s,1.227,.971,.285,.139,.113)


def fascia(m,paint,front,damage,seed):
    # The grille and the lights follow the plan-view curve of the bumper,
    # wrapping onto the wing. Trailing lamp edges sit above the fender.
    normal = (0,0,front)
    z = front*2.25
    cap = waist(z)
    def pt(u,y,d=0):
        bend = .063*(1-u*u)
        return width(z)*u,y,front*(2.25+bend+d)
    rows = [(.181,.819,-.046),(.261,.98,-.009),(.303,1,.024),
            (.457,1.035,.036),(.496,1.03,.021),(.544,1,.011),
            (cap-.09,1,.001),(cap,.93,-.002)]
    cuts = [-1,-.82,-.528,-.294,0,.294,.528,.82,1]
    prev = None
    for j,(y,w,d) in enumerate(rows):
        line = [pt(w*u,y,d) for u in cuts]
        if not j:
            inner = [(u*.711,.167,1.826*front) for u in cuts]
            m.strip((0,-1,0),RUBBER,line,inner)
            for s in (-1,1):
                p = pt(w*s,y,d)
                edge = [p,flank(s,.2,z),flank(s,.158,front*2.089),flank(s,.156,front*1.826),
                        (s*.711,.167,1.826*front)]
                m.panel((0,-1,0),RUBBER,*edge)
        if prev:
            m.strip(normal,RUBBER if j==1 or j==3 and front==1 else paint,prev,line)
        prev = line
    m.strip((0,1,0),paint,prev,[top_point(u,z) for u in cuts])
    for side in (-1,1):
        m.strip((side,0,0),paint,[pt(w*side,y,d) for y,w,d in rows],
                [flank(side,y,z-.06*front) for y,w,d in rows])

    def patch(c,x,y,w,h,d):
        a,b = x-w/2,x+w/2
        m.panel(normal,c,pt(a,y,d),pt(x,y,d),pt(x,y+h,d),pt(a,y+h,d))
        m.panel(normal,c,pt(x,y,d),pt(b,y,d),pt(b,y+h,d),pt(x,y+h,d))
    if front<0:
        patch(INK,0,.546,1.04,.177,.028)
        for y in (.565,.609,.653,.698):
            patch(IRON,0,y,.939,.012,.041)
        patch(CHROME,0,.623,.117,.043,.048)
        patch(INK,0,.271,1.39,.141,.052)
        for i in range(11):
            patch(DARK,(i-5)*.124,.276,.023,.108,.056)
    else:
        patch(INK,0,.62,1.194,.225,.023)
        patch(shade(paint,.92),0,.633,1.16,.207,.029)
        patch(CHROME,0,.805,1.166,.021,.041)
        patch(RUBBER,0,.424,1.86,.036,.063)
    plate = .462 if front<0 else .694
    patch(INK,0,plate-.079,.681,.156,.072)
    patch("#284357",0,plate-.068,.642,.136,.081)
    masks = (0x3f,0x6,0x5b,0x4f,0x66,0x6d,0x7d,0x7,0x7f,0x6f)
    code = (0x76,0x77,*(masks[int(k)] for k in str(30315+1461*seed)))
    for j,num in enumerate(code):
        x = -.267+.083*j+(.022 if j>1 else 0)
        for bit,(a,b) in enumerate(((0,1),(1,.5),(1,-.5),(0,-1),(-1,-.5),(-1,.5),(0,0))):
            if num&(1<<bit):
                patch("#bdbead",x+a*.027,plate+.037*b-(.019 if a else .005),
                      .012 if a else .053,.039 if a else .011,.085)
    for s in (-1,1):
        def lens(c,a,b,y,h,d):
            m.panel(normal,c,pt(s*a,y,d),pt(s*b,y+.032,d),pt(s*b,y+h+.026,d),
                    pt(s*(a-.091),y+h,d))
        y=.578 if front<0 else .747
        lens(INK,.548,1.005,y,.169,.024)
        if damage and front<0 and s<0:
            for k in range(4):
                lens(IRON,.667+k*.056,.728+k*.065,y,.074,.034)
        else:
            lens(LAMP if front<0 else RED,.578,.982,y+.013,.142,.035)
            lens("#b7ac93" if front<0 else "#c64227",.557,.933,y+.084,.048,.04)
            lens("#ce832e" if front<0 else LAMP,.929,.991,y+.016,.076,.046)
            lens(CHROME if front<0 else "#e5683f",.59,.917,y+.046,.008,.049)
        side = (s,0,0)
        u = .196 if front<0 else .337
        m.panel(side,RUBBER,pt(s*.988,y+.032,.024),pt(s*.988,y+.181,.024),
                flank(s,y+.162,z-front*u,.024),flank(s,y+.108,z-front*u,.024))
        m.panel(side,"#ba7736" if front<0 else RED,pt(s*.994,y+.051,.035),pt(s*.994,y+.163,.035),
                flank(s,y+.147,z-front*u,.029),flank(s,y+.121,z-front*u,.029))
        if front<0:
            patch(INK,.823*s,.291,.269,.087,.05)
            patch(RIM,.823*s,.321,.174,.029,.069)
        else:
            patch(RED,.861*s,.346,.213,.048,.073)

DOOR = pose(-.943,0,-.853,-55)


def cab_details(m,paint,door):
    # Backlit placard with a short, chamfered profile.
    a = [(-.298,1.439,.08),(-.242,1.584,.106),(.242,1.584,.106),(.298,1.439,.08)]
    b = [(x,y,.302-z) for x,y,z in a]
    m.panel((0,0,-1),LAMP,*a)
    m.panel((0,0,1),LAMP,*b)
    for i in range(4):
        m.panel(((-1,0,1,0)[i],(0,1,0,-1)[i],0),paint,a[i],a[(i+1)%4],b[(i+1)%4],b[i])
    m.box(INK,0,1.444,.151,.605,.036,.191)
    m.box("#24554a",0,1.517,.15,.383,.058,.166)
    if door:
        part = Panels()
        part.box(paint,0,.56,.537,.102,.649,1.091)
        part.box("#19534e",-.056,.578,.537,.016,.102,1.084)
        part.box(RUBBER,.057,.623,.527,.047,.441,1.058)
        part.box(IRON,.095,.649,.46,.052,.063,.648)
        part.box(CHROME,-.065,.771,.923,.042,.034,.185)
        for p,q in [((0,.883,.005),(.019,1.318,.341)),((.019,1.318,.341),(.021,1.362,1.077)),
                    ((.021,1.362,1.077),(0,.883,1.077)),((0,.883,1.077),(0,.883,.005))]:
            part.pipe(paint,p,q,.032)
        v = part.data["v"]
        for j in range(0,len(part.data["i"]),3):
            m.face(part.data["c"][j//3],*(tuple(point(DOOR,*v[k*3:k*3+3])) for k in part.data["i"][j:j+3]))


def build_car(paint,seed,*,opened=False,crush=False,rolled=False,burned=False,taxi=False,door=False):
    mesh = Panels()
    for s in (-1,1):
        fender(mesh,s,paint,taxi,door and s<0,rolled)
        for z in AXLES:
            wheel(mesh,s,z,seed%2,z<0 and crush and s==-1,rolled)
    if seed in (5,9):
        smear(mesh,-1,-.41)
    deck(mesh,paint,opened,crush or burned)
    cabin(mesh,paint,seed%2,crush or rolled or burned or door or seed%3==1,door,seed)
    fascia(mesh,paint,-1,crush or burned,seed)
    fascia(mesh,paint,1,crush,seed)
    if rolled:
        underfloor(mesh)
    else:
        mesh.box(DARK,0,.21,0,1.338,.069,4.26)
        mesh.pipe(IRON,(.545,.219,2.002),(.565,.213,2.264),.054,8)
        mesh.pipe(INK,(.565,.213,2.264),(.565,.213,2.271),.043,8)
    if taxi:
        cab_details(mesh,paint,door)

    # Deform the assembled car, so headlights, frames and seams follow the
    # same impact. Keep tyres round and the ends of the wheelbase grounded.
    data = mesh.data
    v = data["v"]
    if burned:
        for i,c in enumerate(data["c"]):
            x,y,z = v[3*data["i"][3*i]:3*data["i"][3*i]+3]
            if z<-.19 and y>.47 and z<-.51+.24*x:
                data["c"][i] = "#514039" if i%6==3 else "#352f2b"
    for i in range(0,len(v),3):
        x,y,z = v[i:i+3]
        if crush:
            z*=.89
        if crush or burned:
            k = max(0.,-z-1.565)*min(1.,max(0.,y-.26)*3.26)
            y += k*(.13+.19*sin(z*18+3*x)-.079*x)
            z += k*(.257-.169*x)
            x += k*.082
        if crush or opened or rolled:
            side = -1 if seed%2 else 1
            x -= side*.113*max(0.,x*side)*exp(-((z+.413*side)*2.6)**2-((y-.69)*4)**2)
        if rolled and not burned:
            x,y = y-.751,max(0.,.932-x)
        v[i:i+3] = (round(x,5),round(y,5),round(z,5))
    return data


def dress_cars(world):
    models = world["meshes"]
    # The original names are also used by the visibility rules. Keep one
    # variant on each key and share the others across neighbourhoods.
    models.update({
        "sedan":build_car("#b3b3a8",0),
        "saloon_dark":build_car("#485659",1),
        "saloon_wine":build_car("#85413a",2),
        "taxi":build_car("#d6ceb3",3,taxi=True),
        "taxi_gold":build_car("#c98336",4,taxi=True),
        "open_car":build_car("#bbad96",5,opened=True),
        "open_grey":build_car("#676461",6,opened=True),
        "open_fire":build_car("#76503a",7,opened=True,burned=True),
        "crushed":build_car("#92918b",8,crush=True),
        "crushed_blue":build_car("#475b60",9,crush=True),
        "wreck":build_car("#734c41",10,rolled=True),
        "Boulevard/wine":build_car("#77372a",11,rolled=True,burned=True),
        "Boulevard/taxi":build_car("#dfa246",12,taxi=True,door=True)
    })
    choices = {"sedan":["sedan","saloon_dark","saloon_wine"],
               "taxi":["taxi","taxi_gold"],
               "crushed":["crushed","crushed_blue"],
               "open_car":["open_car","open_grey"]}
    feature = {"StreetProps/open_car_2143":"open_fire","StreetProps/open_car_1971":"open_car",
               "StreetProps/open_car_1895":"open_car","StreetProps/crushed_1894":"crushed_blue"}
    for o in world["objects"]:
        if o["mesh"] in choices:
            bank = choices[o["mesh"]]
            x,_,z = o["m"][9:]
            o["mesh"] = feature.get(o["id"],bank[round(17*x+9*z)%len(bank)])
            o["mat"] = "wreckage"

    def park(name,key,m,shapes):
        world["objects"].append({"id":"Boulevard/"+name,"mesh":key,"mat":"wreckage",
                                 "m":m,"layer":1,"shapes":shapes})
    for name,key,x,z,yaw in [("teal","saloon_dark",405.61,-277.84,197.1),
                              ("ivory","sedan",457.3,-245.8,90)]:
        m = pose(x,.036,z,yaw)
        park(name,key,m,[hull(m,0,.506,0,1.81,.727,4.55),hull(m,0,1.12,.21,1.51,.58,1.9)])
    m = pose(432.45,.04,-244.47,68)
    park("taxi","Boulevard/taxi",m,[hull(m,0,.49,0,1.86,.84,4.57),
        hull(m,0,1.12,.21,1.54,.58,1.94),hull(compose(m,DOOR),0,.595,.548,.123,.523,1.104)])
    # Keep the rolled car's original collision pose. Rest the near tyre on
    # the asphalt after the 72-degree roll, independent of bodywork detail.
    m = pose(415.25,.927712,-245.78,-56,72)
    shapes = [hull(m,0,.49,0,1.9,.84,4.25),hull(m,0,1.08,.23,1.51,.65,2.04)]
    v = models["Boulevard/wine"]["v"]
    m[10] = .035 - min(m[3]*x + m[4]*y for x,y in zip(v[0::3],v[1::3]))
    park("wine","Boulevard/wine",m,shapes)

