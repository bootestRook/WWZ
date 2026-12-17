"""Pack the current edited level, renderer, logic and interface into one HTML."""
from pathlib import Path
import base64
import argparse
import gzip
import json
import re
from export_world import world_dict
from targets import targets, tours
from tower import add_tower
from frontage import dress_frontage
from boulevard import build_boulevard
from avenue import dress_avenue
from skyline import dress_skyline
from aftermath import weather_city
from evac_annex import dress_annex
from evac_hospital import dress_hospital
from evac_terminal import dress_terminal
from evac_districts import dress_districts
from auto_cars import dress_cars
from auto_transport import dress_transport
from ruined_road import dress_breach
from ruined_blocks import dress_blocks
from roofscape import dress_roofs
from street_detritus import dress_detritus
from curbside import dress_curbside

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent


def text(name):
    return (HERE / name).read_text(encoding='utf-8')


def world_data():
    world = world_dict()
    allowed = targets(world)
    for obj in world['objects']:
        if obj['id'] in allowed:
            obj['target'] = allowed[obj['id']]
    world['tours'] = tours(world)
    add_tower(world)
    dress_frontage(world)
    dress_skyline(world)
    build_boulevard(world)
    dress_avenue(world)
    weather_city(world)
    dress_annex(world)
    dress_hospital(world)
    dress_terminal(world)
    dress_districts(world)
    dress_cars(world)
    dress_transport(world)
    dress_breach(world)
    dress_blocks(world)
    dress_roofs(world)
    dress_detritus(world)
    dress_curbside(world)
    # Use the editor's current stops, including underground elevations.
    review = text('../level/review.gd')

    def points(name):
        data = re.search(r'const ' + name + r' := (\[.*?\n\])', review, re.S)[1]
        return json.loads(re.sub(r',\s*\]', ']', data))

    world['stops'] = [[s, x-480, .035, z-560, yaw, -4] for s, x, z, yaw in points('STOPS')]
    world['stops'][1][4:] = [-80, 0]
    world['stops'].append(['北门高台', 0, 10.04, -101.08, 0, -19])
    world['stops'].append(['站前封锁线', 0, .035, -126, 180, 6])
    world['junctions'] = [[s, x-480, y+.035, z-560, yaw, pitch] for s, x, z, y, yaw, pitch in points('JUNCTIONS')]
    world['below'] = [[s, x-480, z-560] for s, x, z in points('B1')]
    return world


def pack(source):
    return base64.b64encode(gzip.compress(source.encode('utf-8'), mtime=0)).decode('ascii')


def build(gpu=True):
    out = ROOT / ('dist/七号客运站.html' if gpu else '.work/七号客运站-原生2K.html')
    world = world_data()
    if len(world['objects']) > 20000 or len(world['signs']) > 256:
        raise ValueError("Street instances overlap the debris pool or exceed the sign texture limit")
    if sum(len(m['c']) for m in world['meshes'].values())+12 > 1 << 24:
        raise ValueError("Scene exceeds the 24-bit face index")
    data = json.dumps(world, separators=(',', ':'), ensure_ascii=False, allow_nan=False)
    page = text('index.html')
    # Rapier 0.21.0 compat embeds its wasm, so the worker never fetches a file.
    engine = 'const RAPIER=(()=>{const exports={};\n' + text('vendor/rapier.cjs') + '\nreturn exports;})();\n'
    if gpu:
        shaders = '\n'.join(text(f) for f in ('gpu.wgsl', 'indirect.wgsl', 'gpu-material.wgsl',
                                               'gpu-decals.wgsl', 'gpu-resolve.wgsl'))
        engine += 'const cityShader=' + json.dumps(shaders, ensure_ascii=False) + ';\n'
        engine += 'const infectedShader=' + json.dumps(text('infected.wgsl')) + ';\n'
        renderer = ('gpu-scene.js', 'gpu-decals.js', 'atmosphere.js', 'infected.js', 'infected-batch.js', 'rush.js',
                    'indirect.js', 'gpu.js', 'voxels.js')
    else:
        renderer = ('render.js', 'tiles.js')
    engine += '\n'.join(text(f) for f in ('scene.js', *renderer, 'motion.js', 'dust.js',
                                       'tower.js', 'break.js', 'runtime.js'))
    materials = (HERE / 'materials.bin').read_bytes()
    if gpu:
        materials += (HERE / 'weather.bin').read_bytes()
    pieces = {
        'CSS': text('game.css') + text('map.css'),
        'ENGINE': pack(engine),
        'LICENSE': text('vendor/RAPIER-LICENSE.txt'),
        'MAIN': '\n'.join(text(f) for f in ('map.js', 'soundscape.js', 'game.js')),
        'WORLD': pack(data),
        'MODE': 'CPU + WebGPU' if gpu else '原生 2K',
        'FINE': '<dt>精细开凿</dt><dd>V</dd>' if gpu else '',
        'WASM': '' if gpu else base64.b64encode((HERE / 'raster.wasm').read_bytes()).decode('ascii'),
        'MATERIALS': base64.b64encode(gzip.compress(materials, mtime=0)).decode('ascii'),
    }
    for key, value in pieces.items():
        page = page.replace('@@' + key + '@@', value)
    out.parent.mkdir(exist_ok=True)
    out.write_text(page, encoding='utf-8', newline='\n')
    print(out, out.stat().st_size, 'bytes')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument('--gpu', dest='gpu', action='store_true', help='Build the standalone game (default)')
    mode.add_argument('--cpu', dest='gpu', action='store_false', help='Build the software rasterizer for regression tests in .work')
    parser.set_defaults(gpu=True)
    build(parser.parse_args().gpu)
