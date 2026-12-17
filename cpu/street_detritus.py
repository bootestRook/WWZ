"""Ground scatter and abandoned belongings on the evacuation routes.

All positions are local to the original prop pivots. Variations reuse small
batches of geometry. Destructible props retain their original mesh and ID.
"""

from math import atan2, cos, sin, tau
from random import Random

from avenue import Mesh as Tubes
from boulevard import Mesh


INK, RUBBER, IRON = "#242725", "#373739", "#74706a"
ALLOY, TAPE, OCHRE = "#b0b1a6", "#ddd2b9", "#c59240"
PAPER = ("#d7cfb7", "#bfb7a2", "#b7bbb2", "#b5a588", "#a59578")
STONE = ("#918577", "#a99d89", "#948f85", "#6f685e", "#827e76", "#767372")
CLAY = ("#985d42", "#71493b", "#814f3f", "#aa7556")
GLASS = ("#86a497", "#73908c", "#546660", "#657772", "#a6b8ab")


class Scatter(dict):
    """Build-only cuts. The inspection build serializes the original single mesh."""
    def __init__(self, data):
        super().__init__(data)
        self.ends = []


def end_piece(mesh, kind, end=None):
    if not isinstance(mesh.data, Scatter):
        mesh.data = Scatter(mesh.data)
    mesh.data.ends.append((kind, len(mesh.data['c']) if end is None else end))


def attach(mesh, tubes):
    vertices = list(zip(tubes.v[::3],tubes.v[1::3],tubes.v[2::3]))
    for i,paint in enumerate(tubes.c):
        mesh.face(paint, *(vertices[j] for j in tubes.i[3*i:3*i+3]))


def ring(x, y, z, w, d, bevel):
    a, b = w*.5, d*.5
    c, e = a-bevel, b-bevel
    return [(x+u, y, z+v) for u, v in
            ((-c,-b), (c,-b), (a,-e), (a,e), (c,b), (-c,b), (-a,e), (-a,-e))]


def loft(mesh, loops, colors, base=False):
    if base:
        mesh.face(colors[0], *reversed(loops[0]))
    for low, high, paint in zip(loops, loops[1:], colors):
        mesh.join(paint, high, low)
    mesh.face(colors[-1], *loops[-1])


def round_box(mesh, paint, x, y, z, w, h, d, bevel):
    loft(mesh, [ring(x, y+t*h, z, w, d, bevel) for t in (-.5, .5)], [paint], True)


def fragment(mesh, rng, x, y, z, w, h, d, paint, angle, tilt=0., chipped=False):
    """Spalled concrete, brick and glass, with a separate fresh-cut edge."""
    c, s = cos(angle), sin(angle)
    # Convex cross sections with one or two missing corners.
    shape = [(-.5, -.32), (-.33, -.5), (.5, -.5), (.47, .2), (.19, .5), (-.5, .42)]
    if not chipped:
        shape = [(-.5,-.27), (.14,-.5), (.5,-.21), (.34,.48), (-.43,.35)]
    scale = rng.uniform(.65, .93)
    shear = rng.uniform(-.14, .14)

    def vertex(u, v, level):
        a = w*(u*level + (1-level)*shear)
        b = d*v*level
        return x+c*a-s*b, y+tilt*a, z+s*a+c*b

    a = [vertex(u, v, 1) for u,v in shape]
    b = []
    for u,v in shape:
        i,j,k = vertex(u, v, scale)
        b.append((i, j+h*rng.uniform(.85 if chipped else .66, 1.12), k))
    if chipped:
        shoulder = [(i, j+h*.76, k) for i,j,k in a]
        mesh.join(paint, shoulder, a)
        mesh.join(rng.choice(("#a3947c", "#8d8173", "#b7a78e")), b, shoulder)
    else:
        mesh.join(paint, b, a)
    mesh.face(paint, *b)
    if tilt:
        mesh.face(paint, *reversed(a))


def splinter(mesh, rng, x, y, z, length, angle, slope, width=.095):
    ends = ((-.49, -.46), (.35,-.43), (.5,-.16), (.39,.01), (.45,.47), (-.5,.5))
    c, s = cos(angle), sin(angle)
    board = [(x+c*u*length-s*v*width, y+u*slope, z+s*u*length+c*v*width) for u,v in ends]
    top = [(a, b+.024, d) for a,b,d in board]
    mesh.join("#553a29", top, board)
    mesh.face("#89694c", *top)
    mesh.face("#574536", *reversed(board))
    for k in (-.16, .13):
        mesh.face(rng.choice(("#ac865c","#634734")),
                  *((x+c*u*length-s*v*width,y+u*slope+.025,z+s*u*length+c*v*width)
                    for u,v in ((-.46,k),(.36,k),(-.26,k+.08))))


