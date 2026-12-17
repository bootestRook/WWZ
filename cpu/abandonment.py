"""Street-level damage for the survival map.

Use existing walls, lamp columns and vehicles as the solid parts of each
composition. Deep projections are overhead, while the debris fans taper
to ankle height out on the road. Raised harbour rails have their own boxes.
"""
from collections import defaultdict
from math import atan2, cos, floor, hypot, pi, sin, tau
from random import Random

from avenue import Mesh as Tubes
from boulevard import Mesh
from export_world import place_boxes, segment_box
from curbside import EARTH, LEAF, MOSS, leaf, sheet, silt
from street_detritus import CLAY, GLASS, PAPER, STONE, attach, bags, end_piece, fragment, leaflet, splinter


IRON, RUST, INK = '#514c45', '#985235', '#292d2b'
STRIPE = ('#b64425', '#dab34d', '#d5ceac', '#4b7970', '#8c4335')


def cable(rods, a, b, sag, radius=.024, shade=INK):
    prev = a
    for i in range(1, 10):
        t = i/9
        x, y, z = (u+(v-u)*t for u, v in zip(a, b))
        end = (x, y-sag*t*(1-t)*4, z)
        rods.tube(prev, end, radius, radius, shade, 4)
        prev = end


def fan(mesh, rng, x, z, width, reach, kind):
    """Dirt collects in long tongues, with sharp fragments at the source."""
    drift = rng.uniform(-.56, .56)
    for i in range(15):
        t = rng.random()**2
        u = x + rng.uniform(-.32, .32)*width + drift*t*reach
        v = z + t*reach*.8
        silt(mesh, rng, u, v, width*rng.uniform(.015, .104), reach*rng.uniform(.009, .042),
             rng.uniform(.019, .043), MOSS if kind == 'garden' else EARTH)
        # Jagged flecks have a low-profile side even when viewed edge-on.
        for j in range(6):
            a, b = u+rng.gauss(0, .52), v+rng.gauss(0, .23)
            p, q = rng.uniform(.026, .118), rng.uniform(-.11, .11)
            mesh.face(rng.choice(PAPER+STONE+EARTH), (a-p, .013, b-q), (a+q*.62, .033, b-p*.63),
                      (a+p, .026, b+q), (a-q*.42, .015, b+p*.4))
    for i in range(82):
        t = rng.random()**1.6
        u = x + rng.uniform(-.5, .5)*width*(1+.46*t) + drift*t*reach
        v = z + t*reach
        theta = tau*rng.random()
        size = rng.uniform(.11, .52)*(1.2-.83*t)
        if i < 19:
            if kind == 'garden':
                leaf(mesh, rng, LEAF, u, .017, v, theta, size, .058, True)
            elif kind == 'freight' and i < 6:
                splinter(mesh, rng, u, .025, v, size*4.8, theta, .07, .16)
            elif kind in ('glass', 'masonry'):
                fragment(mesh, rng, u, -.017, v, size, size*.38, size*.66,
                         rng.choice(CLAY if i%3 == 1 else STONE), theta)
            else:
                leaflet(mesh, rng, u, .017+i*.0008, v, size, size*1.33, theta, int(i < 4))
        else:
            tone = rng.choice(GLASS if kind == 'glass' else LEAF if kind == 'garden'
                              else STONE if kind == 'masonry' else PAPER+CLAY)
            p, q = size*.32*cos(theta), size*.32*sin(theta)
            mesh.face(tone, (u-p, .016, v-q), (u-p+q*.6, .02, v-q-p*.6),
                      (u+p, .027+size*.05, v+q), (u-q*.5, .014, v+p*.5))


