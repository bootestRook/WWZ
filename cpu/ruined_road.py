"""The failed flyover, quarantine gates and the two arms of the terminal road.

The original solids still carry the walking surfaces. A bevelled, broken shell
replaces their visible faces. All coordinates inside a shell are in its local
frame, including for spans that have fallen or rolled off their bearings.
"""
from math import atan2, cos, sin, tau, hypot, sqrt
from random import Random

from boulevard import Mesh
from export_world import IDENTITY, compose, point, segment_box


STONE = ('#92877a', '#b4ab98', '#756f65', '#8e8b81', '#aaa699', '#676764')
IRON = ('#6c4d39', '#533c30', '#71543c', '#4e453b', '#805237')
SOOT = '#393732'


def link(mesh, color, points, radius, n=4):
    """Sweep a rod with mitred bends through local stations."""
    prev = None
    up = (0, 1, 0) if abs(points[-1][1]-points[0][1]) < .8*hypot(
        *(b-a for a, b in zip(points[0], points[-1]))) else (1, 0, 0)
    for j, p in enumerate(points):
        a, b = points[max(0, j-1)], points[min(j+1, len(points)-1)]
        dx, dy, dz = (u-v for u, v in zip(b, a))
        length = hypot(dx, dy, dz)
        dx, dy, dz = dx/length, dy/length, dz/length
        ux, uy, uz = up
        x, y, z = uy*dz-uz*dy, uz*dx-ux*dz, ux*dy-uy*dx
        length = hypot(x, y, z)
        x, y, z = x/length, y/length, z/length
        up = (dy*z-dz*y, dz*x-dx*z, dx*y-dy*x)
        ring = []
        for k in range(n):
            t = (k+.5)*tau/n
            ring.append(tuple(u+radius*(v*cos(t)+w*sin(t)) for u, v, w in zip(p, (x,y,z), up)))
        if prev:
            mesh.join(color, prev, ring)
        else:
            mesh.face(color, *ring)
        prev = ring
    mesh.face(color, *reversed(prev))


def rim(a, b, chamfer, y):
    r = chamfer
    return [(-a+r,y,-b), (a-r,y,-b), (a,y,-b+r), (a,y,b-r),
            (a-r,y,b), (-a+r,y,b), (-a,y,b-r), (-a,y,-b+r)]


def loft(mesh, rings):
    old = None
    for col, ring in rings:
        if old:
            for j in range(len(ring)):
                mesh.face(col, old[j-1], old[j], ring[j], ring[j-1])
        else:
            mesh.face(col, *reversed(ring))
        old = ring
    mesh.face(col, *old)


def shard(mesh, rng, x, y, z, r, height, col=None):
    """Broken aggregate. The bottom penetrates its parent slab or talus."""
    phase, n = rng.random()*tau, rng.randrange(4, 7)
    tilt, shape = rng.uniform(-.49,.49), rng.uniform(.45,1.1)
    low, high = [], []
    color = col or rng.choice(STONE)
    for j in range(n):
        t = phase+j*tau/n
        dx = cos(t)*r*rng.uniform(.8,1.12)
        dz = sin(t)*r*shape*rng.uniform(.9,1.2)
        low.append((x+dx, y-height*.38-.025, z+dz))
        high.append((x+dx*.61+tilt*r*.4, y+height*(.82+tilt*cos(t)), z+dz*.81))
    for j in range(n):
        mesh.face(color, low[j-1], low[j], high[j], high[j-1])
    mesh.face(color, *high)
    mesh.face(color, *reversed(low))


def shingle(mesh,rng,width,depth):
    """Crumbling bed of fines underneath the coarser aggregate."""
    rings = [[],[],[]]
    for i in range(13):
        t = i*tau/13
        x = cos(t)*width*rng.uniform(.9,1.17)
        z = sin(t)*depth*rng.uniform(.87,1.14)
        rings[0].append((x*.82,-.39,z*.82))
        rings[1].append((x,.019,z))
        rings[2].append((x*.61,rng.uniform(.038,.084),z*.62))
    loft(mesh,zip(('#514940','#70675b','#7e7261'),rings))


def talus(rng, broad):
    mesh = Mesh()
    shingle(mesh,rng,1.67 if broad else .59,1.29 if broad else .47)
    for i in range(42 if broad else 20):
        angle = rng.random()*tau
        spread = rng.uniform(.05,1.0)
        u, v = cos(angle)*spread, sin(angle)*spread
        if broad:
            r = (.63 if i<7 else .26 if i<24 else .117)*rng.uniform(.55,1.22)
            shard(mesh,rng,u*1.64,-.015,v*1.23,r,r*rng.uniform(.37,.9))
        else:
            r = (.36 if i<6 else .151 if i<15 else .086)*rng.uniform(.46,1.19)
            shard(mesh,rng,u*.53,-.015,v*.41,r,r*rng.uniform(.55,1.1))
    if broad:
        for i in range(3):
            x,z = rng.uniform(-.9,.3),rng.uniform(-.5,.3)
            link(mesh, rng.choice(IRON), [(x,-.04,z),(x+.29,.21+i*.04,z-.24),
                                          (x+.9,.31+i*.04,z-.12),(x+1.2,.16,z+.37)],.023)
    return mesh


def fractured_mass(rng):
    """Dislodged chunks, sharing a deep broken collar in the surface."""
    mesh = Mesh()
    shingle(mesh,rng,.97,.71)
    for i in range(19):
        r = rng.uniform(.29,.74) if i<6 else rng.uniform(.081,.27)
        x,z = rng.uniform(-.81,.89), rng.uniform(-.49,.54)
        shard(mesh,rng,x,-.021,z,r,.86*r,rng.choice(STONE))
    for i in range(3):
        z = -.24+i*.19
        link(mesh,rng.choice(IRON),[(-.29,-.13,z),(.16,.53,z),
                                  (.21,.63,z+.082),(.93,.64-i*.07,z+.18)],.025)
    return mesh


