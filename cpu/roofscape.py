"""Rooftop silhouettes, upper plant rooms and exposed floors above the playable city."""

from math import cos, sin, tau
from random import Random

from boulevard import Mesh
from export_world import compose
from ruined_blocks import beam, cable, pose


steel, rim, zinc, soot = '#4c4a46', '#77756c', '#a6a28f', '#302f30'
rust, brass, enamel, mortar = '#773e2c', '#af8a54', '#425754', '#a69987'


def casing(m, color, x, y, z, w, h, d, chamfer, inset=0):
    """Bevel service ducts and the stepped cladding of office tower crowns."""
    def section(y, inset):
        a, b = w/2-inset, d/2-inset
        r = min(a*.8, b*.8, chamfer)
        return [(x+u, y, z+v) for u,v in
                [(-a+r,-b),(a-r,-b),(a,-b+r),(a,b-r),
                 (a-r,b),(-a+r,b),(-a,b-r),(-a,-b+r)]]
    top = section(y+h,inset)
    bottom = section(y,0)
    m.face(color, *top)
    m.face(color, *reversed(bottom))
    m.join(color,top,bottom)


def flue(m, x, z, y, r, courses, segments=12):
    for i,(radius,height,color) in enumerate(courses):
        ring = [(x+r*radius*cos(tau*j/segments), y+height, z+r*radius*sin(tau*j/segments))
                for j in range(segments)]
        if i:
            m.join(color,ring,last)
        else:
            m.face(color,*reversed(ring))
        last = ring
    m.face(soot,*ring)


def reservoir():
    """The riveted cistern sits on its own braced support table."""
    m = Mesh()
    for j in range(4):
        a,b = ((-1,-1),(1,-1),(1,1),(-1,1))[j]
        foot = (2*a,0,2*b)
        beam(m,steel,foot,(1.55*a,4,1.55*b),.31)
        beam(m,rust,foot,(-1.55*b,4,1.55*a),.16)
        m.box(mortar,2*a,.22,2*b,.73,.45,.73)
    casing(m,steel,0,3.88,0,4.86,.36,4.86,.61)
    flue(m,0,0,4.18,2.38,[
        (.73,0,rust),(1,.62,rust),(1,4.51,'#735948'),(1.03,4.58,zinc),
        (1.03,4.71,rim),(.25,5.76,steel),(.25,6.08,rim)],16)
    for h in (4.78,5.97,7.31,8.59):
        flue(m,0,0,h,2.445,[(1,0,steel),(1,.135,steel)],16)
    for x in (-.33,.33):
        m.box(steel,x,4.57,2.63,.085,9.14,.085)
        beam(m,steel,(x,9.11,2.63),(x,9.11,1.72),.085)
        beam(m,steel,(x,4.02,2.63),(x,4.02,1.92),.085)
    for i in range(21):
        m.box(rim,0,.2+.416*i,2.63,.71,.056,.07)
    beam(m,steel,(1.85,0,1.43),(1.85,5.72,1.43),.27)
    return m


def telecom(bent):
    """Lattice legs follow the same buckled spine as the upper service deck."""
    m = Mesh()
    def shift(y):
        return max(0,y-9)*.54 if bent else 0
    for j in range(4):
        a,b = ((-1,-1),(1,-1),(1,1),(-1,1))[j]
        m.box(mortar,2.1*a,.29,2.1*b,.93,.58,.93)
        def corner(y,a=a,b=b):
            r=2.1-y*.091
            return (a*r+shift(y),y,b*r)
        for i in range(6):
            y=i*3
            p,q=corner(y),corner(y+3)
            beam(m,rust if i%2 else rim,p,q,.24 if i<3 else .16)
            beam(m,steel,p,corner(y,-b,a),.16)
            beam(m,rim,p,corner(y+3,-b,a),.12)
            if i<3: beam(m,steel,q,corner(y,-b,a),.11)
        m.box(zinc,shift(15)+1.03*a,15.34,1.03*b,.39,2.8,.39)
    for y,w in ((9,4.1),(13.5,2.84),(18,2.3)):
        m.box(steel,shift(y),y,0,w,.25,w)
        m.box(rust,shift(y)-w*.47,y+.46,0,.1,1.,w)
    beam(m,steel,(shift(18),18,0),(shift(22),22,0),.23)
    beam(m,rim,(shift(22),22,0),(shift(25),25,0),.1)
    cable(m,(shift(18),18,0),(-2.1,1,2.1),2.8,.07)
    if bent:
        cable(m,(shift(17),17,0),(1.42,9,1.4),5.35,.07,rust)
    return m


def plant():
    m=Mesh()
    casing(m,'#837869',0,0,0,10.7,4.93,6.8,.68)
    casing(m,soot,0,4.76,0,11.3,.42,7.4,.74)
    casing(m,rim,0,5.18,0,11.4,.24,7.5,.79)
    for k in range(2):
        x=-2.52+k*4.93
        m.box(soot,x,2.5,3.44,4.2,3.33,.11)
        for j in range(8):
            m.box(steel,x,1.06+.41*j,3.58,4.02,.13,.26)
        h=4.6-1.54*k
        flue(m,x,-.66,5.31,.92,[(1,0,steel),(1,h,rim),(1.16,h+.1,zinc),
                                (1.16,h+.41,steel),(.83,h+.41,zinc),(.83,h,soot)])
    for x,h in ((5.58,3),(5.98,3.49)):
        beam(m,rust,(x,0,1.51),(x,h,1.51),.26)
        beam(m,rust,(x,h,1.51),(4.6,h,1.51),.26)
    return m