def spall(rng, tiny):
    mesh = Mesh()
    n = 19 if tiny else 29
    for i in range(n):
        x = rng.uniform(-1.15,1.15) if tiny else rng.uniform(-1.65,1.65)
        z = rng.uniform(-1.25,1.25) if tiny else rng.uniform(-.9,.9)
        large = i < 6 and not tiny
        w = rng.uniform(.21,.55) if large else rng.uniform(.045,.18)
        shade = rng.choice(CLAY if i%4==2 else STONE)
        fragment(mesh, rng, x, -.007, z, w, w*rng.uniform(.21,.52), w*rng.uniform(.43,.83),
                 shade, rng.random()*tau, chipped=large)
    if not tiny:
        splinter(mesh, rng, -.41, .027, .19, .83, rng.uniform(.3,1.9), .062)
        splinter(mesh, rng, .07, .017, -.29, .54, rng.uniform(0,.8), .046, .055)
    return mesh


def rubble(rng, variant):
    mesh, rods = Mesh(), Tubes()
    # Continuous core of gravel. Bury the bottom course of larger fragments
    # inside the core, rather than stacking independent boxes in empty space.
    loops = []
    for radius,y in ((1.,-.035),(.87,.35),(.62,.73),(.36,1.05)):
        border = []
        for i in range(17):
            theta = i*tau/17
            r = radius*rng.uniform(.91,1.07)
            border.append((-.34+2.03*r*cos(theta), y*(.94+.13*rng.random()), .1+1.25*r*sin(theta)))
        loops.append(border)
    loft(mesh, loops, ["#5d544b","#716960","#7d776c"])
    for i in range(76):
        a = i*2.399
        r = rng.uniform(.25,1.07)
        w = rng.uniform(.19,.58) * (1.24-.34*r)
        h = max(0., 1.42*(1.-r)-.09)
        fragment(mesh,rng,-.34+2*r*cos(a), h-.023, .1+1.24*r*sin(a),
                 w, w*rng.uniform(.58,.99), w*.89, rng.choice(CLAY if i%5==0 else STONE),
                 a+.56, chipped=i%6==0)
    if variant == 1:
        # A softer mound broken up by the remains of a timber shutter.
        for j in range(4):
            x,z = -.81+j*.12,.45+j*.15
            splinter(mesh,rng,x,1.019-.127*j,z,2.36,.41+.037*j,-1.13,.133)
        fragment(mesh,rng,-.3,.877,-.35,1.81,.4,1.36,"#978879",.65,.17,True)
        fragment(mesh,rng,.521,.37,.354,1.33,.58,1.09,"#958f8e",-.41,-.53,True)
    else:
        # Fallen lintel and its broken reinforcing loops.
        fragment(mesh,rng,.23,.643,-.12,3.32,.3,1.18,"#a5a397",-.16,-.38,True)
        fragment(mesh,rng,-1.06,.98,.32,1.45,.44,1.17,"#b9b19e",.39,.34,True)
        splinter(mesh, rng, -.89, .72, -.87, 2.33, .71, 1.29,.17)
        for j in range(5):
            z = -.34+j*.16
            a = (-.81,1.021,z)
            b = (-1.56,1.4+j*.062,z+.055)
            c = (-1.96+rng.uniform(-.17,.23),b[1]+rng.uniform(-.035,.27),z+.14)
            rods.tube(a,b,.017,.017,"#754b39",5)
            rods.tube(b,c,.017,.013,"#6d4330",5)
    attach(mesh,rods)
    if variant == 2:
        v = mesh.data["v"]
        for i in range(0,len(v),3):
            v[i],v[i+2] = -.68-v[i], .2-v[i+2]
    return mesh


def leaflet(mesh,rng,x,y,z,width,length,angle,form):
    """Bent corners and print blocks share the paper plane at every angle."""
    c,s = cos(angle),sin(angle)
    def at(u,v,h=0.):
        a,b = (u-.5)*width,(v-.5)*length
        return x+c*a-s*b, y+h, z+s*a+c*b
    paper = rng.choice(PAPER)
    base = (at(.02,0), at(1,0), at(1,.75), at(.78,1), at(0,.94))
    mesh.face(paper,*base)
    corner = (at(1,.75),at(.98,.97,rng.uniform(.008,.049)),at(.78,1))
    mesh.face(paper,*corner)
    mesh.face("#b2a88e",*reversed(corner))
    if not form:
        return
    def print_block(color,u,v,w,h):
        mesh.face(color,at(u,v,.0007),at(u+w,v,.0007),at(u+w,v+h,.0007),at(u,v+h,.0007))
    accent = rng.choice(("#83503d","#8c4033","#546760","#486362","#4a4d45"))
    print_block(accent,.07,.067,.86,.106)
    if form==1:
        print_block("#766d59",.07,.24,.49,.33)
        print_block("#9f957c",.62,.24,.31,.485)
        print_block("#5f5c4d",.07,.655,.43,.049)
        print_block("#776e5b",.07,.77,.72,.044)
    else:
        for j in range(5):
            print_block("#867d64",.081,.265+j*.086,rng.uniform(.43,.79),.027)
        print_block(accent,.56,.73,.18,.1)


