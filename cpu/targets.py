"""Opt-in breakables in the Bund level. Coordinates use the plan in tools/bund."""

# The source names are sequential. Check each anchor at export so a reordered
# street or building cannot silently transfer permission to another object.
WALLS = {
    "AmbulanceCourt/Glass_1839": ("药房橱窗", 491.325, 299.15),
    "AmbulanceCourt/Wall_1836": ("药房东墙", 498.775, 299.5),
    "TextileRow/Slab_2382": ("展厅隔墙", 429.5, 352.65),
    "TextileRow/Glass_2379": ("展厅橱窗", 427.6, 357.5),
    "Mall/Glass_1372": ("百货橱窗", 719.65, 343.5),
    "Mill/Slab_0360": ("装卸厅南墙", 265, 305.5),
    "Mill/Wall_0348": ("装卸厅东墙", 274.5, 300.5),
    "Shikumen/Wall_0257": ("里弄隔墙", 184.5, 138),
}

PROPS = {
    "StreetProps/case_1897": ("行李箱", 487.19, 304.44),
    "StreetProps/rubble_1915": ("碎石堆", 488.24, 296.87),
    "StreetProps/screen_1923": ("隔断屏", 496.76, 305.16),
    "StreetProps/aid_box_1924": ("药品箱", 497.47, 296.1),
    "StreetProps/aid_box_1925": ("药品箱", 492.59, 297.43),
    "StreetProps/gurney_1926": ("转运床", 492.98, 299.96),
    "StreetProps/barrel_1939": ("铁皮桶", 428.55, 351.44),
    "StreetProps/desk_1933": ("展台", 420.1, 350.03),
    "StreetProps/freight_1959": ("货箱", 712.84, 337),
    "StreetProps/freight_1963": ("货箱", 713, 353),
    "StreetProps/freight_1964": ("货箱", 714.3, 353),
    "StreetProps/freight_1965": ("货箱", 713, 354.1),
    "StreetProps/barrel_1994": ("铁皮桶", 255, 297),
    "StreetProps/barrel_1995": ("铁皮桶", 255.69, 297.16),
    "StreetProps/freight_1996": ("货箱", 260, 299),
    "StreetProps/handcart_2000": ("手推车", 273, 303.73),
    "StreetProps/divider_0009": ("隔离墩", 449, 179),
    "StreetProps/screen_0014": ("隔断屏", 459.98, 192.26),
    "StreetProps/aid_box_0017": ("药品箱", 457.9, 190),
    "StreetProps/aid_box_0018": ("药品箱", 457.51, 191.08),
    "StreetProps/gate_0039": ("移动路障", 440.1, 184),
}

# This isolated shelter has its own canopy, enclosure and two columns.
KIOSK = {
    "ProduceHall/Glass_2447": ("候车亭", 688, 381),
    "ProduceHall/Concrete_2448": ("候车亭顶棚", 685.5, 381),
    "ProduceHall/Concrete_2449": ("候车亭西柱", 674.75, 378),
    "ProduceHall/Concrete_2450": ("候车亭东柱", 695.75, 378),
}


def targets(world):
    objects = {obj["id"]: obj for obj in world["objects"]}
    result = {}
    for kind, group in (("wall", WALLS), ("prop", PROPS), ("shed", KIOSK)):
        for key, (name, x, z) in group.items():
            obj = objects[key]
            ox, _, oz = obj["m"][9:]
            if not obj["shapes"] or abs(ox + 480 - x) > .01 or abs(oz + 560 - z) > .01:
                raise ValueError(f"Check breakable placement after level change: {key}")
            result[key] = {"kind": kind, "name": name}
            if kind == "shed":
                result[key]["group"] = "kiosk"
    return result


def tours(world):
    # Plan x, z, then Godot yaw and pitch in degrees. All stops are at grade.
    stops = [
        ("断桥药房", 487, 307, -31.5, -5),
        ("街角展厅", 436, 353.1, 90, -4),
        ("码头候车亭", 683, 392, -21, 2),
        ("百货商铺", 726, 344, 90, -4),
        ("装卸厅", 268, 312, 27, -4),
        ("石库门", 179, 135, -118, -4),
        ("分诊楼", 454.8, 185.5, -145, -12),
        ("百货东楼", 900, 326, -15, 20),
    ]
    return [[name, x - 480, .035, z - 560, yaw, pitch] for name, x, z, yaw, pitch in stops]
