"""Build the offline client and its matching authoritative LAN simulation."""
import base64
import gzip
import json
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

def read(path):
    return path.read_text(encoding='utf-8')

def bundle(folder, names):
    return '\n'.join(read(folder / name) for name in names.split())

def pack(data):
    if isinstance(data, str):
        data = data.encode('utf-8')
    return base64.b64encode(gzip.compress(data, 7, mtime=0)).decode('ascii')

def simulation():
    return '\n'.join([bundle(CPU,'motion.js rush.js'),
        bundle(HERE/'sim','catalog.js wire.js lanes.js trace.js combat.js horde.js economy.js bots.js session.js')])

def scene():
    w = world_data()
    dress_salvage(w)
    strand_traffic(w)
    dress_city(w)
    # Survival doesn't load break.js's debris pool at 20,000. The first
    # reserved renderer slot here is voxelStart in cpu/voxels.js.
    if len(w['objects'])>24000 or len(w['signs'])>256:
        raise ValueError('City outside renderer object limits')
    return pack(json.dumps(w,ensure_ascii=False,separators=(',',':'),allow_nan=False))

def scripts(sim):
    shaders = bundle(CPU,'gpu.wgsl indirect.wgsl gpu-material.wgsl gpu-decals.wgsl gpu-resolve.wgsl')
    worker = '\n'.join(['"use strict";','const cityShader='+json.dumps(shaders,ensure_ascii=False)+';',
        read(HERE/'sim/catalog.js'),
        'const infectedShader='+json.dumps(read(CPU/'infected.wgsl'))+';',
        bundle(CPU,'scene.js gpu-scene.js gpu-decals.js atmosphere.js infected.js infected-batch.js rush.js indirect.js gpu.js voxels.js dust.js'),
        read(HERE/'sim/trace.js'),
        bundle(HERE/'render','crowd.js impacts.js props.js worker.js')])
    ui = bundle(HERE/'ui','portrait.js menu.js hands.js hud.js sound.js tactical.js panels.js controls.js')
    main = '\n'.join(['"use strict";',sim,ui,bundle(HERE,'link.js client.js')])
    return worker,main

def build():
    sim=simulation()
    worker,main=scripts(sim)
    styles=[]
    for name in ('base','menu','hud','tactical','panels'):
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
