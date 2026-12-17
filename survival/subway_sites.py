"""Place guarded supplies along the playable branches of the B1 map."""
from math import atan2, hypot

from inside_life import survey


# Plan coordinates from tools/bund/subway.gd. The full-world basement collider
# extends under sealed blocks, so stay on the routes and the specified deck.
ROUTES = (
    # Hospital, western bypass, platform, track bed and transfer hall.
    (440, 113), (446, 151), (446, 191), (405, 184), (398, 219), (438, 218),
    (403, 254), (434, 270), (480, 223), (466, 267, -4.2), (501, 264),
    (478, 296), (480, 337), (480, 376),
    # Textile works, wash house and the cross-city passage.
    (195, 341), (231, 350), (249, 372, -4.5), (246, 316), (263, 346),
    (267, 387), (299, 333), (332, 365), (368, 364), (400, 358), (439, 340),
    # Pressure gallery, pump bypass, sorting bays and port approach.
    (299, 427), (332, 416), (332, 390), (365, 394), (397, 402), (445, 404),
    (335, 444), (310, 465), (320, 511), (350, 486), (374, 520), (249, 543),
    (286, 531), (356, 536),
    # Both street entrances and the entire pedestrian underpass between them.
    (405, 430), (451, 428), (487, 428), (523, 430), (562, 422),
    # Both terminal freight tunnels, before and after the two 6 m doors.
    (400, 462), (396, 494), (520, 462), (522, 494), (565, 486),
    # Luggage carousel and return aisle below the boarding hall.
    (438, 522), (467, 534), (493, 514), (515, 534),
    # Luggage hall, rescue spur, receiving bays and grocery.
    (527, 340), (567, 330), (562, 367), (525, 386), (607, 354), (626, 390),
    (667, 395), (704, 374), (748, 381), (749, 349), (789, 345), (797, 303),
    (796, 390), (835, 405), (880, 390), (882, 355), (827, 325), (828, 365),
    (768, 321), (718, 349), (769, 419),
    # Inspection lane, ticket booth, parking garage and freight lift.
    (666, 432), (687, 465), (655, 470), (636, 500), (611, 525), (580, 524),
    (644, 525), (677, 530), (703, 506), (735, 511), (717, 424), (733, 452),
    (763, 481), (790, 450), (820, 478), (806, 511), (844, 455), (842, 510),
    # The disconnected sunken square has its own two ramps.
    (751, 147), (781, 128),
)


def _patrol_cells(free, x, y, z):
    """Follow clear 2 m grid cells, stopping at the first gap or obstacle."""
    for dx, dz in ((2, 0), (-2, 0), (0, 2), (0, -2),
                   (2, 2), (2, -2), (-2, 2), (-2, -2)):
        for step in range(1, 6):
            gx, gz = x+dx*step, z+dz*step
            gap = hypot(gx-x, gz-z)
            room = free.get((gx, y, gz))
            if room is None or gap > 11:
                break
            if gap >= 4:
                yield gx, gz, gap, room


def subway_sites(w):
    free = {(x, y, z): radius for x, y, z, radius, _ in survey(w) if y < 0}
    # Floor props without collision still occupy visible space.
    for o in w['objects']:
        if o['shapes'] or not o['mesh'] or o.get('active') is False:
            continue
        u, h, v = o['m'][9:]
        if h > -3:
            continue
        for y in (-6, -4.5, -4.2):
            if y-.2 <= h <= y+.8:
                free.pop((2*(u//2)+1, y, 2*(v//2)+1), None)

    cases = [a for a in w['salvage'] if a['y'] < 0]
    result = []
    for a, b, *deck in ROUTES:
        y = deck[0] if deck else -6
        u, v = a-480, b-560
        best = None
        for x in range(u//2*2-7, u+8, 2):
            for z in range(v//2*2-7, v+8, 2):
                offset = hypot(x-u, z-v)
                if (x, y, z) not in free or offset > 7 or any(
                        hypot(x-p['x'], z-p['z']) < 4 for p in cases):
                    continue
                for gx, gz, gap, room in _patrol_cells(free, x, y, z):
                    # Prefer open ground about 8 m from the box. Leave the
                    # terminal ramp landings clear and keep packs separated.
                    score = offset + .5*abs(8-gap) - min(room, 3)
                    if best is not None and score >= best[0]:
                        continue
                    if any(hypot(gx-p['gx'], gz-p['gz']) < 20 for p in result):
                        continue
                    if any(hypot(gx-ramp, gz+47) < 17 for ramp in (-72, 72)):
                        continue
                    best = score, x, z, gx, gz
        if best is None:
            raise ValueError(f'No reachable supply and patrol near B1 ({a}, {b})')
        _, x, z, gx, gz = best
        result.append(dict(x=x, y=y, z=z, yaw=round(atan2(gx-x, gz-z), 4), gx=gx, gz=gz))
    return result
