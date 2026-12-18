"""Build the offline client and its matching authoritative LAN simulation."""
import base64
import gzip
import json
import subprocess
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
CPU = ROOT / 'cpu'
sys.path.insert(0, str(CPU))
from build import world_data
from salvage import dress_salvage
from abandonment import dress_city
from evacuation import strand_traffic
from partitions import mark_partitions
from street_life import dress_streets
from inside_life import dress_inside
from subway_sites import subway_sites
from district_sites import district_sites
from front_details import dress_walls
from service_exits import add_service_exits
from wall_openings import cut_walls
from panes import split_windows
from litter import split_litter

def read(path):
    return path.read_text(encoding='utf-8')

def bundle(folder, names):
    return '\n'.join(read(folder / name) for name in names.split())

def pack(data):
    if isinstance(data, str):
        data = data.encode('utf-8')
    return base64.b64encode(gzip.compress(data, 7, mtime=0)).decode('ascii')

def simulation():
    return '\n'.join([bundle(CPU,'motion.js rush.js voxels.js'),
        bundle(HERE/'sim','catalog.js wire.js lanes.js trace.js surfaces.js breach.js combat.js navigation.js horde.js economy.js bots.js pursuit.js respawn.js session.js')])

def scene():
    w = world_data()
    dress_salvage(w)
    strand_traffic(w)
    dress_city(w)
    mark_partitions(w)
    dress_streets(w)
    w['outposts'] = district_sites(w)
    dress_inside(w)
    w['outposts'] = subway_sites(w) + w['outposts']
    for point in w['outposts']:
        point['lift'] = .014 if point['y'] < 0 else .018 if point['y'] == 0 else .004
    dress_walls(w)
    add_service_exits(w)
    split_litter(w)
    split_windows(w)
    cut_walls(w)
    for o in w['objects']:
        if o['mesh'].startswith('Fittings/') and not o['mesh'].startswith('Fittings/Courses'):
            o['surface']='stone' if o['mesh'].startswith(('Fittings/spall','Fittings/broken_opening')) else 'metal'
        if o.get('mat')=='glass' and not o['mesh']:
            # The skyline and some city blocks also have a glass finish.
            # Only remove real panels, never a building's collision shell.
            w0,h,d=o['size']
            if min(w0,d)<=1 and max(w0,d)<=8 and h<=5 and (o['shapes'] or min(w0,d)<.2):
                o['fragile']='glass'
    # Cut panels allocate renderer slots beyond the immutable street records.
    if len(w['objects'])>44000 or len(w['signs'])>256:
        raise ValueError('City outside renderer object limits')
    streets = [[0, 0, -75], [0, 0, 0]]
    seeds = [[a['gx'], a['y'], a['gz']] for a in w['outposts']]
    seeds.extend([a['x'], a['y'], a['z']] for a in w['entrances'])
    solids = [{'shapes': o['shapes']} for o in w['objects'] if o.get('shapes') and o.get('active', True)]
    data = json.dumps({'objects': solids, 'streets': streets, 'seeds': seeds}, separators=(',', ':'), allow_nan=False)
    w['navigation'] = json.loads(subprocess.check_output(
        ['node', HERE/'bake-grid.cjs'], input=data, encoding='utf-8'))
    return pack(json.dumps(w,ensure_ascii=False,separators=(',',':'),allow_nan=False))

def scripts(sim):
    shaders = bundle(CPU,'gpu.wgsl indirect.wgsl gpu-material.wgsl gpu-decals.wgsl gpu-resolve.wgsl')
    worker = '\n'.join(['"use strict";','const cityShader='+json.dumps(shaders,ensure_ascii=False)+';',
        read(HERE/'sim/catalog.js'),
        'const infectedShader='+json.dumps(read(CPU/'infected.wgsl'))+';',
        bundle(CPU,'scene.js gpu-scene.js gpu-decals.js atmosphere.js infected.js infected-batch.js rush.js indirect.js gpu.js voxels.js dust.js'),
        bundle(HERE/'sim','trace.js breach.js'),
        bundle(HERE/'render','crowd.js impacts.js ordnance.js scars.js abilities.js props.js worker.js')])
    ui = bundle(HERE/'ui','portrait.js icons.js menu.js hands.js hud.js sound.js tactical.js shop.js panels.js controls.js')
    main = '\n'.join(['"use strict";',sim,ui,bundle(HERE,'link.js client.js')])
    return worker,main

def build():
    sim=simulation()
    worker,main=scripts(sim)
    styles=[]
    for name in ('base','menu','hud','tactical','panels','shop'):
        text=read(HERE/'ui'/f'{name}.css')
        if text.count('{')!=text.count('}'):
            raise ValueError(f'Unbalanced CSS braces in {name}.css')
        styles.append(text)
    css='</style>\n<style>'.join(styles)
    parts={'MAIN':main,'ENGINE':pack(worker),'SIM':pack(sim),'WORLD':scene(),'CSS':css,
        'MATERIALS':pack((CPU/'materials.bin').read_bytes()+(CPU/'weather.bin').read_bytes())}
    page=read(HERE/'index.html')
    for key,value in parts.items():
        page=page.replace('@@'+key+'@@',value)
    out=ROOT/'dist'/'断潮.html'
    out.parent.mkdir(exist_ok=True)
    out.write_text(page,encoding='utf-8',newline='\n')
    print(out,out.stat().st_size,'bytes')

if __name__=='__main__':
    build()