def pier(rng, w,h,d, damaged):
    a, b, c = w*.5,h*.5,d*.5
    e = min(.27,a*.24,c*.24)
    mesh = Mesh()
    rings = [(SOOT, rim(a,c,e,-b)),
             ('#746d60',rim(a,c,e,-b+.33)),
             ('#b4aa95',rim(a-.045,c-.045,e,-b+.4))]
    for i in range(4):
        y = b*(-.6+.44*i)
        ring = rim(a-.045,c-.045,e,y)
        if i==2 and damaged:
            for j in (0,1,2,3):
                x,y,z = ring[j]
                ring[j] = (x*rng.uniform(.63,.87),y+rng.uniform(-.23,.2),z*.84)
        rings.append((('#9d9789','#928976','#766e61','#999485')[i],ring))
    rings.extend([('#ada696',rim(a,c,e,b-.18)),('#776e61',rim(a,c,e,b))])
    loft(mesh, rings)
    if damaged:
        for k in range(7):
            x, z = a-e-.047, -c+e+k*.19
            link(mesh, rng.choice(IRON), [(x,-.43*b,z),(x+.12,.28*b,z-.04),
                                          (x-.01,.52*b,z+.11),(x-.1,.78*b,z+.07)],.041)
    if b>2.7:
        for y in (-b+.39,-b+1.17,b-.42):
            loft(mesh, [(SOOT,rim(a+.027,c+.027,e,y)),
                         ('#5b5246',rim(a+.027,c+.027,e,y+.085))])
        for side in (-1,1):
            for k in range(5):
                x = (k-2)*(.29*a)
                y = -b+.46
                pts = [(x,y),(x+.15*a,y),(x+.36*a,y+.63),(x+.21*a,y+.63)]
                face = [(x0,y0,side*(c-.036)) for x0,y0 in pts]
                mesh.face('#ba8640' if k%2 else '#bf964b',*(face if side<0 else reversed(face)))
    return mesh


def divider(rng, w,h,d):
    """Segmented tapered crash barriers, drawn along local Z."""
    mesh = Mesh()
    a,b = w*.5,h*.5
    count = max(2,round(d/3.7)) if d<24 else round(d/5.6)
    split = rng.randrange(count)
    rails = []
    for i in range(count):
        za, zb = -d/2+i*d/count+.009, -d/2+(i+1)*d/count-.009
        broken = i == split
        # The concrete foot is wide. Its upper shoulder narrows to the curb.
        rings = []
        for j,(factor,y) in enumerate(((1,-b),(.98,-b*.58),(.53,-b*.16),(.45,b*.52),(.36,b*.63))):
            shift = (.03 if i%3 else -.025)*(y+b)
            edge = []
            for sx,sz in ((-1,za),(1,za),(1,zb),(-1,zb)):
                cut = rng.random() if broken and j>1 and sz==zb else 0
                edge.append((sx*factor*a+shift,y-cut*.49,sz-cut*.68))
            rings.append((('#655f56','#8c8578','#ada797','#b9af9d','#d5ceba')[j],edge))
        loft(mesh, rings)
        if broken:
            for k in range(4):
                x,y = (-.17+k*.11)*w,b*(.21+k*.10)
                link(mesh,rng.choice(IRON),[(x,y,zb-.84),(x,y+.03,zb-.26),
                                           (x+.06,y+.12,zb-.1),(x-.14,y+.22,zb+.19)],.021)
        for side in (-1,1):
            z = za+.22
            if i%2==0:
                mesh.box('#ac7240',side*.50*a,b*.19,z,.039,.19,.33)
                mesh.box('#cab278',side*.53*a,b*.19,z,.027,.11,.19)
        for z in (za+.27,zb-.25):
            drop = b*.67 if broken and z>za+.5 else 0.
            x = (rng.uniform(-.31,.18) if drop else 0)
            top = (x,b-drop,z)
            if drop<.1:
                mesh.box('#625c54',x,b*.75,z,.086,b*.51,.093)
            rails.append(top)
    link(mesh, '#766b5c', rails,.077)
    return mesh


def guard(mesh, shapes, color, points, radius):
    # Four-sided links use a corner radius. Follow every bend, including the
    # low, buckled joints, leaving air between the two bars and the posts.
    link(mesh, color, points, radius)
    shapes.extend(segment_box(a, b, radius*sqrt(2)) for a,b in zip(points,points[1:]))


def catwalk(mesh,shapes,rng,w,h,side,first,last):
    """Buckled handrail and torn safety cable on one surviving shoulder."""
    low, high = [], []
    points = max(4,round((last-first)/2.17))
    bend = rng.randrange(1, points)
    for j in range(points+1):
        z = first+(last-first)*j/points
        x,y = side*(w*.5-.61),h*.5
        damage = max(0, 1-.42*abs(j-bend))
        dx = damage*rng.uniform(.51,1.21)*side
        dy = 1.18-damage*rng.uniform(.45,1.59)
        foot = (x,y-.15,z)
        tip = (x+dx,y+dy,z)
        if damage<.9:
            guard(mesh,shapes,'#695e51',[foot,tip],.076)
        low.append((x+dx*.52,y+dy*.52,z))
        high.append(tip)
    guard(mesh,shapes,'#8c7f6a',high,.068)
    guard(mesh,shapes,'#544b41',low,.045)


