"""Fleet meshes for the evacuation roads. Axles run along X, the cab faces -Z.

The road vehicles and the split bus use the original editor colliders. All
geometry in a model is instanced together, including glass and damaged trim.
"""

from math import cos, hypot, pi, sin, tau
from random import Random

from auto_cars import Coachwork, Panels
from boulevard import Mesh
from export_world import point


INK, TIRE, TRIM, RUBBER = '#131618', '#222222', '#383c3b', '#2d2d2b'
STEEL, LIP, RUST = '#696861', '#aaa699', '#75432c'
GLASS, SMOKE, PALE = '#2d444d', '#26393f', '#445e63'
RED, AMBER, LENS, IVORY = '#a62b1c', '#d17c29', '#d9d1b8', '#bdb7a6'
TEAL, MAROON, OCHRE = '#21635e', '#912a21', '#cd8b30'
SIDES = (-1, 1)


def loop(w, h, r, steps=3):
    """Rounded rectangle, wound counterclockwise on its local 2D plane."""
    for k, (sx, sy) in enumerate(((1, 1), (-1, 1), (-1, -1), (1, -1))):
        for j in range(steps+1):
            angle = (k+j/steps)*pi/2
            yield sx*(w*.5-r)+r*cos(angle), sy*(h*.5-r)+r*sin(angle)


def hull(m, color, *rows, steps=3, x0=0):
    """Join successive body sections (height, half-width, front, rear, radius)."""
    last = None
    for y, half, front, rear, r in rows:
        ring = [(x+x0,y,z+(front+rear)*.5) for x,z in loop(2*half,rear-front,r,steps)]
        if last is None:
            m.face(color,*reversed(ring))
        else:
            m.join(color, ring, last)
        last = ring
    m.face(color,*last)


def panel(m, axis, depth, center, y, w, h, color, radius=.02, trim=None, edge=.019, lean=0, part=None):
    """Raised or glazed insert with a chamfered surround, in a side or end panel."""
    sign = 1 if axis>0 else -1

    def ring(r, inset, rise):
        out = []
        for u,v in loop(w-2*inset,h-2*inset,r,2):
            d = sign*(depth+rise+v*lean)
            xz = center+sign*u
            out.append((d,y+v,xz) if abs(axis)==1 else (-sign*u+center,y+v,d))
        return out

    r = min(radius,w*.45,h*.45)
    a = ring(r,0,0)
    if trim:
        b = ring(max(.002,r-edge),edge,.009)
        m.join(trim,b,a)
        a = b
    start = len(m.data['c'])
    m.face(color,*a)
    if part:
        m.mark(start, part)


def rod(m, color, a, b, r, sides=6):
    """Round solid section including end caps, oriented along the rail."""
    dx,dy,dz = (v-u for u,v in zip(a,b))
    length = hypot(dx,dy,dz)
    dx,dy,dz = dx/length,dy/length,dz/length
    t = hypot(dx,dz)
    u = (dz/t,0,-dx/t) if t else (1,0,0)
    v = (dy*u[2],dz*u[0]-dx*u[2],-dy*u[0])
    rims = [[tuple(o[j]+r*(cos(i*tau/sides)*u[j]+sin(i*tau/sides)*v[j]) for j in range(3))
             for i in range(sides)] for o in (a,b)]
    m.join(color,*rims)
    m.face(color,*rims[0])
    m.face(color,*reversed(rims[1]))


def wheel(m, side, x, z, radius, count=20):
    """Swept shoulder, sidewall bead, dished steel rim, recessed vents and studs."""
    def ring(rad, offset):
        return [(side*(x+radius*offset),max(0,radius*(.987+rad*cos(tau*i/count))),
                 z+side*radius*rad*sin(tau*i/count)) for i in range(count)]
    a = ring(.84,-.594)
    m.face(INK,*a)
    for r,d,color in [(.98,-.51,TIRE),(1,-.43,TIRE),(1,-.144,TIRE),(.984,-.071,RUBBER),
                      (.897,-.014,TIRE),(.739,.002,TIRE),(.716,.006,TRIM),
                      (.579,-.007,TIRE),(.567,.013,LIP),(.515,.016,STEEL),(.49,-.058,RUST)]:
        b = ring(r,d)
        m.join(color,a,b)
        a = b
    b = ring(.332,-.043)
    for j in range(count):
        m.face(INK if j%2 else STEEL,a[j-1],b[j-1],b[j],a[j])
    a = ring(.302,-.01)
    m.join(STEEL,b,a)
    b = ring(.158,.03)
    m.join(STEEL,a,b)
    m.face(TRIM,*reversed(b))
    for k in range(6):
        angle = tau*k/6
        x1,y1 = .227*cos(angle),.227*sin(angle)
        m.face(LIP,*[(side*(x+radius*.023),radius*(.987+y1+.048*sin(j*tau/5)),
                      z+radius*(x1+.048*cos(j*tau/5))*side) for j in range(5)])


def skirts(m, w, lo, hi, top, zs, r, paint, floor=.276, sides=SIDES):
    """Shoulders with open wheel wells and wrapped inner returns."""
    for side in sides:
        start = lo
        for z in zs:
            inner = r+.049
            outer = r+.114
            left, right = z-outer,z+outer
            if left>start:
                m.box(paint,side*(w-.074),(top+floor)*.5,(left+start)*.5,
                      .148,top-floor,left-start)
                m.box(TRIM,side*(w-.037),floor+.045,(left+start)*.5,.092,.091,left-start)
            last = None
            for k in range(13):
                t = pi*k/12
                u, v = -cos(t),sin(t)
                path = [(side*(w+offset),r+v*rad,z+u*rad) for rad,offset in
                        [(inner,-.321),(inner,.009),(inner+.023,.021),(outer,0)]]
                path.append((side*w,top,z+outer*u))
                if last:
                    for j,color in enumerate((INK,TRIM,paint,paint)):
                        quad = [last[j],path[j],path[j+1],last[j+1]]
                        m.face(color,*(quad if side>0 else reversed(quad)))
                last = path
            for t in SIDES:
                m.box(TRIM,side*(w-.076),(floor+r)*.5,z+t*(inner+outer)*.5,
                      .174,r-floor,outer-inner)
            wheel(m,side,w+.004,z,r)
            start=right
        if hi>start:
            m.box(paint,side*(w-.074),(top+floor)*.5,(hi+start)*.5,.148,top-floor,hi-start)
            m.box(TRIM,side*(w-.037),floor+.045,(hi+start)*.5,.092,.091,hi-start)