def litter(rng, large=False):
    mesh = Mesh()
    for i in range(10 if large else 6):
        w = rng.uniform(.16,.27) if i<4 else rng.uniform(.058,.145)
        angle = tau*rng.random()
        x = rng.uniform(-1.75,1.75) if large else rng.uniform(-1.22,1.22)
        z = rng.uniform(-1.18,1.18) if large else rng.uniform(-.76,.76)
        leaflet(mesh,rng,x,.003+i*.00055,z,w,w*rng.uniform(1.03,1.69),angle,1+i%2 if i<6 else 0)
    if large:
        # Bottle-green safety glass and a trail of fresh brick fragments.
        for i in range(28):
            x,z = rng.uniform(-1.69,1.69),rng.uniform(-1.23,1.23)
            w = rng.uniform(.023,.14)
            glass = i%4!=0
            fragment(mesh,rng,x,-.004,z,w,.011 if glass else w*.37,w*rng.uniform(.32,.84),
                     rng.choice(GLASS if glass else CLAY),tau*rng.random())
    return mesh


def bags(rng):
    mesh = Mesh()
    for x,z,h in ((-.52,-.194,.66),(.065,.148,.74),(.584,-.23,.59)):
        paint = rng.choice(("#383e3b","#404542","#4d544f","#2a3031","#5c574b"))
        drift = rng.uniform(-.13,.13)
        loops = []
        n = 9
        folds = [rng.uniform(.73,1.02) for _ in range(n)]
        for t, width in ((0,.32),(.20,.48),(.49,.50),(.71,.36),(.866,.091),(.92,.063),(1.,.151)):
            lip = []
            for j in range(n):
                radius = h*width*folds[j]
                a = tau*j/n+.5*t
                lip.append((x+drift*t+radius*cos(a), t*h*rng.uniform(.96,1.04), z+radius*sin(a)))
            loops.append(lip)
        loft(mesh,loops,[paint]*4+["#a8956a",paint])
        end_piece(mesh, 'trash')
    return mesh


def suitcase(rng, upright, shade):
    mesh, tubes = Mesh(), Tubes()
    # Shared clamshell cross section. The loose luggage lies sideways.
    def pose(u,h,v):
        if upright:
            return -v, .42+u, -h
        return -.37+.962*u+.271*v,.146+h,-.15-.271*u+.962*v

    def shell(u,h,v,w,d,b):
        return [pose(*p) for p in ring(u,h,v,w,d,b)]
    loops = [shell(0,h,0,w,d,b) for h,w,d,b in
             ((-.146,.599,.438,.042),(-.114,.683,.523,.057),(-.017,.687,.53,.063),
              (.013,.687,.53,.063),(.117,.676,.522,.061),(.146,.59,.431,.04))]
    loft(mesh,loops,[shade,shade,INK,shade,shade],True)
    for side in (1,-1) if upright else (1,):
        for j in (-2,-1,0,1,2):
            u,v = .228,j*.076
            a = [pose(x,side*(.146+.009*step),v+y) for x,y,step in
                 ((-u,-.019,0), (u,-.019,0), (u-.014,0,1), (-u+.016,0,1))]
            b = [a[-1],a[2],pose(u,side*.146,v+.019),pose(-u,side*.146,v+.019)]
            for quad in (a,b):
                mesh.face(shade, *(quad if side==1 else reversed(quad)))
        # Routing label with an overprinted barcode fragment.
        sign = rng.choice((-1,1))
        for u,v,w,d,paint in ((.106,.051,.115,.142,TAPE),(.124,.066,.072,.046,IRON),
                              (.124,.131,.062,.012,INK),(.121,.154,.064,.023,"#9d6739")):
            h = side*(.156 if paint==TAPE else .157)
            plate = [pose(i,h,sign*j) for i,j in ((u,v),(u+w,v),(u+w,v+d),(u,v+d))]
            mesh.face(paint, *(plate if side==sign else reversed(plate)))

    # Side grip, zipper pulls and impact guards.
    for v in (-1,1):
        tubes.tube(pose(-.081,-.035,.257*v),pose(.081,-.035,.257*v),.024,.023,INK,6,True)
        for u in (-.308,.308):
            tubes.tube(pose(u,-.097,v*.235),pose(u,.096,v*.235),.033,.033,RUBBER,5,True)
    if upright:
        for x in (-.186,.186):
            for z in (-.092,.092):
                tubes.tube((x-.027,.046,z),(x+.027,.046,z),.046,.046,RUBBER,8,True)
            mesh.box(IRON,x,.092,0,.063,.033,.216)
        h = rng.uniform(.12,.30)
        for x in (-.108,.108):
            tubes.tube((x,.738,.09),(x,.74+h,.09),.014,.014,ALLOY)
        tubes.tube((-.134,.74+h,.09),(.134,.74+h,.09),.027,.026,INK,7,True)
    attach(mesh,tubes)
    return mesh