def remnant(width,depth,levels,seed):
    """Set-back floors have broken corners. The core survives on one side."""
    rng=Random(seed)
    m=Mesh()
    a,b=width/2,depth/2
    height=3.92
    casing(m,'#756f62',-.37*a,0,-.32*b,.77*a,levels*height+1.31,1.14*b,.45)
    for n in range(levels):
        y=(n+1)*height
        right=a*(1-.43*n)
        # Undercut edge, torn concrete lip and the darker soffit.
        outline=[(-a,-b),(right,-b),(right,-.2*b),(right-.21*a,.28*b),
                 (right-.17*a,.49*b),(right-.45*a,.64*b),(right-.63*a,.97*b),
                 (right-.68*a,.79*b),(right-.91*a,b),(-.8*a,b),(-a,.88*b)]
        low=[];high=[]
        for x,z in outline:
            high.append((x,y+.12,z))
            low.append((x-.12,y-rng.uniform(.22,.43),z-.08))
        for j in range(len(high)):
            m.face(mortar,(-.51*a,y+.12,0),high[j-1],high[j])
            m.face(steel,(-.51*a,y-.34,0),low[j],low[j-1])
            m.face(rng.choice((rim,steel,mortar)),high[j-1],low[j-1],low[j],high[j])
        for x in (-.88*a,-.32*a,right-.35*a):
            m.box(rim,x,y-height/2,-.73*b,.63,height,.59)
        m.box(mortar,-.89*a,y-height/2,.74*b,.63,height,.59)
        # A half-peeled curtain wall, revealing the empty plant space.
        for j in range(6):
            x=-a+.42+a*.166*j
            m.box(steel,x,y-height/2,b*.84,.145,height,.22)
            if j<2 or rng.random()<.34 and j<5:
                m.box(enamel,x+a*.084,y-height/2,b*.83,.164*a,height-.65,.12)
        for j in range(8):
            u=(.12*j-.78)*a
            beam(m,rust,(right+u-.31*a,y-.16,.02*b),
                 (right+u+rng.uniform(-.75,.75),y-rng.uniform(.27,2.24),b+rng.uniform(0,1.32)),.127)
        beam(m,steel,(right-.48*a,y-height,-.63*b),(right-.3*a,y-.13,.44*b),.29)
    for j in range(5):
        x=-.89*a+.33*a*j
        if j==4 and levels>1:continue
        h=levels*height
        beam(m,steel,(x,h,-b*.83),(x+rng.uniform(-.76,.46),h+rng.uniform(.6,3.2),-b*.71),.29)
    cable(m,(-.83*a,height-.07,.8*b),(a*.41,height-.1,.52*b),3.15,.065)
    return m


def split_screen():
    """Empty billboard skeleton and a few torn strips of sheet metal."""
    m=Mesh()
    for x in (-5.8,0,5.8):
        m.box(mortar,x,.27,0,1.,.55,1.33)
        beam(m,rust,(x,0,0),(x,7.15,.46),.29)
        beam(m,steel,(x,0,-2.27),(x,5,.23),.19)
    for y in (2,4.3,6.9):
        m.box(steel,-.86,y,y*.071,16,.24,.24)
    for i in range(12):
        x=-8.47+1.32*i
        if i in (2,7,8):continue
        beam(m,rim,(x,2,.31),(x,7,.56),.16)
        if i in (5,6,10):continue
        beam(m,'#713626' if i<3 else '#5f665f',(x,2,.41+(.86 if i==3 else 0)),
             (x,6.92,.63),1.25,.075)
    cable(m,(-8.,2,.14),(2.9,4.31,.34),3.42,.078)
    return m


def crown(tall):
    m=Mesh()
    for j in range(3):
        h=7 if tall else 4
        w=23-5*j
        y=j*h
        casing(m,enamel,0,y,0,w,h-.44,w-4,2.83,1.5)
        casing(m,steel,0,y+h-.44,0,w-2,.44,w-6,2.41)
        for side in (-1,1):
            for i in (-1,0,1):
                beam(m,rim,(i*2.71,y,side*(w-4)*.5),(i*2.71,y+h,side*(w-7)*.5),.74)
    m.box(brass,0,3*h+1.1,0,6,2.35,4.1)
    m.box(steel,0,3*h+5.6,0,.49,8,.49)
    if tall:
        beam(m,zinc,(0,3*h+9.5,0),(0,3*h+19.5,0),.22)
    return m



def cradle():
    """A facade maintenance cradle stranded below the broken roof rail."""
    m=Mesh()
    for j,x in enumerate((-3.7,3.7)):
        m.box(steel,x,.25,-2.12,.94,.56,3.84)
        beam(m,steel,(x,0,-1.71),(x,2.61,-1.71),.46)
        beam(m,rust,(x,1.62,-4.11),(x,2.9,2.96),.42)
        beam(m,steel,(x,0,-3.64),(x,1.94,-3.22),.32)
        beam(m,steel,(x,0,-1.71),(x,2.77,2.29),.19)
        m.box(rim,x,2.03,-3.5,.74,.8,1.01)
        cable(m,(x,2.81,2.95),(x,-10.4-3.1*j,1.13),2,.062,soot)
    for y in (-11.53,-10.33):
        beam(m,'#8d5c31',(-4.51,y+.34,1.13),(4.51,y-3.42,1.13),.13,1.34 if y<-11 else .17)
    for j in range(9):
        x=-4.45+1.114*j
        m.box(steel,x,-12.46-.417*x,1.14,.11,1.29,.13)
    return m


def parapet(width):
    """Split cap flashing with louvres below the outboard edge."""
    m=Mesh()
    a=width/2
    m.box(steel,0,-.36,.22,width,.78,.63)
    m.box(mortar,0,.16,-.12,width,.38,.82)
    m.box(zinc,0,.38,-.12,width+.14,.11,.96)
    for n in range(4):
        u=(-.375+.25*n)*width
        if n<3:
            m.box(rim,u,-.31,.52,width*.25-.092,.39,.15)
        else:
            beam(m,rust,(u-width*.11,-.31,.54),(u+width*.1,-1.36,1.16),.37,.095)
    for u in (-a+.3,-a*.66,-a*.33):
        beam(m,steel,(u,.2,.31),(u,1.76,.31),.09)
    beam(m,rust,(-a+.27,1.76,.31),(-a*.33,1.76,.31),.112)
    beam(m,rim,(-a+.27,1.16,.31),(-a*.33,1.16,.31),.092)
    for i in range(6):
        m.box(steel,-a*.65,-.84-.51*i,.18,a*.52,.16,.47)
    for u in (-a*.9,-a*.4):
        m.box(rim,u,-2,.15,.126,3.52,.39)
    return m


