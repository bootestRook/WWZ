'use strict';
const {readFileSync, existsSync, mkdirSync, writeFileSync} = require('node:fs');
const {join, basename} = require('node:path');
const {pathToFileURL} = require('node:url');
const {spawn} = require('node:child_process');
const {once} = require('node:events');
const {createInterface} = require('node:readline');

const pageFile = join(__dirname,'..','..','dist','断潮.html');
const check = process.argv.includes('--check');
const port = 19707;
const conflict = '端口 '+port+' 已被其他程序或另一版本占用。请检查原有窗口。';

function gameProfile(app) {
    // Seed only the game's own Chromium profile, never the player's browser profile.
    const dir=join(process.env.LOCALAPPDATA,'DuanChao',basename(app,'.exe'));
    const prefs=join(dir,'Default','Preferences');
    if (!existsSync(prefs)) {
        mkdirSync(join(dir,'Default'),{recursive:true});
        const automatic_fullscreen={
            'file:///*,*':{setting:1},
            ['http://127.0.0.1:'+port+',*']:{setting:1}
        };
        writeFileSync(prefs,JSON.stringify({profile:{content_settings:{exceptions:{automatic_fullscreen}}}}),{flag:'wx'});
    }
    return dir;
}

function openGame(url) {
    console.log('游戏入口　'+url);
    if (check || process.argv.includes('--no-open')) return;
    // Choose a WebGPU browser directly, including for paths with shell characters.
    for (const app of ['Microsoft/Edge/Application/msedge.exe','Google/Chrome/Application/chrome.exe']) {
        for (const dir of [process.env.ProgramFiles,process.env['ProgramFiles(x86)'],process.env.LOCALAPPDATA]) {
            if (!dir || !existsSync(join(dir,app))) continue;
            const args=['--user-data-dir='+gameProfile(app),'--no-first-run','--app='+url];
            const browser = spawn(join(dir,app),args,{detached:true,stdio:'ignore'});
            browser.on('error',()=>console.error('请在 Edge 或 Chrome 中打开以上地址。'));
            browser.unref();
            return;
        }
    }
    console.log('请在新版 Edge 或 Chrome 中打开以上地址。');
    if (process.argv.includes('--solo')) process.exitCode=1;
}

async function verify(url, page) {
    const options = {signal:AbortSignal.timeout(5000),redirect:'error'};
    const info = await fetch(url+'api/info',options);
    if (!info.ok || !(await info.json()).address) throw Error('局域网服务未就绪');
    const response = await fetch(url,options);
    if (!response.ok || Number(response.headers.get('content-length'))!==page.length ||
        !page.equals(Buffer.from(await response.arrayBuffer()))) throw Error('游戏页面版本不一致');
}

async function launch() {
    if (!existsSync(pageFile)) throw Error('缺少 dist/断潮.html，请完整解压游戏包。');
    if (process.argv.includes('--solo')) return openGame(pathToFileURL(pageFile).href);
    const {createLanServer} = require('../lan/server.cjs');
    const page=readFileSync(pageFile);
    const server=createLanServer(page);
    const sockets=new Set();
    server.on('connection',socket=>{
        sockets.add(socket);
        socket.on('close',()=>sockets.delete(socket));
    });
    function stop() {
        if (!server.listening) return;
        server.close();
        for (const socket of sockets) socket.destroy();
    }
    try {
        server.listen(check ? 0 : port,check ? '127.0.0.1' : '0.0.0.0');
        await once(server,'listening');
    } catch (err) {
        if (err.code!=='EADDRINUSE') throw err;
        const url='http://127.0.0.1:'+port+'/';
        try { await verify(url,page); }
        catch { throw Error(conflict); }
        console.log('已连接本机正在运行的《断潮》。请保留原服务窗口。');
        return openGame(url);
    }
    const url='http://127.0.0.1:'+server.address().port+'/';
    try {
        // Windows can bind 0.0.0.0 even when another app owns only 127.0.0.1.
        try { await verify(url,page); }
        catch (err) { throw check ? err : Error('本机服务校验失败，'+conflict); }
        if (check) {
            console.log('本机服务自检通过，已核对发行包内的游戏页面。');
            return stop();
        }
        for (const address of server.info.addresses) console.log('房主地址　'+address);
        if (!server.info.addresses.length) console.log('当前仅可本机联机。');
        openGame(url);
        console.log('联机时请保留此窗口。按回车停止本机服务，所有托管的房间将关闭。');
        const consoleInput=createInterface({input:process.stdin});
        function shutdown() {
            stop();
            consoleInput.close();
            console.log('服务已停止。');
        }
        consoleInput.once('line',shutdown);
        consoleInput.once('SIGINT',shutdown);
        process.once('SIGINT',shutdown);
    } catch (err) {
        stop();
        throw err;
    }
}
launch().catch(err=>{
    console.error('《断潮》启动失败　'+err.message);
    process.exitCode=1;
});
