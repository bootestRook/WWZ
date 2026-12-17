"""Windrows and neglected wall bases on the evacuation streets.

A tuft, a leaning sapling and a flooded patch of the underpass have very
different silhouettes. Reuse their meshes, never the gameplay collision.
"""
from math import cos, sin, tau
from random import Random

from avenue import Mesh as Stems
from boulevard import Mesh
from street_detritus import attach, fragment


LEAF = ('#ad5b33','#bf7a3a','#d68d3a','#cf9842','#d9a95a','#906e39','#a2784d')
RUSH = ('#978541','#877e44','#695f35','#a59050','#76753e','#8c873b')
WILLOW = ('#9b9b43','#bda54e','#829447','#7a753a','#cca449','#918539')
MOSS = ('#514b32','#5f592f','#4f5237','#716333','#656034')
EARTH = ('#493d30','#534632','#654d34','#5a503a','#413a2b')
STONE = ('#968976','#a99980','#655f58','#736f64','#857761')


def sheet(m, tone, *p):
    m.face(tone, *p)
    m.face(tone, *reversed(p))


def leaf(m, rng, palette, x, y, z, angle, length, drop, ground=False):
    # The tip folds away from the midrib, with one side catching the light.
    c, s = cos(angle), sin(angle)
    width = length*rng.uniform(.18,.33)
    bend = rng.uniform(.08,.29)*length
    skew = rng.uniform(-.09,.09)*length
    base = (x,y,z)
    tip = (x+length*c, y+drop, z+length*s)
    mid = (x+c*length*.41,y+drop*.45+bend,z+s*length*.41)
    ridge = (x+c*length*.73,y+drop*.77+bend*.45,z+s*length*.73)
    sides = [(x+c*length*.48-s*(k*width+skew),
              y+drop*.5+rng.uniform(.03,.55)*bend,
              z+s*length*.48+c*(k*width+skew)) for k in (-1,1)]
    paint = m.face if ground else lambda tone,*p:sheet(m,tone,*p)
    color = rng.choice(palette)
    paint(color,base,sides[0],ridge,mid)
    paint(color,base,mid,ridge,sides[1])
    paint(color,sides[0],tip,ridge)
    paint(color,ridge,tip,sides[1])


def silt(m, rng, x, z, w, d, y, palette):
    """Low scalloped crust under each clump; outer edge sinks into paving."""
    n=13
    tip=(x,y,z)
    ring=[]
    for j in range(n):
        angle=tau*j/n
        r=rng.uniform(.59,1.2)
        ring.append((x+w*r*cos(angle),-.003,z+d*r*sin(angle)))
    for j in range(n):
        m.face(rng.choice(palette), tip,ring[j-1],ring[j])


def windrow(rng, size):
    m=Mesh()
    length=.81+size*.32
    for _ in range(4):
        x=rng.uniform(-.58,.4)*length
        silt(m,rng,x,rng.uniform(-.17,.17),rng.uniform(.13,.44),rng.uniform(.07,.16),
             rng.uniform(.007,.014),EARTH)
    for i in range(42+size*6):
        x=rng.gauss(-.2,.32 if i<26 else .54)*length
        z=rng.gauss(-.04,.11 if i<26 else .28+.11*abs(x))
        leaf(m,rng,LEAF,x,rng.uniform(.001,.003),z,rng.uniform(0,tau),
             rng.uniform(.064,.176),rng.uniform(.001,.015),True)
    for i in range(12):
        x,z=rng.uniform(-length,length),rng.gauss(0,.176)
        rock=rng.uniform(.021,.077)
        fragment(m,rng,x,-.007,z,rock,.4*rock,.7*rock,rng.choice(STONE),rng.uniform(0,tau))
    # Dry splinters gather lengthwise along the gutter.
    for _ in range(9):
        x,z=rng.gauss(.0,.46),rng.gauss(.0,.22)
        b=rng.uniform(.051,.281)
        a=rng.uniform(-.8,.6)
        m.face('#756244',(x,.005,z),(x+b,.009,z+a*b),(x+b,.008,z+a*b+.012),(x,.004,z+.015))
    return m