def lost(rng):
    mesh = suitcase(rng,False,rng.choice(("#65767a","#8a4f49","#827450","#898886")))
    end_piece(mesh, 'trash')
    pipes = Tubes()
    # Sagging fabric duffel, two webbing straps and slack hand loops.
    x,z = .407,.222
    sections = [(0,.52,.294),(.085,.687,.382),(.192,.64,.372),(.262,.51,.236)]
    loops = [ring(x,y,z,w,d,.071) for y,w,d in sections]
    loops[-1] = [(u-.037,v+rng.uniform(-.025,.027),w-.021) for u,v,w in loops[-1]]
    shade = rng.choice(("#565c50","#576355","#6f4c3c","#566364"))
    loft(mesh,loops,[shade]*3)
    for p in (-.154,.154):
        path = [(x+p,.012,z-.153),(x+p,.09,z-.2),(x+p,.201,z-.19),
                (x+p-.044,.288,z-.139),(x+p-.043,.297,z+.097),
                (x+p,.177,z+.193),(x+p,.083,z+.196),(x+p,.006,z+.154)]
        for a,b in zip(path,path[1:]):
            mesh.face(RUBBER, (a[0]-.029,*a[1:]),(a[0]+.029,*a[1:]),
                      (b[0]+.029,*b[1:]),(b[0]-.029,*b[1:]))
    for side in (-1,1):
        start = (x-.15,.251,z-.021+.09*side)
        end = (x+.116,.245,z-.021+.09*side)
        knot = (x+.01,.346,z+.019*side)
        pipes.tube(start,knot,.015,.015,INK,5)
        pipes.tube(knot,end,.015,.015,INK,5)
    leaflet(mesh,rng,.43,.018,-.251,.22,.33,.47,2)
    pipes.tube((-.42,.047,.357),(-.21,.047,.357),.047,.047,"#7b948e",8,True)
    pipes.tube((-.31,.047,.357),(-.24,.047,.357),.049,.049,"#d1c6ad",8)
    pipes.tube((-.21,.047,.357),(-.18,.047,.357),.022,.022,"#668681",6,True)
    attach(mesh,pipes)
    end_piece(mesh, 'trash')
    return mesh


def cartons(rng):
    mesh = Mesh()
    for i,(x,z,w,h) in enumerate(((-1.03,-.22,.52,.38),(-.23,.36,.56,.39),
                                  (.3,-.49,.42,.206),(.96,.266,.59,.443))):
        depth = w*.79
        paint = rng.choice(("#866445","#977753","#b19669","#907b58"))
        angle = rng.uniform(-.75,.75)
        c,s = cos(angle),sin(angle)
        def p(u,y,v):
            return x+c*u*w-s*v*depth,y*h,z+s*u*w+c*v*depth
        panel = [p(-.5,0,-.5),p(.5,0,-.5),p(.5,0,.5),p(-.5,0,.5)]
        rim = [p(u,rng.uniform(.81,1.02),v) for u,v in ((-.5,-.5),(.5,-.5),(.5,.5),(-.5,.5))]
        mesh.join(paint,rim,panel)
        mesh.join("#59432f",panel,rim)
        mesh.face("#493728",*panel)
        for j in range(4):
            a,b = rim[j-1],rim[j]
            lift = rng.uniform(-.4,.26)*h
            reach = rng.choice((.27,-.44))
            flap = [a, b] + [(u+reach*(u-x), y+lift, v+reach*(v-z)) for u,y,v in (b,a)]
            mesh.face(paint,*flap)
            mesh.face("#8c694a",*reversed(flap))
        for sign in (-1,1):
            for a,b,d,t,color in ((-.37,.39,.32,.26,TAPE),(-.29,.442,.17,.041,IRON),
                                   (-.34,.539,.237,.065,RUBBER),(.27,.3,.105,.368,"#714e32")):
                sheet = [p(u,y,sign*(.504 if color==TAPE else .509)) for u,y in
                         ((a,b),(a+d,b),(a+d,b+t),(a,b+t))]
                mesh.face(color,*(sheet if sign<0 else reversed(sheet)))
        end_piece(mesh, 'trash')
    return mesh


