"""Fixed breaches on the otherwise open upper landings and east quay."""
from math import cos, sin, tau

from boulevard import Mesh
from export_world import point


# Rooftop equipment sits within the stairhead footprint. Use the same
# dimensions for the picture and the solid a player can grapple onto.
VENTS = (
    ((-1.85,-.96,.57,.87,.61),),
    ((1.12,-1.34,2.18,.62,1.08),),
    ((-1.70,-1.35,.46,1.19,.53),(-.82,-1.35,.46,.79,.53)),
)


def _fire_doors(room, half, paint, dark):
    """Wired glass, a steel barricade and two ragged sheared-off leaves."""
    box = room.box
    box(dark, 0, 1.61, -.096, 2*half, 1.22, .11)
    for side in (-1, 1):
        x = side*half/2
        box(paint, x, 1.62, -.02, half-.024, 1.17, .069)
        box('#263532', x, 1.78, .031, .51, .55, .046)
        box('#87a6a3', x, 1.78, .056, .435, .475, .01)
        room.face('#49686b', (x-.217,1.543,.063), (x-.217,1.79,.063),
                  (x+.217,1.95,.063), (x+.217,1.543,.063))
        for j in (-1, 0, 1):
            box(dark, x+.106*j, 1.78, .071, .014, .483, .012)
            box(dark, x, 1.78+.116*j, .072, .44, .014, .013)
        box('#b89e6f', side*.081, 1.55, .064, .046, .25, .083)
        box('#574739', side*.76, 1.30, .072, .155, .31, .156)
        # The bent lip stays above both crawl lanes even at its lowest tooth.
        lip = (.949,.91,.936,.897,.955,.92,.942,.908,.935)
        for j, (a,b) in enumerate(zip(lip,lip[1:])):
            u, v = x-half/2+j*half/8, x-half/2+(j+1)*half/8
            if side<0:
                a, b = b, a
            room.face(paint, (u,a,.042),(u,1.08,.016),(v,1.08,.016),(v,b,.042))
            room.face('#af7343', (u,a,.043),(u,a+.027,.043),(v,b+.027,.043),(v,b,.043))
            room.face('#38332b', (u,a,-.142),(u,a,.042),(v,b,.042),(v,b,-.142))
    box('#353d3b', 0, 1.30, .132, 2*half+.24, .145, .092)
    box('#a1947c', 0, 1.355, .179, 2*half+.24, .018, .01)
    for x in (-.76,.76):
        box('#b6ab95', x, 1.29, .183, .06, .06, .024)


def _roller_door(room, half, paint, dark):
    """Jammed shutter. The rolled edges catch light across each corrugation."""
    box = room.box
    box(dark, 0, 1.57, -.07, 2*half, 1.25, .085)
    for j in range(13):
        y = .994+.092*j
        color = '#92887b' if j in (3,4) else paint
        room.face(color, (-half,y,.035),(-half,y+.078,-.023),
                  (half,y+.078,-.023),(half,y,.035))
        room.face('#423d37', (-half,y-.014,-.023),(-half,y,.035),
                  (half,y,.035),(half,y-.014,-.023))
    for side in (-1,1):
        box('#5f5852', side*(half-.058), 1.56, .041, .091, 1.285, .083)
    box('#262726', 0, .956, .038, 2*half, .092, .105)
    for j in range(-5,6):
        x = .212*j
        room.face('#e8ac52', (x-.087,.925,.092),(x-.019,.993,.092),
                  (x+.087,.993,.092),(x+.019,.925,.092))
    box('#292621', 0, 1.136, .04, .347, .105, .09)
    box('#a99f8d', 0, 1.14, .092, .265, .029, .032)


def _extractor(room, half, paint, dark):
    """An axial fan between two banks of downturned rain louvers."""
    box = room.box
    box('#191f20', 0, 1.56, -.134, 2*half, 1.27, .078)
    for side in (-1,1):
        box(paint, side*.578, 1.56, .013, .057, 1.28, .134)
        for j in range(9):
            y = 1.04+j*.123
            x = side*.85
            room.face('#768585', (x-.243,y,.11),(x-.243,y+.083,-.012),
                      (x+.243,y+.083,-.012),(x+.243,y,.11))
    def rim(r, a, z):
        return (r*cos(a), 1.565+r*sin(a), z)
    for j in range(24):
        a,b = tau*j/24,tau*(j+1)/24
        room.face(paint, rim(.45,a,.042),rim(.45,b,.042),rim(.535,b,.042),rim(.535,a,.042))
        room.face(dark, rim(.45,a,-.092),rim(.45,b,-.092),rim(.45,b,.042),rim(.45,a,.042))
        room.face('#a99571', (0,1.565,.01),rim(.107,b,.01),rim(.107,a,.01))
        if j%4==0:
            room.face('#747875', rim(.08,a,-.035),rim(.08,b,-.035),
                      rim(.425,b+.46,-.018),rim(.425,a+.16,-.018))
    for j in (-1,0,1):
        box('#3f4d50', 0, 1.565+.233*j, .07, 1.09, .024, .043)
    box(paint, 0, .963, .018, 2*half, .099, .18)
    box('#a19377', 0, .997, .112, 2*half, .013, .017)