def attic(seed, bays):
    """Burnt-out upper service bays. Exposed sills cast shadows on the void."""
    m=Mesh()
    rng=Random(seed)
    width=3.22*bays
    m.box('#393838',0,-4.1,.061,width,8.28,.16)
    # One end of the parapet has been torn out with the missing glass.
    for i in range(bays):
        x=(i+.5-bays/2)*3.22
        tint=rng.choice((mortar,steel,rim,'#786455'))
        top=rng.choice((.18,1.16,1.07,.97))
        m.box(tint,x,top/2-.21,.22,3.216,top+.42,.88)
        if top>.4:
            m.box(steel,x,top+.05,.19,3.22,.11,1.)
        else:
            for t in (-1,0,1):
                beam(m,rust,(x+t,.1,.33),
                     (x+t+rng.uniform(-.6,.1),rng.uniform(.6,1.42),.53),.092)
        for j in range(2):
            y=-4*j
            m.box(tint,x-1.45,y-2,.41,.32,4,.58)
            m.box(rim,x,y-4,.42,3.24,.53,.81)
            m.box(steel,x,y-4.29,.62,3.23,.15,.49)
            for k in range(2):
                u=x-.58+1.44*k
                if rng.random()<.32:
                    m.box(enamel,u,y-2,.49,1.43,3.44,.093)
                    m.box('#727772',u,y-.71,.55,1.42,.56,.072)
                else:
                    # Ragged glazing and the cable dangling from the transom.
                    m.box(soot,u,y-2,.204,1.45,3.47,.12)
                    for t in range(4):
                        a=u-.7+t*.35
                        m.face(rng.choice(('#534f48','#41545a','#657677')),
                               (a,y-.26,.53),(a+.35,y-.26,.53),
                               (a+.13,y-rng.uniform(.43,1.31),.54))
                    if k and rng.random()>.47:
                        beam(m,rust,(u-.55,y-.16,.56),(u+.54,y-3.75,.71),.13)
            m.box(rust,x+.14,y-2,.52,.086,3.76,.16)
    m.box(mortar,width*.5-.1,-4,.4,.32,8.,.79)
    beam(m,steel,(-.46*width,-.21,.41),(-.24*width,-3.21,1.62),.24)
    cable(m,(-.44*width,-.24,.69),(.34*width,-4.,.81),6.11,.07)
    beam(m,'#6f6455',(width*.19,-4.16,.64),(width*.31,-7.1,1.21),.38,.16)
    return m


def gable():
    """Steep copper mansard with broken dormers and a clock lantern."""
    m=Mesh()
    copper='#517467'
    limestone='#c9b491'
    casing(m,mortar,0,0,0,18.2,1.6,14.2,1.17)
    casing(m,soot,0,1.54,0,18.4,.61,14.4,1.17)
    casing(m,copper,0,2.1,0,18.3,6.5,14.3,1.45,3.51)
    casing(m,enamel,0,8.6,0,11.5,.62,7.52,1.27)
    for s in (-1,1):
        for x in (-7.2,-5.8,-4.5,-1.67,0,1.67,4.5,5.8,7.2):
            beam(m,enamel,(x,2.1,s*7.16),(x*.61,8.7,s*3.65),.168)
        for x in (-4,4):
            casing(m,mortar,x,2.05,s*6.,2.51,2.41,1.95,.31)
            m.box(soot,x,3.27,s*6.98,1.79,1.72,.22)
            for k in (-1,1):
                beam(m,rim,(x+1.54*k,4.27,s*6.36),(x,5.68,s*6.21),2.53,.25)
        for x in (-5,5):
            m.box(rust,x,8.8,s*2.31,.86,3.81,.92)
            m.box(steel,x,10.59,s*2.31,1.21,.43,1.27)
    casing(m,limestone,0,8.75,0,6.65,5.91,6.65,.38)
    casing(m,rim,0,14.48,0,7.3,.64,7.3,.52)
    casing(m,copper,0,15.1,0,7.1,4.27,7.1,1.21,2.46)
    flue(m,0,0,19.31,.7,[(1,0,steel),(.76,1.1,brass),(.24,1.29,steel),(.18,5.4,rim)])
    # Four dials share a frozen time and a tarnished raised metal rim.
    for k in range(4):
        angle=tau*k/4
        def pt(u,h,d):
            return (u*cos(angle)+d*sin(angle),11.85+h,d*cos(angle)-u*sin(angle))
        for r,d,c in ((2.41,3.36,steel),(2.12,3.43,'#d2bc97')):
            m.face(c,*(pt(r*sin(tau*t/20),r*cos(tau*t/20),d) for t in range(20)))
        for n in range(12):
            a=n*tau/12
            beam(m,soot,pt(1.66*sin(a),1.66*cos(a),3.47),pt(1.94*sin(a),1.94*cos(a),3.47),.149)
        beam(m,soot,pt(.21,-.11,3.53),pt(-1.53,.59,3.53),.188)
        beam(m,soot,pt(.04,-.22,3.56),pt(.54,1.05,3.56),.207)
    return m


def broken_crown():
    """Fractured upper core and hollow steel diagrid with torn cladding."""
    m=Mesh()
    casing(m,'#696a64',-3.2,0,0,5.68,17.65,9.1,.74)
    casing(m,soot,-3.2,17.62,0,5.98,1.42,9.27,.74)
    for s in (-1,1):
        for j in range(4):
            x=-5.86+j*1.56
            m.box(zinc if j==0 else rim,x,9.55,s*4.53,.31,19.1,.61)
        # The missing corner folds towards the street.
        for x,y in ((-5.86,24.7),(-2.01,22.8),(1.91,16.6),(5.77,11.02)):
            beam(m,rim,(x,0,s*5.72),(x,y,s*5.72),.55)
            beam(m,steel,(x,y,s*5.72),(x+.49,y+1.97,s*6.11),.19)
            if x>1:
                beam(m,rust,(x,y,s*5.72),(x+3.1,y-6.1,s*7.87),.36)
        for j in range(5):
            y=4.63*j+.32
            right=5.92-max(0,j-2)*3.89
            m.box(steel,(right-6)/2,y,5.73*s,right+6,.53,.82)
            beam(m,zinc,(-5.92,y+.38,s*6.03),(right,y+.38,s*6.03),.19)
            if j<2:
                beam(m,rim,(-5.96,9.22*j,s*6.11),((5.86 if j==0 else -.91),9.22*j+9.58,s*6.11),.51)
            if j>=4:continue
            for k in range(6-2*max(0,j-1)):
                x=-5.86+1.94*k
                if j+k<3 or j==0 and k==5:
                    m.box(enamel,x+.94,y+2.39,s*5.84,1.85,3.96,.19)
                elif j+k==4:
                    beam(m,'#567370',(x+.94,y+4.45,s*5.83),(x+.43,y+1.01,s*7.61),1.78,.17)
        beam(m,rim,(-5.91,24.6,s*5.79),(-1.84,22.66,s*5.79),.55)
        beam(m,rust,(-2.11,22.77,s*5.76),(6.91,16.02,s*6.43),.37)
        cable(m,(-5.92,23.81,s*5.96),(4.62,10.37,s*6.02),8.11,.068)
    for x,y in ((-5.8,23.62),(-2.01,22.7),(1.91,14.2),(5.77,9.61)):
        beam(m,steel,(x,y,-5.8),(x,y,5.8),.46)
        beam(m,rim,(x,y,-5.8),(x,.21,5.8),.36)
        if x<0:
            beam(m,rust,(x,18.86,0),(x-.94,27.5+x*.56,1.03),.24)
    return m