def cone(rng):
    mesh = Mesh()
    round_box(mesh,RUBBER,0,.032,0,.433,.064,.429,.054)
    color = rng.choice(("#b64826","#b3613e","#b04328"))
    # A folded lip around the dark open tip, with two reflective bands.
    sections = [(.064,.176),(.105,.168),(.269,.135),(.374,.107),
                (.49,.084),(.568,.068),(.71,.039),(.712,.027),(.655,.036)]
    loops = [[(r*cos(tau*j/12),y,r*sin(tau*j/12)) for j in range(12)] for y,r in sections]
    loft(mesh,loops,[RUBBER,color,TAPE,color,TAPE,color,color,INK])
    return mesh


def rail(fallen):
    mesh, rods = Mesh(), Tubes()
    for x in (-1.12,1.12):
        round_box(mesh,RUBBER,x,.027,0,.148,.054,.50,.038)
        rods.tube((x,.044,0),(x,1.047,0),.041,.032,ALLOY,7)
        rods.tube((x,.038,0),(x,.143,0),.052,.045,IRON,7)
    for i in range(-4,5):
        x = i*.221
        rods.tube((x,.218,0),(x+.021*sin(3*i),1.043,0),.02,.02,IRON,6)
    for y,r in ((.207,.033),(1.053,.04)):
        rods.tube((-1.19,y,0),(1.19,y,0),r,r,ALLOY,8,True)
    mesh.box("#c68f41",0,.777,0,1.36,.217,.054)
    for side in (-1,1):
        for j in range(-3,4):
            patch = [(x+j*.18-.055,y+.777,.028*side)
                     for x,y in ((-.04,-.108),(.039,-.108),(.145,.108),(.065,.108))]
            mesh.face(INK,*(patch if side<0 else reversed(patch)))
    attach(mesh,rods)
    if fallen:
        a = tau*.25+atan2(.21,1.039)
        c,s = cos(a),sin(a)
        v = mesh.data["v"]
        for j in range(1,len(v),3):
            y,z = v[j],v[j+1]
            v[j],v[j+1] = round(y*c-z*s+.258,5), round(y*s+z*c-.545,5)
    return mesh


def divider():
    mesh = Mesh()
    profile = [(0.,3.2,.67),(.133,3.18,.654),(.34,3.15,.36),(.867,3.1,.253),(.91,3.056,.202)]
    loft(mesh,[ring(0,y,0,w,d,.045) for y,w,d in profile],["#777672","#968e80","#c2bba8","#aaa087"])
    for side in (-1,1):
        for j in (-4,-3,-2,2,3,4):
            band = [(j*.304+u+(1 if j>0 else -1)*.247*t,
                     .34+t*.527,side*(.181-t*.0535))
                    for u,t in ((-.081,0),(.081,0),(.081,1),(-.081,1))]
            mesh.face("#8d432d",*(band if side<0 else reversed(band)))
    return mesh


def gurney(fallen):
    """Paired scissor arms, caster forks and the curled mattress binding."""
    mesh, rods = Mesh(), Tubes()
    for side in (-1,1):
        x = side*.306
        rods.tube((x,.188,-.811),(x,.188,.811),.033,.033,IRON,8,True)
        for s in (-1,1):
            z = .734*s
            rods.tube((x-.029,.092,z),(x+.029,.092,z),.092,.092,RUBBER,12,True)
            rods.tube((x-.033,.092,z),(x+.033,.092,z),.052,.052,ALLOY,8,True)
            rods.tube((x-.047,.092,z),(x+.047,.092,z),.02,.02,INK,6,True)
            rods.tube((x+.035*side,.092,z),(x+.035*side,.188,z+.049),.018,.022,IRON)
            rods.tube((x,.188,z+.042),(x,.114,z+.042),.03,.023,"#a86335")
            u = x+.027*s
            rods.tube((u,.193,z),(u,.824,-z),.027,.027,ALLOY,7)
            rods.tube((u,.189,z),(u,.321,.432*s),.034,.034,IRON,7)
            rods.tube((x,.19,z*.858),(0,.19,z*.858),.022,.022,IRON)
        rods.tube((x-.076,.512,0),(x+.076,.512,0),.047,.047,IRON,8,True)
        rods.tube((x-.087,.512,0),(x+.087,.512,0),.022,.022,OCHRE,6,True)
        # A bent rail on the raised side of the fallen stretcher.
        bx = -.28 if fallen and side<0 else side*.377
        rail = [(side*.377,.831,-.572),(bx,1.026,-.572),(bx,1.092,-.512),
                (bx,1.092,.512),(bx,1.026,.572),(side*.377,.831,.572)]
        for a,b in zip(rail,rail[1:]):
            rods.tube(a,b,.019,.019,ALLOY,7)
        rods.tube((bx,1.092,-.31),(bx,1.092,.31),.023,.023,RUBBER,7)
        for z in (-.35,.35):
            rods.tube((side*.377,.853,z),(bx,1.092,z),.014,.014,IRON)
        # Raised grips at either end and rubber buffer strips below.
        z = side*.974
        rods.tube((-.284,.823,z),(.284,.823,z),.031,.031,INK,7)
        for u in (-.296,.296):
            rods.tube((u,.837,z),(u,.994,z),.022,.022,ALLOY,7)
        rods.tube((-.296,.994,z),(.296,.994,z),.021,.021,ALLOY,7,True)
        rods.tube((-.17,.994,z),(.17,.994,z),.026,.026,RUBBER,7)
        rods.tube((-.31,.77,z*.611),(.31,.77,z*.611),.027,.027,IRON,7)
    round_box(mesh,IRON,0,.842,0,.791,.086,1.98,.082)
    round_box(mesh,ALLOY,0,.884,0,.794,.03,1.974,.087)
    loft(mesh,[ring(0,y,0,w,d,.086) for y,w,d in
               ((.896,.682,1.847),(.926,.727,1.927),(.997,.718,1.902),
                (1.005,.723,1.907),(1.043,.634,1.807))],
         ["#35635d","#468079","#9aaca1","#64877c"])
    if not fallen:
        loft(mesh,[ring(.008,y,.655,w,d,.056) for y,w,d in
                   ((1.042,.492,.31),(1.091,.544,.397),(1.143,.427,.31))],
             ["#aca796","#d1c8ad"])
    else:
        for z in (-.58,.55):
            round_box(mesh,"#3c433c",0,1.022,z,.691,.055,.084,.025)
    attach(mesh,rods)
    if fallen:
        v = mesh.data["v"]
        for i in range(0,len(v),3):
            v[i],v[i+1] = round(v[i+1]-.559,5),round(.4-v[i],5)
    return mesh