def _plant_room(base, version):
    """A rooftop stair head, a loading bay or a pump house. Local +Z faces out."""
    room = Mesh()
    box = room.box
    wall, paint, dark = (
        ('#aea58c', '#39716c', '#254542'),
        ('#897564', '#ad683a', '#603d2b'),
        ('#878986', '#4e6271', '#263642'),
    )[version]
    iron, zinc = '#3d4040', '#aea997'
    half = (1.01, 1.23, 1.13)[version]
    # A roof overhang, a faded parapet and flashing with a projecting lip.
    box('#656059', 0, 3.10, -1.20, 5.56,.18,2.62)
    box('#524e49', 0, 3.23, -1.20, 5.43,.16,2.48)
    box(zinc, 0, 3.30, -1.20, 5.55,.05,2.58)
    box(wall, 0, 2.65, -.12, 5.4,.80,.24)
    box('#44423b', 0, 2.99, .025, 5.41,.044,.076)
    box('#514c40', 0, 2.24, .064, 2*half+.23,.145,.29 if base else .24)
    # Some plinths are existing solid concrete, so only cap their tops.
    if base:
        box(wall,0,(3.06+base)/2,-1.24,5.4,3.06-base,2.32)
        return room.data

    for x,z,w,h,d in VENTS[version]:
        box(iron,x,3.32+h/2,z,w,h,d)
        box('#78776f',x,3.39,z,w+.11,.17,d+.11)
        box(zinc,x,3.27+h,z,w+.14,.1,d+.14)
        for k in range(4):
            box('#a49d85',x,3.15+h-.083*k,z,w+.056,.025,d+.056)
        if version==1:
            for end in (-.95,.33,.94):
                box('#797467',x+end,3.32+h/2,z,.085,h,d+.073)
    if version==0:
        # Feed the canopy lamp from the switch box. The wire hangs between clips.
        for x,y,w,h in ((-1.84,2,.031,.69),(-1.54,2.34,.63,.031),(-1.24,2.48,.031,.30)):
            box(iron,x,y,.04,w,h,.068)
        box(iron,-1.30,2.71,.09,.053,.23,.172)
        box(iron,-2.38,2.81,.094,.19,.05,.165)
        for i in range(8):
            x=-2.38+i*.135
            y=2.81-.19*(1-(i/4-1)**2)
            v=2.81-.19*(1-((i+1)/4-1)**2)
            room.face('#302e29',(x,y,.154),(x,y+.021,.154),(x+.135,v+.021,.154),(x+.135,v,.154))
    elif version==1:
        box('#5e5951',0,2.91,.055,4.92,.074,.235)
        box('#a47644',0,2.89,.179,4.95,.103,.035)
        for x in (-1.43,1.43):
            box(iron,x,.48,.058,.155,.96,.14)
            for k in range(3):
                box('#df9f4f',x,.24+.27*k,.132,.155,.109,.013)
    else:
        for j in range(2):
            height=.38+j*.24
            box('#955b39',1.96,height,.091,1.43,.105,.13)
            box('#955b39',2.65,height,-1.10,.13,.105,2.48)
            for x in (1.35,2.24,2.54):
                box(zinc,x,height,.095,.064,.142,.172)

    # Crawlers start 1.02 m behind the facade. Keep a level floor for their
    # hands and feet and a dark return beyond the back of the moving body.
    box('#383837',0,1.52,-2.30,5.40,3.04,.20)
    room.rect('#353936',.002,0,-1.10,5.35,2.20)
    box('#171b1b',0,.63,-2.18,5.28,1.26,.055)
    (_fire_doors, _roller_door, _extractor)[version](room, half, paint, dark)
    for side in (-1,1):
        w=2.7-half
        u=side*(half+w*.5)
        box(wall,side*2.59,1.52,-1.22,.22,3.04,2.36)
        box(wall,u,1.13,-.129,w,2.26,.258)
        box(dark,u,.15,.012,w,.29,.03)
        box(paint,u,.55,.013,w,.52,.031)
        box(paint,u,.89,.009,w,.042,.021)
        box(iron,side*half,1.12,-.08,.105,2.25,.25)
        # A pair of service conduits runs down the facade on one side only.
        if side == (-1 if version!=1 else 1):
            for x in (2.28,2.43):
                box(iron,x*side,1.5,.071,.077,3,.092)
                for h in (.36,1.63,2.72):
                    box('#877057',x*side,h,.076,.109,.085,.118)
            box('#565a54',side*1.83,1.4,.075,.47,.61,.2)
            box('#888171',side*1.83,1.4,.179,.41,.54,.016)
            box('#b58235',side*1.83,1.52,.191,.22,.08,.013)
        else:
            box(iron,u,1.69,.04,.86,.72,.12)
            for j in range(7):
                box('#666e69',u,1.4+j*.088,.113,.78,.046,.066)
        box(iron,side*2.71,2.22,-1.27,.043,.94,1.38)
        for j in range(7):
            box('#68716e',side*2.74,1.87+j*.11,-1.27,.088,.06,1.30)
    if version==1:
        for j in range(5):
            box(paint,0,2.28+j*.088,.138,2*half+.14,.079,.115)
        box(iron,0,2.78,.028,2*half+.42,.24,.34)
    else:
        box(paint,0,2.65,-.078,2*half+.64,.10,.53)
        box(iron,0,2.51,.084,1.1,.13,.16)
    return room.data