def chassis(m, w, lo, hi, top, zs, r):
    """The flipped viaduct vehicles expose their own axles, frame and exhaust."""
    mid = (lo+hi)*.5
    m.box(TRIM,0,(top+.355)/2,mid,2*w-.622,top-.355,hi-lo)
    for s in SIDES:
        x=s*w*.49
        m.box('#35302d',x,.319,mid,.137,.229,hi-lo-.24)
        m.box(STEEL,x,.211,mid,.156,.022,hi-lo-.24)
    for t in zs:
        rod(m,INK,(-w+.155,r,t),(w-.155,r,t),r*.225,8)
        m.box(TIRE,0,r*.89,t,.438,.323,.38)
    for i in range(5):
        m.box(RUBBER,0,.32,lo+.46+(hi-lo-.92)*i/4,w*1.63,.164,.092)
    rod(m,RUST,(.18,.238,lo+.54),(.18,.238,hi-.56),.041)
    rod(m,STEEL,(.18,.238,hi-.57),(.41,.236,hi-.026),.047)
    rod(m,TRIM,(.18,.254,hi-1.71),(.18,.254,hi-.82),.104,9)
    m.box('#282a29',0,.326,zs[0]+.3,.67,.304,.94)


def plate(m, sign, d, y, x=0, yellow=False):
    panel(m,2*sign,d,x,y,.489,.151,'#be892a' if yellow else '#214064',.021,INK,.012)
    ink=INK if yellow else '#b0b4a5'
    digits=(0x3f,0x06,0x5b,0x4f,0x66,0x6d,0x7d,0x07,0x7f,0x6f)
    code=(0x76,0x77,*(digits[int(k)] for k in str(19172+int(d*5287))))
    strokes=((0,1),(1,.5),(1,-.5),(0,-1),(-1,-.5),(-1,.5),(0,0))
    for k,num in enumerate(code):
        u=-.19+.06*k+(.019 if k>1 else 0)
        for j,(a,b) in enumerate(strokes):
            if num&(1<<j):
                dx,dy=(.004,.017) if a else (.017,.004)
                m.face(ink,*[(x-sign*(u+.017*a+i*dx), y+.033*b+j*dy, sign*(d+.015))
                             for i,j in ((-1,-1),(1,-1),(1,1),(-1,1))])


def lights(m, d, y, x, small=False):
    for s in SIDES:
        cx=x*s
        panel(m,-2,d,cx,y,.429,.171,LIP,.068,INK,.018)
        panel(m,-2,d+.013,cx-.041*s,y,.283,.109,LENS,.035)
        panel(m,-2,d+.014,cx+.151*s,y,.075,.118,AMBER)
        panel(m,-2,d+.022,cx-.057*s,y+.018,.22,.014,'#f0e7ce')
        if not small:
            panel(m,-2,d+.015,cx,y-.233,.188,.091,STEEL,.041,INK,.021)
            panel(m,-2,d+.026,cx,y-.233,.119,.034,LIP)


def mirrors(m, w, z, y, height):
    for s in SIDES:
        p=(s*(w+.176),y,z)
        rod(m,TRIM,(s*(w-.042),y-.067,z+.13),p,.033)
        q=s*(w+.194)
        hull(m,INK,(y-height*.5,.081,z-.051,z+.041,.035),
             (y-height*.5+.032,.096,z-.069,z+.041,.051),
             (y+height*.5-.032,.096,z-.069,z+.041,.051),
             (y+height*.5,.071,z-.049,z+.041,.041),steps=2,x0=q)
        panel(m,2,z+.046,q,y,.157,height-.041,PALE,.034,TRIM,.01)


def impact(m, side, d, z, y, width, seed):
    """A broken laminate centre with branching fractures across the outer ply."""
    rng=Random(seed)
    last=None
    for k in range(15):
        t=tau*k/14
        r=width*rng.uniform(.12,.28) if k not in (0,14) else width*.2
        p=(side*d,y+r*sin(t),z+r*cos(t))
        if last:
            m.face(INK,(side*d,y,z),last,p)
            m.face(INK,(side*d,y,z),p,last)
        last=p
        for j in range(1,5):
            radius=width*(j*.18+rng.uniform(.014,.12))
            a=t+rng.uniform(-.14,.14)
            q=(side*d,y+radius*sin(a),z+radius*1.22*cos(a))
            b=(side*d,p[1]+.003*cos(t),p[2]-.003*sin(t))
            m.face('#929d97',p,q,b)
            m.face('#929d97',p,b,q)
            p=q


