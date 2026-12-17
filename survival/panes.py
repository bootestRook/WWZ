"""Removable glazing for the defence build. Walking still uses the chassis."""

from math import cos, sin, tau
from auto_cars import Coachwork, Panels, interior
from auto_transport import deform, rod, seat
from boulevard import Mesh
from export_world import point


def opening(body, face, axis):
    """The first face of each insert is the pane, before stickers or cracks.

    Use the original fan outline in the door plane, before crash deformation.
    Clip the metal just inside the seal to avoid light leaks around rounded corners.
    """
    ix, coords = body['i'], body['v']
    start = 3*face
    rim = ix[start:start+3]
    for i in range(start+3, len(ix), 3):
        if ix[i] != rim[0] or ix[i+1] != rim[-1]:
            break
        rim.append(ix[i+2])
    pts = [(coords[3*i+axis], coords[3*i+1]) for i in rim]
    cx, cy = (sum(c)/len(c) for c in zip(*pts))
    seal = [(cx+.991*(x-cx), cy+.982*(y-cy)) for x,y in pts]
    depths = [coords[3*i+2-axis] for i in rim]
    return cutout(axis, seal, (min(depths)-.15,max(depths)+.15))


def outside(poly, axis, rim):
    """Keep the exterior of a convex window cut. Interpolate in 3D on each edge."""
    for j,(x,y) in enumerate(rim):
        u,v = rim[j-1]
        def distance(p):
            return (x-u)*(p[1]-v) - (y-v)*(p[axis]-u)
        keep, rest = [], []
        a = poly[-1]
        da = distance(a)
        for b in poly:
            db = distance(b)
            if da*db < 0:
                split = tuple(l + (r-l)*da/(da-db) for l,r in zip(a,b))
                keep.append(split)
                rest.append(split)
            if db <= 0:
                keep.append(b)
            if db >= 0:
                rest.append(b)
            a, da = b, db
        if len(keep) >= 3:
            yield keep
        if len(rest) < 3:
            return
        poly = rest


def cutout(axis, rim, depth):
    signed = sum(rim[i-1][0]*y - rim[i-1][1]*x for i,(x,y) in enumerate(rim))
    if signed < 0:
        rim.reverse()
    u, v = zip(*rim)
    return axis, rim, ((min(u),max(u)),(min(v),max(v)),depth)


def split_skin(body, coach):
    windows = {}
    for face,part in body.parts.items():
        if not part.startswith('$'):
            windows.setdefault(part,face)
    cuts = []
    if '$skin' in body.parts.values():
        for key,face in windows.items():
            if not coach or key.startswith('door'):
                cuts.append(opening(body,face,0 if key.startswith(('front','rear')) else 2))
    # The regular bus used to have a second, complete bank of windows and
    # painted skirts behind the folding doors. Reveal the aisle past both.
    doors = [cutout(2, [(z-.687,.37),(z+.687,.37),(z+.687,2.7),(z-.687,2.7)],
                    (1.04,1.242)) for z in (-4.668,.053)] if coach and cuts else []
    vertices, parts = body['v'], body.parts
    positions = list(zip(vertices[::3], vertices[1::3], vertices[2::3]))
    shell = Panels()
    panes = {key:Mesh() for key in windows}
    for i,color in enumerate(body['c']):
        part = parts.get(i,'')
        if part == '$aisle':
            continue
        mesh = panes.get(part, shell)
        tri = [positions[p] for p in body['i'][i*3:i*3+3]]
        polys = [tri]
        cutters = cuts if part == '$skin' else doors if doors and min(p[0] for p in tri)>1.04 else ()
        for axis,rim,bounds in cutters:
            if any(max(p[k] for p in tri)<=lo or min(p[k] for p in tri)>=hi
                   for k,(lo,hi) in zip((axis,1,2-axis),bounds)):
                continue
            polys = [q for p in polys for q in outside(p, axis, rim)]
        for poly in polys:
            if cutters:
                # Coalesce contacts on the same edge at Mesh's 10 µm precision.
                poly = list(dict.fromkeys(tuple(round(x,5) for x in pt) for pt in poly))
                if len(poly)<3:
                    continue
            if doors and part.startswith('right0') and poly[0][2]<-4.668:
                # The narrow strip ahead of the folding door belongs to the post.
                shell.face('#232627', *poly)
            else:
                mesh.face(color, *poly)
            if part == '$skin':
                mesh.face('#373532', *reversed(poly))
    return shell, panes


