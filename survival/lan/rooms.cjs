'use strict';
const { randomBytes, randomInt } = require('node:crypto');
const { WebSocket } = require('ws');

const VALID_ACTION = /^(?:fire|reload|swap|primary|secondary|skill|ult|hook|melee|med|ready|mark|drop|take:[1-9]\d{0,9}|buy:(0|[1-9]\d{0,2})(?::([01]))?)$/;
const validIndex = (n, count) => Number.isInteger(n) && n >= 0 && n < count;
const clamp = (x, limit) => Number.isFinite(x) ? Math.max(-limit, Math.min(limit, x)) : 0;
const linked = seat => seat.ws?.readyState === WebSocket.OPEN;
const seated = room => room.seats.filter(Boolean);
const fail = (ws, text) => ws.send(JSON.stringify({op:'error',text}));

function publicSeat({id,name,hero,role,ready,bot,ws}) {
    return {id,name,hero,role,ready,bot,offline:!bot && !ws};
}

function broadcastRoom(room) {
    const {code,host,phase,bots,surge,difficulty,address} = room;
    const players = seated(room).map(publicSeat);
    for (const seat of seated(room)) {
        if (linked(seat)) seat.ws.send(JSON.stringify({
            op:'room',id:seat.id,token:seat.token,protocol:room.game.FRAME_MAGIC,
            room:{code,host,phase,players,bots,surge,difficulty,address}
        }));
    }
}

function select(seat, msg) {
    if (seat.room.phase === 'map' && seat.id === seat.room.host) {
        if (validIndex(msg.difficulty,3)) seat.room.difficulty = msg.difficulty;
        if (typeof msg.bots === 'boolean') seat.room.bots = msg.bots;
        if (typeof msg.surge === 'boolean') seat.room.surge = msg.surge;
    }
    if (validIndex(msg.hero,4)) seat.hero = msg.hero;
    if (validIndex(msg.role,8)) seat.role = msg.role;
    seat.ready = false;
}

function newSeat(room, id, name) {
    const seat = {room,id,name,hero:id,role:id,bot:false,ws:null,ready:false,token:randomBytes(24).toString('base64url')};
    room.seats[id] = seat;
    return seat;
}

function takeControl(seat, ws) {
    const {room,id} = seat;
    // A refreshed tab may reclaim the seat before its old connection closes.
    if (seat.ws) {
        seat.ws.seat = null;
        seat.ws.close(4001, 'Session resumed');
    }
    ws.seat = seat;
    seat.ws = ws;
    seat.bot = false;
    resetInput(seat);
    room.host ??= id;
    if (room.sim) {
        const p = room.sim.v.players.find(p => p.id === id);
        p.bot = false;
        p.seq = -1;
    }
    broadcastRoom(room);
    if (room.sim) ws.send(room.game.encodeState(room.sim.view(), room.sim.enemies));
}

function resetInput(seat) {
    seat.command = null;
    seat.pending = [];
    seat.waitRelease = false;
}

// A delayed TCP batch can contain multiple distinct button presses. Keep
// those in order and acknowledge a sequence only when the sim consumes it.
function sampleInput(seat, msg) {
    const queue = seat.pending;
    const prev = queue.at(-1) || seat.command;
    if (!Number.isSafeInteger(msg.seq) || msg.seq < 0 || msg.seq <= (prev?.seq ?? -1)) return;
    const actions = [];
    if (Array.isArray(msg.actions)) {
        for (const a of msg.actions) {
            if (typeof a!=='string' || actions.includes(a)) continue;
            const match=VALID_ACTION.exec(a);
            if (!match) continue;
            if (match[1]!==undefined) {
                const offer=seat.room.game.SHOP[match[1]];
                if (!offer || (offer.gun!==undefined)!==(match[2]!==undefined)) continue;
            }
            actions.push(a);
        }
    }
    queue.push({
        seq:msg.seq, yaw:clamp(msg.yaw,1e6), pitch:clamp(msg.pitch,1.47),
        f:clamp(msg.f,1),r:clamp(msg.r,1),run:msg.run===true,
        jump:msg.jump===true, aim:msg.aim===true,
        fire:msg.fire===true, use:msg.use===true, actions
    });
    // Bound latency to one snapshot for continuous motion. Never skip an
    // action, jump, or the newest state (which can release a held button).
    if (queue.length > 3) {
        const i = queue.findIndex(c=>!c.jump && !c.actions.length);
        if (i >= 0 && i < queue.length-1) queue.splice(i,1);
        if (queue.length > 60) return seat.ws.close(1008,'Input backlog');
    }
    seat.receivedAt = performance.now();
}

