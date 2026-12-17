"""Persistent evacuation sites. The server rolls stock, never the scenery.

Plan coordinates are world metres. Each local +Z faces the open approach.
The origin is a clear space for a single searchable case, even when empty.
"""

from math import radians
from random import Random

from evac_districts import District, pose
from export_world import compose

# Station, wings, underground, short sorties and the hospital. Keep low
# dressing clear of the eight tracks through each of the four choke points.
STATION = {
    0: [
        (-8, -81, -13), (9, -77, 115), (1, -70, -67), (10, -102, 27), (-18.5, -97, 102),
        (16, -83, -104), (22, -68, 38), (-9, -91.7, 162)],
    1: [
        (-90, -3, -13), (-61, 3, 115), (-48, -1, -67), (-113, -10, 27), (-75, 2, 102),
        (-88.5, -22, -84), (-56, -15, 38)],
    2: [
        (45, -29, -13), (92, -19, 115), (49, -15, -67), (109, -21, 27), (76, -9, 102),
        (49, -39, -104), (97, -34, -22)],
    3: [
        (-66, -51, -13), (67, -54, 115), (-52, -53, -67), (45, -46, 27), (-44, -24, 102),
        (28, -27, -104), (-18, -50, 38)],
    "hall": [
        (6, -20.5, -13), (-12, -25, 115), (10, -18, -67), (-11, -42, 27), (16.5, -42, 102),
        (-22, -52, -104), (22, -23, 38), (-7, -34, 162), (10, -55, -39)],
    "remote": [
        (-38, -164, -12), (68, -170, 20), (-206, -35, 13), (159, -30, -21), (0, -258, 50),
        (0, -50, -75, -6), (-120, -91, 7), (111, -100, 161)],
    "relief": [
        (-34, -390, -13), (-44, -393, 65)],
}

# Surveyed clearings beyond the defences. Equipment faces the road or the
# surviving aisle. Vehicles use the same hulls as the original street props.
STREETS = {
    "alley": [
        (-419.5, -466, 180, "stall"), (-374, -458, 268, "crash"), (-359, -482.5, 180, "cargo"),
        (-298, -462, 216, "taxi"), (-387.5, -410, 137, "aid"), (-335.5, -384, 115, "block"),
        (-449, -380, 0, "bus"), (-252.5, -414.5, 170, "van")],
    "triage": [
        (-182.5, -458, -60, "aid"), (-143.5, -424, -65, "taxi"), (-93, -466, 25, "tent"),
        (-69, -391, 239, "bus"), (-32, -350, 140, "aid"), (39, -390, 210, "van"),
        (84, -452, 75, "block"), (153, -380, 40, "tent")],
    "works": [
        (221, -456, 195, "cargo"), (295, -467, 180, "dock"), (333, -405, 10, "truck"),
        (403, -464, 160, "crash"), (427, -419, 30, "block"), (375, -379, 120, "van"),
        (267, -359.5, 165, "crash"), (451.5, -342, 270, "cargo")],
    "mill": [
        (-410.5, -315.5, 66, "truck"), (-363, -275, 155, "van"), (-403, -207, 75, "cargo"),
        (-347, -221, 143, "stall"), (-308, -287, 89, "dock"), (-267, -314.5, 90, "bus"),
        (-245.5, -244.5, 85, "crash"), (-202.5, -297.5, 248, "block")],
    "junction": [
        (-196.5, -363.5, 175, "crash"), (-135, -301.5, 0, "taxi"), (-169, -242, 180, "tent"),
        (-140, -166, 20, "aid"), (-245, -177, 158, "truck"), (-294, -171, 180, "van")],
    "arcade": [
        (155, -315, 70, "van"), (193, -289, 20, "crash"), (250, -315, 149, "block"),
        (307, -254, 102, "bus"), (376, -230, 0, "taxi"), (437.3, -262.5, 196, "crash"),
        (230, -231, 70, "stall"), (130.5, -258, 352, "stall")],
    "market": [
        (141, -166, 156, "stall"), (203, -160, 20, "taxi"), (262, -181.5, 130, "van"),
        (340, -165, 0, "tent"), (390.5, -174.5, 80, "bus"), (415, -115, 82, "crash"),
        (244, -110, 264, "aid")],
    "freight": [
        (-430, -159, 190, "dock"), (-373, -164, 7, "truck"), (-325.5, -118.5, 37, "cargo"),
        (-405, -82, 189, "van"), (-351, -74, 273, "cargo"), (-278, -85, 194, "aid"),
        (-228, -70, 20, "block")],
    "wharf": [
        (-433, -28, 0, "van"), (-385.5, -23, 0, "dock"), (-341.5, -16, 180, "truck"),
        (-291, -15, 177, "cargo"), (-238.5, -39, -39, "block"), (-398, 37, 180, "cargo"),
        (-307, 36, 175, "van"), (-219, 33, 278, "dock")],
    "pier": [
        (444, -15, 0, "block"), (403.5, -18.5, 194, "crash"), (344, -19, 9, "taxi"),
        (281, -6, 170, "bus"), (229, -29, -11, "van"), (171, -47.5, -8, "cargo"),
        (310, 18, 143, "tent"), (394, 30, 85, "aid"), (356.5, -65, 333, "taxi"),
        (258, -54, 94, "stall")],
}