def escape():
    """A steel escape, zigzag flights, several broken rails and fire doors."""
    m=Mesh()
    for s in (-1,1):
        m.box(steel,s*3.49,-9.42,1.8,.19,19.7,.21)
    for j in range(6):
        s=(-1)**j
        y=-3.8*j
        m.box(steel,2.91*s,y,1,1.61,.21,2.22)
        m.box(rim,2.91*s,y+1.1,2.,1.55,.089,.094)
        m.box(steel,2.25*s,y+.55,2.,.091,1.1,.091)
        if j:
            m.box(soot,2.89*s,y+1.18,.05,1.26,2.35,.18)
            m.box('#654741',2.88*s,y+1.09,.15,1.08,2.16,.09)
            m.box(steel,2.88*s,y+1.68,.205,.91,.72,.04)
        if j==5:break
        for z in (.24,1.91):
            beam(m,steel,(s*2.32,y,z),(-s*2.32,y-3.8,z),.13,.2)
            if j!=2:beam(m,rust,(s*2.32,y+1.1,z),(-s*2.32,y-2.7,z),.091)
        for k in range(13):
            u=(k+.5)/13
            x=s*2.32*(1-2*u)
            m.box(rim,x,y-3.8*u,1.08,.373,.12,1.73)
            if k%4==0 and j!=2:
                m.box(rust,x,y-3.8*u+.53,1.91,.082,1.16,.078)
    cable(m,(-3.49,-3.74,1.94),(3.5,-7.55,1.94),8.96,.044)
    return m


def terrace():
    """Three bays of individual enclosed balconies and torn fabric awnings."""
    m=Mesh()
    rng=Random(4178)
    for j in range(6):
        y=-j*3.8
        casing(m,mortar,0,y-.37,1.13,10.28,.38,2.52,.36)
        if j==0:continue
        for k in range(-1,2):
            x=k*3.32
            m.box(rim,x-1.63,y+1.73,.95,.14,3.56,1.99)
            m.box('#796659',x,y+.49,2.11,3.26,1.,.16)
            m.box(zinc,x,y+1.,2.1,3.32,.11,.31)
            if rng.random()<.48:
                for t in range(3):
                    u=x+(t-1)*1.072
                    m.box(steel,u-.56,y+2.22,2.08,.092,2.43,.096)
                    if rng.random()<.67:m.box(enamel,u,y+2.14,2.046,1.03,2.35,.08)
            else:
                shade=rng.choice(('#7a3928','#4f645e','#91643b'))
                beam(m,shade,(x,y+3.14,2.11),(x+.12,y+2.68,2.98),3.22,.081)
                for t in (-1,1):
                    beam(m,rim,(x+1.4*t,y+2.38,1.73),(x+1.4*t,y+2.78,2.88),.093)
        m.box(steel,5.01,y+1.73,1.14,.24,3.55,2.31)
    return m


def bracing():
    """Three structural bays with deep, cast-shadow steel outriggers."""
    m=Mesh()
    for x in (-6.1,6.1):
        m.box(zinc,x,-18,.72,.63,37.8,1.65)
        m.box(steel,x,-17,1.65,.35,36.1,.35)
    for j in range(4):
        y=-12*j
        m.box(rim,0,y,.72,12.92,.62,1.66)
        m.box(steel,0,y+.48,.71,12.88,.29,1.63)
        if j:
            for s in (-1,1):
                beam(m,zinc,(-6.12*s,y,1.15),(6.12*s,y+12,1.15),.81,.67)
            m.box(steel,0,y+6,1.51,1.5,1.43,.41)
    return m


def mill():
    """Saw-tooth factory roof, offset furnace stacks and service gantry."""
    m=Mesh()
    for i in range(4):
        x=-12+i*6
        for z in (-9,9):
            m.face(rim,(x,0,z),(x+4.85,4.93,z),(x+6,0,z))
        beam(m,'#655449',(x,.08,0),(x+4.85,5.01,0),18,.21)
        beam(m,enamel,(x+4.85,5.01,0),(x+6,0,0),18,.21)
        for j in range(-3,4):
            beam(m,rim,(x+4.85,5.01,3*j),(x+6,0,3*j),.19,.26)
    for k,h in enumerate((36.53,24.16)):
        x=-7+k*12.5
        flue(m,x,-6,0,2.47,[(1,0,steel),(.9,6,steel),(.88,7,rim),
             (.64,h-7,'#834d3d'),(.6,h-3,zinc),(.58,h,'#834d3d'),(.68,h+.5,soot)])
        for y in (7,13,19):
            flue(m,x,-6,y,2.48,[(1,0,rim),(1,.29,steel)])
    m.box(steel,-.85,13.18,-6,9,.28,1.32)
    for x in (-3,1):
        beam(m,rim,(x-2,13,-5.4),(x,11.68,-5.4),.16)
        beam(m,rim,(x,11.68,-5.4),(x+2,13,-5.4),.16)
    return m