def grass(rng, size):
    m=Mesh()
    reeds=Stems()
    h=(.19,.28,.43,.58)[size]
    for bush in range(5):
        x,z=rng.uniform(-.58,.58),rng.uniform(-.17,.17)
        silt(m,rng,x,z,.27,.17,.039,MOSS)
        for _ in range(9):
            arc=rng.uniform(0,tau)
            c,s=cos(arc),sin(arc)
            a,b=x+rng.uniform(-.098,.098),z+rng.uniform(-.076,.076)
            rise=h*rng.uniform(.32,1.06)
            reach=rng.uniform(.12,.53)*h
            drift=.12*h
            base=rng.uniform(.007,.022)
            bottom=[(a+s*r*base,-.014,b-c*r*base) for r in (-1,1)]
            mid=[(a+c*reach*.32+s*r*base*.7+drift*.28,rise*.63,b+s*reach*.32-c*r*base*.7)
                 for r in (-1,1)]
            tip=(a+c*reach+drift,rise-.49*reach,b+s*reach)
            sheet(m,rng.choice(RUSH),bottom[0],mid[0],mid[1],bottom[1])
            sheet(m,rng.choice(WILLOW),mid[0],tip,mid[1])
        for j in range(2):
            a,b=x+rng.uniform(-.12,.12),z+rng.uniform(-.09,.09)
            bend=rng.uniform(.06,.28)*h
            t=rng.uniform(.92,1.22)*h
            end=(a+bend,t,b+.04)
            reeds.tube((a,-.014,b),end,.006,.003,'#b69855',3)
            reeds.tube(end,(a+bend*1.65,t+.12,b+.054),.014,.004,'#e0bd71',4)
        for j in range(3):
            leaf(m,rng,LEAF,x,z*.025+.012,z,rng.uniform(0,tau),.144,.013,True)
    attach(m,reeds)
    return m


def brush(rng, height, vine=False):
    """Small self-seeded bushes. Vines climb the fixed rail on local -Z."""
    m, wood=Mesh(), Stems()
    for j in range(5):
        x,z=rng.uniform(-.25,.25),rng.uniform(.012,.157) if vine else rng.uniform(-.25,.25)
        silt(m,rng,x,z,.34,.15,.037,MOSS)
        height_j=height*rng.uniform(.68,1.21)
        sway=rng.uniform(-.58,.58)
        drift=rng.uniform(-.06,.0) if vine else rng.uniform(-.42,.42)
        start=(x,-.015,z)
        for k in range(1,6):
            t=k*.2
            end=(x+sway*t+rng.uniform(-.047,.047),height_j*t,z+drift*t+rng.uniform(-.024,.024))
            wood.tube(start,end,.024-.014*t,.021-.016*t,'#655034',4)
            start=end
            if k==1 and not vine: continue
            a=tau*rng.random() if not vine else rng.uniform(.1,3.)
            v=rng.uniform(.14,.29)
            branch=(end[0]+cos(a)*v,end[1]+v*.48,end[2]+sin(a)*v)
            wood.tube(end,branch,.012,.004,'#887044',3)
            for i in range(7):
                f=i/6
                root=[u+f*(v-u) for u,v in zip(end,branch)]
                angle=a+(-1 if i%2 else 1)*rng.uniform(.6,1.53)
                color=LEAF if j%3==0 or (k>3 and rng.random()<.28) else WILLOW
                leaf(m,rng,color,*root,angle,rng.uniform(.112,.214),rng.uniform(-.105,.121))
            side=(branch[0]-.119*sin(a),branch[1]+.16,branch[2]+.119*cos(a))
            wood.tube(branch,side,.005,.003,'#847038',3)
            for twig in range(3):
                leaf(m,rng,WILLOW,*side,a+2.19*twig,rng.uniform(.105,.215),rng.uniform(-.072,.089))
    attach(m,wood)
    return m


def washout(rng, size):
    """Broken edges washed down onto the concourse, six metres below."""
    m=Mesh()
    length=3.+size*.93
    for i in range(12):
        a,b=rng.uniform(-.83,.83)*length,rng.gauss(0,.413)
        silt(m,rng,a,b,rng.uniform(1.15,2.73),rng.uniform(.38,1.02),rng.uniform(.012,.046),
             ('#625e4c','#635843','#635f50','#696150','#5d5847') if i%3 else MOSS)
    # Abrasion tails of various lengths keep a common wash direction.
    for i in range(16):
        x,z=rng.uniform(-length,length),rng.uniform(-1.5,1.5)
        silt(m,rng,x,z,rng.uniform(.42,2.54),rng.uniform(.024,.114),.012,
             ('#71654f','#807259','#595240','#67634f'))
    for i in range(86):
        a,b=rng.uniform(-length,length),rng.gauss(.0,.69)
        s=rng.uniform(.055,.39) if i>14 else rng.uniform(.38,1.17)
        if i%5==0:
            fragment(m,rng,a,-.012,b,s,rng.uniform(.10,.17)*s,rng.uniform(.32,.68)*s,
                     rng.choice(STONE),rng.uniform(-1,1),rng.uniform(-.21,.21),chipped=True)
            continue
        # An uneven lip, a broken face and several much smaller chips. Keep
        # the low side partly buried so no sliver of daylight shows beneath.
        base=[]
        crown=[]
        n=rng.randint(5,8)
        high=rng.uniform(.12,.27)*s
        dz=rng.uniform(.36,.97)
        phase=rng.uniform(0,tau)
        for j in range(n):
            theta=phase+tau*(j+rng.uniform(-.21,.21))/n
            r=rng.uniform(.34,.53)*s
            x,z=r*cos(theta),r*sin(theta)*dz
            base.append((a+x,-.016,b+z))
            cap=rng.uniform(.39,.93)
            crown.append((a+cap*x,rng.uniform(.24,.87)*high,b+cap*z))
        tip=(a+.069*s,high,b)
        paint=rng.choice(STONE if i%3 else EARTH)
        m.join(paint,crown,base)
        for j in range(n):
            m.face(paint,tip,crown[j-1],crown[j])
    return m