# Offsets from the spill, not from a building grid. Keep silhouettes distinct
# at road level, with an approach from the front and at least one open side.
SCENES = {
    "aid": [("ambulance", -1.97, -3, -9), ("screen", 1.3, -2.73, -18),
            ("fallen_gurney", 1.48, -.78, 63), ("cone", -2.9, .65, 24)],
    "tent": [("aid_tent", 0, -3.47, 2), ("cot", -1.5, -2.51, 4),
             ("gurney", 1.32, -1.42, -25), ("screen", .66, -5.17, 24)],
    "bus": [("bus_shell", -.06, -3.12, 87), ("trolley", -1.43, -.41, -42),
            ("case", -2.2, .28, -33), ("down_rail", 2.28, -.4, 21)],
    "taxi": [("taxi_gold", -1.12, -3.57, 72), ("scooter", 2.25, -1.88, 18),
             ("case", -1.2, -.25, -42), ("lost", .93, -1.07, 5)],
    "crash": [("wreck", 1.83, -2.41, 16), ("crushed_blue", -1.56, -3.95, 149),
              ("divider", -1.9, -1.36, -9), ("smash", 1, -.49, -10)],
    "block": [("booth", -2.42, -4.21, 19), ("van", 1.57, -3.42, 15),
              ("divider", -1.64, -1.36, -17), ("cone", .79, .36, 0)],
    "truck": [("truck", 0, -3.83, 86), ("freight", 1.47, -1.37, 8),
              ("handcart", -2.33, -.44, 62), ("pallet", 2.7, -.71, -28)],
    "cargo": [("forklift", -1.87, -2.62, 148), ("freight", .5, -2.85, -7),
              ("spool", 2.2, -2.25, 23), ("barrel", 1.82, -.85, 0)],
    "dock": [("open_hold", .92, -3.57, 179), ("freight", -1.29, -2.63, 14),
             ("freight", -2.57, -2.44, -4), ("pallet", 2.34, -.31, 9)],
    "stall": [("stall", -.53, -2.93, -13), ("scooter", 2.37, -2.88, -29),
              ("fishbox", -1.72, -.46, -31), ("spill", 1.83, -.93, 12)],
    "van": [("van", .64, -3.43, 70), ("handcart", -1.93, -.51, 57),
            ("freight", 1.72, -1.35, 30), ("barrel", 2.62, -.68, 0)],
}


def dress_salvage(world):
    dressing = District(world)
    sites = world["salvage"] = []
    rng = Random(78163)

    def site(district, x, z, angle, y=0, scene=None):
        anchor = pose(x, y, z, angle)
        medical = scene in ("aid", "tent") or district == "relief"
        goods = scene in ("truck", "cargo", "dock", "van") or district in (1, 3)
        base = .018 if y == 0 else .007

        def put(name, u, v, yaw, lift=base, mat="detail"):
            dressing.put(compose(anchor, pose(u, lift, v, yaw)), name, mat)

        if scene:
            for name, u, v, yaw in SCENES[scene]:
                finish = dressing.props[name].get("mat", "detail")
                dressing.prop(name, u, 0, v, yaw + rng.uniform(-2, 2), mat=finish, anchor=anchor)

        # A small stock of cases can still be traced to the load it came from
        # after a team clears it.
        if goods:
            put("pallet", .04, -.05, 5, .006)
        sites.append(dict(x=x, y=y, z=z, yaw=round(radians(angle + rng.randint(-10, 10)), 4),
                          district=district, lift=.156 if goods else base, scene=scene))
        if medical:
            put(rng.choice(("spilled_kit", "Debris/spilled_kit_1")), -.99, -.52, 20)
            put("Debris/EvacDrag_1", .42, -.99, rng.randint(-34, 21), base+.009, "blood")
        elif goods:
            put(rng.choice(("cartons", "Debris/cartons_1", "Debris/cartons_2")), -.14, -1.3, 4)
        elif scene == "crash":
            put("Debris/scree_2", -1.41, -.14, 21)
        else:
            bags = ("lost", "Debris/lost_1", "Debris/lost_2", "bags", "Debris/bags_1")
            put(rng.choice(bags), rng.choice((-.64, .64)), -.88, rng.randint(-32, 32))
        if not scene:
            side = rng.choice((1, -1))
            put(rng.choice(("spilled_kit", "lost", "Debris/cartons_2", "Debris/lost_2")),
                side*1.13, .05, side*72)
        put(rng.choice(("papers", "Debris/papers_1", "Debris/Triage/litter_3", "Triage/litter")),
            rng.uniform(-.9, .9), .64, rng.randrange(360), base+.003)
        if scene or district in ("remote", "relief"):
            put(rng.choice(("Debris/Spalled_1", "Debris/scree_1", "Spalled")),
                rng.choice((-1.84, 1.83)), .45, rng.randrange(360))
            if not medical and rng.random() < .66:
                put(rng.choice(("SpillTrail", "EvacDrag", "Debris/AnnexSpill_2")),
                    rng.uniform(-1.85, 1.85), -.69, rng.randint(-43, 43), base+.011, "blood")
            put(rng.choice(("Debris/Triage/litter_2", "Debris/papers_3", "Debris/Spalled_2")),
                rng.choice((-2.2, 2.27)), 2.2, rng.randrange(360), base+.006)

    for district, points in STATION.items():
        for x, z, angle, *level in points:
            site(district, x, z, angle, -6 if district == 3 else (level[0] if level else 0))
    for district, points in STREETS.items():
        for x, z, angle, scene in points:
            site(district, x, z, angle, scene=scene)