def deck(rng,w,h,d,guards=None):
    """Cast slab with a rough aggregate core, spalling and pulled bars."""
    # Intact roads have separate solid dividers. Fallen spans own their rails.
    road = guards is None
    a,b,c = w*.5,h*.5,d*.5
    mesh = Mesh()
    layers = [[] for _ in range(5)]
    # Trace the outline from the leading break to the trailing break. In the
    # middle of long spans preserve the full carriageway and its lane width.
    for s in (-1,1):
        n = round(w/.67)
        for j in range(n):
            x = (a-w*j/n)*s
            z = c*s
            wear = .2+rng.random()**2
            if j==0:
                wear += .34
            scar = rng.uniform(-.41,.48) if road else .13-.96*wear
            z += s*scar
            for ring,(dx,y,dz) in zip(layers,((.16,-b,.09),(.018,-.64*b,.32),
                                             (0,.42*b,0),(.09,.79*b,.18),(.15,b,.32))):
                ring.append((x*(1-dx/a), y, z-s*dz*wear))
            if j%2 and (not road or j%4==1):
                y = b*rng.uniform(-.38,.53)
                length = rng.uniform(.38,1.52)
                link(mesh,rng.choice(IRON),[(x,y,z-s*.58),(x,y,z+s*.23),
                    (x+.17,y-.13,z+s*length*.8),(x+rng.uniform(-.24,.29),y+rng.uniform(-.74,.4),z+s*length)],.037)
        n = min(23,round(d/1.39))
        split = rng.randrange(1,n)
        for j in range(n):
            x = a*s
            z = (d*j/n-c)*s
            bite = max(0,1-abs(j-split)*.54)
            scar = rng.uniform(.04,.36)+bite*rng.uniform(.57,1.05)
            if road:
                scar *= .21
            for ring,(dx,y,dz) in zip(layers,((.24,-b,.19),(.09,-.64*b,.12),
                                             (0,.42*b,.06),(.09,.79*b,.08),(.18,b,.21))):
                ring.append((x-s*(scar+dx),y,z*(1-dz/c)))
            if bite>.1 and not road:
                link(mesh,rng.choice(IRON),[(x-s*1.94,.04,z),(x-s*.39,.04,z),
                    (x+s*.24,-.053,z+.21),(x+s*.39,rng.uniform(-.49,-.21),z+.79)],.043)
    for j in range(len(layers[0])):
        mesh.face('#554f48',(0,-b,0),layers[0][j],layers[0][j-1])
        mesh.face('#615d56' if road else '#aba395',(0,b,0),layers[-1][j-1],layers[-1][j])
        for i,(low,high) in enumerate(zip(layers,layers[1:])):
            col = ('#8c8375',rng.choice(STONE),'#685f51','#4e4841' if road else '#b7ac95')[i]
            mesh.face(col,low[j-1],low[j],high[j],high[j-1])
    # Underside girders and drainage line, set back from the torn skin.
    for s in (-1,1):
        x = s*(a-1.23)
        mesh.box('#6d665a',x,-b,0,.43,.31,d-3.15)
        mesh.box('#524a3e',x,-b-.18,0,.66,.13,d-3.19)
    if road:
        for x in (-a+.81,a-.81):
            mesh.rect('#c2b99a',b+.013,x,0,.14,d-2.1)
        for x in (-.22,.22) if w>10 else (0,):
            mesh.rect('#b39155',b+.01,x,0,.137,d-2.13)
        if w>10:
            for x in (-3.74,3.74,-7.28,7.28):
                for i in range(round((d-5)/8)):
                    mesh.rect('#c0b897',b+.015,x,i*8-c+3.4,.16,2.8)
        return mesh
    side = rng.choice((-1,1))
    catwalk(mesh,guards,rng,w,h,side,-c+1.63,c-2.1)
    # Crushed decking, expansion joints, sagging cable bundles.
    for i in range(2):
        z = rng.uniform(-.56,.56)*c
        mesh.box('#4a433a',0,b+.012,z,w-2,.043,.11)
        mesh.box('#786f5d',0,b+.024,z+.08,w-2,.055,.06)
    for k in range(3):
        x = -side*(a-.45)+k*.12
        z = -c*.48
        link(mesh,rng.choice(IRON),[(x+side,b-.22,z-1.82),(x,b+.13,z-1.16),
            (x-side*1.2,b+.12,z-.2),(x-side*1.34,-b*.86-k*.13,z+.48),
            (x-side*.79,-b-1.44-k*.19,z+2.2),(x+side,-b+.21,z+4.42)],.047)
    for i in range(7):
        x,z = rng.uniform(-a*.6,a*.6),rng.uniform(-.76*c,.76*c)
        radius = rng.uniform(.087,.44)
        shard(mesh,rng,x,b,z,radius,radius*.76)
    return mesh


