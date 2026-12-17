"""Traffic and quarantine remnants in the outer yards and station approaches."""

from random import Random

from evac_districts import District, pose
from export_world import compose


# World x, z and heading of the former traffic flow. Surveyed on the
# playable surface with the four inward routes and all wave tracks clear.
SITES = {
    "convoy": [
        (335, -4, 85), (411, 5, -139), (261, 32, -55), (198, -52, 7), (-422, 13, 93),
        (-359, -35, 91), (-243, -4, 179), (-191, -117, 120), (-356, -177, 121),
        (-394, -390, -90), (-131, -387, 59), (109, -379, 94), (177, -163, 90), (398, -236, -26),
        (-284, -283, 56), (127, -134, 92), (-115, -106, 16), (374, -131, 0)],
    "yard": [
        (328, 30, 120), (417, 43, 85), (267, 13, 60), (355, -41, 90), (230, 10, -42),
        (-300, -35, 45), (-444, -19, 82), (-316, -77, 69), (-250, 41, -12), (-380, -108, 135),
        (-195, -185, -12), (-414, -269, 10), (369, -321, 21), (400, -412, -90), (268, -158, 45),
        (-207, -380, 66), (-269, -411, -9), (-301, -534, 90), (-177, -21, 0)],
    "crash": [
        (-445, -457, 90), (-395, -532, -31), (-427, -81, 88), (-260, -17, 0), (-281, -257, 110),
        (-202, -160, 96), (379, -26, -80), (311, -7, -89), (229, -10, -100), (421, -51, 87),
        (408, -174, 80), (255, -255, 135), (429, -432, 12), (358, -469, 96), (281, -306, 90),
        (226, -391, 183), (56, -358, -96), (-79, -155, 100), (-92, -102, 75), (103, -112, 80),
        (324, -454, 113), (115, -40, 82), (447, -492, -156)],
    "screening": [
        (371, 14, -77), (294, -49, 128), (204, 24, -20), (-344, 40, 10), (-397, -31, 34),
        (-241, -108, 90), (-376, -212, 90), (-353, -461, 165), (-126, -466, 89), (202, -371, 31),
        (375, -462, 99), (229, -133, 90), (412, -145, 83), (84, -162, 36), (-93, -386, 74),
        (-93, -308, 179), (85, -34, -8), (-84, -33, 20), (-27, -106, 0), (30, -99, 68)],
    "street": [
        (452, -464, 0), (388, -462, -90), (-401, -464, 88), (-285, -410, -95), (-343, -307, -90),
        (-401, -8, -114), (-375, 22, 120), (-285, 39, 171), (-214, -43, 0), (194, -28, 90),
        (248, -23, -90), (415, -19, 120), (377, -68, 60), (296, 39, -90), (337, -145, 33),
        (-255, -172, -81), (439, -527, 90), (251, -461, 85), (416, -299, 90), (210, -278, 90),
        (-17, -316, 38), (50, -321, 84), (-128, -62, 113), (55, -92, 180), (-63, -110, 85),
        (-52, 10, 180), (87, -8, 90), (40, -8, 85), (-45, -35, 166), (-85, -51, 78),
        (74, -63, -96), (455, -503, -13), (441.8, -479, -28)],
}