def dress_curbside(world):
    meshes,objects=world["meshes"],world["objects"]
    rng=Random(7031)
    def add(name,x,z,angle,y=0):
        a=angle*tau/360
        m=[cos(a),0,-sin(a),0,1,0,sin(a),0,cos(a),x,y,z]
        objects.append({'id':'Curb/'+str(len(objects)), 'mesh':'Curb/'+name,
                        'layer':1,'mat':'detail','m':m,'shapes':[]})

    for i in range(4):
        meshes[f'Curb/Drift{i}']=windrow(rng,i).data
        meshes[f'Curb/Rush{i}']=grass(rng,i).data
    for i,h in enumerate((.67,1.08,1.45)):
        meshes[f'Curb/Brush{i}']=brush(rng,h).data
    meshes['Curb/Climber']=brush(rng,1.85,True).data
    for i in range(3):
        meshes[f'Curb/Wash{i}']=washout(rng,i).data

    # Placement remains invariant when the geometry in one tuft is edited.
    rng=Random(1281)
    def drift(x,z,angle=0,y=0):
        add('Drift'+str(rng.randrange(4)),x,z,angle,y)

    def tuft(x,z,angle=0,y=0):
        add('Rush'+str(rng.randrange(4)),x,z,angle,y)

    # Water and aggregate collect under the two broken bridge arms.
    for x,z,a in ((-27,-135,41),(-24,-138,38),(-20,-142,28),(-34,-132,0),
                   (-26,-122,14),(-19,-126,-22),(-17,-132,37),(-28,-132,8),
                   (22,-126,-36),(26,-132,-38),(35,-134,-15),(32,-121,6),
                   (20,-120,-14),(16,-122,-52),(15,-139,-18),(-3,-139,38),
                   (-4,-145,-10),(5,-144,-12),(11,-143,-28),(-33,-137,38),
                   (-21,-122,8),(-26,-128,-29),(-14,-124,88),(29,-128,28),
                   (25,-123,9),(38,-132,-28),(29,-124,-14)):
        add('Wash'+str(rng.randrange(3)),x,z,a,-5.99)
        for _ in range(2):
            tuft(x+rng.uniform(-2,2),z+rng.uniform(-.62,.62),a,-5.99)
    for x,z,a in ((-25,-138,27),(-23,-137,59),(-32,-130,4),(-18,-130,7),(-16,-128,9),
                  (16,-125,-38),(21,-127,-34),(32,-134,24),(31,-120,50),(6,-142,-40)):
        add('Brush'+str(rng.randrange(1,3)),x,z,a,-5.99)
        tuft(x-.48,z+.08,a,-5.99)
        if x<-20 or x>24:
            add('Brush0',x-.56,z-.27,a+16,-5.99)

    # Road shoulder and the remaining parapets. Clear of the live lanes.
    for x,z,a in ((-11,-125.8,36),(-10.5,-125.1,30),(-9.5,-124.5,49),(-19.4,-140,39),
                  (-21.2,-138.7,42),(-17.4,-138.7,42),(-21.34,-144,56),(-7.1,-117.5,12),
                  (9.97,-124.4,-26),(10.6,-124.9,-38),(12.68,-127.2,-43),(14,-128.16,-51),
                  (22.42,-139,-38),(17.83,-132.75,-44),(11,-119.08,0),
                  (12.2,-137.95,8),(12.65,-137.69,-23),(-3.32,-126.6,27),
                  (4.35,-119.61,14),(-18.78,-136.48,34),(-23.13,-140.26,39)):
        tuft(x,z,a)
    for x,z,a in ((-10.89,-126.27,45),(-21.01,-139.4,15),(-22,-139.69,51),
                  (10.95,-125,-17),(14.57,-129.13,-29),(24,-140,42),(26,-139,17)):
        add('Brush'+str(rng.randrange(3)),x,z,a)
    for x,z,a in ((-9.39,-125,34),(-18,-138,45),(-21,-138,45),(10,-125,-25),
                  (12.5,-127.64,-35),(19,-133.74,-36),(8,-117.9,0),(-6.2,-119.9,40),
                  (-2.77,-123.8,56),(2,-128,0),(-1,-125.9,9)):
        drift(x,z,a)

    # At grade. Centre-lines are measured along existing fences and tyres.
    # Each row is x, z, angle, number of staggered clumps, surface elevation.
    def seam(x,z,a,n,y=0):
        c,s=cos(a*tau/360),sin(a*tau/360)
        for i in range(n):
            u=i*rng.uniform(.65,.83)
            v=rng.uniform(-.21,.21)
            px,pz=x+c*u-s*v,z+s*u+c*v
            tuft(px,pz,a+rng.uniform(-22,22),y)
            if i%2==0: drift(px-.17*s,pz+.17*c,a,y)

    road=.012
    seam(-17.9,-113.87,0,6,road)
    seam(-15.84,-115.35,0,3)
    seam(16.6,-115.86,0,11)
    seam(12.45,-114.25,20,5)
    seam(-12.93,-103.88,-5,8,road)
    seam(10.77,-105.88,8,7,road)
    for x,z,a in ((-17.96,-113.85,0),(-15.9,-115.1,43),(15.12,-114.96,27),
                  (20.42,-115.6,10),(11.34,-105.7,30),(-10.05,-105.27,25)):
        add('Brush1',x,z,a,road if z>-114 else 0)
    for x,z,a in ((-10.57,-104.93,174),(12.84,-105.43,191),(21,-114.72,0)):
        add('Climber',x,z,a,road if x<15 else 0)

    # Transfer bus, failed quarantine gate and pharmacy frontage.
    seam(7.58,-264.02,-75,4)
    seam(9.64,-272.17,4,3)
    seam(-8.94,-273.65,-28,3)
    seam(4.9,-264.74,-61,2,road)
    seam(-1.74,-261.69,-63,2,road)
    for x,z,a in ((6.9,-262.43,42),(7.67,-263.17,65),(8.94,-272.1,27),(-8.98,-271.99,12)):
        add('Brush1',x,z,a)
    add('Climber',10.07,-272.18,2)
    for x,z,a in ((-3.02,-258.68,-22),(-3.78,-259.66,-71),(-2.53,-257.61,-41),
                  (-.36,-259.91,7),(1.1,-260.54,-27),(2.9,-260.53,-31),
                  (4.62,-258.15,46),(4.42,-256.92,-5),(6.37,-256.38,48),
                  (-2.11,-263.86,-42),(-3.96,-264.22,-5),(3.51,-264.98,32)):
        drift(x,z,a,road)
    tuft(1.46,-262.5,-46,road)
    tuft(5.4,-260.91,46,road)
    tuft(4.72,-258.7,48,road)

    # Hospital entrances, lane and shuttered atrium.
    seam(-27.4,-405, -11,8)
    seam(-26.61,-401.77, -36,3)
    seam(-20.64,-400.93, 15,4)
    seam(-18,-417.83,-35,4)
    seam(-41.26,-407.17, -89,5)
    seam(-39.82,-397.59,-4,3,road)
    for x,z,a in ((-26.48,-404.88,-10),(-22,-405.44,1),(-20.55,-401.75,18),
                  (-19.38,-405.53,0),(-42.2,-402.72,83),(-41.24,-408.3,-89)):
        add('Brush0',x,z,a)
    add('Climber',-19.01,-405.78,0)
    add('Climber',-41.72,-407.79,-90)
    for x,z,a in ((-39.44,-406.15,44),(-36.98,-405.36,-27),(-35.18,-400,-61),
                  (-30.16,-399.23,-72),(-31.71,-402.39,-56),
                  (-28.31,-400,86)):
        drift(x,z,a,road)
    seam(262.82,-224.54,21,6)
    seam(268.55,-230.1,79,4)
    seam(265.26,-237.11,6,3)
    seam(255.44,-231.46,-43,3,road)
    seam(258.75,-235.91,-34,2,road)
    seam(254.23,-224.93,12,5,road)
    add('Climber',262.27,-225.62,180)
    add('Brush2',261.08,-225.63,44,road)
    add('Brush0',268.24,-230.58,-7)
    add('Brush1',255.99,-230.18,20,road)
    for x,z,a in ((258.64,-237.9,67),(260.87,-237.52,28),(262.62,-238.16,-21),
                  (259.95,-239.4,16),(258.98,-238.76,37),(257.99,-237.05,41),
                  (264.45,-237.97,30),(263.51,-238.11,17)):
        drift(x,z,a,road)