def portal(rng,w,h,d,intact=False):
    """Warped quarantine awning with torn fascia over a lattice beam."""
    a,b,c = w*.5,h*.5,d*.5
    mesh = Mesh()
    count = round(d/2.13)
    def joint(j,side,top):
        z = d*j/count-c
        kink = 0 if intact else max(0, 1-abs(j-count*.62)/2.2)
        x = side*(a-.11)+kink*.17*top
        y = top*(b-.089)-kink*(.82+.37*side)
        return x,y,z
    for j in range(count+1):
        for k in (-1,1):
            link(mesh,SOOT,[joint(j,k,-1),joint(j,k,1)],.098)
            link(mesh,IRON[1],[joint(j,-1,k),joint(j,1,k)],.081)
            if j==count:
                continue
            s = -1 if j%2 else 1
            link(mesh,IRON[0],[joint(j,k,s),joint(j+1,k,-s)],.083)
            link(mesh,IRON[3],[joint(j,s,k),joint(j+1,-s,k)],.074)
            low = joint(j,k,-1)
            high = joint(j,k,1)
            if (intact and k==-1) or (not intact and rng.random()<.59):
                for i in range(4):
                    u,v = i*.25,(i+1)*.25
                    nlow = joint(j+1,k,-1)
                    nhigh = joint(j+1,k,1)
                    def fabric(t, pt, next_pt, dx, dy):
                        x,y,z = (q+(r-q)*t for q,r in zip(pt,next_pt))
                        return (x+k*dx,y+dy,z)
                    drop = .0 if intact else rng.uniform(-.91,.52)
                    p = [fabric(u,high,nhigh,.11,0),fabric(v,high,nhigh,.11,0),
                         fabric(v,low,nlow,.11-drop*.23,drop),fabric(u,low,nlow,.11,drop*.83)]
                    col = '#663e2c' if i!=2 else '#774a32'
                    mesh.face(col,*p)
                    mesh.face(col,*reversed(p))
    for s in (-1,1):
        for t in (-1,1):
            link(mesh,'#645b4c',[joint(j,s,t) for j in range(count+1)],.146)
        for i in range(2):
            h0 = rng.uniform(.7,1.89)
            length = count//2
            start = i*(count-length)
            cable = []
            for k in range(9):
                u = k/8
                l = start+u*length
                x,y,z = joint(l,s,-1)
                cable.append((x,y-h0*4*u*(1-u),z))
            link(mesh,SOOT,cable,.047)
    if intact:
        mesh.box('#593e30',-a+.107,0,0,.15,h*.96,d)
    return mesh


def booth(rng,w,h,d):
    """Shuttered or smashed-in field office and inspection kiosk."""
    mesh = Mesh()
    a,b,c = w*.5,h*.5,d*.5
    foot = min(-.11*b,-b+.86)
    loft(mesh,[(SOOT,rim(a,c,.11,-b)),
               ('#767363',rim(a,c,.15,foot)),
               ('#3a3934',rim(a-.093,c-.096,.06,foot+.092)),
               ('#2a2b28',rim(a-.093,c-.096,.06,b-.18)),
               ('#736e5d',rim(a,c,.13,b-.17)),
               ('#837b65',rim(a,c,.13,b))])
    for side in (-1,1):
        for swap in (True,False):
            length = c if swap else a
            depth = a if swap else c
            def pt(u,y,delta):
                r = side*(depth+delta)
                return (r,y,u) if swap else (u,y,r)
            count = max(1,round(length*2/1.6))
            for k in range(count+1):
                l = (length-.09)*(k*2/count-1)
                mesh.box('#534e42',*pt(l,0,-.035),.156,h,.156)
                if k==count:
                    continue
                right = (length-.09)*((k+1)*2/count-1)
                y = rng.uniform(.42,.86)*b
                xc = .5*(l+right)
                if rng.random()<.36:
                    link(mesh, '#70523a', [pt(l,foot+.11,.056),pt(right,y,.061)],.103)
                    link(mesh, '#5d4532', [pt(l,y-.27,.074),pt(right,foot+.21,.081)],.084)
                else:
                    p = [pt(l,b-.16,-.078),pt(l,y-.19,-.078),pt(xc,y+.1,-.078),
                         pt(right,foot+.22,-.078),pt(right,b-.16,-.078)]
                    col = rng.choice(('#4d5854','#48595d','#4b5556','#303e3f'))
                    mesh.face(col,*p)
                    mesh.face(col,*reversed(p))
            for y in (foot,b-.21):
                link(mesh,'#817865',[pt(-length,y,0),pt(length,y,0)],.089)
        mesh.box('#5d574c',side*a*.68,b+.087,0,.12,.18,d-.21)
    for k in range(round(w)):
        x = (k+.5)*w/round(w)-a
        mesh.box('#636050',x,b+.04,0,.075,.09,d-.21)
    return mesh


def cap(_rng,w,h,d):
    mesh = Mesh()
    a,b,c = w*.5,h*.5,d*.5
    loft(mesh,[('#4d4940',rim(a*.64,c*.77,.36,-b)),
               ('#8d867a',rim(a*.98,c*.98,.31,b-.32)),
               ('#686255',rim(a,c,.29,b-.16)),
               ('#898172',rim(a,c,.29,b))])
    return mesh


def distress_pile(data,rng):
    # Find exposed upper faces and their local tangent frames. Attach small
    # fragment clusters to these planes rather than scattering them in air.
    mesh = Mesh()
    vertices = data['v']
    groups = {}
    bounds = [vertices[i::3] for i in range(3)]
    w,h,d = (max(axis)-min(axis) for axis in bounds)
    for k in range(0,len(data['i']),3):
        pts = [tuple(vertices[j*3:j*3+3]) for j in data['i'][k:k+3]]
        a,b,c = pts
        cx,cy,cz = ((u+v+w)/3 for u,v,w in zip(*pts))
        nx,ny,nz = (b[0]-a[0],b[1]-a[1],b[2]-a[2])
        x,y,z = (c[0]-a[0],c[1]-a[1],c[2]-a[2])
        n = (y*nz-z*ny,z*nx-x*nz,x*ny-y*nx)
        area = hypot(*n)
        if area>.52 and n[1]>area*.06:
            u,v,r = (a/area for a in n)
            s,t = v/hypot(u,v),-u/hypot(u,v)
            # The original chunks overlap. Prefer each sector's outer face
            # so that no detail budget goes to buried facets at the centre.
            direction = atan2(cx/w,cz/d)
            sector = (v>.62, int((direction/tau+.5)*8))
            outside = max(0,(cx*u/w+cz*r/d)*2)
            value = min(1,area*.42)+outside*2+cy*v/h
            frame = [s,u,t*r,t,v,-s*r,0,r,s*v-t*u,cx,cy,cz]
            if sector not in groups or groups[sector][0]<value:
                groups[sector] = (value,area,frame)
        tone = ('#756f62' if n[1]<.3*area else '#9f9685')
        mesh.face(rng.choice(STONE) if rng.random()<.52 else tone,*pts)
    count = min(14,round(2+(w+d)*.53))
    return mesh.data, sorted(groups.values(),reverse=True)[:count]


