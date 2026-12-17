"""Split the street dressing into independently hittable objects for defence."""

from collections import defaultdict
from math import dist

from boulevard import Mesh
from export_world import point
from street_detritus import Scatter


# A strapped load and its integral pallet leave together. The separate
# pallet under a searchable supply case must keep supporting the case.
ITEMS = {
    'barrel': 'metal', 'bin': 'metal', 'freight': 'wood', 'pallet': 'wood',
    'case': 'trash', 'aid_box': 'trash', 'fishbox': 'trash', 'spill': 'wood',
    'spilled_kit': 'trash', 'cone': 'trash',
}


def clusters(mesh, pieces, count):
    """Group nearby small pieces without cutting through a tin or a board."""
    def center(faces):
        vertices = mesh['i'][3*faces.start:3*faces.stop]
        return tuple(sum(mesh['v'][3*i+k] for i in vertices)/len(vertices) for k in (0, 2))

    centers = [center(faces) for faces in pieces]
    seeds = [min(centers)]
    while len(seeds) < count:
        seeds.append(max(centers, key=lambda p: min(dist(p, s) for s in seeds)))
    groups = defaultdict(list)
    for p, faces in zip(centers, pieces):
        nearest = min(seeds, key=lambda s: dist(p, s))
        groups[nearest].extend(faces)
    return groups.values()


def parts(mesh):
    loose = defaultdict(list)
    start = 0
    for kind, end in mesh.ends:
        faces = range(start, end)
        start = end
        if kind in ('boards', 'scraps'):
            loose[kind].append(faces)
        else:
            yield kind, faces
    for kind, pieces in loose.items():
        wood = kind == 'boards'
        for faces in clusters(mesh, pieces, 2 if wood else 3):
            yield 'wood' if wood else 'trash', faces


def split_litter(w):
    meshes, objects = w['meshes'], w['objects']
    models = {}
    # Reuse the parent transform. Re-index the actual vertices of each piece
    # so culling, blast exposure and shot tests use only its local bounds.
    for key, mesh in list(meshes.items()):
        if not isinstance(mesh, Scatter):
            continue
        v = mesh['v']
        vertices = list(zip(v[::3], v[1::3], v[2::3]))
        pieces = models[key] = []
        total = 0
        for j, (material, faces) in enumerate(parts(mesh)):
            piece = Mesh()
            for i in faces:
                piece.face(mesh['c'][i], *(vertices[k] for k in mesh['i'][3*i:3*i+3]))
            name = f'{key}/{j}' if j else key
            meshes[name] = piece.data
            pieces.append((name, material))
            total += len(faces)
        if total != len(mesh['c']):
            raise ValueError(f'Incomplete litter mesh: {key}')

    supports = [(s['x'], s['y'], s['z']) for s in w['salvage'] if s['lift'] > .1]
    extra = []
    for obj in objects:
        key = obj['mesh']
        if key not in models:
            kind = key.removeprefix('Debris/').rsplit('_', 1)[0] if key.startswith('Debris/') else key
            if kind in ITEMS and not (kind == 'pallet' and any(dist(obj['m'][9:], p) < .5 for p in supports)):
                obj['fragile'] = ITEMS[kind]
            continue
        pieces = models[key]
        hulls = obj['shapes']
        for j, (name, material) in enumerate(pieces):
            part = obj if not j else dict(obj, id=f"{obj['id']}/{j}")
            part['mesh'] = name
            if material:
                part['fragile'] = material
            else:
                part.pop('fragile', None)
            if hulls:
                # Only the concourse sack rows have a walking box. Divide
                # it along the row without changing the original footprint.
                hull, = hulls
                width, height, depth = hull['size']
                width /= len(pieces)
                center = (j-(len(pieces)-1)/2)*width
                m = hull['m']
                part['shapes'] = [dict(m=m[:9]+point(m, center, 0, 0), size=[width, height, depth])]
            if j:
                extra.append(part)
    objects.extend(extra)