def stretcher_cover(rng):
    """Stiff fabric bridging the mattress and raised pillow under two existing straps."""
    mesh = Mesh()
    # Height measured from the stretcher pad, half-width and vertical rise.
    profile = [(-.902,.12,.052),(-.836,.18,.112),(-.663,.21,.162),
               (-.56,.207,.156),(-.455,.218,.186),(-.373,.247,.224),
               (-.131,.27,.194),(-.026,.275,.209),(.164,.297,.181),
               (.315,.298,.249),(.413,.278,.207),(.487,.225,.166),
               (.558,.195,.229),(.626,.187,.293),(.716,.172,.307),
               (.799,.17,.284),(.851,.146,.229),(.911,.105,.174),
               (.935,.07,.121)]
    peaks, previous = [],None
    for i,(z,w,h) in enumerate(profile):
        row = []
        for j in range(25):
            theta = j*tau/48
            fold = .008*sin(11*theta+i*.81)+.006*cos(17*theta-i*1.4)
            p = (.003*sin(i*.65)-(w+fold)*cos(theta),
                 -.013+(h+.013+fold+rng.uniform(-.004,.004))*sin(theta)**.73,z)
            row.append(p)
        if previous:
            for j in range(24):
                paint = rng.choice(("#777365","#716d60","#747061"))
                mesh.face(paint,previous[j],previous[j+1],row[j+1],row[j])
        else:
            mesh.face("#5a5444",*reversed(row))
        previous = row
        peaks.append(row[12])
    mesh.face("#5a5444",*previous)
    for (x,y,z),(u,v,w) in zip(peaks,peaks[1:]):
        mesh.face(INK,(x-.012,y+.004,z),(x+.012,y+.004,z),
                  (u+.012,v+.004,w),(u-.012,v+.004,w))
    return mesh