def broken_wall(mesh,faces,rng,base,x,z,heights):
    """A tooth of wall remains attached to the fallen inspection hall."""
    def panel(color,a,b,c,d):
        mesh.face(color,a,b,c,d)
        faces.extend((a,b,c,a,c,d))

    low, high = [],[]
    for i,h in enumerate(heights):
        s = z+i*.58
        for j, out in enumerate((low, high)):
            y = base+(h if j else -.28)
            offset = .15*h if j else 0
            out.append([(x+offset+side*.24,y,s) for side in (-1,1)])
        if not i:
            continue
        for j in (0,1):
            side = [low[i-1][j],low[i][j],high[i][j],high[i-1][j]]
            panel('#9e9786' if j else '#898271',*(side if j else reversed(side)))
        panel(rng.choice(STONE),high[i-1][0],high[i-1][1],high[i][1],high[i][0])
        if i%2:
            link(mesh,rng.choice(IRON),[(x+.15*h,base+h-.31,s),
                (x+.18*h,base+h+.41,s-.12),(x+.25*h,base+h+.86,s+.17)],.039)
    for k in (0,-1):
        end = [low[k][0],low[k][1],high[k][1],high[k][0]]
        panel('#907e70',*(end if k==0 else reversed(end)))


def inspection_hall(mesh,guards,rng,w,h,d,west):
    # Leave a continuous passage between each pair of shattered parapets.
    b,c = h*.5,d*.5
    x = (.5*w-.84)*(-1 if west else 1)
    s = -1 if west else 1
    y = b+3.1
    line = [-c+1.5,-c+5.7,-c+9.9,-c+14.1]
    for i,z in enumerate(line):
        height = y if i<3 else 2.6
        tip = (x+s*.64,height,z+.11*i)
        base = (x,b-.26,z)
        for dz in (-.135,.135):
            guard(mesh,guards,'#77513c',[(x,b-.26,z+dz),(tip[0],height,tip[2]+dz)],.145)
        guard(mesh,guards,'#4b3932',[base,tip],.18)
        if i<3:
            guard(mesh,guards,'#766652',[tip,(x+s*.71,height+.18,z+2),
                                  (x+s*.64,height-.6*(i==2),z+4.42)],.19)
            if i==1:
                guard(mesh,guards,IRON[2],[tip,(x+.021,b-.12,z+4.16)],.113)
        else:
            guard(mesh,guards,IRON[1],[tip,(x+s*1.77,y-.51,z+.91),(x+s*2.26,y-2.5,z+3.12)],.12)
            guard(mesh,guards,IRON[0],[tip,(x+s*1.42,y-.17,z+.98),(x+s*2.11,b+.6,z+3.31)],.073)
    faces = []
    broken_wall(mesh,faces,rng,b,x,-c+1.42,[2.8,2.9,2.4,1.74,2.11,.7,.31,.62,.44,.27,.46,.6])
    broken_wall(mesh,faces,rng,b,x,.65,[.24,.47,.68,1.22,.94,.25,.66,.12,.18])
    guards.append({'tri':faces})
    if not west:
        # Behind the broken inspection windows the edge of the lower floor
        # hangs from the ramp. Its remains still frame a path underneath.
        for i in range(4):
            z = -c+4.87+i*3.53
            x0 = -w*.5+.69
            length = (3.35,4.06,2.23,.85)[i]
            link(mesh,'#554b3e',[(x0,-b+.28,z),(x0+.18,-b-length,z+.53)],.186)
            link(mesh,'#5b4e3d',[(x0,-b+.1,z),(x0+.4,-b-length,z+.57)],.115)
        for i in range(32):
            z = -c+4.83+i*.33
            x0 = -w*.5+.69
            t = (i%3)*.03
            length = min(3.31,4.49-i*.115)*rng.uniform(.47,1.1)
            p = [(x0-t,-b+.09,z),(x0+.16-t,-b-length,z+.57),
                 (x0+.16,-b-length*.96,z+.91),(x0,-b+.17,z+.34)]
            mesh.face(rng.choice(('#555e5b','#595950','#58636a','#845841')),*p)
            mesh.face('#45372c',*reversed(p))
        for j in range(3):
            z0 = -c+4+j*.15
            x0 = -w*.5+.69
            link(mesh,IRON[j],[(x0,-b+.42,z0),(x0-1.64,-b-2,z0+1.2),
                    (x0-1.81,-b-4.31-j*.14,z0+4.57),
                    (x0-1.56,-b-4.62-j*.13,z0+7.21),
                    (x0-.87,-b-3.34-j*.21,z0+9.76),(x0,-b+.41,z0+13.14)],.063)
        # A bent window sash with teeth of opaque, smoke-tinted glass.
        z = line[1]
        for i in range(8):
            y1 = b+rng.uniform(.15,1.42)
            z1 = z+i*.52
            p = [(x+.63,y-.08,z1),(x+.15,y1,z1),(x+.31,y1+.37,z1+.49),(x+.63,y-.08,z1+.49)]
            mesh.face('#465357',*p)
            mesh.face('#3d4543',*reversed(p))
            link(mesh,SOOT,[(x+.63,y,z1),(x+.21,y1,z1)],.036)
        for i in range(3):
            z0 = line[i]
            link(mesh,'#615544',[(x+.64,y,z0),(x+.59,y+.2,z0+1.5),
                                  (x+.63,y+.24,z0+2.43),(x+.64,y-.19,z0+4.3)],.068)
    else:
        # The peeled facade has folded against the outer edge.
        for i in range(21):
            z0 = line[0]+i*.49
            t = rng.uniform(.16,1.17)
            p = [(x-.6,y,z0),(x-1.19,y-t,z0),(x-.94,y-t-.31,z0+.49),(x-.64,y,z0+.49)]
            mesh.face('#956247',*p)
            mesh.face('#764934',*reversed(p))
        # A maintenance shed folded with the western deck. Corrugated sheets
        # remain between a few rafters; open bays expose the inner trusses.
        z0 = line[0]
        for i in range(4):
            z = z0+i*4.2
            xl,xr = x-.64,x+5.01
            tip = y+(.74,.9,.87,-.05)[i]
            link(mesh,'#645749',[(xl,y,z),(xl+2.7,tip,z),(xr,y,z)],.185)
            link(mesh,'#53473b',[(xl,y-.19,z),(xr,y-.17,z)],.106)
            for k in range(4):
                px = xl+k*1.32
                link(mesh,IRON[k],[(px,y-.19,z),(px+.58,tip-.31,z),(px+1.33,y-.18,z)],.062)
            if i:
                link(mesh,'#453f36',[(xr,b-.18,z),(xr+.2,y,z)],.179)
                link(mesh,'#71513d',[(xr,y-.12,z-4.2),(xr,y-.12,z)],.198)
            if i==3:
                continue
            for k in range(12):
                if (i==2 and k<5) or (i==0 and k>8):
                    continue
                px = xl+k*.475
                length = 4.27 if i==1 else rng.uniform(1.3,4.24)
                t = z+(4.2-length if i==0 else 0)
                drop = rng.uniform(.1,1.04) if i==2 else .12
                def roof(s,dx):
                    h0 = (tip-y)*(1-abs(dx-xl-2.78)/2.78)
                    return (dx,y+h0+.11-s*drop,t+s*length)
                p = [roof(0,px),roof(0,px+.483),roof(1,px+.483),roof(1,px)]
                mesh.face(rng.choice(('#526361','#656861','#716456','#625e52')),*p)
                mesh.face('#403e37',*reversed(p))
                link(mesh,'#40433c',[p[0],p[3]],.058)
        # Wrecked awning at the sheared corner.
        for i in range(4):
            j = z0+1.34+i*.36
            link(mesh,IRON[i],[(xl,y-.14,j),(xl-2.57,y-.65,j+.39),(xl-3.77,y-2.61,j+.54)],.11)
    for k in range(4):
        offset = .16*k
        link(mesh,IRON[k],[(x+s*.49,y,line[0]+.29),(x+s*(1.18+offset),y-.33,line[0]-1.62),
                            (x+s*(1.67+offset),b+.14,line[0]-.72),
                            (x+s*2.31,-1.86+offset,line[0]+1.72),
                            (x+s*2.4,-2.12,line[1]+2.41),(x,-.46,line[2]+.14)],.051)