function consumeInput(seat,p,now) {
    const next = seat.pending.shift();
    if (next) {
        p.seq = next.seq;
        if (!next.fire || next.actions.includes('fire')) seat.waitRelease = false;
        if (seat.waitRelease && !seat.room.game.GUNS[p.gun]?.auto) next.fire = false;
        seat.command = next;
        return next;
    }
    const cmd = seat.command, age = now-seat.receivedAt;
    if (cmd && age < 100) return cmd;
    // Stop firing after a stall. A held semi-auto must not register a new
    // press on the first packet back. A real button press includes 'fire'.
    if (cmd?.fire) seat.waitRelease = true;
    if (cmd && age < 350) return {...cmd,fire:false,aim:false};
    return {yaw:p.yaw,pitch:p.pitch,f:0,r:0,actions:[]};
}

function step(room, now) {
    const inputs = {};
    for (const p of room.sim.v.players) {
        if (!p.bot) inputs[p.id] = consumeInput(room.seats[p.id],p,now);
    }
    room.sim.step(inputs);
    for (const seat of room.seats) {
        if (seat?.command) {
            seat.command.jump = false;
            seat.command.actions.length = 0;
        }
    }
}

function pushState(room, stats, required = false) {
    let packet;
    for (const seat of room.seats) {
        if (!seat || !linked(seat)) continue;
        const ws = seat.ws;
        stats.peakQueue = Math.max(stats.peakQueue, ws.bufferedAmount);
        if (ws.bufferedAmount > 1024 * 1024) {
            stats.stalls++;
            ws.terminate();
            continue;
        }
        // Keep a slow peer at least one snapshot inside the simulation's
        // 320 ms event window. Healthy peers still receive every frame.
        if (!required && ws.bufferedAmount > 128 * 1024 && room.tick-seat.lastTick < 12) {
            stats.skipped++;
            continue;
        }
        // Every binary update is a complete baseline shared by the squad.
        packet ??= room.game.encodeState(room.sim.view(), room.sim.enemies);
        ws.send(packet);
        seat.lastTick = room.tick;
        stats.sent++;
        stats.bytes += packet.byteLength;
    }
}

function start(room, stats) {
    for (const seat of seated(room)) {
        resetInput(seat);
        seat.bot = !linked(seat);
    }
    const members = seated(room).map(({id,name,hero,role,bot}) => ({id,name,hero,role,bot}));
    const players = room.game.deployTeam(members,room.bots);
    for (const p of players) room.seats[p.id] ??= {...p,ready:true};
    room.sim = room.game.createSession(room.game.world, {
        players, difficulty:room.difficulty, surge:room.surge, seed:randomInt(1,0x100000000)
    });
    room.sim.v.match=randomBytes(8).toString('hex');
    room.phase = 'game';
    room.tick = 0;
    broadcastRoom(room);
    pushState(room, stats, true);
}

function lobby(room, phase) {
    room.phase = phase;
    room.sim = null;
    for (const p of seated(room)) {
        if (p.bot) room.seats[p.id] = null;
        else p.ready = false;
    }
}

