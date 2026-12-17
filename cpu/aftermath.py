"""Shared street and building finishes for the evacuation route."""
from random import Random


def weather_city(world):
    # Shared by the world-space smoke, firelight and positional crackle.
    # Each source is (x, y, z, flame radius) in metres.
    world['fires'] = [
        [416.58,.92,-246.71,1.12],[-3.7,1.6,-261.07,.85],[-6.75,2.5,-293.82,1.46],
        [-34.49,1.5,-419,.78],[-17,9,-363,1.1],[262.7,.83,-240.09,.79],
        [278.03,.28,-394.86,.61],[-344,.58,-465.3,.5],[6.7,.9,-110.4,.79],
        [-22.3,2.63,-141,1.59],[18,1.48,-152,.96],[-5,1.57,-169,1.27]
    ]
    rng = Random(719)
    palette = {'ground':'#797873', 'road':'#595753', 'under':'#77817c',
               'ramp':'#87847a', 'lawn':'#696854', 'wall':'#c4bcb0',
               'concrete':'#a9a59e', 'slab':'#bcbab2', 'roof':'#a5a6a2',
               'deck':'#999a96', 'break':'#646361', 'core':'#723125'}
    for o in world['objects']:
        name, mesh = o['id'], o['mesh']
        mat = o.get('mat')
        if name == 'Streets/Roadways':
            o.update(mat='asphalt', color='#515352')
        elif name == 'Streets/Crossings':
            o.update(mat='marking', color='#ddd6bd')
        elif mesh == 'Subway/Concourse':
            o.update(mat='paving', color='#7a7b77')
        elif name.startswith('StreetProps/') and mesh in (
                'van','taxi','sedan','truck','bus','bus_shell','ambulance','open_car',
                'wreck','crushed','mixer','forklift','container','shutter','booth','scooter'):
            o['mat'] = 'wreckage'
        elif name.startswith('CrashSites/'):
            o['mat'] = 'wreckage' if not mesh else 'brick'
        elif mat == 'glow' and not o.get('sign') and rng.random() < .84:
            o.update(mat='metal', color='#5a5348')
        elif mat in palette and name.rsplit('/',1)[-1].split('_')[0].lower() == mat:
            o['color'] = palette[mat]
    for sign in world['signs']:
        if sign['color'] in ('#fff0c6','#ffffff'):
            sign['color'] = '#d5ceba'