def strand_traffic(world):
    rng = Random(14467)
    city = District(world)
    small = ("open_car", "saloon_wine", "saloon_dark", "open_grey", "taxi_gold", "sedan")
    cargo = ("Debris/freight_1", "freight", "Debris/freight_0")
    luggage = ("Debris/case_0", "Debris/case_1", "Debris/case_2", "Debris/case_3")

    def prop(name, u, v, turn, elevation=0):
        if name in city.props:
            mat = city.props[name].get("mat", "detail")
            return city.prop(name, u, elevation, v, turn, mat=mat, anchor=base)
        city.put(compose(base, pose(u, elevation, v, turn)), name, "detail")

    def board(u, v, turn, text, paint):
        post = compose(base, pose(u, 0, v, turn))
        for side in (-1, 1):
            city.box(side*1.43, 1.42, 0, .085, 2.84, .085, "#554b3a", solid=True, anchor=post)
        city.box(0, 2.49, .097, 3.62, .71, .105, paint, solid=True, anchor=post)
        world["signs"].append({"text": text, "height": .38, "color": "#e1dbbc",
                               "m": compose(post, pose(0, 2.49, .156))})
        city.prop("AmberLens", 1.43, 2.866, 0, mat="beacon", anchor=post)
        city.prop("LensCage", 1.43, 2.866, 0, mat="metal", anchor=post)
        city.prop("divider", 0, 0, .22, anchor=post)

    for kind, locations in SITES.items():
        for i, (x, z, angle) in enumerate(locations):
            base = pose(x, 0, z, angle)
            if kind == "convoy":
                # Traffic ran nose-first into the closure. One lane was
                # abandoned mid-turn, with a spill across the escape lane.
                if i % 3 == 0:
                    prop("bus_shell", -3.17, -.46, rng.uniform(-7, 7))
                else:
                    prop(rng.choice(("van", "ambulance", "truck")), -3.58, -2.64, 6)
                    prop(rng.choice(small), -3.52, 4.41, rng.uniform(-11, 12))
                prop(rng.choice(("crushed", "crushed_blue", "wreck")), -.36, -3.65, 17)
                prop(rng.choice(small), .42, 2.13, -13)
                prop(rng.choice(("van", "open_car", "taxi")), 3.55, .41, rng.uniform(-18, 14))
                prop("down_rail", 2.58, 4.53, 14)
                prop(rng.choice(luggage), -1.73, 5.69, -22)
                prop("lost", .3, 5.16, -54)
                prop("smash", 1.55, -3.24, -12)
                if i % 3 == 0:
                    board(2.49, -6.63, 4, "封 锁    禁 止 通 行", "#8b3523")
                else:
                    prop("divider", 1.77, -6.1, -9)
            elif kind == "yard":
                prop("open_hold", -2.88, -1.11, 182)
                if i % 3:
                    prop("container", -.05, -1.63, -4)
                    if i % 3 == 1:
                        prop("container", -.19, -1.69, 176, 2.607)
                else:
                    prop("pipe", -.07, -1.23, 9)
                    prop("barrel", .33, 1.9, 0)
                prop("forklift" if i % 2 else "truck", 3.11, -.51, 176)
                prop(rng.choice(cargo), -1.64, 3.3, 19)
                prop("cartons", .17, 3.47, 21)
                prop("pallet", 2.61, 4.12, -17)
                prop("bent", -4.42, -.7, 0)
            elif kind == "crash":
                prop("wreck", 1.43, -.84, 33)
                car = prop("open_fire" if i % 2 == 0 else "open_grey", -1.62, .29, 159)
                if i % 2 == 0:
                    hood = compose(car, pose(.22, .79, -1.68))
                    world["fires"].append([*hood[9:], rng.uniform(.61, 1.03)])
                prop("smash", -.23, 2.11, 167)
                prop("Debris/divider_0", 1.94, 2.88, -9)
                prop("cone", 2.8, 1.79, 21)
            elif kind == "screening":
                # Lost triage and staging areas alternate on the same route.
                if i % 2:
                    prop("aid_tent", -.91, -.39, -2)
                    prop("cot", -2.38, -.4, -1)
                    prop("desk", -.62, -2.53, 5)
                    prop("gurney", .65, .87, 16)
                    prop("spilled_kit", -.39, 1.74, 17)
                    prop("screen", 2.92, -1.36, 76)
                else:
                    prop("ambulance", -2.36, -.71, -8)
                    prop("screen", .64, -.88, -15)
                    prop("fallen_gurney", 2.65, -.53, 13)
                    prop("spilled_kit", 1.01, .43, 67)
                if i % 2 == 0:
                    board(.87, 2.36, -6, ("临 时 分 诊", "转 运 登 记", "隔 离 等 候 区")[i%3], "#285c56")
                else:
                    prop("queue", 2.82, 2.12, 64)
                prop("bags", -2.08, 3.17, -8)
            else:
                if i % 3 == 0:
                    prop("rubble" if i % 2 else "Debris/rubble_1", -.12, -.65, 15)
                    prop("panel", .15, 1.33, -11)
                elif i % 3 == 1:
                    prop("van" if i % 2 else "saloon_dark", -.73, -.11, -6)
                    prop("bags", 1.27, 1.03, -35)
                    prop("barrel", .97, -.87, -2)
                else:
                    prop("trolley", .97, -.16, 33)
                    prop(rng.choice(luggage), .27, .92, -21)
                    prop("scooter", -.85, -1.2, 24)
                    prop("bin", -.94, 1.15, -5)
                    prop("Debris/bags_2", -.06, 2.27, -12)
            edge = dict(convoy=6.2, yard=4.22, crash=2.53, screening=2.19, street=2.01)[kind]
            u = rng.uniform(-1.58, 1.58)
            city.spill(u, .012, edge, rng.randrange(-72, 73), anchor=base)
            prop(rng.choice(("Debris/papers_1", "Triage/litter", "Debris/papers_3")),
                 -u, edge+1.13, rng.randrange(360), .022)
            prop(rng.choice(("Debris/scree_2", "Debris/Spalled_1", "Spalled")),
                 -u-1.5, edge-.15, rng.randrange(360), .012)