// Room ownership is independent of the machine running the authoritative
// simulation. A room can change leaders without transferring its world state.
function createRooms(game) {
    const rooms = new Map();
    const stats = {ticks:0,sent:0,bytes:0,peakQueue:0,skipped:0,stalls:0,lateTicks:0};

    function enter(ws, msg, address) {
        if (ws.seat) return fail(ws,'请先退出当前房间');
        let room = rooms.get(msg.code);
        if (msg.op === 'resume') {
            const seat = room && seated(room).find(s => s.token && s.token === msg.token);
            if (!seat) return fail(ws,'房间已关闭或重连凭证失效');
            return takeControl(seat,ws);
        }
        const name = typeof msg.name === 'string' ? Array.from(
            msg.name.normalize().replace(/[\p{C}<>&"'`]/gu,'').trim()
        ).slice(0,12).join('') : '';
        if (!name) return fail(ws,'请填写昵称');
        if (msg.op === 'create') {
            if (rooms.size >= 8) return fail(ws,'本机房间已满');
            let code;
            do code = String(randomInt(100000,1000000)); while (rooms.has(code));
            room = {game,code,address,phase:'map',bots:true,surge:false,difficulty:0,host:0,seats:Array(4).fill(null)};
            rooms.set(code,room);
        } else if (!room) return fail(ws,'找不到房间，请核对地址和房间号');
        if (room.sim) return fail(ws,'该房间已经开战，请等待下一局');
        const id = room.seats.indexOf(null);
        if (id < 0) return fail(ws,'房间已满');
        const seat = newSeat(room,id,name);
        select(seat,msg);
        takeControl(seat,ws);
    }

    function detach(ws, leave = false) {
        const seat = ws.seat;
        if (!seat) return;
        const {room,id} = seat;
        ws.seat = seat.ws = null;
        seat.ready = false;
        resetInput(seat);
        seat.gone = performance.now();
        if (leave) seat.token = null;
        if (room.sim) {
            seat.bot = true;
            room.sim.v.players.find(p => p.id === id).bot = true;
        } else if (leave) room.seats[id] = null;
        const peers = seated(room);
        if (id === room.host) room.host = peers.find(linked)?.id;
        if (!peers.some(p => p.token)) return rooms.delete(room.code);
        if (room.host == null) room.emptySince = seat.gone;
        broadcastRoom(room);
    }

    function receive(ws, msg, address) {
        if (msg?.op === 'ping' && Number.isFinite(msg.t)) return ws.send(JSON.stringify({op:'pong',t:msg.t}));
        if (msg?.op === 'leave') return detach(ws,true);
        if (['create','join','resume'].includes(msg?.op)) return enter(ws,msg,address);
        const seat = ws.seat;
        if (!seat) return fail(ws,'请先进入房间');
        const {room} = seat;
        if (msg?.op === 'input') {
            if (room.phase === 'game') sampleInput(seat,msg);
            return;
        }
        if (msg?.op === 'select' && !room.sim) select(seat,msg);
        else if (msg?.op === 'ready' && room.phase === 'hero') seat.ready = !seat.ready;
        else if (seat.id !== room.host) return fail(ws,'仅房主可以更改对局');
        else if (msg?.op === 'advance' && room.phase === 'map') lobby(room,'hero');
        else if (msg?.op === 'back' && room.phase === 'hero') lobby(room,'map');
        else if (msg?.op === 'again' && room.phase === 'over') lobby(room,'hero');
        else if (msg?.op === 'start' && room.phase === 'hero') {
            if (seated(room).some(s => s !== seat && linked(s) && !s.ready)) return fail(ws,'还有队员未准备');
            return start(room,stats);
        } else return fail(ws,'当前阶段无法执行此操作');
        broadcastRoom(room);
    }

    function advance(now) {
        for (const room of rooms.values()) {
            if (room.phase !== 'game' || room.host == null) continue;
            const prev = room.sim.v.phase;
            step(room,now);
            stats.ticks++;
            const phase = room.sim.v.phase;
            if (phase === 'over') {
                room.phase = 'over';
                broadcastRoom(room);
            }
            room.tick++;
            if (prev !== phase || room.tick % 3 === 0) pushState(room,stats,prev !== phase);
        }
    }

    function prune(now) {
        for (const room of rooms.values()) {
            if (room.host == null) {
                if (now - room.emptySince > 120000) rooms.delete(room.code);
                continue;
            }
            if (room.sim) continue;
            let changed = false;
            for (const seat of seated(room)) {
                if (!seat.ws && now - seat.gone > 45000) {
                    room.seats[seat.id] = null;
                    changed = true;
                }
            }
            if (changed) broadcastRoom(room);
        }
    }

    return {receive,detach,advance,prune,stats};
}

module.exports = {createRooms};