def spilled_kit(rng):
    mesh,rods = Mesh(),Tubes()
    red, green = "#9a4235", "#39776c"
    # A cracked open first-aid chest on its side. Ribs, hinges and latch
    # bars are visible even from the back of the case at the ticket hall.
    def rim(z,w,h):
        return [(u,v,z) for u,_,v in ring(-.48,0,.329,w,h,.045)]
    rear,front = rim(-.436,.356,.624),rim(.148,.397,.654)
    mesh.face("#c6c1aa",*rear)
    mesh.join("#c2bca3",rear,front)
    inner,back = rim(.15,.331,.584),rim(-.397,.304,.562)
    mesh.join(INK,front,inner)
    mesh.join("#716c57",inner,back)
    mesh.face("#46453b",*reversed(back))
    for side in (-1,1):
        x = -.48+side*.193
        mesh.box(green,x,.329,-.121,.026,.089,.498)
        for y in (.096,.562):
            mesh.box(IRON,x,y,.11,.035,.098,.062)
            mesh.box(ALLOY,x+.021*side,y,.119,.011,.055,.023)
            mesh.box("#858470",x,y,-.406,.031,.105,.079)
        for z in (-.325,.064):
            mesh.box("#787566",x,.327,z,.018,.566,.014)
    for x in (-.603,-.355):
        mesh.box(IRON,x,.641,-.09,.027,.053,.493)
    for u in (-.548,-.412):
        rods.tube((u,.64,-.12),(u,.695,-.12),.017,.017,RUBBER)
    rods.tube((-.566,.695,-.12),(-.394,.695,-.12),.019,.019,INK,6,True)
    for w,h in ((.203,.058),(.061,.202)):
        mesh.box(green,-.48,.376,-.443,w,h,.017)
    for u in (-.58,-.381):
        for y in (.105,.584):
            mesh.box(IRON,u,y,-.445,.075,.021,.023)
    round_box(mesh,IRON,.191,.034,-.257,.699,.066,.724,.056)
    round_box(mesh,"#d0c8b4",.191,.067,-.257,.662,.042,.693,.058)
    for w,d,y in ((.28,.081,.091),(.081,.28,.092)):
        mesh.rect(green,y,.191,-.257,w,d)
    for x,z,y in ((-.48,-.098,.096),(-.48,-.123,.208),(-.457,.189,.065),(.587,.348,.064)):
        round_box(mesh,"#e1dac3",x,y,z,.223,.108,.278,.032)
        round_box(mesh,red if x>0 else green,x,y,z,.226,.113,.08,.019)
    for x,z in ((-.68,.38),(.174,.479),(.68,-.252)):
        t=rng.random()*tau
        a,b=cos(t),sin(t)
        for r,length,color in ((.061,.134,"#e3dfc9"),(.062,.043,green),(.024,.137,IRON)):
            rods.tube((x-.5*length*a,.061,z-.5*length*b),
                      (x+.5*length*a,.061,z+.5*length*b),r,r,color,8,True)
    for x,z in ((-.331,.562),(.394,.404),(.528,.19)):
        leaflet(mesh,rng,x,.016,z,.067,.14,rng.random()*tau,2)
    attach(mesh,rods)
    return mesh


def freight(rng):
    """Strapped consignments of faded fibreboard on a slatted pallet."""
    mesh = Mesh()
    for x in (-.526,0,.526):
        mesh.box("#524130",x,.051,0,.112,.102,.975)
    for i in range(5):
        mesh.box("#846d4e",0,.119,i*.205-.41,1.178,.037,.171)
    for j in (0,1):
        y = .411+j*.544
        for x in (-.285,.285):
            round_box(mesh,rng.choice(("#a48e6f","#b8a783","#887a5f","#aa957b")),
                      x,y,0,.568,.541,.944,.032)
            for side in (-1,1):
                for u,v,w,h,col in ((.049,.014,.18,.152,TAPE),(.072,.057,.14,.051,IRON),
                                    (.071,.012,.097,.027,RUBBER)):
                    patch = [(x+i,y+k,side*(.473 if col==TAPE else .474)) for i,k in
                             ((u,v),(u+w,v),(u+w,v+h),(u,v+h))]
                    mesh.face(col,*(patch if side<0 else reversed(patch)))
    for x in (-.334,.233):
        mesh.box(INK,x,.687,0,.049,1.112,.961)
        mesh.box(IRON,x,.79,0,.063,.117,.971)
    return mesh


def stain(rng, width, reach, triage):
    """Connected rounded lobes, dark wet cores and discontinuous drags.

    Each shape is made in its supporting plane, including inclined ramps.
    The medical stamps use an XY basis instead of the street's XZ basis.
    """
    mesh = Mesh()
    dark, edge, dried = "#341513", "#3c1714", "#45201b"
    def mark(shade, y, *pts):
        if triage:
            mesh.face(shade,*((x,-z,y) for x,z in pts))
        else:
            mesh.flat(shade,y,*pts)

    # Low frequency changes in radius let small pockets of liquid merge
    # without creating a spiky starburst around the centre.
    phase = rng.uniform(0,tau)
    border = []
    for i in range(63):
        t = i*tau/63
        r = width*(.868+.124*sin(3*t+phase)+.079*cos(5*t)+.051*sin(11*t-phase)
                   +.034*sin(19*t+phase)+rng.uniform(-.021,.021))
        border.append((r*cos(t),1.28*r*sin(t)+.154*r*cos(t)))
    for j,p in enumerate(border):
        mark(edge,0,(0.,0.),border[j-1],p)
    core = [(u*.85-.05*width,v*.89) for u,v in border[::2]]
    for j,p in enumerate(core):
        mark(dark,.00031,(0.,0.),core[j-1],p)

    for j in range(23):
        a = rng.uniform(0,tau)
        r = width*rng.uniform(.77,1.03) if j<6 else width*rng.uniform(1.22,2.27)
        u,v = cos(a)*r,sin(a)*r*1.16
        size = width*rng.uniform(.089,.208) if j<6 else rng.uniform(.006,.039)
        n = 10 if j<6 else 6
        mark(rng.choice((dried,dark,edge)),.00051+.00005*j,
             *((u+size*cos(t*tau/n), v+size*1.23*sin(t*tau/n)) for t in range(n)))

    if reach==0:
        return mesh
    # Stagger the starting positions and leave gaps between thin streaks.
    drift = rng.uniform(-.178,.244)
    stripes = rng.randint(3,6)
    for i in range(stripes):
        count = 9
        x = width*(i*.91/stripes-.46)+rng.uniform(-.03,.03)
        z = width*rng.uniform(.64,.98)
        run = (reach-z)*rng.uniform(.38,1.0)
        radius = width*rng.uniform(.025,.114)
        for j in range(count):
            u = x+(drift+.152*sin(.55*j+phase))*run/count+rng.uniform(-.037,.037)*width
            v = z+run/count*rng.uniform(.76,1.06)
            w = radius*rng.uniform(.53,1.14)
            if j==0 or rng.random()>.23:
                mark(dried if i%2 else edge,.00173+i*.00009,
                     (x-radius,z),(x+radius,z),(u+w,v),(u-w,v))
            x,z,radius = u,v,w
    return mesh