def cab(m, key):
    """Seats, dashboard, steering rim and rear load floor seen through a broken pane."""
    truck = key == 'truck'
    front = -3.54 if truck else -2.32 if key == 'ambulance' else -2.17
    y = 1.48 if truck else 1.11
    m.box('#393935',0,y-.083,front+.18,1.77,.181,.381)
    for s in (-1,1):
        seat(m,s*.464,front+1.087,y-.464)
        m.box('#232521',s*.464,y+.579,front+1.288,.29,.209,.137)
        m.box('#615846',s*.464,y+.449,front+1.288,.098,.065,.072)
    hub = (-.46,y+.077,front+.54)
    rod(m,'#232724',(-.46,y-.112,front+.24),hub,.049)
    ring = [(-.46+.188*cos(t),y+.077+.143*sin(t),front+.54-.098*sin(t))
            for t in (i*tau/12 for i in range(12))]
    for i,p in enumerate(ring):
        rod(m,'#232521',ring[i-1],p,.019,4)
        if i%4==0:
            rod(m,'#333532',hub,p,.021,4)
    if not truck:
        m.box('#45433b',0,.921,.88,1.84,.078,3.429)
        if key=='ambulance':
            m.box('#e2dcbd',-.33,1.106,1.22,.76,.243,1.811)
            for i in (0,1):
                m.box('#386269',-.33,1.181,.819+i*.78,.778,.134,.091)
        else:
            for i in range(3):
                m.box('#82603c',.485,1.146,.082+i*.604,.571,.372,.574)
                m.box('#c4a579',.485,1.324,.082+i*.604,.078,.025,.577)


def vehicle(key, body):
    if hasattr(body, 'rest'):
        shell, panes = vehicle(key, body.rest)
        return deform(shell,*body.profile), {k:deform(p,*body.profile) for k,p in panes.items()}
    coach = key in ('bus','evac_bus','bus_shell')
    shell, panes = split_skin(body, coach)
    if '$skin' in body.parts.values():
        if coach:
            for s in (-1,1):
                for i in range(5):
                    z = -4.39+2.19*i
                    rod(shell,'#ae7731',(s*.551,1.188,z),(s*.551,2.723,z),.027)
                rod(shell,'#ac722c',(s*.551,2.49,-4.4),(s*.551,2.49,4.4),.024)
        else:
            cab(shell, key)
    seats = '$seats' in body.parts.values()
    if not coach and '$skin' not in body.parts.values() and not seats:
        interior(shell)
        shell.box('#424342',0,1.353,.186,1.331,.048,.979)
    for name,pane in panes.items():
        # Opposite intact windows must stay opaque from inside the cabin.
        if (coach and not name.startswith('door')) or (seats and name in ('front','rear')):
            continue
        data = pane.data
        for i in range(0,len(data['i']),3):
            data['i'].extend(reversed(data['i'][i:i+3]))
            data['c'].append('#1d2b31')
    return dict(shell.data), {k:m.data for k,m in panes.items()}


def split_windows(w):
    meshes, objects = w['meshes'], w['objects']
    fleet, shared = {}, {}
    for key,body in list(meshes.items()):
        if not isinstance(body, Coachwork):
            continue
        meshes[key], windows = vehicle(key, body)
        fleet[key] = []
        for name,window in windows.items():
            v = window['v']
            center = [(min(v[k::3])+max(v[k::3]))/2 for k in range(3)]
            window['v'] = [round(p-center[i%3],6) for i,p in enumerate(v)]
            signature = tuple(window['v']),tuple(window['i']),tuple(window['c'])
            model = shared.setdefault(signature, f'Pane/{key}/{name}')
            meshes[model] = window
            fleet[key].append((name,model,center))
    panes = []
    for o in objects:
        if o['mesh'] not in fleet:
            continue
        o['bodywork'] = True
        for name,model,center in fleet[o['mesh']]:
            transform = o['m'][:9]+point(o['m'], *center)
            panes.append(dict(id=f"Pane/{o['id']}/{name}", mesh=model, mat='wreckage',
                              m=transform, layer=o['layer'], shapes=[], fragile='glass'))
    objects.extend(panes)
