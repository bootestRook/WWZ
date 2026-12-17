"""Additional interior walls on the defence map. Keep subway boundaries sealed."""

# Checked against the room plans in tools/bund. Keep a separate list from
# the inspection build and reserve both faces before mounting set dressing.
# Each entry names a straight partition, with its world-space X/Z centre.
PARTITIONS = {
    'Terminal/Wall_0014': (-60.5, -69.5),
    'Terminal/Wall_0015': (-60.5, -50.5),
    'Terminal/Wall_0016': (60.5, -69.5),
    'Terminal/Wall_0017': (60.5, -50.5),
    'Terminal/Wall_0022': (-54, -62.5),
    'Terminal/Wall_0023': (-34, -62.5),
    'Terminal/Wall_0024': (34, -62.5),
    'Terminal/Wall_0025': (54, -62.5),
    'Terminal/Wall_0027': (-78.5, -42),
    'Terminal/Wall_0028': (-78.5, -26),
    'Terminal/Wall_0194': (58.5, -69.5),
    'Shikumen/Wall_0256': (-295.5, -431.5),
    'Mill/Wall_0347': (-239.5, -256.75),
    'Mall/Slab_1366': (233, -201.3),
    'Mall/Slab_1374': (233.75, -221.45),
}


def mark_partitions(world):
    by_name = {o['id']: o for o in world['objects']}
    for key, (x, z) in PARTITIONS.items():
        o = by_name[key]
        m = o['m']
        w, h, d = o['size']
        if (abs(m[9]-x) > .01 or abs(m[11]-z) > .01 or
                min(w, d) > 1 or max(w, d) < 3 or h < 3 or
                m[:9] != [1, 0, 0, 0, 1, 0, 0, 0, 1] or
                o['mat'] not in ('wall', 'slab') or not o['shapes'] or o.get('target')):
            raise ValueError(f'Check defence partition after level change: {key}')
        o['target'] = {'kind': 'wall'}