def add_service_exits(world):
    # Face centres and outward normals. A numeric base means the upper
    # section needs a plant room. Keep existing walls and approach lanes.
    faces = (
        (276, 24, -176.6, 1, 0, 0),
        (315, 24, -189.9, -1, 0, 0),
        (270, 3, -213.6, 1, 0, 2.2),    # Mall/Concrete_1223
        (-211, 6, -179, 0, 1, None),    # Square/Wall_1510
        (48.5, 8, -199, 0, 1, None),    # WestAbutment/Wall_2643
        (364, 0, -6.5, -1, 0, None),    # Park/Concrete_1464
        (299, 0, -17, 0, 1, 2),         # Park/Lawn_1455
        (317, 0, -24, 1, 0, 2),
        (281.6, 0, -24, -1, 0, 0),
        (251, 0, 38.8, 0, -1, 0),
        (355, 0, 38.8, 0, -1, 0),
        (411.5, 0, 31, -1, 0, 0),
        (299, 0, -32.4, 0, -1, 0),
        (302.5, 0, 38.8, 0, -1, 0),
        # Two heads serve all three positions on the raised quay.
        (334, 2.5, 45, 0, 1, 0),
        (270, 2.5, 57, 0, -1, 0),
        # Construction site, mill, mall, depot and dispatch office.
        (244, 6, -438, -1, 0, 0),
        (-311, 6, -272, 1, 0, 0),
        (339.5, 6, -257, 0, 1, None),
        (-223, 6, -117, 1, 0, 0),
        (157, 6, -76, 0, 1, 0),
        (408, 6, -34, -1, 0, 0),
        # Upper decks and the two broken spans of the viaduct.
        (240, 12, -448, 0, 1, 0),
        (339, 12, -410, -1, 0, 0),
        (-92, 12, -283, 0, -1, 0),
        (-218, 12, -269, 0, -1, 0),
        (341.5, 12, -228, 1, 0, 0),
        (-190, 12, -136, -1, 0, 0),
        (188, 12, -117, 0, 1, 0),
        (-76, 13, -209, 0, 1, 0),
        (-92, 13, -158.5, 1, 0, None),
        # Top landings. Existing cores keep their original solid collision.
        (208, 18, -443, 1, 0, 0),
        (367, 18, -433.5, 1, 0, None),
        (334, 18, -234, 0, 1, 0),
        (-187, 18, -105, -1, 0, 0),
        (364, 24, -443, 0, -1, None),
        (306, 24, -448, 0, 1, 0),
        (243, 24, -448, 0, 1, 0),
        (-200, 24, -59, -1, 0, None),
        # Back the concourse openings against the walls beyond the core perimeter.
        (-57, 6, 30, 1, 0, 0),
        (57, 6, 30, -1, 0, 0),
        # The quarantine hut and gate are solid custom meshes. Fit the
        # whole service room against them, clear of the central approach.
        (21.6, 0, -169.5, -1, 0, 0),
        (0, 0, -179.6, 0, 1, 0),
    )
    objects, meshes = world['objects'], world['meshes']
    strip = Mesh()
    strip.box('#ffdc97',0,2.50,.18,.92,.064,.034)
    meshes['Service/CanopyLight'] = strip.data
    for i, (x, y, z, nx, nz, base) in enumerate(faces):
        pose = [nz, 0, nx, 0, 1, 0, -nx, 0, nz, x, y, z]
        if base is not None:
            version = (1 if y<3 and z> -100 else (0,2,1)[i%3])
            key = f'Service/Plant{base}_{version}'
            if key not in meshes:
                meshes[key] = _plant_room(base,version)
            body = pose[:9]+point(pose, 0, (3.32+base)/2, -1.2)
            shapes=[dict(m=body, size=[5.4, 3.32-base, 2.4])]
            if not base:
                for u,v,w,h,d in VENTS[version]:
                    shapes.append(dict(m=pose[:9]+point(pose,u,3.32+h/2,v),size=[w,h,d]))
            objects.append(dict(id=f'Service/Plant_{i}', layer=1, m=pose, mesh=key, mat='metal', surface='stone',
                                shapes=shapes))
            if base==0 and version!=1:
                objects.append(dict(id=f'Service/Canopy_{i}', layer=1, m=pose,
                                    mesh='Service/CanopyLight', mat='glow', shapes=[]))
        if base != 0:
            version = (3,1,2)[i%3]
            objects.append(dict(id=f'StreetProps/WallBay_{len(objects)}', layer=1, m=pose,
                                mesh=f'Fittings/broken_opening{version}', mat='metal', shapes=[]))
        px, py, pz = point(pose, 0, 0, .91)
        world['entrances'].append(dict(x=px, y=py, z=pz, nx=nx, nz=nz))