def sail():
    """Sloped glazed fin and deep open service floor on a 25 x 25 m tower."""
    m=Mesh()
    for x in (-10,0,10):
        for z in (-10,0,10):
            m.box(rim,x,3.29,z,1.2,6.71,1.2)
    casing(m,soot,0,0,0,14.62,7,14.66,1.23)
    casing(m,rim,0,6.58,0,25.28,.97,25.28,.79)
    casing(m,enamel,-5.07,7.51,0,10.46,11.72,17.5,.22)
    for s in (-1,1):
        z=s*12.34
        beam(m,rim,(-12.36,34,z),(12.36,8.28,z),1.31,.91)
        for j in range(7):
            x=-12.36+4.12*j
            h=33.98-j*4.29
            beam(m,zinc,(x,7.47,z),(x,h,z),.68)
            if j>0 and j<6:
                a=x-3.82
                m.face('#475b5d',(a,h+3.97,z),(x,h,z),(x,7.13,z),(a,7.13,z))
        beam(m,steel,(-12.36,34,z),(-12.36,7.28,0),.92)
    m.box(rim,-12.36,20.01,0,.72,.76,25.62)
    m.box(rim,-12.36,33.85,0,.72,.76,25.62)
    for j in range(6):
        beam(m,soot,(-12.36+j*3.72,33.94-3.87*j,-12.51),
                     (-12.36+j*3.72,33.94-3.87*j,12.51),.74)
    beam(m,steel,(-12.36,33.94,-11.34),(-12.36,46.62,-11.34),.39)
    return m


def observation_decks():
    """Rings of smoke-dark glass and tapered supports on the river landmark."""
    m=Mesh()
    for cy,r in [(58,22),(143,15),(176,6)]:
        glass='#282d38'
        flue(m,0,0,cy,r,[(.988,-r*.255,steel),(1.036,-r*.21,zinc),
             (1.036,-r*.14,rim),(1.018,-r*.127,glass),(1.018,r*.115,glass),
             (1.042,r*.139,brass),(1.042,r*.203,rim),(.99,r*.253,mortar)],28)
        for j in range(24):
            t=j*tau/24
            x,z=r*1.019*cos(t),r*1.019*sin(t)
            m.box(steel,x,cy,z,.52,r*.303,.52)
    for dx,dz in [(-31,-9),(32,-5),(1,-20)]:
        beam(m,mortar,(dx,3.2,dz),(dx*.21,50,dz*.21),4.3,4.4)
    for cy in (90,108,122):
        casing(m,steel,0,cy,0,21,2.3,8,1.2)
        casing(m,zinc,0,cy+2.22,0,22,.72,9,1.2)
    casing(m,soot,0,3.34,0,72,7,32,4,3.4)
    return m


def wharf_crane():
    """Abandoned luffing crane on the opposite bank."""
    m=Mesh()
    for s in (-1,1):
        for t in (-1,1):
            beam(m,steel,(s*6,0,t*4),(s*2.6,13,t*2),1.52)
        beam(m,rust,(s*4,13,0),(0,30.5,0),.9)
        beam(m,soot,(0,30,0),(s*9,16,0),.37)
    casing(m,steel,0,12,0,12,2,9,1)
    casing(m,rust,-3,14,0,12,4,6,1)
    casing(m,soot,-3,16,-.2,12.3,1.3,6.2,.7)
    for h in (0,2):
        beam(m,rust,(2,15+h,0),(30,34+h,0),.86,1.34)
    for j in range(7):
        x,y=2+j*4,15+j*19/7
        beam(m,rust,(x,y+(j%2)*2,0),(x+4,y+19/7+(1-j%2)*2,0),.58)
    beam(m,steel,(-9,16,0),(0,30,0),.47)
    beam(m,steel,(0,30,0),(30,36,0),.38)
    beam(m,soot,(29,35.4,0),(29,13,0),.32)
    m.box(rust,29,12,0,1.4,2.24,1.32)
    return m