def torn_lip(rng):
    # Cast edge of the sunken interchange in local metres at Z=-147. There
    # is a tunnel mouth at x=4...14. Keep the loading clearance open.
    mesh = Mesh()
    for start,end in ((-37,3.5),(14.45,27)):
        for k in range(2):
            y = -1.22-.17*k
            curve = [(start,y,-.87)]
            for j in range(9):
                t = j/8
                curve.append((start+(end-start)*t,y-2.62*t*(1-t),-.56-.09*k))
            curve.append((end,y,-.87))
            link(mesh,IRON[k],curve,.085)
        for j in range(round((end-start)/3.65)):
            x = start+.54+j*3.65
            mesh.box('#5b5649',x,-2.97,-.876,.36,5.24,.31)
            mesh.box('#453b33',x,-.74,-.69,.51,.35,.31)
            for k in range(3):
                mesh.box('#675b4d',x,-1.12-1.93*k,-.67,.49,.16,.09)
    for i in range(98):
        x = -37.+.65*i
        if -30<x<-20 or 16<x<24:
            continue
        y = rng.uniform(-.35,-.17)
        edge = rng.uniform(.37,.81)
        shard(mesh,rng,x,y-.19,.071,edge,edge*.58)
        if rng.random()<.56:
            link(mesh,rng.choice(IRON),[(x,y,-.41),(x,y,.39),
                (x-.012,y-.29,.62),(x+rng.uniform(-.41,.32),y-rng.uniform(.48,1.37),.72)],.032)
    for x in (-13.07,-12.46,-2.2,2.45,6.7,7.6):
        link(mesh,SOOT,[(x,.16,-.07),(x+.51,.23,.29),(x+.8,-.08,.72),
                        (x+.88,-.65,1.04),(x+.65,-1.21,.51)],.034)
    return mesh


def paint_lanes(rng,w,d):
    """Skin of the splayed entrance roads, intersecting at the terminal."""
    mesh = Mesh()
    c = d*.5
    for side in (-1,1):
        x = side*(w*.5-.33)
        for i in range(int(d/2)-6):
            z = -c+i*2+1.13
            if rng.random()<.94:
                mesh.rect('#c1b697',.017,x,z,.17,rng.uniform(1.45,1.98))
            if i%3==1:
                mesh.rect('#d7bd83',.018,side*.12,z,.104,rng.uniform(1.84,3.17))
            if i%2==1:
                mesh.rect('#b0a99b',.016,side*3.41,z,.15,rng.uniform(.83,1.71))
    for x in (-2.86,3.72):
        z = -c+10.+rng.uniform(-.46,.84)
        mesh.rect('#b9ac89',.018,x,z+1,.36,2.14)
        mesh.flat('#b9ac89',.018,(x-.74,z),(x,z-1.56),(x+.74,z))
    return mesh


