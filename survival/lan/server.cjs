'use strict';
const {readFileSync} = require('node:fs');
const {join} = require('node:path');
const {createServer} = require('node:http');
const {networkInterfaces} = require('node:os');
const {gunzipSync} = require('node:zlib');
const {WebSocket,WebSocketServer} = require('ws');
const {createRooms} = require('./rooms.cjs');

const PAGE = join(__dirname,'..','..','dist','断潮.html');
const STEP_MS = 1000/60;
const LAN = /^(?:127\.|192\.168\.|10\.|172\.(?:1[6-9]|2\d|3[01])\.|169\.254\.|100\.(?:6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.)/;

function lanAddresses(port) {
    const list = [];
    for (const [name, entries] of Object.entries(networkInterfaces())) {
        for (const {family,internal,address} of entries) {
            if (internal || family !== 'IPv4' || !LAN.test(address)) continue;
            const virtual = /virtual|vEthernet|vgate|vmware|vbox|hyper-v|vpn|tailscale|wireguard|wsl|docker|虚拟/i.test(name);
            const primary = /^(?:ethernet|wi-?fi|wlan|以太网|无线局域网)/i.test(name);
            const rank = Number(virtual)*4 + Number(address.startsWith('169.254.'))*2 + Number(!primary);
            list.push({rank, address:address+':'+port});
        }
    }
    const addresses = list.sort((a,b)=>a.rank-b.rank).map(entry=>entry.address);
    return {address:addresses[0] || '127.0.0.1:'+port, addresses};
}

// Execute only the build-time simulation embedded in the local, trusted release.
// The served page and the authoritative simulation always come from the same build.
function loadGame(html) {
    function unpack(id) {
        const start = html.indexOf('id="'+id+'"');
        const first = html.indexOf('>',start)+1, last = html.indexOf('</script>',first);
        if (start < 0 || first <= 0 || last < first) throw Error('断潮游戏包缺少 '+id);
        return gunzipSync(Buffer.from(html.slice(first,last),'base64')).toString('utf8');
    }
    const api = new Function(unpack('sim')+'\nreturn {createSession,encodeState,deployTeam,GUNS,SHOP,FRAME_MAGIC};')();
    return {...api, world:JSON.parse(unpack('scene'))};
}

function localRequest(req) {
    const {remoteAddress,localAddress,localPort} = req.socket;
    const host = req.headers.host?.split(':')[0];
    return LAN.test(remoteAddress) && (host === localAddress || (host === 'localhost' && remoteAddress.startsWith('127.')))
        && (req.headers.host === host+':'+localPort || (localPort === 80 && req.headers.host === host));
}

function createLanServer(page=readFileSync(PAGE)) {
    const game = loadGame(page.toString('utf8'));
    const rooms = createRooms(game);
    const server = createServer((req,res)=>{
        const path = req.url.split('?')[0];
        if (!localRequest(req)) return res.writeHead(403).end();
        if (!['GET','HEAD'].includes(req.method)) return res.writeHead(405).end();
        res.setHeader('X-Content-Type-Options','nosniff');
        res.setHeader('X-Frame-Options','DENY');
        res.setHeader('Cache-Control','no-store');
        if (path === '/api/info') {
            return res.writeHead(200,{'Content-Type':'application/json; charset=utf-8'})
                .end(JSON.stringify(server.info));
        }
        if (path !== '/' && path !== '/index.html') return res.writeHead(404).end();
        res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Content-Length':page.byteLength});
        res.end(req.method === 'HEAD' ? undefined : page);
    });
    server.stats = rooms.stats;
    const wss = new WebSocketServer({
        noServer:true, maxPayload:2048, maxFragments:32, maxBufferedChunks:256,
        perMessageDeflate:false, closeTimeout:1500
    });
    server.on('upgrade',(req,socket,head)=>{
        const {origin} = req.headers;
        // WebGPU pages run on each participant's own loopback origin. Browsers
        // send the literal "null" for double-clicked offline HTML files.
        const local = !origin || origin === 'null' || /^http:\/\/(?:127\.0\.0\.1|localhost)(?::\d+)?$/.test(origin);
        if (!localRequest(req) || !local || req.url !== '/ws' || wss.clients.size >= 40) {
            return socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n');
        }
        wss.handleUpgrade(req,socket,head,ws=>{
            ws.alive = true;
            ws.created = performance.now();
            ws.on('pong',()=>{ ws.alive = true; });
            ws.on('close',()=>rooms.detach(ws));
            ws.on('error',()=>ws.terminate());
            let since=ws.created, count=0, attempts=0;
            ws.on('message',(bytes,binary)=>{
                if (ws.readyState !== WebSocket.OPEN) return;
                const now = performance.now();
                if (now-since >= 1000) { since=now; count=0; attempts=0; }
                if (binary || ++count > 240) return ws.close(1008,'Message rate or type');
                let msg;
                try { msg = JSON.parse(bytes); }
                catch { return ws.close(1007,'Malformed JSON'); }
                if (['create','join','resume'].includes(msg?.op)) {
                    if (++attempts > 8) return ws.close(1008,'Too many attempts');
                    if (msg.protocol!==game.FRAME_MAGIC) {
                        ws.send(JSON.stringify({op:'error',text:'局域网版本不一致，请全部使用同一份游戏包'}));
                        return ws.close(4002,'Protocol mismatch');
                    }
                }
                rooms.receive(ws,msg,server.info.address);
            });
        });
    });

    // Schedule on absolute deadlines so timer jitter does not change wave length.
    // Limit catch-up after sleep or a long stall. There is no render clock here.
    let tick, heartbeat, due;
    function run() {
        const now = performance.now();
        let steps = 0;
        while (now >= due && steps < 5) {
            rooms.advance(now);
            due += STEP_MS;
            steps++;
        }
        if (now >= due) {
            rooms.stats.lateTicks += Math.floor((now-due)/STEP_MS)+1;
            due = now+STEP_MS;
        }
        tick = setTimeout(run, Math.max(1,due-performance.now())).unref();
    }
    server.once('listening',()=>{
        server.info = lanAddresses(server.address().port);
        due = performance.now()+STEP_MS;
        tick = setTimeout(run,STEP_MS).unref();
        heartbeat = setInterval(()=>{
            const now = performance.now();
            rooms.prune(now);
            for (const ws of wss.clients) {
                if (!ws.alive || (!ws.seat && now-ws.created>30000)) ws.terminate();
                else if (ws.readyState === WebSocket.OPEN) {
                    ws.alive = false;
                    ws.ping();
                }
            }
        },5000).unref();
    });
    server.once('close',()=>{
        clearTimeout(tick);
        clearInterval(heartbeat);
        wss.close();
    });
    return server;
}

if (require.main === module) {
    const i = process.argv.indexOf('--port');
    const port = i < 0 ? 19707 : Number(process.argv[i+1]);
    try {
        if (!Number.isInteger(port) || port < 1 || port > 65535) throw Error('端口应为 1–65535');
        const server = createLanServer();
        server.once('error',err=>{
            console.error(err.code === 'EADDRINUSE' ? '端口 '+port+' 已被占用，请检查是否已启动《断潮》。' : err.message);
            process.exitCode = 1;
        });
        server.listen(port,'0.0.0.0',()=>{
            console.log('断潮 · 本机游戏　http://localhost:'+port);
            for (const address of server.info.addresses) console.log('房主地址　'+address);
            if (!server.info.addresses.length) console.log('尚未连接局域网，当前仅可本机联机。');
            console.log('请保持此窗口运行。关闭它将结束本机托管的所有对局。');
        });
    } catch (err) {
        console.error('无法启动《断潮》',err.message);
        process.exitCode = 1;
    }
}

module.exports = {createLanServer};