def frontage(rng, kind, accent):
    """A damaged bay seen from local +Z. Keep the mass against the wall."""
    mesh, rods = Mesh(), Tubes()
    for x in (-4.2, 4.2):
        h = rng.uniform(4.7, 5.9)
        mesh.box(rng.choice((IRON, RUST)), x, h/2, .095, .113, h, .151)
        for t in (.11, .6, .9):
            mesh.box('#948f7d', x, t*h, .12, .21, .096, .196)
    for j in range(2):
        cable(rods, (-4.2, 4.48+j*.14, .15), (4.2, 4.2+j*.31, .15),
              rng.uniform(.43, 1.73), .028+j*.011)
    if kind == 'shutter':
        # Shutter slats ending at an irregular tear with a black recess.
        mesh.box(INK, 0, 1.78, .021, 6.47, 3.56, .083)
        for j in range(21):
            x = j*.302-3.02
            h = 3.4-rng.uniform(0, .41)*(.3+abs(sin(j*.33)))
            mesh.box(rng.choice(('#494b47', '#595a50', '#626662')), x, 3.46-h/2, .112, .287, h, .07)
            if j in (1, 2, 18, 19):
                mesh.box(accent, x, 1.35, .153, .284, .23, .024)
        mesh.box(IRON, 0, 3.51, .18, 7.53, .41, .43)
        # Bent projecting striped awning and a torn valance.
        dip = rng.uniform(-.32, .32)
        for j in range(13):
            x, w = j*.55-3.575, .547
            if j == 2 or (j == 10 and dip > 0):
                continue
            tone = accent if j%2 == 0 else '#c6b999'
            y = 3.04+dip*(j/6-1)
            a, b = (x, y, 1.91), (x+w, y+dip/6, 1.91)
            sheet(mesh, tone, (x, 3.43, .26), (x+w, 3.43, .26), b, a)
            sheet(mesh, tone, a, b, (x+w-.05, y-rng.uniform(.1, .65), 1.98),
                  (x+.03, y-rng.uniform(.2, .42), 1.95))
        for x in (-3.55, 3.55):
            rods.tube((x, 4.25, 0), (x, 3.04+dip*x/3.55, 1.92), .033, .033, INK, 4)
    elif kind == 'works':
        # A closed loading door, bent truss and sagging corrugated sheet.
        mesh.box(INK, -.59, 1.87, .036, 6.07, 3.74, .12)
        for j in range(12):
            mesh.box(rng.choice(('#566057', '#494e45', '#575655')), -.59, .15+j*.302, .126,
                     5.89, .276, .105)
        for x in (-3.64, -.61, 2.47):
            mesh.box(RUST, x, 1.89, .199, .153, 3.78, .114)
        for i in range(9):
            x = -4.5+i
            mesh.box(IRON, x, 3.87, .95, .092, .119, 2.11)
            rods.tube((x, 4.83, 0), (x, 3.87, 1.9), .036, .036, IRON, 4)
            if i == 3 or rng.random() < .13:
                continue
            y = rng.uniform(2.69, 3.33) if i in (2, 6) else 3.84
            for j in range(6):
                p, q = x+j/6, x+(j+1)/6
                a, b = j%2*.062, (1-j%2)*.062
                sheet(mesh, accent if i%4 else RUST, (p, 4+a, 0), (q, 4+b, 0),
                      (q, y+b, 2.15), (p, y+a, 2.15))
    else:
        # A spalled wall reveals brickwork, soot and dangling reinforcement.
        phase = rng.uniform(-.77, .77)
        rise = [rng.uniform(.4, 1.34)+2.8*abs(sin(j*.2+phase)) for j in range(24)]
        for j in range(23):
            x = j*.24-2.76
            mesh.face(rng.choice(('#544b41', '#62574b', '#524e44')),
                      (x, 0, .017), (x, rise[j], .017),
                      (x+.24, rise[j+1], .017), (x+.24, 0, .017))
        for j in range(8):
            for i in range(6-j//2):
                if rng.random() < .16:
                    continue
                x = 1.89-i*.58+(j%2)*.27
                mesh.box(rng.choice(CLAY), x, .144+j*.261, .072, .553, .244, rng.uniform(.1, .235))
        beam = rng.choice((-1, 1))
        rods.tube((beam*3.1, 4.8, .02), (beam*.4, 2.4, 1.06), .148, .129, RUST, 5)
        for j in range(4):
            x = beam*(2.2-j*.49)
            rods.tube((x, 4.43, .03), (x+.42, rng.uniform(2.6, 3.94), .77), .027, .027, IRON, 4)
        cable(rods, (beam*1.1, 3.02, .79), (1.55, .23, .15), 1.03, .035, RUST)

    # Ripped notices and marks of a cleared entrance.
    for i in range(rng.randint(4, 12)):
        x, y = rng.uniform(2.68 if kind == 'works' else 3.31, 3.94), rng.uniform(.61, 2.25)
        if kind != 'works' and rng.random() < .52:
            x = -x-.4
        z = .004+i*.001
        w, h = rng.uniform(.18, .35), rng.uniform(.26, .59)
        mesh.face(rng.choice(PAPER), (x, y, z), (x+.03, y+h, z), (x+w, y+h, z), (x+w, y+.1, z))
        mesh.box(rng.choice((accent, RUST, INK)), x+w*.52, y+h*.74, z+.001, w*.74, h*.102, .002)
    attach(mesh, rods)
    center = rng.choice((-1, 1))*rng.uniform(1.24, 3.02) if kind != 'breach' else 0
    for i in range(19):
        a = rng.uniform(-2.27, 2.27)
        r = rng.random()**1.74
        size = rng.uniform(.34, 1.7)*(1-r*.68)
        h = size*(.97 if kind == 'breach' else .58)*max(.32, 1-abs(a)*.27)
        fragment(mesh, rng, center+a, -.06, .09+r*2.84, size, h, size*.65,
                 rng.choice(STONE if i%3 else CLAY), rng.uniform(-1.55, 1.55), chipped=i < 4)
    fan(mesh, rng, center, .57, 8.6, 6.55, 'masonry' if kind == 'breach' else 'freight')
    return mesh


def skid(rng):
    mesh = Mesh()
    yaw, length = rng.uniform(-4, 4), rng.uniform(7.25, 17)
    for side in (-1, 1):
        for k in (-1, 1):
            for j in range(16):
                if rng.random() < .12:
                    continue
                def strip(i, edge):
                    t = i/16
                    x = yaw*t*t + side*.8 + k*.062 + edge*(.06-.024*t)
                    return x, 1.28+length*t
                mesh.flat(rng.choice(('#292d2a', '#363734', '#202422')), .0043,
                          strip(j, -1), strip(j, 1), strip(j+1, 1), strip(j+1, -1))
    # A broken window's trail, thrown to one side of the skid.
    fan(mesh, rng, rng.choice((-1.51, 1.51)), .56, 4.94, 6.6, 'glass')
    return mesh


def drift(rng):
    """Material snagged by an obstacle, thinning into a trail downwind."""
    mesh = Mesh()
    bend = rng.uniform(-1.8, 1.8)
    for i in range(16):
        t = (i+rng.random())/16
        u, v = rng.gauss(0, .38+t*1.35)+t*t*bend, t*rng.uniform(7.4, 14.1)
        for j in range(11-i//2):
            a, b = u+rng.gauss(0, .39+t), v+rng.gauss(0, .61)
            angle = rng.uniform(.84, 2.17)+.18*bend
            size = rng.uniform(.053, .218)
            if j == 0 and i%2 == 0:
                leaflet(mesh, rng, a, .018, b, size+.064, size*1.36+.03, angle, int(i%4 == 0))
            elif j == 1:
                leaf(mesh, rng, LEAF, a, .014, b, angle, size*1.36, .026, True)
            else:
                p, q = size*cos(angle), size*sin(angle)
                mesh.face(rng.choice(STONE+PAPER+EARTH), (a-p, .014, b-q),
                          (a-p+q*.46, .026, b-q-p*.46), (a+p, .038, b+q),
                          (a+p*.64-q*.27, .017, b+q*.64+p*.27))
        if i < 7:
            silt(mesh, rng, u, v, .17, rng.uniform(.27, .65), .04, EARTH)
            fragment(mesh, rng, u, -.008, v, rng.uniform(.11, .39), .067, .13, rng.choice(CLAY), t*3.7)
    return mesh


def rubbish(rng, tipped, material):
    """Ripped refuse sacks, tins, food trays and the cart they spilled out of."""
    mesh, rods = bags(rng), Tubes()
    # Keep the face boundaries until survival/litter.py separates the
    # shootable pieces. The road dirt and paper fan stay where they are.
    if tipped:
        # Lay street furniture on one side. Re-seat its lowest point on grade.
        lo = min(tipped['v'][::3])
        vertices = [(y+.96, x-lo, z+.23) for x, y, z in
                    zip(tipped['v'][::3], tipped['v'][1::3], tipped['v'][2::3])]
        for i, shade in enumerate(tipped['c']):
            a, b, c = tipped['i'][3*i:3*i+3]
            mesh.face(shade, vertices[c], vertices[b], vertices[a])
        end_piece(mesh, material)
    tins = []
    for i in range(19):
        x, z = rng.gauss(-.38, .98), rng.uniform(.42, 2.41)
        side = rng.uniform(.19, .68)
        a = rng.random()*tau
        if i < 6:
            end = (x+cos(a)*.22, .056, z+sin(a)*.22)
            rods.tube((x, .056, z), end, .056, .056, rng.choice(STRIPE), 7, True)
            rods.tube(end, (end[0]+cos(a)*.01, .056, end[2]+sin(a)*.01), .051, .051, '#bba989', 7, True)
            tins.append(len(rods.c))
        else:
            fragment(mesh, rng, x, -.009, z, side, side*.26, side*.74,
                     rng.choice(('#bfab82', '#d5c5a4', '#867148', '#325b59')), a)
            end_piece(mesh, 'scraps')
    for end in tins:
        end_piece(mesh, 'scraps', len(mesh.data['c'])+end)
    attach(mesh, rods)
    fan(mesh, rng, -.41, .23, 6.86, 9.25, 'wrapping')
    end_piece(mesh, None)
    return mesh


def harbour_fence(rng, bays=6):
    """Damaged railing on the existing three-metre park retaining wall."""
    mesh, rods = Mesh(), Tubes()
    for i in range(bays+1):
        x = -bays+i*2
        mesh.box(RUST, x, 2.57, .044, .182, 2.96, .178, solid=True)
        mesh.box(IRON, x, 3.08, .068, .267, .276, .204)
        if not i:
            continue
        for y in (3.28, 4):
            if rng.random() < .19:
                end = (x-.48, y-.86, .55)
            else:
                end = (x, y, .055)
            start = (x-2, y, .055)
            rods.tube(start, end, .058, .058, RUST, 6)
            mesh.shapes.append(segment_box(start, end, .116))
        if rng.random() < .59:
            continue
        cable(rods, (x-2, 4.06, .045), (x, 4, .045), rng.uniform(.91, 2.65), .039)
        for j in range(19):
            z = .24+rng.uniform(-.08, .08)
            leaf(mesh, rng, MOSS if j%3 else LEAF, rng.uniform(x-2, x), 3.04, z,
                 rng.uniform(.4, 2.6), rng.uniform(.1, .32), rng.uniform(-1.12, -.37))
    attach(mesh, rods)
    return mesh


def column(rng, width, accent):
    """Weathered loading-bay paint and broken conduit on a square pier."""
    mesh, rods = Mesh(), Tubes()
    for y, h, color in ((.08, .16, IRON), (.74, .54, accent), (1.17, .072, '#cdbd99')):
        mesh.box(color, 0, y, 0, width+.025, h, width+.025)
    z = width*.5+.019
    for j in range(4):
        for k in range(4):
            x = width*(k*.215-.39)
            def band(u, t):
                a = x+width*(.126*t+u)
                return ((a, z), (-z, a), (-a, -z), (z, -a))[j]
            points = []
            for u, t in ((0, 0), (0, 1), (.092, 1), (.092, 0)):
                p, q = band(u, t)
                points.append((p, .47+.54*t, q))
            mesh.face(INK, *points)
    for i in range(3):
        x = width*.5-.25+i*.105
        start = (x, rng.uniform(3.25, 4.3), z+.036)
        bend = (x, rng.uniform(1.18, 2.59), z+.036)
        rods.tube(start, bend, .037, .037, IRON, 5)
        rods.tube(bend, (x-.27, bend[1]-.66, z+.14), .037, .037, RUST, 5)
    mesh.box(IRON, width*.5-.16, 3.23, z+.043, .42, .138, .144)
    attach(mesh, rods)
    for j in range(15):
        x, v = rng.gauss(.19, .51), rng.uniform(.12, 1.61)
        size = rng.uniform(.13, .64)
        fragment(mesh, rng, x, -.041, z+v, size, size*.73, size*.69, rng.choice(STONE), tau*rng.random())
    return mesh


def spill(rng, kind):
    mesh, rods = Mesh(), Tubes()
    fan(mesh, rng, 0, -.33, 8.5, 8, kind)
    if kind == 'garden':
        # Wind-broken branches in the park and self-seeded ditches.
        for i in range(8):
            x, z = rng.uniform(-3, 3), rng.uniform(-.52, .95)
            a = rng.uniform(0, tau)
            silt(mesh, rng, x, z, .64, .31, .075, MOSS)
            b = (x+1.77*cos(a), rng.uniform(.12, .66), z+1.77*sin(a))
            rods.tube((x, .014, z), b, .069, .028, '#594731', 5)
            for j in range(6):
                t = .46+.09*j
                branch = (x+t*(b[0]-x), .014+t*(b[1]-.014), z+t*(b[2]-z))
                leaf(mesh, rng, LEAF if i%2 else MOSS, *branch, a+(1 if j%2 else -1)*rng.uniform(.54, 1.7),
                     rng.uniform(.14, .35), rng.uniform(-.066, .15))
            for j in range(14):
                u, v = x+rng.uniform(-.43, .39), z+rng.uniform(-.21, .21)
                sheet(mesh, rng.choice(('#8e823b', '#716337', '#958642', '#898755', '#b7b260')),
                      (u, .002, v), (u+.061, .004, v+.043),
                      (u+rng.uniform(-.25, .16), rng.uniform(.21, .86), v+rng.uniform(-.16, .16)))
    elif kind == 'masonry':
        for i in range(16):
            size = rng.uniform(.22, 2.21)
            fragment(mesh, rng, rng.uniform(-4.3, 4.3), -.052, rng.uniform(-.89, 2.1),
                     size, size*.153, size*.63, rng.choice(STONE), rng.uniform(-.54, .54),
                     rng.uniform(-.12, .12), i < 3)
        fragment(mesh, rng, -1.05, -.06, .4, 1.47, .389, 1.58, rng.choice(STONE), .06, -.084, True)
        for j in range(rng.randrange(3, 6)):
            rods.tube((-1, .161, j*.18), (rng.uniform(1.04, 2.79), .022, j*.2+.48),
                      .021, .021, RUST, 4)
    elif kind == 'freight':
        end_piece(mesh, None)
        for i in range(13):
            splinter(mesh, rng, rng.uniform(-2, 2), .037, rng.uniform(-.36, 1.83),
                     rng.uniform(.58, 2.96), rng.uniform(-.52, .91), rng.uniform(-.1, .1), .23)
            end_piece(mesh, 'boards')
        for x in (-2.75, 2.6):
            z = rng.uniform(-.23, 1.29)
            dx, dz = rng.uniform(-.29, .31), rng.choice((-.52, .56))
            def at(t):
                return x+t*dx, .168, z+t*dz
            rods.tube(at(0), at(1), .168, .168, rng.choice(STRIPE), 9, True)
            for t in (.17, .83):
                rods.tube(at(t), at(t+.031), .175, .175, IRON, 9)
            end_piece(mesh, 'metal', len(mesh.data['c'])+len(rods.c))
    else:
        # The light canvas is folded and torn away from a fallen frame.
        shade = rng.choice(STRIPE)
        for x in (-1.86, 1.86):
            rods.tube((x, .055, -.4), (x+.7, .29, 1.88), .046, .046, IRON, 5)
        rods.tube((-1.16, .29, 1.88), (2.56, .29, 1.88), .046, .046, IRON, 5)
        for j in range(17):
            x = j*.2-1.05
            if j in (5, 12):
                continue
            y = rng.uniform(.052, .18)
            mesh.face(shade if j%5 else '#c2ad85', (x-.54, y, rng.uniform(-.3, .66)),
                      (x-.34, y, rng.uniform(-.31, .51)), (x+.2, .29, 1.9), (x, .29, 1.9))
    attach(mesh, rods)
    return mesh


def lines(mesh, rng, x, z, u, v):
    """Batch irregular spans in world coordinates. Only boxes use GPU size."""
    rods = Tubes()
    for a, b in ((x, z), (u, v)):
        mesh.box(IRON, a, 6.67, b, .238, .68, .238)
    cable(rods, (x, 6.48, z), (u, 6.48, v), rng.uniform(.51, 1.51), .033)
    cable(rods, (x, 6.86, z+.11), (u, 6.86, v+.11), .88, .024)
    if rng.random() < .35:
        shade = rng.choice(('#b53b26', '#bb6829', '#47796e'))
        start, end = rng.uniform(.112, .52), rng.uniform(.68, .93)
        drop = [rng.uniform(.24, .61)+abs(sin(i*.28))*1.1 for i in range(18)]
        for j in range(17):
            if rng.random() < .18:
                continue
            def vertex(t, f):
                a = start+(end-start)*t/17
                y = 6.86-.88*a*(1-a)*4
                return x+(u-x)*a+.28*f, y-f, z+(v-z)*a+.11+f*(.16*sin(t*.86)-.22)
            a, b = vertex(j, 0), vertex(j+1, 0)
            c, d = vertex(j, .215), vertex(j+1, .215)
            sheet(mesh, '#dbbe71', a, b, d, c)
            sheet(mesh, shade, c, d, vertex(j+1, drop[j+1]), vertex(j, drop[j]))
    attach(mesh, rods)


def barge():
    """Stranded lighter, cargo boom and container stacks beyond the quay."""
    mesh, rods = Mesh(), Tubes()
    rim = [(-26, -6), (23, -6), (29, -3), (29, 3), (23, 6), (-26, 6)]
    bottom = [(x*.87, -4.8, z*.86) for x, z in rim]
    top = [(x, .38, z) for x, z in rim]
    mesh.join('#443d37', top, bottom)
    mesh.face('#665a4d', *top)
    mesh.join(RUST, [(x, 1.11, z) for x, z in rim], top)
    mesh.box('#cebf9a', -19, 3.22, 0, 9, 5.83, 8.63)
    mesh.box('#413d3a', -19, 4.56, 0, 9.3, .23, 8.92)
    mesh.box(INK, -19, 6.77, 0, 9.3, 1.28, 8.42)
    mesh.box('#beae97', -19, 7.51, 0, 10.4, .43, 9.12)
    for j in range(9):
        mesh.box('#b7b5a2', -23+j, 6.74, 0, .137, 1.26, 8.57)
    for i, height in enumerate((2, 1, 3, 2)):
        for j in range(height):
            x, y = -11+i*6.23, 1.68+j*2.55
            mesh.box(('#824133', '#4a625a', '#98764a')[(i+j)%3], x, y, 0, 6, 2.52, 9.76)
            for k in range(17):
                mesh.box(IRON, x+.342*(k-8), y, 0, .077, 2.35, 9.84)
    mesh.box(IRON, 15, 3, 0, 2.58, 5.67, 2.58)
    for side in (-1, 1):
        def joint(t, y):
            return 15+18*t, 5.38+11*t+y, side*.83
        for y in (0, 1.46):
            rods.tube(joint(0, y), joint(1, y), .14, .14, RUST, 5)
        for i in range(16):
            rods.tube(joint(i/16, i%2*1.46), joint((i+1)/16, (1-i%2)*1.46), .087, .087, IRON, 4)
        rods.tube((9, 1, side*.83), (9, 14, side*.83), .2, .16, RUST, 5)
        rods.tube((9, 14, side*.83), joint(1, 1.46), .051, .051, INK, 4)
        rods.tube(joint(1, 0), (33, 9.29, side*.2), .044, .044, INK, 4)
    mesh.box(IRON, 33, 8.76, 0, .88, 1.16, .94)
    attach(mesh, rods)
    return mesh


def dress_city(w):
    objects, meshes = w['objects'], w['meshes']
    sites = [(p['x'], p['z']) for p in w['salvage'] if p['y'] == 0]
    rng = Random(2704)
    variants = defaultdict(list)
    colliders = {}

    def register(name, mesh):
        key = f'Strand/{name}{len(variants[name])}'
        meshes[key] = mesh.data
        if mesh.shapes:
            colliders[key] = mesh.shapes
        variants[name].append(key)

    for kind in ('shutter', 'works', 'breach'):
        for color in STRIPE[:3] if kind == 'breach' else STRIPE:
            register(kind, frontage(rng, kind, color))
    for kind in ('masonry', 'garden', 'freight', 'canvas'):
        for _ in range(3):
            register(kind, spill(rng, kind))
    for _ in range(5):
        register('skid', skid(rng))
    for name in ('scooter', 'handcart', None, 'pallet', None):
        register('rubbish', rubbish(rng, meshes[name] if name else None,
                                     'wood' if name == 'pallet' else 'metal'))
    for _ in range(3):
        register('fence', harbour_fence(rng))
    for width in (1.5, 2):
        for color in STRIPE[:3]:
            register(f'column{width}', column(rng, width, color))
    for _ in range(6):
        register('drift', drift(rng))
    register('barge', barge())
    for bays in (3, 4):
        for _ in range(3):
            register(f'fence{bays}_', harbour_fence(rng, bays))
    # New details must not affect the street selection when their mesh changes.
    rng = Random(39172)
    initial = len(objects)

    def put(name, x, z, angle, y=0, mat='detail'):
        c, s = cos(angle), sin(angle)
        key = rng.choice(variants[name]) if name in variants else name
        # StreetProps is the renderer's existing distance-cull category.
        prefix = 'Harbour' if name == 'barge' else 'StreetProps'
        m = [c, 0, -s, 0, 1, 0, s, 0, c, x, y, z]
        objects.append({'id': f'{prefix}/Strand_{len(objects)}', 'layer': 1,
                        'mesh': key, 'mat': mat, 'm': m,
                        'shapes': place_boxes(m, colliders.get(key, ()))})

    # Existing level slabs define the eligible ground. Mesh-only road paint
    # sits 12 mm above it. Avoid the elevated and sunken sections entirely.
    blocks, ground, streets = defaultdict(list), [], []
    walls, lamps, wrecks, goods, piers = [], [], [], [], []
    for o in objects:
        x, y, z = o['m'][9:]
        if o.get('mat') == 'ground':
            a, b, d = o['size']
            ground.append((x-a/2, x+a/2, z-d/2, z+d/2))
        for shape in o['shapes']:
            if 'size' not in shape:
                continue
            m = shape['m']
            u, h, v = m[9:]
            a, b, d = (value*.5 for value in shape['size'])
            if h-b > 2.45 or h+b < .57:
                continue
            width = abs(a*m[0])+abs(b*m[1])+abs(d*m[2])
            depth = abs(a*m[6])+abs(b*m[7])+abs(d*m[8])
            for i in range(floor((u-width-2)/12), floor((u+width+2)/12)+1):
                for j in range(floor((v-depth-2)/12), floor((v+depth+2)/12)+1):
                    blocks[i, j].append((u, v, width, depth))
        if not o['mesh'] and o.get('mat') in ('wall', 'concrete', 'slab') and o['shapes']:
            m = o['m']
            a, b, d = o['size']
            if y-b/2 < .12 and y+b/2 > 5.64 and max(a, d) >= 10 and abs(m[4]) > .999:
                walls.append(o)
            if abs(y-b/2) < .05 and b > 4.3 and a == d and a in (1.5, 2) and m[4] > .999:
                piers.append((x, z, 2 if a == 2 else 1.5, atan2(m[6], m[0])))
        if abs(y) > .035 or not o['id'].startswith('StreetProps/'):
            continue
        name = o['id'][12:].rsplit('_', 1)[0]
        if name == 'lamp':
            lamps.append((x, z))
        elif name in ('taxi', 'truck', 'open_car', 'crushed', 'sedan', 'van', 'ambulance', 'wreck', 'bus'):
            wrecks.append(o)
        elif name in ('stall', 'bin', 'cartons', 'booth', 'forklift', 'spool', 'pallet',
                      'down_rail', 'container', 'rubble', 'divider', 'bags', 'lost'):
            goods.append((x, z, name))

    road = meshes['Streets/Roadways']
    for j in range(0, len(road['i']), 3):
        p, q, r = [(road['v'][3*i], road['v'][3*i+2]) for i in road['i'][j:j+3]]
        streets.append((p, q, r))

    def asphalt(x, z):
        for (u, v), (a, b), (c, d) in streets:
            if min(u, a, c) <= x <= max(u, a, c) and min(v, b, d) <= z <= max(v, b, d):
                if min((a-u)*(z-v)-(b-v)*(x-u), (c-a)*(z-b)-(d-b)*(x-a),
                       (u-c)*(z-d)-(v-d)*(x-c)) >= 0:
                    return True
        return False

    def near_supplies(x, z, pad=0):
        return any((x-u)**2+(z-v)**2 < (pad+3.2)**2 for u, v in sites)

    def clear(x, z, pad=.1):
        if abs(x) > 469 or z < -547 or z > 55 or (x > 388 and -297 < z < -201):
            return False
        if near_supplies(x, z, pad):
            return False
        if any(abs(u-x) < a+pad and abs(v-z) < b+pad
               for u, v, a, b in blocks[floor(x/12), floor(z/12)]):
            return False
        return any(a < x < b and c < z < d for a, b, c, d in ground)

    for x, z, yaw in [(-362, 90, .084), (-175, 91, -.13), (228, 99, .18)]:
        put('barge', x, z, yaw, -.61)
    # Keep all three ten-metre ramp mouths clear on the raised quay.
    # The north edge has ramps at 369 and 395, the south one at 369.
    for x, south, sx, north, nx in (
            (369.5, 'fence4_', 378.35, 'fence4_', 378.25),
            (382.9, 'fence', 388.55, 'fence4_', 386.5),
            (399.7, 'fence', 400.75, 'fence3_', 403.5)):
        put(south, sx, -2, 0)
        put(north, nx, -11, pi)
        for t in (-4, 0, 4):
            put(rng.choice(('Curb/Rush3', 'Curb/Brush1', 'Curb/Brush2')), x+t, -1.74, rng.random()*pi)
        put(rng.choice(('rubbish', 'garden', 'masonry')), x, -.47, rng.uniform(-.47, .47))

    # Choose exposed bays only. The opening of a stair, ramp or arcade
    # never anchors a wall decoration. Prefer the sparse four outer districts.
    def peripheral(x, z):
        return abs(x) > 312 and (z < -408 or z > -74)

    occupied = []
    def vacant(x, z, spacing):
        return all((x-u)**2+(z-v)**2 > spacing*spacing for u, v in occupied)

    candidates = []
    for o in walls:
        m = o['m']
        a, h, d = o['size']
        for j in range(4):
            span, depth = (a, d) if j%2 == 0 else (d, a)
            if span < 10:
                continue
            angle = atan2(m[6], m[0])+j*pi/2
            c, s = cos(angle), sin(angle)
            n = max(1, int(span/15))
            for i in range(n):
                f = span*((i+rng.uniform(.37, .63))/n-.5)
                x = m[9]+f*c-depth*s/2
                z = m[11]+f*s+depth*c/2
                if not all(clear(x+u*c-v*s, z+u*s+v*c) for u, v in
                           ((0, .83), (-3.68, .64), (3.68, .64), (0, 4), (0, 6.3))):
                    continue
                candidates.append((x, z, angle))
    rng.shuffle(candidates)
    candidates.sort(key=lambda p: not peripheral(*p[:2]))
    for x, z, angle in candidates:
        if len(occupied) >= 455:
            break
        if not vacant(x, z, 12 if peripheral(x, z) else 19):
            continue
        industrial = (x < -116 and z > -341) or (x > 189 and z < -309)
        kind = rng.choice(('breach', 'works', 'works') if industrial else
                          ('breach', 'breach', 'shutter', 'shutter', 'works'))
        put(kind, x, z, angle)
        occupied.append((x, z))

    # A hanging span needs two existing posts. Only join neighbours with
    # an open stretch of road in between, and use each pair once.
    pairs, wire = set(), Mesh()
    for x, z in lamps:
        if not clear(x+1, z+1) and not clear(x-1, z-1):
            continue
        options = sorted((hypot(u-x, v-z), u, v) for u, v in lamps
                         if 9 < hypot(u-x, v-z) < 44 and (u, v, x, z) not in pairs)
        for length, u, v in options:
            if not all(clear(x+(u-x)*t, z+(v-z)*t) for t in (.25, .5, .75)):
                continue
            lines(wire, rng, x, z, u, v)
            pairs.add((x, z, u, v))
            break
    register('lines', wire)
    put('lines', 0, 0, 0)
    for x, z in lamps:
        # Each pole traps one windrow on a single side of the road.
        a = rng.random()*tau
        for j in range(4):
            u, v = x-cos(a)*1.43, z-sin(a)*1.43
            if clear(u, v, .83) and clear(u-cos(a)*5.6, v-sin(a)*5.6):
                put(rng.choice(('rubbish', 'rubbish', 'garden', 'freight')), u, v, a+pi/2)
                put(rng.choice(('Curb/Rush2', 'Curb/Rush3', 'Curb/Drift3')), x, z, a)
                occupied.append((u, v))
                break
            a += pi/2

    # Skids follow heading, cargo and luggage spill laterally from the hulk.
    rng.shuffle(wrecks)
    for o in wrecks:
        m = o['m']
        x, _, z = m[9:]
        if not vacant(x, z, 6.5):
            continue
        angle = atan2(m[6], m[0])
        for side in (1, -1):
            c, s = cos(angle)*side, sin(angle)*side
            if all(clear(x-t*s, z+t*c) for t in (5.5, 8, 12, 15)):
                put('skid', x, z, angle if side == 1 else angle+pi,
                    .012 if asphalt(x, z) else 0, mat='marking')
                break
        px, pz = x+c*2.54, z+s*2.54
        if clear(px, pz, .93):
            key = rng.choice(('cartons', 'pallet', 'down_rail') if o['mesh'] == 'truck' else
                             ('lost', 'Debris/lost_1', 'Debris/lost_2', 'down_rail', 'spilled_kit'))
            put(key, px, pz, angle+rng.uniform(-1.7, 1.7))
        occupied.append((x, z))

    rng.shuffle(goods)
    for x, z, name in goods:
        if not vacant(x, z, 5.5):
            continue
        angle = rng.random()*tau
        u, v = x-1.73*sin(angle), z+1.73*cos(angle)
        if not clear(u, v, .31) or not clear(x-6*sin(angle), z+6*cos(angle)):
            continue
        if name in ('rubble', 'divider'):
            kind = 'masonry'
        elif name in ('booth', 'stall', 'down_rail', 'lost'):
            kind = 'canvas'
        elif name in ('bin', 'bags'):
            kind = 'rubbish'
        else:
            kind = 'freight'
        put(kind, u, v, angle)
        occupied.append((u, v))

    # Accommodate the open yards where neither facades nor traffic reach.
    # Sample part of the actual road network first, then the outer apron.
    patches = [(sum(p[0] for p in t)/3, sum(p[1] for p in t)/3) for t in streets]
    rng.shuffle(patches)
    patches += [(rng.uniform(-464, 464), rng.uniform(-544, 51)) for _ in range(8200)]
    patches.sort(key=lambda p: not peripheral(*p))
    for x, z in patches:
        if len(objects)-initial >= 2140:
            break
        if not vacant(x, z, 7.5 if peripheral(x, z) else 10.5) or not clear(x, z, 1.22):
            continue
        angle = rng.uniform(0, tau)
        c, s = cos(angle), sin(angle)
        if not all(clear(x+u*c-v*s, z+u*s+v*c) for u, v in ((-3, 0), (3, 0), (0, 3), (0, 7))):
            continue
        kinds = ['masonry', 'garden', 'rubbish']
        if x > 170 and z > -153:
            kinds += ['garden', 'canvas', 'garden']
        elif (x < -118 and z > -346) or (x > 212 and z < -313):
            kinds += ['freight', 'masonry']
        else:
            kinds += ['canvas', 'freight']
        put(rng.choice(kinds), x, z, angle)
        occupied.append((x, z))

    for x, z, width, angle in piers:
        if not vacant(x, z, 3.7) or rng.random() < .21:
            continue
        angle += rng.randrange(4)*pi/2
        a, b = x-sin(angle)*2.69, z+cos(angle)*2.69
        if clear(a, b, .53):
            put(f'column{width}', x, z, angle)
            if rng.random() < .52 and clear(a, b, 1.3):
                put(rng.choice(('cartons', 'Curb/Rush2', 'down_rail', 'lost')), a, b, angle+.28)

    # Scattered parcels and grit should start under visible wrecks, not in
    # the middle of a bare square. Favour the exposed, downwind side first.
    anchors = [o for o in objects[:initial] if abs(o['m'][10]) < .05 and
               (o.get('mat') == 'wreckage' or o['mesh'] in
                ('divider', 'pallet', 'stall', 'bags', 'fence', 'bin', 'down_rail',
                 'barrel', 'open_hold', 'aid_tent', 'queue', 'booth', 'cartons', 'freight'))]
    rng.shuffle(anchors)
    wakes = []
    for o in anchors:
        if len(objects)-initial >= 2580:
            break
        x, _, z = o['m'][9:]
        if any((x-u)**2+(z-v)**2 < 56 for u, v in wakes):
            continue
        # Prevailing wind comes up the river, with local eddies around
        # the long sides of a bus, container or temporary shelter.
        yaw = rng.uniform(-2.74, -1.67)
        forward = atan2(o['m'][6], o['m'][0])
        for angle in (yaw, forward+pi/2, forward-pi/2, yaw+pi):
            c, s = cos(angle), sin(angle)
            if near_supplies(x-s*1.4, z+c*1.4):
                continue
            if all(clear(x-d*s, z+d*c) for d in (3.7, 7.4, 11.1)):
                put('drift', x-s*1.4, z+c*1.4, angle)
                wakes.append((x, z))
                break