def entrance(_rng,_w,_h,_d):
    """Cast entrance chevron with a raised metal surround, clear of the sign."""
    mesh = Mesh()
    loft(mesh,[(SOOT,rim(2,.5,.16,-2)),
               ('#817a67',rim(2,.5,.16,-1.51)),
               ('#594d41',rim(1.92,.44,.16,-1.37)),
               ('#637275',rim(1.92,.44,.16,1.57)),
               ('#776f5e',rim(2,.49,.16,1.72)),
               ('#635d50',rim(2,.49,.16,2))])
    mesh.box('#3d4843',0,.31,.488,3.04,2.09,.134)
    for side in (-1,1):
        mesh.box('#82745e',1.515*side,.31,.563,.095,2.15,.083)
        mesh.box('#82745e',0,.31+1.031*side,.563,3.03,.081,.083)
        mesh.box('#383934',1.704*side,-.11,.491,.21,3.27,.147)
        for k in range(7):
            mesh.box('#b28b4b',1.704*side,-1.26+k*.414,.577,.18,.214,.039)
    for k in range(8):
        mesh.box('#353431',0,-1.33+k*.06,.49,2.732,.027,.053)
    mesh.box('#443e35',0,1.71,.58,2.48,.16,.51)
    for k in range(5):
        link(mesh,IRON[k],[(1.72,1.96,.21),(1.92,2.36+.12*k,.27),
                            (2.08,2.44+.064*k,.27+k*.085)],.034)
    return mesh


def abutment(_rng,w,h,d):
    """The western shear wall catches the lip of the leaning office."""
    rng = Random(2644)
    mesh = Mesh()
    a,b,c = w*.5,h*.5,d*.5
    rings = []
    for j in range(12):
        y = -b+j*h/11
        dent = (.21,.12,.16,.28,.48,.28,.14,.24,.13,.27,.58,.64)[j]
        ring = rim(a,c,dent+.08,y)
        for i in range(2,7):
            x,y0,z = ring[i]
            dy = rng.uniform(-1.1,1.1) if j not in (0,11) else 0
            ring[i] = (x-dent*rng.uniform(.7,1.92),y0+dy,z*(1-rng.random()*.17))
        rings.append((rng.choice(STONE),ring))
    loft(mesh,rings)
    # The torn floors are still braced by the embedded steel cage.
    for k in range(6):
        y = -b+5.4+k*4.74
        for j in range(11):
            x,z = rng.uniform(-a+.36,a-.31),rng.uniform(c-.78,c+.22)
            shard(mesh,rng,x,y-.23,z,rng.uniform(.37,.91),rng.uniform(.29,.62))
        ext = rng.uniform(.4,1.85)
        mesh.box('#665f51',-.24,y,c-.41,w-.78,.32,ext+1.49)
        for side in (-1,1):
            mesh.box('#584c41',side*1.68,y-.23,c-.14,.24,.34,ext+2.26)
            mesh.box('#433f37',side*1.68,y-.42,c-.14,.38,.085,ext+2.31)
            if k in (0,1,3):
                link(mesh,IRON[k],[(side*1.68,y-.03,c+.77),
                                    (side*1.68+.41,y+1.11,c+1.18),
                                    (side*1.68+.51,y+1.43,c+1.46)],.071)
        for j in range(9):
            x = -a+.36+j*.49
            link(mesh,rng.choice(IRON),[(x,y,c-.28),(x,y+.07,c+1.64),
                (x+.09,y-.31,c+1.92),(x+.17,y-rng.uniform(.56,1.96),c+rng.uniform(1.37,2.4))],.033)
        for j in range(4):
            z=-c+1.62+j*3.24
            mesh.box('#4d473e',a-.25,y,z,1.24,.37,2.96)
            link(mesh, IRON[j],[(a-.62,y,z),(a+.24,y+.42,z+.11),(a+.71,y+.66,z-.32)],.084)
    for j in range(6):
        x = -1.44+j*.47
        trail = [(x+rng.uniform(-.16,.16),-b+2.53*k,c+rng.uniform(-.06,.33)) for k in range(13)]
        trail.append((x-.23,b,c-.36))
        link(mesh,rng.choice(IRON),trail,.052)
    for k in range(3):
        x = a+.11*k
        link(mesh,'#2e302c',[(a-.31,b-.1,c-2.12),(x+.68,b-2.25,c+1.05),
              (x+1.89,b-5.64,c+3.97),(x+.36,b-10.27,c+3.58+k*.45),
              (x-.87,b-12.12,c+1.78),(x-1.17,b-12.5,c-.84)],.082)
    return mesh


