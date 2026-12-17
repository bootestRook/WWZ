// Dedicated workers exchange RGBA strips via transferable buffers. No shared
// memory or cross-origin isolation headers are needed when opened via file://.
function tileWorker(){
    onmessage=({data:{module,assets}})=>{
        const render=prepareRaster(new WebAssembly.Instance(module).exports,assets);
        onmessage=({data})=>{
            const result=render(data);
            // Reuse the allocation when the load balancer moves a boundary.
            const n=result.pixels.length;
            const buffer=data.buffer?.byteLength>=n?data.buffer:new ArrayBuffer(Math.ceil(n/65536)*65536);
            const pixels=new Uint8ClampedArray(buffer,0,n);
            pixels.set(result.pixels);
            postMessage({...result,pixels},[pixels.buffer]);
        };
        postMessage(null);
    };
}
async function createGameRenderer(canvas,world,wasm){
    const api=(await WebAssembly.instantiate(wasm)).instance.exports;
    const scene=packScene(world),module=await WebAssembly.compile(wasm);
    const source=[paintSigns,prepareRaster,'('+tileWorker+')()'].join('\n');
    const url=URL.createObjectURL(new Blob([source],{type:'text/javascript'}));
    async function launch(){
        const worker=new Worker(url);
        let buffer;
        function send(data){
            return new Promise((resolve,reject)=>{
                worker.onerror=e=>reject(new Error(e.message));
                worker.onmessage=({data})=>{
                    buffer=data?.pixels.buffer;
                    resolve(data);
                };
                worker.postMessage({...data,buffer},buffer?[buffer]:[]);
            });
        }
        await send({module,assets:scene.assets});
        return send;
    }
    // Leave logical cores available for the browser compositor and physics.
    const count=Math.max(3,Math.min(24,Math.floor(navigator.hardwareConcurrency*.88)));
    try{
        const peers=await Promise.all(Array.from({length:count-1},launch));
        return bindRenderer(api,canvas,scene,peers);
    }finally{
        URL.revokeObjectURL(url);
    }
}