def windscreen(m, w, bottom, top, df, dt, cracked=False):
    mid=(bottom+top)*.5
    lean=(dt-df)/(top-bottom)
    d=(dt+df)*.5
    panel(m,-2,d+.008,0,mid,2*w,top-bottom,SMOKE,.099,INK,.048,lean,'front')
    start = len(m.data['c'])

    def pane(u,v):
        return (u,v,-d-(v-mid)*lean-.041)

    # Remains of a permit and a discoloured registration tag in one corner.
    for i,shade in enumerate(('#a49052','#728574')):
        x=-w+.134
        y=top-.115-i*.086
        m.face(shade,pane(x-.046,y-.033),pane(x+.05,y-.027),pane(x+.047,y+.036),pane(x-.048,y+.03))
        p=pane(x-.035,y-.012)
        q=pane(x+.034,y-.009)
        b=pane(x+.033,y-.004)
        m.face(TRIM,*[(u,v,t-.001) for u,v,t in (p,q,b)])
    if cracked:
        rng=Random(732)
        x,y=.396*w,mid+.104
        radius=.064*(top-bottom)
        p=pane(x,y)
        for j in range(19):
            a=tau*j/19
            u,v=cos(a),sin(a)
            b=tau*(j+1)/19
            r=radius*rng.uniform(.581,1.432)
            p0=pane(x+u*r,y+v*r)
            m.face(INK,p,p0,pane(x+radius*cos(b),y+radius*sin(b)))
            for i in range(rng.randint(2,5)):
                l=(i+1.67)*radius
                q=pane(x+u*l+rng.uniform(-.019,.019),y+v*l+rng.uniform(-.023,.023))
                delta=.005 if i<2 else .0023
                m.face('#a8b0a7',p0,q,pane(p0[0]-v*delta,p0[1]+u*delta))
                p0=q
    m.mark(start, 'front')
    for s in SIDES:
        x=s*w*.494
        y=bottom+.071
        lift=.278 if cracked and s<0 else 0.
        rod(m,INK,pane(x+.205,y-.041),pane(x-.079,y+.088+lift*.5),.014)
        rod(m,RUBBER,pane(x-.343,y+.045+lift),pane(x+.247,y+.113),.017)


def scuffs(m,s,x,y,z,w,h,seed):
    """Clustered bare-metal chips left by a scrape against a barrier."""
    rng=Random(seed)
    for j in range(27):
        u=z+w*rng.uniform(-.47,.47)
        v=y+.021*(u-z)+h*rng.uniform(-.32,.32)
        d=min(w*.081,.092)*rng.uniform(.19,1.32)
        t=rng.uniform(.003,.018)
        a=(s*x,v,u-d*s)
        b=(s*x,v+.003,u+d*s)
        c=(s*x,v+t,u)
        m.face((STEEL,RUST,RUBBER)[j%3],a,b,c)
        m.face('#9e9587',b,a,(s*x,v-.005,u))


def hazard_stripe(m,s,x,y,z,n):
    for i in range(n):
        u=z+.105*i
        m.face('#cbaa63',(s*x,y-.047,u-.028*s),(s*x,y-.047,u+.025*s),
               (s*x,y+.047,u+.083*s),(s*x,y+.047,u+.035*s))