def dress_breach(world):
    meshes,objects = world['meshes'],world['objects']
    guards = {}
    rng = Random(271828)
    for i in range(8):
        meshes['Breach/Clast'+str(i)] = talus(rng,i>=4).data

    for i in range(8,11):
        meshes['Breach/Clast'+str(i)] = fractured_mass(rng).data

    def scatter(parent,x,y,z,wide,mass=False):
        t = rng.uniform(0,tau)
        u,v = sin(t),cos(t)
        m = compose(parent,[v,0,u,0,1,0,-u,0,v,x,y,z])
        variant = rng.randrange(8,11) if mass else rng.randrange(4)+(4 if wide else 0)
        objects.append({'id':'Breach/Clasts_'+str(len(objects)), 'm':m,'layer':1,
                        'shapes':[],'mesh':'Breach/Clast'+str(variant),'mat':'detail'})

    def prop(key,m,mat,mesh):
        meshes[key] = mesh.data
        objects.append({'id':key,'m':m,'mesh':key,'layer':1,'shapes':[],'mat':mat})

    prop('Breach/Rupture',IDENTITY[:9]+[0,0,-147],'detail',torn_lip(rng))
    for x,z in ((-11,-169),(-13,-169.5),(-15,-170.4),(-17,-171),(-18.5,-170.4),
                (-21,-168.7),(-23,-167.8),(-8,-169.8),(-16.6,-164.9),(-5,-172),
                (-29,-168),(-29,-163),(-29,-172),(-34,-163),(-32,-161),
                (-7.4,-113.9),(11.8,-112.7),(8.3,-114.4),(16,-115),
                (-9.7,-115),(-13.6,-114.2),(-14.4,-115),(-16.8,-114.1),
                (-20.6,-150),(-21.2,-163.4),(-20.7,-166),(-22,-163),
                (-29,-277),(-26.7,-277.6),(-32,-277.7),(-35,-277.3),
                (-43.6,-274),(-44.2,-275.2),(23.6,-274),(24,-275.9),(20.1,-275)):
        scatter(IDENTITY,x,0,z,True)
    for obj in tuple(objects):
        group,_,name = obj['id'].partition('/')
        if group not in ('BrokenViaduct','TransferCut','Square','WestAbutment','Quarantine','CrashSites'):
            continue
        if obj.get('target'):
            continue
        m = obj['m']
        kind,_,number = name.rpartition('_')
        if not number.isdecimal():
            continue
        code = int(number)
        if group=='CrashSites' and kind=='Spall':
            key = obj['mesh']
            meshes[key], patches = distress_pile(meshes[key],rng)
            obj['mat'] = 'detail'
            for i,(_,area,frame) in enumerate(patches):
                # Steep faces carry only exposed aggregate. Loose blocks
                # and steel sit on the more level ledges.
                ledge = frame[4]>.57
                scatter(compose(m,frame),0,-.083 if ledge else -.17,0,False,ledge and i<6 and area>2)
            # A fan of smaller aggregate at the foot of each failure.
            v = meshes[key]['v']
            edge = [i for i in range(0,len(v),3) if v[i+1]<0]
            for offset,side in ((0,-1),(2,1),(0,1),(2,-1)):
                j = max(edge,key=lambda j:side*v[j+offset])
                x,y,z = v[j:j+3]
                wx,wz = x+m[9],z+m[11]
                if m[10]==-6 or (m[10]==0 and not (-111<wx<117 and -149<wz<-115 or -19<wx<31 and -247<wz<-180)):
                    scatter(m,x,.0,z,True)
            continue
        if not obj.get('size'):
            continue
        w,h,d = obj['size']
        rotate = False
        mat = 'detail'
        if group=='CrashSites' and code<2930:
            continue
        if code in (2561,2562):
            prop('Breach/Paint'+number,m[:9]+[m[9],0,m[11]],'marking',paint_lanes(rng,w,d))
            continue
        # Concrete IDs below correspond to the slabs in crossings.gd and
        # rupture.gd. Reuse identical profiles across repeated piers/kerbs.
        options = ()
        if code in (1557,1558):
            profile = 'entry'
            build = entrance
        elif code==2644:
            profile = 'abutment'
            build = abutment
        elif (group=='BrokenViaduct' and w==.38 or code in (1601,1602)
                or 1540<=code<=1543 or 1550<=code<=1554
                or 2573<=code<=2582 or 2943<=code<=2948):
            rotate = w>d
            profile = 'div'
            build = divider
        elif kind=='Dark' and group=='BrokenViaduct':
            profile = 'cap'
            build = cap
        elif code in (2698,2701,2702,2704,2933,2940):
            rotate = code==2698
            profile = 'intact' if rotate else 'truss'
            build,options = portal,(rotate,)
            mat = 'metal'
        elif code in (2699,2703,2705,2706,2707,2708,2709,2935):
            profile = 'hut'
            build = booth
        elif (group=='BrokenViaduct' and w>=8 and h<2 and d>9
              or code in (1544,2570,2571,2572,2647,2700,2930,2931,2932,2934,2938,2939,2941,2942)):
            rotate = code in (1544,2700)
            road = code in (1544,1559,1562,1565,1569,1572,1603,1610,1617)
            profile = 'road' if road else 'fall'
            build = deck
        elif (group=='BrokenViaduct' and h>4 or 1545<=code<=1549 or 2565<=code<=2567
              or 2583<=code<=2586 or 2694<=code<=2697 or code in (2645,2646,2936,2937)):
            damaged = code%3==1 or code in (2645,2646,2936,2937)
            profile = 'crush' if damaged else 'pier'
            build,options = pier,(damaged,)
        else:
            continue
        if rotate:
            m = compose(m,[0,0,1,0,1,0,-1,0,0,0,0,0])
            w,d = d,w
        key = f'Breach/{profile}/{w}_{h}_{d}'
        if key not in meshes:
            if profile=='fall':
                guards[key] = []
                options = (guards[key],)
            mesh = build(rng,w,h,d,*options)
            if code in (2938,2939):
                inspection_hall(mesh,guards[key],Random(code),w,h,d,code==2939)
            meshes[key] = mesh.data
        if profile=='fall':
            # Cache local geometry with the mesh and transform each instance.
            for shape in guards[key]:
                if 'tri' in shape:
                    obj['shapes'].append({'tri':[v for p in shape['tri'] for v in point(m,*p)]})
                else:
                    obj['shapes'].append({'m':compose(m,shape['m']), 'size':shape['size']})
            for i in range(round(d/3)):
                x = rng.choice((-1,1))*rng.uniform(.19,.31)*w
                z = rng.uniform(-.41,.41)*d
                scatter(m,x,h*.5-.036,z,False,i%3==0)
        if 2943<=code<=2948:
            for s in (-1,1):
                scatter(m,s*.86,-h*.5,s*(d*.5-1.44),False)
        obj.update(mesh=key,m=m,mat=mat)
        del obj['size'],obj['color']