def sole(rng):
    mesh = Mesh()
    for j,width in enumerate((.035,.048,.051,.047,0,0,.046,.055,.06,.062,.061,.055,.043,.028)):
        if not width:
            continue
        for side in (-1,1):
            if rng.random()<.088:
                continue
            x = side*rng.uniform(.003,.01)
            z = j*.021+rng.uniform(-.002,.002)
            pts = ((x,z),(side*width,z+.01),(side*width*.86,z+.025),
                   (side*width*.43,z+.014),(x,z+.017))
            mesh.flat(rng.choice(("#38130f","#4d211d","#53231a")),0,*(pts if side>0 else reversed(pts)))
    return mesh


def dress_detritus(world):
    meshes = world["meshes"]
    # Alternate scatter arrangements even between adjoining stamps. Keep the
    # base key when the source has no destructible users, so unused meshes
    # are not packed in the single-file build.
    def replace(name, count, make):
        instances = [o for o in world["objects"] if o["mesh"]==name]
        selected = [o for o in instances if not o.get("target") and
                    not (name=="Triage/spill" and abs(o["m"][5])<.95)]
        shared = len(instances)!=len(selected)
        keys = []
        for i in range(count):
            key = "Debris/%s_%d" % (name,i) if shared or i else name
            meshes[key] = make(i).data
            keys.append(key)
        for i,o in enumerate(selected):
            o["mesh"] = keys[i%count]
            if name in ("papers","Spalled","Triage/litter","AnnexLeaflets"):
                # A paper on the highway rides just above the 12 mm road
                # overlay, not the construction plane below the asphalt.
                if name=="papers" and o["m"][10] in (0.,-6.):
                    o["m"] = o["m"].copy()
                    o["m"][10] += .012
                o["mat"] = "detail"

    replace("papers",4,lambda i:litter(Random(811+i)))
    replace("Triage/litter",5,lambda i:litter(Random(223+i),True))
    replace("AnnexLeaflets",2,lambda i:litter(Random(723+i),True))
    replace("Spalled",3,lambda i:spall(Random(504+i),True))
    replace("scree",3,lambda i:spall(Random(105+i),False))
    replace("rubble",3,lambda i:rubble(Random(906+i),i))
    shades = ("#466572","#824941","#596351","#9b6946")
    replace("case",len(shades),lambda i:suitcase(Random(828+i),True,shades[i]))
    replace("lost",3,lambda i:lost(Random(928+i)))
    replace("bags",3,lambda i:bags(Random(927+i)))
    replace("cartons",3,lambda i:cartons(Random(128+i)))
    replace("cone",2,lambda i:cone(Random(468+i)))
    replace("queue",1,lambda i:rail(False))
    replace("down_rail",1,lambda i:rail(True))
    replace("divider",1,lambda i:divider())
    replace("gurney",1,lambda i:gurney(False))
    replace("fallen_gurney",1,lambda i:gurney(True))
    replace("Triage/cover",1,lambda i:stretcher_cover(Random(548)))
    replace("spilled_kit",2,lambda i:spilled_kit(Random(301+i)))
    replace("freight",3,lambda i:freight(Random(614+i)))
    replace("EvacSole",4,lambda i:sole(Random(217+i)))
    for j,(name,width,reach) in enumerate((("SpillTrail",.397,1.65),("EvacDrag",.561,3.33),
                                          ("AnnexSpill",.44,2.1),("Triage/spill",.225,.895),
                                          ("Triage/spray",.156,0),("Triage/drag",.386,1.75))):
        replace(name,3,lambda i:stain(Random(401+13*j+i),width,reach,name.startswith("Triage/")))