def van(medical=False):
    """Semi-forward cab, bonnet, split rear doors and a separate roof moulding."""
    m=Panels()
    w,d,h=(1.068,2.85,2.57) if medical else (1.002,2.7,2.15)
    paint='#d1cdbd' if medical else '#a39981'
    stripes=MAROON if medical else '#485c60'
    zs=(.98-d,d-1.07)
    chassis(m,w,-d+.086,d-.062,.883,zs,.37)
    skirts(m,w,-d+.208,d-.175,.889,zs,.37,paint)
    # Buttresses behind the bumpers, a rolled waist and a rising bonnet.
    hull(m,paint,(.379,w-.045,-d+.072,-d+.43,.103),
         (.837,w,-d+.049,-d+.43,.151),(.889,w,-d+.009,-d+.43,.142))
    hull(m,paint,(.371,w-.041,d-.351,d-.073,.081),(.889,w,d-.35,d-.067,.1))
    hull(m,TRIM,(.293,w-.085,-d+.014,-d+.344,.124),
         (.393,w-.007,-d-.058,-d+.345,.173),(.532,w+.005,-d-.041,-d+.349,.156))
    hull(m,TRIM,(.284,w-.068,d-.3,d+.028,.091),(.362,w,d-.3,d+.065,.124),
         (.493,w+.001,d-.3,d+.003,.117))
    start = len(m.data['c'])
    hull(m,paint,(.889,w,-d+.004,d-.064,.142),(.987,w,-d+.044,d-.064,.143),
         (1.029,w-.006,-d+.116,d-.064,.141),(1.118,w-.011,-d+.434,d-.064,.114),
         (1.983,w-.084,-d+1.015,d-.083,.111),
         (h-.095,w-.091,-d+1.05,d-.125,.127),(h-.034,w-.134,-d+1.113,d-.175,.164),
         (h,w-.229,-d+1.17,d-.247,.152))
    m.mark(start, '$skin')
    windscreen(m,w-.152,1.119,1.964,d-.433,d-1.001,True)
    mirrors(m,w,-d+1.011,1.506,.317)
    for s in SIDES:
        side = 'left' if s < 0 else 'right'
        for j in range(2):
            dz=1.018-d+j*.027
            rod(m,paint,(s*(w-.033),1.105,.489-d+j*.03),
                (s*(w-.118),1.972,dz),.026)
        # Trapezoid side light follows the taper from the scuttle to the roof.
        def jamb(y,z,raise_by):
            return (s*(w-.01+raise_by-(y-1.118)*.0844),y,z-d)
        for tint,i,offset in ((INK,0,.006),(GLASS,.035,.01)):
            quad=[jamb(1.125+i,.647+i,offset),jamb(1.124+i,2.117-i,offset),
                  jamb(1.943-i,2.117-i,offset),jamb(1.943-i,1.152+i,offset)]
            start = len(m.data['c'])
            m.face(tint,*(quad if s>0 else reversed(quad)))
            m.mark(start, side+'0' if tint==GLASS else '$skin')
        rod(m,TRIM,jamb(1.117,1.189,.02),jamb(1.976,1.232,.02),.022)
        # Moulded curb strip, rear sidelight and pressed door recesses.
        m.box(stripes,s*(w+.001),.928,.027,.017,.123,d*2-.49)
        scuffs(m,s,w+.014,.928,.542,2.58,.11,73+s)
        hazard_stripe(m,s,w+.013,.928,d-1.052,7)
        m.box(LIP,s*(w+.003),.84,0,.012,.018,d*2-.49)
        m.box(TRIM,s*(w+.006),.61,-.044,.021,.078,d*2-3.324)
        panel(m,s,w+.015,-d+1.909,1.034,.224,.057,TRIM)
        panel(m,s,w+.019,-d+1.915,1.048,.166,.018,LIP)
        for z in (2.195-d,d-.262):
            rod(m,TRIM,(s*w,.535,z),(s*w,1.105,z),.011)
            rod(m,TRIM,(s*w,1.105,z),jamb(1.954,z+d,.004),.011)
        for z in (d-.383,1.253-d):
            panel(m,s,w+.018,z,.518,.127,.054,AMBER,.018,TRIM,.01)
        if medical:
            # Ambulance modules keep a high, nearly vertical patient compartment.
            m.box(paint,s*(w-.074),1.782,1.033,.104,1.244,3.116)
            panel(m,s,w-.021,1.033,1.774,3.113,1.258,paint,.066,STEEL,.018)
            panel(m,s,w+.004,1.082,1.775,.761,.189,stripes)
            panel(m,s,w+.006,1.082,1.775,.19,.756,stripes)
            m.box(RED,s*(w+.002),2.357,.435,.028,.061,.474)
            for j in range(6):
                m.box(TRIM,s*(w+.001),1.393+.062*j,-.254,.028,.025,.281)
        else:
            panel(m,s,w-.039,.407,1.52,1.849,.799,GLASS,.066,INK,.061,-.0844,side+'1')
            panel(m,s,w-.035,1.913,1.508,1.048,.789,'#918972',.05,STEEL,.024,-.0844)
            for j in range(6):
                panel(m,s,w-.019-j*.0046,1.899,1.527+j*.055,.653,.03,TRIM)
            if s>0:
                start = len(m.data['c'])
                impact(m,s,w-.007,.591,1.534,.372,8)
                m.mark(start, side+'1')
        # Split doors, lights, lock, hinges and high-mounted marker lights.
        x=s*(w-.167)*.5
        panel(m,2,d-.074,x,1.27 if not medical else 1.416,
              w-.171,1.534 if not medical else 1.831,paint,.051,TRIM,.017,part='$skin')
        panel(m,2,d-.067,x,1.524,w-.237,.573,GLASS,.044,INK,.037,part='rear'+side)
        panel(m,2,d-.052,x,.812,w-.312,.495,paint,.035,STEEL,.016)
        panel(m,2,d-.034,x,.935,w-.161,.109,stripes)
        for y in (.714,1.893):
            m.box(STEEL,s*(w-.174),y,d-.039,.117,.047,.109)
            m.box(LIP,s*(w-.126),y,d+.008,.031,.082,.028)
        x=s*(w-.097)
        panel(m,2,d-.077,x,.885,.143,.677,'#661f16',.046,INK,.016)
        for j,tint in enumerate((RED,LENS,RED,AMBER)):
            panel(m,2,d-.062,x,.667+.141*j,.09,.111,tint)
        if medical:
            panel(m,2,d-.065,s*.766,2.339,.314,.158,RED,.034,INK,.023)
            for k in range(4):
                x=s*(.098+.171*k)
                pts=[(x+.081*s*u,.924+.043*u+.077*v,d-.027) for u,v in ((-1,-1),(-1,1),(0,1),(0,-1))]
                m.face('#d6a249',*(pts if s>0 else reversed(pts)))
    if medical:
        panel(m,-2,d-.984,0,2.219,1.279,.306,MAROON,.02)
        hull(m,INK,(2.472,.75,-1.758,-1.392,.085),(2.591,.821,-1.766,-1.39,.116))
        hull(m,'#2b5560',(2.594,.799,-1.722,-1.404,.118),
             (2.718,.769,-1.717,-1.406,.114),(2.739,.66,-1.691,-1.431,.105))
        for s in SIDES:
            m.box(RED,s*.54,2.643,-1.565,.42,.123,.293)
    m.box(TRIM,0,h-.021,.36,.153,.045,2.907)
    for x in (-.577,-.31,.31,.577):
        m.box(paint,x,h+.008,.44,.039,.026,3.124)
    m.box(TRIM,0,1.172,d-.043,.029,1.411,.058)
    m.box(INK,0,.502,d+.052,.87,.079,.072)
    panel(m,2,d-.038,-.16,1.113,.209,.063,TRIM)
    panel(m,2,d-.04,0,1.93,.247,.065,RED)
    plate(m,1,d-.027,.685,.424)
    panel(m,-2,d+.014,0,.747,1.096,.342,INK,.051)
    for j in range(5):
        m.box(STEEL,0,.611+j*.063,-d-.025,1.048,.021,.021)
    for s in SIDES:
        # Hood crease and amber front clearance lamps.
        rod(m,STEEL,(s*.679,1.037,-d+.129),(s*.714,1.128,-d+.414),.009)
        panel(m,-2,d-1.006,s*.763,1.984,.131,.058,AMBER,.025,INK,.008)
        m.box(INK,s*(w-.319),.876,-d+.041,.407,.148,.112)
    panel(m,-2,d+.029,0,.77,.157,.078,LIP,.034,TRIM,.019)
    lights(m,d+.019,.873,w-.319,True)
    plate(m,-1,d+.072,.464)
    for s in SIDES:
        panel(m,-2,d+.061,s*.703,.411,.194,.071,LENS,.027,INK,.014)
    return m


def air_unit(m):
    hull(m,'#9f9d92',(3.023,.948,-.055,3.494,.216),(3.167,.925,.036,3.439,.258),
         (3.267,.791,.19,3.294,.269))
    for z in (.989,2.425):
        for j in range(12):
            m.box(TRIM,0,3.271,z-.49+j*.089,1.27,.012,.046)
    for s in SIDES:
        for j in range(2):
            m.box(STEEL,s*.751,3.082,-1.003-j*2.637,.244,.039,1.41)