def dress_roofs(world):
    parts={int(o['id'][-4:]):o for o in world['objects']
           if o['id'].count('/')==1 and o['id'][-5:-4]=='_' and o['id'][-4:].isdigit()
           and o.get('size') and not o.get('target') and not o['id'].startswith('Skyline/')}
    kit={'Tower':telecom(False), 'Buckled':telecom(True), 'Cistern':reservoir(),
         'Boiler':plant(), 'Screen':split_screen(), 'Cradle':cradle(),
         'Crown':crown(False), 'Spire':crown(True),
         'Ruins':remnant(20,12,2,65), 'Chipped':remnant(14,9,1,38),
         'Rib':remnant(9,6,1,202), 'Burn':attic(581,3), 'Cladding':attic(219,5),
         'Eave':parapet(21),'Lip':parapet(10.7),
         'Clock':gable(), 'Fracture':broken_crown(), 'Escape':escape(),
         'Wharf':wharf_crane(),'Observation':observation_decks(),
         'Terrace':terrace(), 'Brace':bracing(), 'Mill':mill(), 'Sail':sail()}
    for name,mesh in kit.items():
        world['meshes']['Rooftop/'+name]=mesh.data

    def add(index,name,x=0,z=0,yaw=0,height=0):
        box=parts[index]
        key='Rooftop/'+name
        origin=compose(box['m'],pose(x,box['size'][1]/2+height,z,yaw))
        world['objects'].append({'id':f"{key}_{index}_{len(world['objects'])}",'mesh':key,'m':origin,
                                 'layer':1,'shapes':[],'mat':'detail'})

    # The west bank has a few surviving cisterns, whereas the medical campus
    # has service plant and aerials on its lift towers. Offsets avoid the
    # staircase bulkheads and leave the other side of each roof empty.
    for index,items in {
        303:[('Cistern',0,5)], 310:[('Boiler',0,-2)], 314:[('Rib',1,4)],
        326:[('Tower',1,0)], 331:[('Screen',0,4)], 332:[('Cistern',-3,-6)],
        342:[('Boiler',0,2)], 488:[('Buckled',1,0)], 497:[('Rib',0,0)],
        501:[('Screen',0,3)], 505:[('Boiler',1,6)], 506:[('Cistern',-3,-.5)],
        724:[('Tower',1,1)], 726:[('Screen',-1,5)], 731:[('Boiler',0,1)],
        784:[('Cradle',8,12)],
        785:[('Cistern',.7,-2)], 803:[('Tower',0,3)],
        817:[('Boiler',-1.35,5),('Cistern',4,-6)],
        937:[('Rib',0,8)], 972:[('Chipped',0,-5)], 1014:[('Tower',-1,-3)],
        1351:[('Cistern',2,1)], 1360:[('Boiler',-2,-2)],
        1537:[('Rib',-4,-3)], 1770:[('Cistern',-2,4)],
        1923:[('Rib',0,0)], 2559:[('Cistern',1,-1)],
        2622:[('Boiler',-2,-3)], 2643:[('Rib',-2,-3.34),('Cradle',-2,6.5)],
        2681:[('Cistern',0,-.5)], 2683:[('Buckled',1,1)],
        2687:[('Tower',0,-2)]
    }.items():
        for item in items:
            add(index,*item)

    # Isolated stacks of gutted floors, not a uniform trim around every roof.
    # Side offsets pick exposed facades away from sky bridges and balconies.
    for index,name,offset,yaw in (
        (310,'Burn',-2,90),(331,'Burn',1,0),(488,'Burn',-1,0),
        (722,'Cladding',0,-90),(784,'Cladding',-6,0),(800,'Burn',-9,0),
        (817,'Burn',3,-90),(937,'Burn',-7,-90),(1360,'Burn',1,0),
        (1538,'Lip',-.2,90),(2622,'Burn',1,90),(2643,'Burn',-.9,-90),
        (2681,'Burn',-.4,0),(2683,'Cladding',0,-90),(2691,'Burn',0,0),
        (3603,'Cladding',6,90),(3605,'Burn',-5,0),
        (3625,'Cladding',-4,0),(3640,'Burn',3,0),(3653,'Cladding',2,0),
        (493,'Lip',-2,90),(506,'Lip',1,0),
        (724,'Lip',0,90),(784,'Lip',1,90),
        (800,'Eave',4,-90),(817,'Lip',2,0),(937,'Eave',-2,90),
        (2691,'Lip',.8,90),(3602,'Eave',-5,0),(3605,'Lip',9,0),
        (3606,'Eave',-4,90),(3613,'Eave',0,0),(3626,'Eave',5,0),
        (3632,'Lip',-9,0),(3642,'Eave',5,-90),(3654,'Eave',-6,0),(3661,'Eave',-2,0)):
        w,_,d=parts[index]['size']
        if yaw:
            add(index,name,w*yaw/180,offset,yaw)
        else:
            add(index,name,offset,d/2)

    def wing(index,finish,x,z,w,h,d,base=0,yaw=0,color='#aca79a'):
        """Visual extensions in local roof coordinates, clear of street access."""
        block=parts[index]
        transform=compose(block['m'],pose(x,(block['size'][1]+h)/2+base,z,yaw))
        world['objects'].append({'id':f"Rooftop/Wing_{index}_{len(world['objects'])}",
            'm':transform,'size':[w,h,d],'color':color,'mat':'detail','finish':finish,
            'layer':1,'shapes':[],'mesh':''})

    def ledge(index,depth=1.4,base=0):
        w,_,d=parts[index]['size']
        wing(index,'',0,0,w+depth,.74,d+depth,base-.74,color=steel)
        wing(index,'',0,0,w+depth+.85,.34,d+depth+.85,base,color=mortar)

    # Hospital: the old administration wing has a green clock lantern. A
    # stepped inpatient block to its east exposes a lift shaft and balconies.
    for finish,indices in {
        'limestone':(783,784,802,3601,3605,3629,3632,3643,3661),
        'clay':(309,3613,3614,3627,3641,3656),
        'brick':(811,2683,3599,3603,3606,3637,3651,3660),
        'bronze':(817,2622,3602,3623,3635,3654),
        'ribbon':(795,800,2691,3611,3625,3640,3646,3653),
        'office':(2681,3600,3626,3642,3658),
        'jade':(2643,3620,3647),
    }.items():
        for index in indices:
            parts[index]['finish']=finish

    add(784,'Clock',-5,-2.2)
    ledge(784,1.4)
    ledge(784,1.1,-15.36)
    add(784,'Escape',-15,-3.8,-90)
    for x in (-14.65,-8.44,-2.4,3.66,14.57):
        wing(784,'',x,12.11,.72,22.93,.82,-23.95,color='#bda88a')
        wing(784,'',x,12.24,1.19,1.01,1.03,-1.65,color='#d4c29e')
    add(795,'Escape',23,-2,90)
    add(797,'Escape',-3,3,-90)
    parts[797]['finish']='office'
    add(795,'Lip',-15,15,0,-8.03)
    for x in (-20.12,21.04):
        wing(795,'',x,15.17,1.33,49,.71,-54,color=rim)
    add(800,'Terrace',3.91,16.5)
    add(800,'Brace',-23,-4,-90)
    wing(800,'office',-20,-13,12,47,14,-32)
    wing(802,'jade',8,-10,14,17,13)
    add(802,'Chipped',8,-10,90,17)
    ledge(802)
    add(811,'Escape',1,13)
    add(2683,'Terrace',1.3,9)
    add(2622,'Escape',-4,8)
    add(2689,'Escape',11.5,-.6,90)
    ledge(2689)
    wing(2691,'jade',-3.4,-.91,10.8,11.5,11)
    add(2691,'Tower',-2,-2,0,11.5)
    # This block has a common front plane, so keep its exposed floors below
    # the bracing. The fractured upper core continues across both footprints.
    add(2692,'Brace',-6.5,-.21,-90)
    wing(2693,'jade',-4.14,-6.24,13.6,26,10.32,-26)
    add(2693,'Fracture',-4.14,-3.39)
    add(2693,'Brace',4.23,3.51)
    add(2693,'Cradle',-5.22,3.5)
    ledge(2693)
    add(309,'Terrace',6,9)
    add(310,'Escape',-2,7.5)

    # West bank and north wall. Apartments step down to the old mills around
    # the western gate, towers at the river bend are visible down the avenue.
    add(3599,'Mill',-9,0,90)
    add(3600,'Ruins')
    wing(3601,'clay',-3,1,18.5,16,19.23)
    add(3601,'Crown',-3,1,0,16)
    wing(3602,'bronze',-4,3,24,21,26)
    add(3602,'Spire',-4,3,0,21)
    for x in (-17.91,-11.35,-4.81,1.74,8.3,14.81):
        wing(3602,'',x,24.58,.86,44,1.57,-43,color=mortar)
    ledge(3602)
    add(3603,'Escape',20,-7,90)
    add(3605,'Terrace',-9.32,20)
    add(3605,'Terrace',-9.32,20,0,-19)
    add(3605,'Escape',19,-6,90)
    wing(3605,'clay',-4,-5,23.78,15,26)
    add(3605,'Chipped',-1.22,1,0,15)
    add(3606,'Mill',1,1,90)
    add(3611,'Fracture',-6,3.8,90)
    add(3611,'Cladding',6,13)
    add(3611,'Escape',25.5,4,90)
    wing(3611,'office',-16,4,16,21,14)
    add(3615,'Screen',4,-3,90)
    add(3618,'Chipped',-6,6)
    add(3618,'Boiler',4,-5,90)
    parts[3618]['finish']='limestone'
    parts[3615]['finish']='clay'
    wing(3611,'ribbon',-2,-7,39,29,9)
    add(3613,'Escape',0,23)
    add(3613,'Cistern',-4,-12)
    wing(3614,'clay',-7,0,18,16,32)
    add(3614,'Boiler',-8,7,0,16)
    add(3617,'Mill',-4,2)
    wing(3623,'bronze',-5,0,28,18,21)
    wing(3623,'bronze',-7,0,18,12,15,18)
    add(3623,'Spire',-6,0,90,30)
    add(3623,'Brace',25.5,5,90)
    add(3623,'Brace',25.5,5,90,-36)
    add(3627,'Terrace',18,-3,90)
    add(3635,'Chipped',1,-4)
    wing(3635,'limestone',13,-3,16,22,19)
    add(3635,'Screen',13,-3,90,22)
    add(3641,'Terrace',18,-9,90)
    add(3641,'Escape',18,7,90)
    add(3646,'Ruins')
    add(3646,'Tower',-16,2)

    # The north medical approach frames a gap between a steel-clad plant
    # and a recessed stack of brick flats. Keep the reveal over the roofs.
    ledge(3620)
    for x in (-12.98,0,12.98):
        add(3620,'Brace',x,22)
        if x!=-12.98:add(3620,'Brace',x,22,0,-36)
    add(3620,'Brace',19,13.26,90)
    add(3620,'Cladding',19,-6.5,90)
    add(3625,'Sail',-.3,-2)
    wing(3625,'office',-12,4,10.71,57.4,27.31,-51)
    wing(3626,'limestone',-6.36,4,19.23,12.92,23.1)
    add(3626,'Boiler',-6.36,4,0,12.92)
    wing(3629,'office',17,-68,29,70.5,31,-26.5)
    wing(3629,'office',12,-72,16,23,16,44)
    add(3629,'Tower',12,-72,0,67)
    wing(3632,'brick',6,0,21.91,26,33)
    add(3632,'Escape',11.7,16.5,0,26)
    add(3632,'Cistern',-.11,2,0,26)
    add(3637,'Terrace',-11,24)
    add(3640,'Fracture',7,-11,-90)
    wing(3640,'jade',-2,7,29,14,22)
    add(3643,'Screen',-4,2)
    add(3648,'Mill',2,1)
    wing(3651,'brick',-1,6,26,21,17)
    add(3651,'Ruins',-1,6,0,21)
    add(3651,'Terrace',-7,20)
    add(3653,'Tower',0,-12)
    add(3653,'Brace',6,23)
    wing(3654,'bronze',5,7,22,45,25)
    add(3654,'Spire',5,7,0,45)
    ledge(3654,2.3)
    add(3656,'Boiler',1,-9)
    add(3657,'Cistern',2,-4)
    wing(3658,'office',-5,-2,23,49,33)
    add(3658,'Buckled',-4,5,0,49)
    add(3660,'Chipped',-6,-4)
    add(3661,'Terrace',-7,22)
    add(3661,'Escape',6,22)
    add(3661,'Cistern',11,-11)
    wing(3661,'clay',-7,6,16,19,21)
    add(3661,'Screen',-7,6,0,19)

    # East bank financial district, from the collapsed exchange to the
    # financial tower. Existing street-level entablatures are left intact.
    add(3604,'Cladding',-16,2,-90)
    wing(3604,'jade',2,-6,25,33,24)
    add(3604,'Sail',2,-6,-90,33)
    wing(3607,'bronze',9,4,14,18,22)
    add(3607,'Boiler',9,4,-90,18)
    add(3607,'Cradle',-18,8,-90)
    add(3610,'Escape',-17,-8,-90)
    wing(3612,'ribbon',-1,4,28,16,18)
    add(3612,'Fracture',-4,4,90,16)
    add(3612,'Brace',-15.5,1,-90)
    add(3612,'Lip',-15,4,-90,16)
    add(3619,'Screen',4,-1,90)
    wing(3624,'jade',-1,-2,24,28,20)
    wing(3624,'office',-4,-3,13,18,15,28)
    add(3624,'Tower',-4,-3,0,46)
    add(3634,'Escape',-17,-5,-90)
    add(3636,'Ruins')
    add(3642,'Buckled',7,7)
    add(3642,'Screen',-6,4,-90)
    wing(3647,'jade',-2,0,24,37,23)
    add(3647,'Sail',-2,0,180,37)

    # Through narrow gaps in the perimeter an uninterrupted strip of sky
    # used to extend below the roof line. Recess the distant, non-playable
    # streets far enough for their silhouettes to break apart under parallax.
    for index,dx,dz,width,height,depth,finish,yaw in (
        (3618,-76,6,38,38,82,'clay',0),
        (3618,-91,-8,21,68,35,'limestone',0),
        (3618,-74,53,34,58,22,'ribbon',-7),
        (3618,-122,76,41,93,28,'office',-9),
        (3615,-89,-18,43,51,47,'bronze',-5),
        (3615,-119,5,24,72,31,'office',-5),
        (3615,-135,-68,75,43,102,'limestone',0),
        (3630,-68,-8,29,37,65,'clay',0),
        (3630,-101,13,31,56,34,'office',0),
        (3638,-83,4,37,65,73,'jade',0),
        (3644,-71,8,42,42,91,'ribbon',-9),
        (3601,16,-76,63,61,39,'brick',-19),
        (3601,8,-61,22,81,19,'ribbon',-19),
        (3605,14,-96,75,44,30,'limestone',0),
        (3617,-19,-66,49,38,32,'office',0),
        (3617,-21,-63,25,61,22,'ribbon',0),
        (3626,-8,-63,52,66,31,'brick',0),
        (3626,1,-62,25,72,27,'clay',0),
        (3629,24,-132,102,41,33,'clay',-5),
        (3637,-13,-69,38,47,26,'ribbon',11),
        (3637,-21,-67,18,55,19,'ribbon',11),
        (3637,12,-78,23,73,32,'jade',11),
        (3637,43,-114,53,52,24,'office',-5),
        (3648,-17,-86,56,59,43,'brick',-7),
        (3648,-29,-81,18,96,22,'office',-7),
        (3648,21,-117,31,42,34,'limestone',0),
        (3651,6,-71,35,73,22,'office',0),
        (3651,19,-62,18,81,15,'jade',0),
        (3656,25,-69,72,46,42,'limestone',0),
        (3658,-13,-84,26,91,41,'ribbon',0),
        (3661,12,-71,44,97,23,'office',0),
        (3616,84,-1,31,73,54,'ribbon',0),
        (3619,66,9,34,42,47,'limestone',0),
        (3619,74,13,19,67,17,'jade',0),
        (3631,72,14,26,58,53,'clay',12),
        (3631,67,10,21,78,15,'office',12),
        (3645,70,15,35,79,28,'ribbon',0)):
        wing(index,finish,dx,dz,width,height,depth,-parts[index]['size'][1],yaw)
    for index,x,z,y,name in (
        (3618,-91,-8,68,'Crown'),(3618,-122,76,93,'Ruins'),
        (3615,-119,5,72,'Tower'),(3601,8,-61,81,'Chipped'),
        (3617,-21,-63,61,'Buckled'),(3626,1,-62,72,'Ruins'),
        (3637,12,-78,73,'Chipped'),(3648,-29,-81,96,'Tower'),
        (3651,19,-62,81,'Screen'),(3661,12,-71,97,'Ruins'),
        (3631,67,10,78,'Boiler')):
        add(index,name,x,z,0,y-parts[index]['size'][1])

    # Huangpu waterfront. The original blocks follow a repeating six-lot
    # height curve. Treat them as podiums with their own parcels and canals.
    # Keep the three original river landmarks in view across the promenade.
    for index,x,z,w,h,d,finish,top in (
        (3538,-4,3,24,34,25,'office','Tower'),
        (3539,1,-4,29,53,28,'jade','Sail'),
        (3540,-6,7,19,14,25,'jade',''),
        (3542,4,6,21,21,26,'ribbon','Chipped'),
        (3543,-3,-4,26,23,26,'clay',''),
        (3544,5,-1,21,45,22,'bronze','Crown'),
        (3545,-2,4,26,15,31,'limestone',''),
        (3547,-2,-3,29,42,32,'office',''),
        (3548,3,7,26,17,26,'ribbon','Ruins'),
        (3550,-6,3,20,23,29,'clay','Fracture'),
        (3551,1,-2,23,42,33,'office','Tower'),
        (3553,-5,5,18,19,22,'jade',''),
        (3555,3,2,21,19,21,'brick','Ruins'),
        (3560,3,6,23,31,23,'jade',''),
        (3562,1,-4,30,36,29,'ribbon','Ruins'),
        (3563,-2,3,25,57,28,'office','Sail'),
        (3564,-5,7,22,24,23,'ribbon',''),
        (3566,-4,-3,24,44,27,'bronze','Spire'),
        (3567,-2,5,27,12,25,'brick','Mill'),
        (3568,4,1,22,58,25,'office','Tower'),
        (3570,-5,6,19,37,20,'jade','Fracture'),
        (3571,3,-2,22,18,25,'limestone',''),
        (3573,-4,4,21,27,23,'brick','Ruins')):
        parts[index]['finish']=finish
        wing(index,finish,x,z,w,h,d)
        if top:add(index,top,x,z,180,h)
    # A few narrower inner towers appear behind the wider podiums.
    for index,x,h,w,finish in (
        (3542,18,104,24,'jade'), (3545,24,78,29,'ribbon'),
        (3553,24,64,17,'clay'), (3555,29,42,38,'ribbon'), (3559,19,114,34,'office'),
        (3566,15,131,21,'jade'), (3571,23,87,18,'office')):
        wing(index,finish,x,47,w,h,27,-parts[index]['size'][1],-17)
    wing(3547,'office',-7,2,17,29,21,42)
    wing(3547,'jade',-5,-14,12,56,12,33)
    add(3547,'Fracture',-5,-14,180,89)
    wing(3547,'jade',9,1,10,32,16,36)
    add(3541,'Ruins',-4,-1)
    add(3546,'Boiler',3,11)
    add(3549,'Mill',0,4)
    add(3561,'Mill',-6,-2,90)
    add(3565,'Screen',4,3)
    add(3569,'Chipped',2,5)
    add(3572,'Tower',-4,-8)
    add(3584,'Spire')
    add(3585,'Tower')

    # Break up the remaining silver towers behind the historic waterfront.
    # The two stepped high-rises keep a single finish through every setback.
    for finish,indices in {
        'clay':(3537,3549,3561), 'limestone':(3546,3554,3558),
        'office':(3541,3556,3569), 'ribbon':(3552,3557,3565),
        'jade':(3559,3572,3574,3576,3578,3580,3582,3584),
        'bronze':(3575,3577,3579,3581,3583,3585),
    }.items():
        for index in indices:
            parts[index]['finish']=finish
            if 3574<=index<=3583:
                ledge(index,2.1)
    add(3587,'Observation',height=-142)
    # Low bonded warehouses in front of the office district. Their parapets
    # step below the long unloaded jib arms, clear of the three main towers.
    for index,dx,dz,w,h,d,finish in (
        (3541,7,-46,65,17,27,'clay'),(3544,-9,-49,45,13,19,'brick'),
        (3545,1,-45,32,19,25,'limestone'),(3546,12,-46,53,21,24,'brick'),
        (3548,-11,-45,74,15,29,'clay'),(3550,-3,-44,55,25,23,'limestone'),
        (3551,5,-36,42,17,21,'brick'),(3554,-15,-48,61,12,24,'brick'),
        (3555,6,-37,35,19,19,'clay'),(3557,21,-41,16,18,24,'limestone'),
        (3559,34,-46,51,27,26,'brick'),(3561,14,-51,70,14,26,'clay'),
        (3563,7,-44,49,29,26,'office'),(3564,9,-36,33,18,23,'limestone'),
        (3566,-4,-46,68,24,28,'clay'),(3569,31,-53,84,16,24,'brick')):
        floor=3.38-parts[index]['size'][1]
        wing(index,finish,dx,dz,w,h,d,floor)
        wing(index,'',dx,dz,w+1.2,1.05,d+1.2,floor+h,color=steel)
        if finish=='brick':
            add(index,'Boiler',dx,dz,height=floor+h+1)
    for index,side,turn in ((3547,-6,15),(3549,-4,143),(3553,-5,37),(3560,-2,166),(3565,7,24)):
        add(index,'Wharf',side,-55,turn,3.43-parts[index]['size'][1])
