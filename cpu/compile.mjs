// Takes the path to the @yowasp/clang JS bundle. Only needed after editing raster.c.
import {readFileSync, writeFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
const {runClang} = await import(pathToFileURL(process.argv[2]));
const source = new URL('raster.c', import.meta.url);
const flags = [
    'clang', '--target=wasm32', '-ffreestanding', '-nostdlib', '-O3', '-ffast-math',
    '-msimd128', '-mnontrapping-fptoint', '-mbulk-memory', '-Wl,--no-entry', '-Wl,--export-dynamic',
    '-Wl,--export-memory', '-Wl,--strip-all', 'raster.c', '-o', 'raster.wasm'
];
const files = await runClang(flags, {
    'raster.c': readFileSync(source, 'utf8'),
    'canopy.h': readFileSync(new URL('canopy.h', import.meta.url), 'utf8'),
    'reflection.h': readFileSync(new URL('reflection.h', import.meta.url), 'utf8'),
    'surface.h': readFileSync(new URL('surface.h', import.meta.url), 'utf8')
});
const binary = files['raster.wasm'];
const {instance} = await WebAssembly.instantiate(binary);
if (!instance.exports.render || !instance.exports.geometry) throw Error('Missing entry points');
writeFileSync(new URL('raster.wasm', import.meta.url), binary);
console.log('CPU renderer', binary.length, 'bytes');