def seat(m,x,z,level):
    for y,h,d,dz,tint in ((.334,.119,.454,0,TRIM),(.419,.09,.459,0,'#455857'),
                          (.698,.573,.085,.187,'#294141'),(.989,.116,.097,.19,'#42504e')):
        m.box(tint,x,level+y,z+dz,.404,h,d)
    m.box(TRIM,x,level+.142,z,.189,.271,.125)


def bus(shell=False):
    """Low-floor route bus. The two breaches on the transfer bus stay passable."""
    m=Panels()
    paint='#bcb5a2'
    accent='#983d27' if shell else '#21555a'
    w=1.3 if shell else 1.229
    level=.043 if shell else .718
    if shell:
        m.box(TRIM,0,.022,0,2*w,.044,11.28)
        for s in SIDES:
            lo,hi=(-2.314,5.407) if s>0 else (-5.407,2.314)
            zs=(-1.74,3.58) if s>0 else (-1.74,)
            skirts(m,w,lo,hi,1.103,zs,.455,paint,.049,(s,))
            m.box(paint,s*1.058,.618,s*1.548,.176,1.152,7.722)
            m.box(paint,s*1.163,1.151,s*1.548,.274,.102,7.722)
            for z in zs:
                m.box(TRIM,s*1.094,.55,z,.164,1.01,.934)
    else:
        zs=(-3.05,3.24)
        chassis(m,w,-5.61,5.61,1.116,zs,.48)
        skirts(m,w,-5.469,5.469,1.12,zs,.48,paint)
        hull(m,paint,(1.113,w,-5.709,5.703,.23),(1.239,w,-5.712,5.712,.233))
        start = len(m.data['c'])
        m.box('#181b1c',0,1.88,0,1.026,1.34,10.55)
        m.mark(start, '$aisle')
    for s in SIDES:
        if shell:
            # Wheel housings stop at the event bus floor, leaving its aisle clear.
            m.box(paint,s*1.164,1.378,-s*5.236,.264,2.682,.545)
            for t in (-4.923,-2.354):
                m.box(TRIM,s*1.168,1.365,s*t,.323,2.64,.178)
                m.box(RUST,s*1.335,1.376,s*t,.028,2.611,.091)
                m.box(OCHRE,s*1.306,1.383,s*t-.084,.052,1.823,.028)
            m.box(INK,s*1.163,2.589,-s*3.636,.322,.228,2.402)
            m.box(OCHRE,s*1.157,.053,-s*3.628,.249,.019,2.292)
            for j in range(13):
                z=s*(-4.663+.171*j)
                m.rect(INK,.064,s*1.157,z,.241,.038)
            m.box(TRIM,s*1.213,1.523,s*1.662,.097,.242,.373)
            panel(m,-s,-1.163,s*1.662,1.523,.368,.239,TEAL,.041,LIP,.027)
            for j in range(4):
                m.box(LIP,s*1.156,1.587-.044*j,s*1.662,.014,.014,.242-.024*(j%2))
            for z in (-2.209,2.209):
                rod(m,OCHRE,(s*.933,level,z),(s*.933,2.698,z),.026)
            rod(m,OCHRE,(s*.933,2.481,-2.21),(s*.933,2.481,2.21),.027)
            for j in range(5):
                z=-.979+j*.48
                rod(m,RUBBER,(.91*s,2.48,z),(.91*s,2.216,z),.019,4)
                for a,b in [((0,2.219),(-.093,2.065)),((0,2.219),(.093,2.065)),
                            ((-.093,2.065),(.093,2.065))]:
                    rod(m,OCHRE,(.91*s,a[1],z+a[0]),(.91*s,b[1],z+b[0]),.017,4)
            m.box(OCHRE,s*.625,.049,0,.037,.01,3.89)
            for z in (-.844,-.13,.61):
                seat(m,s*.859,s*z,level)
            bays=[(s*(-1.31+j*1.92),1.92,j%2==1) for j in range(4)]
        else:
            bays=[(-4.625+j*1.836,1.836,j==1+(s>0)) for j in range(6)]
            for j in range(7):
                seat(m,s*.846,-3.77+j*1.25,level)
        for index,(z,span,broken) in enumerate(bays):
            bay = ('left' if s < 0 else 'right') + str(index)
            # Rubber bands are inset on the return, not painted over the crossing.
            m.box(INK,s*(w-.044),1.964,z-span*.5+.037,.108,1.538,.096)
            m.box(TRIM,s*(w-.018),2.456,z,.077,.046,span-.05)
            if broken:
                start = len(m.data['c'])
                for j in range(11):
                    v=z-span*.456+j*span*.081
                    a=(s*(w-.034),2.465,v)
                    b=(s*(w-.034),2.465,v+span*.081)
                    c=(s*(w-.036),2.447-.179*(.5+.5*sin(58*j+z)),v+span*.048)
                    m.face(PALE,a,b,c)
                    m.face(SMOKE,b,a,c)
                m.mark(start, bay)
                m.box(TRIM,s*(w-.051),1.249,z,.138,.068,span-.045)
            else:
                panel(m,s,w-.043,z,1.856,span-.075,1.217,GLASS,.047,INK,.036,part=bay)
                panel(m,-s,-w+.05,z,1.865,span-.056,1.247,SMOKE,part=bay)
            panel(m,s,w-.038,z,2.578,span-.063,.226,SMOKE,.027,INK,.025,part=bay+'top')
            panel(m,-s,-w+.05,z,2.578,span-.063,.226,SMOKE,part=bay+'top')
            m.box(TRIM,s*(w-.012),1.219,z,.067,.06,span)
            m.box(LIP,s*(w+.02),1.178,z,.022,.021,span)
            m.box(TRIM,s*(w+.005),1.084,z-span*.5,.014,.175,.017)
            if shell:
                m.box(accent,s*(w+.005),1.013,z,.028,.198,span)
            else:
                m.box(accent,s*(w+.003),1.109,z,.018,.144,span)
                m.box(TEAL,s*(w+.009),1.007,z,.017,.044,span)
            panel(m,s,w+.006,z,2.866,span*.783,.162,paint,.031)
        scuffs(m,s,w+.021,1.076,.406,3.408,.11,59+s)
        hazard_stripe(m,s,w+.024,1.079,s*1.317-.435,7)
        if shell:
            for z in (.295,.812,1.303):
                panel(m,s,w+.003,z,.602,.472,.595,'#a99d87',.019,STEEL,.011)
                panel(m,s,w+.017,z,.746,.113,.04,TRIM)
            # Hand straps, dashboard and rear seating are visible through the torn bays.
            m.box(LIP,.566*s,2.628,.024,.073,.052,8.82)
            m.box(TRIM,s*.588,1.068,-5.286,.918,.3,.28)
            m.box(TRIM,s*.681,.908,5.208,.97,.62,.399)
            seat(m,s*.659,4.914,.258)
        m.box(INK,s*(w-.037),1.957,5.419,.097,1.458,.172)
        if not shell:
            for door,z in enumerate((-4.668,.053)):
                if s<0:
                    continue
                for i in SIDES:
                    a=z+i*.349
                    panel(m,s,w+.022,a,1.517,.701,2.351,INK,.032,part='$skin')
                    for j,y in enumerate((1.052,2.094)):
                        pane = 'door'+str(door*4+(i+1)+j)
                        panel(m,s,w+.039,a,y,.545,.928,SMOKE,.079,STEEL,.023,part=pane)
                m.box(STEEL,s*(w+.038),1.522,z,.042,2.343,.057)
            for j in range(10):
                m.box(TRIM,s*(w+.006),.748,4.138+.102*j,.027,.446,.039)
        for z in (-5.047,-1.83,1.789,5.036):
            panel(m,s,w+.02,z,2.878,.153,.056,AMBER,.024,TRIM,.011)
    if shell:
        seat(m,-.722,-4.533,.235)
        rod(m,TRIM,(-.697,.954,-5.25),(-.697,1.284,-4.98),.048)
        for j in SIDES:
            m.box(TRIM,0,.168,j*5.522,2.511,.277,.205)
            m.box(INK,0,.197,j*5.379,2.414,.058,.136)
        # Driver's console sits inside the end bulkhead, clear of the door.
        m.box(INK,-.52,1.196,-5.143,.792,.177,.08)
        for j in range(6):
            m.box(AMBER if j==1 else TRIM,-.806+j*.087,1.183,-5.092,.051,.031,.032)
        def spoke(j):
            t=tau*j/12
            return (-.697+.197*cos(t),1.284+.087*sin(t),-4.98+.172*sin(t))
        for j in range(12):
            rod(m,INK,spoke(j),spoke(j+1),.017,5)
            if j%4==0:
                rod(m,TRIM,(-.697,1.284,-4.98),spoke(j),.024,5)
    hull(m,paint,(2.67,w,-5.573,5.696,.224),(2.729,w+.011,-5.621,5.707,.212),
         (2.938,w,-5.586,5.692,.235),(3.032,w-.076,-5.471,5.59,.204),
         (3.076,w-.17,-5.376,5.478,.181))
    hull(m,TRIM,(2.688,w+.013,-5.622,5.711,.22),(2.754,w+.013,-5.61,5.711,.204))
    air_unit(m)
    for s in SIDES:
        z=s*5.557
        hull(m,paint,(.178 if shell else .357,w-.078,z-.151,z+.151,.091),
             (.507,w,z-.18,z+.18,.156),(1.173,w,z-.182,z+.182,.164),
             (1.23,w,z-.166,z+.166,.147))
        hull(m,TRIM,(.248 if shell else .319,w-.04,z-.241,z+.241,.154),
             (.402,w+.015,z-.244,z+.244,.159),(.495,w,z-.22,z+.22,.163))
        panel(m,s*2,5.745,0,1.041,2*w-.252,.173,accent)
        # Front and rear returns, including the driver's windscreen and rear hatch.
        for t in SIDES:
            x=t*(w-.074)
            m.box(INK,x,1.933,z,.124,1.525,.197)
            m.box(paint,x,1.93,z-s*.089,.089,1.515,.042)
            if s>0:
                panel(m,2,5.741,t*(w-.212),.777,.167,.469,'#6a2116',.061,INK,.013)
                for j,color in enumerate((RED,LENS,AMBER)):
                    panel(m,2,5.764,t*(w-.212),.638+.134*j,.108,.099,color)
        plate(m,s,5.778,.574,0,True)
    windscreen(m,w-.119,1.194,2.7,5.755,5.599,True)
    panel(m,2,-5.535,0,1.971,2*w-.211,1.452,SMOKE,.063,INK,.037,.104,'front')
    panel(m,-2,5.619,0,2.875,1.867,.274,INK,.039)
    for j in range(11):
        m.box('#a37035',-.567+.103*j,2.861,-5.631,.054,.017*(1+j%3),.015)
    lights(m,5.748,.735,w-.371,True)
    panel(m,2,5.664,0,1.956,w*2-.238,1.523,SMOKE,.061,INK,.065,part='rear')
    panel(m,-2,-5.575,0,1.956,w*2-.238,1.523,GLASS,.061,INK,.065,part='rear')
    panel(m,2,5.708,0,2.866,1.787,.202,TRIM,.072)
    for j in range(4):
        m.box(TRIM,0,.71+.065*j,5.754,1.392,.036,.033)
    for s in SIDES:
        for z in (-5.511,5.498):
            m.box(GLASS,s*(w-.042),1.979,z,.059,1.461,.243)
    mirrors(m,w,-5.547,2.104,.46)
    return m

