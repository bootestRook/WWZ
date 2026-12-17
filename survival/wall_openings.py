"""Cut the fitted hatch rectangles out of existing box facades, in metres."""
from collections import defaultdict
from math import floor

from boulevard import Mesh


# Local (left, sill, right, lintel), looking from the street. Also used to
# build the room returns, so the two edges meet even on a rotated frontage.
OPENINGS = (
    (-.94, 0, .94, 1.01), (-1.57, 0, 1.57, 1.22),
    (-1.02, 0, 1.02, 1.04), (-.91, 0, .91, .97),
    (-1.33, 0, 1.33, 1.15), (-1.065, 0, 1.065, .98),
    (-1.03, 0, 1.03, .97), (-1.08, 0, 1.08, .96),
    (-1, 1.28, 1, 2.32), (-1.17, 1.28, .85, 2.24),
    (-1.48, 1.28, 1.47, 2.26), (-.96, 1.28, .96, 2.33),
)

# Clockwise around the four upright faces, in the box's local XZ axes.
SIDES = ((1, 0), (0, 1), (-1, 0), (0, -1))
ROOM_DEPTH = 1.86


def _subtract(rect, hole):
    """Leave at most four disjoint rectangles, snapping sub-mm slivers."""
    x, y, u, v = rect
    a, b, c, d = hole
    a, b, c, d = max(a, x), max(b, y), min(c, u), min(d, v)
    if c-a < .0001 or d-b < .0001:
        yield rect
        return
    if a-x > .0001:
        yield x, y, a, v
    if u-c > .0001:
        yield c, y, u, v
    if b-y > .0001:
        yield a, y, c, b
    if v-d > .0001:
        yield a, d, c, v


def _shell(w, h, d, holes):
    mesh = Mesh()
    mesh.rect('#ffffff', h/2, 0, 0, w, d)
    mesh.rect('#ffffff', -h/2, 0, 0, -w, d)
    for i, (ux, uz) in enumerate(SIDES):
        width, depth = (w, d) if ux else (d, w)
        pieces = [(-width/2, -h/2, width/2, h/2)]
        for hole in holes[i]:
            pieces = [part for rect in pieces for part in _subtract(rect, hole)]
        for a, b, c, t in pieces:
            mesh.face('#ffffff', *((ux*x-uz*depth/2, y, uz*x+ux*depth/2)
                      for x, y in ((a, b), (a, t), (c, t), (c, b))))
    return mesh.data


def cut_walls(world):
    """Use the cut shell for visuals and gunfire. The original shapes still
    stop a standing player, and keep the walk grid out of the crawl spaces.
    """
    prefix = 'Fittings/broken_opening'
    doors = defaultdict(list)
    for obj in world['objects']:
        if obj['mesh'].startswith(prefix):
            m = obj['m']
            rect = OPENINGS[int(obj['mesh'][len(prefix):])]
            doors[round(m[0], 4), round(m[6], 4)].append((m[9], m[10], m[11], rect))

    for wall in world['objects']:
        if wall['mesh'] or not wall['shapes'] or wall.get('target'):
            continue
        m = wall['m']
        if abs(m[4]-1) > .0001:
            continue
        w, h, d = wall['size']
        holes = [[], [], [], []]
        for i, (ux, uz) in enumerate(SIDES):
            width, depth = (w, d) if ux else (d, w)
            c, s = ux*m[0]+uz*m[2], ux*m[6]+uz*m[8]
            for x, y, z, (left, bottom, right, top) in doors[round(c, 4), round(s, 4)]:
                dx, dz = x-m[9], z-m[11]
                inset = dz*c-dx*s-depth/2
                if inset < -.001 or inset >= ROOM_DEPTH:
                    continue
                # Some street walls overlap a second building. The subway
                # lining can also be backed by concrete. Cut those layers,
                # leaving the edges of floor slabs and pillars intact.
                if inset > .001 and (width < 3 or h < 2.95 or
                                    wall['mat'] not in ('slab', 'concrete', 'wall')):
                    continue
                u, v = dx*c+dz*s, y-m[10]
                a, b, r, t = u+left, v+bottom, u+right, v+top
                if a >= width/2 or r <= -width/2 or b >= h/2 or t <= -h/2:
                    continue
                holes[i].append((a, b, r, t))
                if inset+depth < ROOM_DEPTH:
                    holes[(i+2)%4].append((-r, b, -a, t))
        if not any(holes):
            continue

        # The renderer infers a tower's window atlas only on unit cubes.
        # Preserve that choice on its replacement mesh (cpu/gpu-scene.js).
        if not wall.get('finish') and wall['mat'] in ('slab', 'concrete', 'wall') and h>10 and min(w,d)>6:
            finishes = ('brick', 'limestone', 'office', 'bronze', 'ribbon', 'jade', 'clay')
            wall['finish'] = finishes[abs(floor(m[9])*13+floor(m[11])*19)%7]
        wall['mesh'] = 'WallCuts/' + wall['id']
        wall['surface'] = 'stone'
        world['meshes'][wall['mesh']] = _shell(w, h, d, holes)
        del wall['size']