def truck():
    """Cab-over delivery truck, corrugated sides and a recessed, unloaded tail."""
    m=Panels()
    w=1.148
    paint='#939887'
    zs=(-2.64,2.35)
    chassis(m,w,-3.678,3.739,1.03,zs,.465)
    skirts(m,w,-3.537,-1.78,1.126,zs[:1],.465,paint,.351)
    skirts(m,1.197,1.67,3.122,1.057,zs[1:],.465,TRIM,.337)
    hull(m,paint,(.458,w-.032,-3.746,-3.252,.163),
         (1.122,w,-3.728,-3.249,.153))
    hull(m,TRIM,(.318,w-.052,-3.798,-3.471,.117),
         (.484,w+.017,-3.808,-3.461,.131),(.679,w+.017,-3.804,-3.476,.144))
    start = len(m.data['c'])
    hull(m,paint,(1.119,w,-3.747,-1.72,.161),(1.473,w,-3.71,-1.716,.158),
         (2.411,w-.058,-3.372,-1.747,.141),(2.54,w-.048,-3.419,-1.73,.132),
         (2.636,w-.144,-3.292,-1.851,.159))
    m.mark(start, '$skin')
    windscreen(m,.995,1.483,2.398,3.713,3.382)
    mirrors(m,w,-3.337,1.976,.526)
    panel(m,-2,3.76,0,1.062,1.297,.579,INK,.103)
    for j in range(6):
        m.box(STEEL,0,.821+j*.087,-3.776,1.219,.033,.035)
    panel(m,-2,3.766,0,1.351,1.405,.067,LIP)
    plate(m,-1,3.819,.547,0,True)
    lights(m,3.745,.823,.839)
    for s in SIDES:
        for tint,pad,o in ((INK,0,.015),(GLASS,.044,.019)):
            corners=[]
            for z,y in ((-3.524+pad,1.488+pad),(-1.917-pad,1.488+pad),
                        (-1.917-pad,2.387-pad),(-3.234+pad,2.387-pad)):
                corners.append((s*(w+o-.062*(y-1.477)),y,z))
            start = len(m.data['c'])
            m.face(tint,*(corners if s>0 else reversed(corners)))
            m.mark(start, ('left0' if s<0 else 'right0') if tint==GLASS else '$skin')
        rod(m,TRIM,(s*(w+.027),1.49,-3.013),(s*(w-.027),2.393,-3.013),.025)
        panel(m,s,w+.019,-2.649,1.379,1.732,.086,TEAL)
        panel(m,s,w+.018,-2.081,1.225,.21,.071,INK)
        m.box(STEEL,s*1.098,.368,-1.894,.22,.062,.385)
        # Side guards below the cargo deck protect the tanks.
        m.box(TRIM,s*.901,.637,.142,.351,.566,2.415)
        for y in (.373,.651):
            m.box(STEEL,s*1.131,y,-.055,.083,.085,2.908)
            m.box(AMBER,s*1.178,y,-.055,.015,.052,.31)
        for z in (-1.313,.066,1.196):
            m.box(TRIM,s*1.089,.571,z,.061,.544,.061)
    hull(m,TRIM,(.981,1.229,-1.57,3.786,.055),(1.123,1.238,-1.579,3.792,.068),steps=2)
    m.box('#484337',0,2.246,.554,2.328,2.281,4.118)
    m.box(IVORY,0,3.436,1.1,2.481,.117,5.37)
    m.box(IVORY,0,2.271,-1.557,2.44,2.3,.104)
    for s in SIDES:
        m.box(IVORY,s*1.176,2.259,1.105,.092,2.294,5.342)
        for i in range(22):
            z=-1.431+i*.242
            m.box('#8a8a79',s*1.235,2.246,z,.043,2.254,.047)
            m.box(TEAL,s*1.224,1.996,z,.019,.312,.228)
            m.box(OCHRE,s*1.224,1.732,z,.017,.057,.227)
            if i%2==0:
                m.box(RED,s*1.25,1.175,z,.019,.068,.225)
        for z in (3.721,-1.536):
            m.box(STEEL,s*1.193,2.27,z,.112,2.4,.148)
        for y in (1.145,3.397):
            m.box(LIP,s*1.22,y,1.101,.079,.09,5.361)
        for z in (2.98,3.499):
            m.box(LIP,s*1.239,2.29,z,.062,2.303,.061)
        for y in (1.542,2.266,3.028):
            m.box(TRIM,s*1.195,y,3.774,.112,.151,.086)
        panel(m,2,3.778,s*.918,.901,.493,.168,RED,.059,INK,.031)
        panel(m,2,3.792,s*1.023,.907,.128,.085,AMBER)
        for j in range(3):
            m.box(TRIM,s*1.069,1.928+j*.133,2.799,.173,.046,.283)
    for x,y,z,w,h,d in ((-.58,1.571,3.15,.96,.898,.886),(.46,1.359,2.99,.84,.472,.676)):
        m.box('#916d48',x,y,z,w,h,d)
        for s in SIDES:
            m.box('#64482f',x+s*w*.29,y,z,.042,h+.023,d+.026)
    m.box(STEEL,0,.452,3.703,2.338,.177,.136)
    plate(m,1,3.782,.441,0,True)
    return m


def mixer():
    m=Mesh()
    for s in SIDES:
        wheel(m,s,.597,.576,.25,14)
        m.box(TRIM,s*.356,.323,.017,.071,.118,1.451)
        rod(m,TRIM,(s*.357,.051,-.589),(s*.357,1.013,-.061),.051)
        rod(m,TRIM,(s*.357,.326,.569),(s*.357,1.013,-.061),.044)
        m.box(STEEL,s*.357,.04,-.584,.152,.079,.218)
    m.box(RUBBER,0,.341,.372,.742,.085,.949)
    hull(m,OCHRE,(.393,.279,.345,.883,.043),(.907,.279,.345,.883,.045),
         (.964,.211,.373,.829,.049),steps=2)
    for j in range(6):
        m.box(INK,0,.634+j*.036,.892,.415,.022,.018)
    rod(m,STEEL,(-.453,1.021,-.033),(.622,1.021,-.033),.061)
    last=None
    # Tilted bell with a rolled nose, deep black interior and gear band.
    for z,r,color in ((.366,.187,RUST),(.315,.302,RUST),(.197,.437,OCHRE),(.034,.478,OCHRE),
                      (-.053,.483,OCHRE),(-.072,.486,RUST),(-.127,.488,STEEL),(-.148,.471,TRIM),
                      (-.377,.444,OCHRE),(-.729,.266,OCHRE),(-.877,.278,RUST),(-.928,.295,STEEL),
                      (-.931,.247,RUST),(-.742,.222,TRIM),(-.422,.294,INK)):
        a=[(r*cos(tau*i/22),1.059+r*sin(tau*i/22)-z*.147,z+r*sin(tau*i/22)*.147)
           for i in range(22)]
        if last:
            m.join(color,a,last)
        else:
            m.face(TRIM,*reversed(a))
        last=a
    m.face(INK,*last)
    def p(i):
        return (.61,1.028+.254*cos(tau*i/18),-.033+.254*sin(tau*i/18))
    for j in range(18):
        rod(m,RUST,p(j),p(j+1),.021,5)
        if j%6==0:
            rod(m,STEEL,(.61,1.021,-.033),p(j),.018,5)
    return m


def container(opened):
    m=Mesh()
    tint='#874937' if opened else '#3f5960'
    m.box(TRIM,0,.016,0,2.397,.032,5.987)
    m.box(STEEL,0,2.533,0,2.428,.112,6.045)
    m.box(tint,0,1.284,2.945,2.349,2.433,.119)
    for j in range(20):
        m.box(STEEL,0,2.598,-2.799+j*.296,2.165,.027,.124)
    for s in SIDES:
        x=-1.083 if opened and s<0 else s*1.137
        m.box(tint,x,1.257,0,.121,2.491,5.959)
        for k in range(21):
            z=-2.752+k*.276
            m.box(tint,x+s*.078,1.266,z,.058,2.306,.124)
            m.box(tint,x-s*.078,1.266,z,.058,2.306,.118)
        for z in (-2.899,2.899):
            m.box(TRIM,s*1.147,1.27,z,.152,2.57,.253)
            for y in (.069,2.517):
                m.box(STEEL,s*1.143,y,z,.161,.132,.267)
                m.box(INK,s*1.228,y,z,.009,.068,.097)
        for y in (.076,2.506):
            m.box(TRIM,s*1.183,y,0,.079,.127,5.891)
        if s<0 and opened:
            m.box(tint,-1.181,1.235,-2.387,.071,2.453,1.199)
            for z in (-2.726,-2.038):
                rod(m,STEEL,(-1.228,.172,z),(-1.228,2.334,z),.027)
            continue
        m.box(tint,s*.567,1.232,-2.922,1.091,2.419,.096)
        for k in range(5):
            m.box(tint,s*.566,.324+k*.454,-2.978,1.053,.228,.043)
            m.box(STEEL,s*1.088,.324+k*.454,-3,.186,.095,.064)
        for t in (.239,.867):
            rod(m,LIP,(s*t,.057,-3.025),(s*t,2.468,-3.025),.026)
            for y in (.101,.621,1.322,1.882,2.425):
                m.box(STEEL,s*t,y,-3.037,.115,.072,.054)
            m.box(LIP,s*(t+.114),.878,-3.071,.302,.042,.032)
        m.box(OCHRE,s*.563,2.057,-3.021,.421,.166,.025)
        m.box(INK,s*.56,2.047,-3.036,.325,.029,.016)
    return m


def wreck(source, half, length, height):
    """Dented near-side wing and a sagging roof. Keep the tyres on the ground."""
    # Keep the undeformed sections for cutting the door openings. Applying
    # the dent last keeps the seals and both sides of a pane registered.
    mesh = Coachwork(deform(source.data, half, length, height))
    mesh.rest = source.data
    mesh.profile = half, length, height
    return mesh


def deform(data, half, length, height):
    v = list(data['v'])
    for i in range(0,len(v),3):
        x,y,z = v[i:i+3]
        f=max(0,1-(z+length)*.498)*max(0,min(1,(y-.53)*2))
        corner=max(0,.53+.54*x/half)*f
        dent=max(0,1-abs(z-.76)*1.36)*max(0,x/half)*min(1,y)
        v[i:i+3]=[round(a,5) for a in (x-.114*corner-.154*dent,
            y*height-.173*corner-.083*dent,
            z+.292*corner+.053*f)]
    paint={'#a39981':'#85857b','#bcb5a2':'#989689','#21555a':'#84412c',GLASS:SMOKE}
    return {'v':v, 'c':[paint.get(c,c) for c in data['c']], 'i':data['i']}


def dress_transport(world):
    meshes=world['meshes']
    coach=bus()
    cargo=van()
    meshes.update(van=cargo.data,ambulance=van(True).data,truck=truck().data,
                  bus=coach.data,bus_shell=bus(True).data,mixer=mixer().data,
                  container=container(False).data,open_hold=container(True).data,
                  evac_bus=wreck(coach,1.229,5.8,1.047),evac_van=wreck(cargo,1.002,2.7,1))
    # Each crash-site vehicle used to be 5 or 10 boxes. Merge only those
    # belonging to the same rigid assembly, retaining all collision transforms.
    objects=world['objects']
    scene=[]
    spans={(2.62,1.22,11.6):('evac_bus',10), (2.1,1.22,5.3):('evac_van',5)}
    i=0
    while i<len(objects):
        o=objects[i]
        i+=1
        key=tuple(o.get('size',()))
        if o['id'].startswith('CrashSites/Slab_') and key in spans:
            mesh,n=spans[key]
            m=o['m']
            o=dict(id=o['id'],m=m[:9]+point(m,0,-.88,0),layer=o['layer'],
                   mesh=mesh,mat='wreckage',shapes=[q for p in objects[i-1:i-1+n] for q in p['shapes']])
            i+=n-1
        if o['mesh'] in ('van','ambulance','truck','bus','bus_shell','mixer','container','open_hold'):
            o['mat']='wreckage'
        scene.append(o)
    objects[:]=scene
