// The line to the room: who is here, what they said. The game decides what the words mean.
// Words go straight from player to player where the two can connect (direct.js), else through the room server. The game does not see the difference.
import { Direct, frame } from './direct.js'
/** How many may be in one room; the same number as in rooms.mjs. */
export const MOST = 7
const WHY = { 4001: 'There is no such room. Check the code, or ask for a new link.', 4002: 'This room is full: seven players at most.', 4003: 'This code is taken. Try again.', 4004: 'Too many rooms right now. Try later.', 4000: 'A room code has 4 to 6 letters.', 4005: 'Your connection is too slow for this match.', 4006: 'The room server closed the line: too many messages.', 4010: 'The host left. The match is over.' }
export const code = () => [...crypto.getRandomValues(new Uint8Array(4))].map(x => 'ABCDEFGHJKLMNPQRSTUVWXYZ'[x % 24]).join('')
const WEB = import.meta.env?.VITE_ROOMS // set when the page is built for the internet
export const online = !!WEB, STUN = WEB ? ['stun:stun.cloudflare.com:3478', 'stun:stun.l.google.com:19302'] : null // over the internet each side must learn its own outer address; at home nobody outside is asked
/** Another room server may be named in the address only at home and only for this computer or the same network: a link must not be able to send voices and words to a stranger. */
const named = () => { if (WEB) return null; try { const s = new URLSearchParams(location.search).get('rooms'), h = s && new URL(s).hostname; return h && (h === location.hostname || /^(localhost|127\.\d+\.\d+\.\d+|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+)$/.test(h)) ? s : null } catch { return null } }
export const place = () => named() ?? (WEB ? `wss://${location.host}${WEB}` : location.protocol === 'https:' ? `wss://${location.host}` : `ws://${location.hostname}:5188`)
/** The open rooms, told again at every change. Comes back by itself when the server does. */
export function watch(on) { let s, t, done = false, lost = 0; const go = () => { if (done) return; s = new WebSocket(place() + '?list=1'); s.onmessage = e => { lost = 0; try { on(JSON.parse(e.data.slice(1)).list) } catch { /* not a list */ } }; s.onerror = () => { }; s.onclose = () => { if (done) return; if (lost++) on(null); t = setTimeout(go, lost > 1 ? 2500 : 50) } }; go(); return () => { done = true; clearTimeout(t); s?.close() } }
/** on: { hi(id, here), in(id), out(id), over(why, again: coming in anew by the same code makes sense), text(from, object), bytes(from, buffer, offset) }
 *  A server may let a connection live only so long (`life`): then the player moves to a new one in time, and nothing is lost or told twice. A broken line is mended the same way.
 *  → say(object, to), give(buffer, to), tell(object to the server), behind(id): bytes that wait for this player, ping(id): ms there and back or null, direct(id): straight or through the server. */
export function connect(room, make, on) {
  const SENT = 6e6, GRACE = 15000; let s, key = '', id = 0, open = false, done = false, moving = false, timer, tries = 0, wait = [], held = 0, next = null; const early = [] // what new lines brought before the old one was heard to the end
  /** A line that is only being made cannot say goodbye: let it come first. */
  const shut = x => { if (!x) return; if (x.readyState === 0) { x.onmessage = x.onclose = null; x.onopen = () => x.close() } else x.close() }
  const end = (why, again = false) => { if (done) return; leave(); on.over(why, again) }, down = WEB ? 'The room server does not answer. Try again in a minute.' : 'The room server is not running. Start it with: npm run rift'
  const D = new Direct({ far: (o, ids, loose) => way(JSON.stringify(o), ids.reduce((m, i) => m | 1 << i, 0), loose), again: (f, i) => way(f[0] ? f.slice(9) : new TextDecoder().decode(f.subarray(9)), 1 << i), text: (i, o) => { if (!done) on.text(i, o) }, bytes: (i, b) => { if (!done) on.bytes(i, b) } }, { stun: STUN, able: new URLSearchParams(globalThis.location?.search).get('direct') !== '0' })
  // Who is here: D.peers. After a broken line the server says it again, and what was missed is made good.
  const missing = new Set(), born = new Map(); let grace
  const came = (i, anew) => { if (i === id || done) return; missing.delete(i); if (D.peers.has(i)) { if (!anew) return; went(i); if (done) return } D.meet(i); on.in(i) }, went = i => { missing.delete(i); if (!D.peers.has(i) || done) return; if (i === 0) return end(WHY[4010]); D.part(i); on.out(i) }
  /** fresh: the server does not remember this room (another machine of the service); the others may still be on their way: they get GRACE ms, and longer while a straight line to them lives. */
  const check = o => { missing.clear(); clearTimeout(grace); o.here.forEach((i, k) => { came(i, !o.fresh && born.get(i) !== o.born[k]); born.set(i, o.born[k]) }); for (const i of [...D.peers.keys()]) if (!o.here.includes(i)) { if (o.fresh) missing.add(i); else went(i) } if (missing.size) grace = setTimeout(gone, GRACE) }, gone = () => { for (const i of [...missing]) if (!D.direct(i)) went(i); if (missing.size && !done) grace = setTimeout(gone, GRACE) }
  let sets = false, posed = 0 // sets: the server can pass a word to some of the players, and knows what may be lost
  const take = d => {
    if (done) return; if (typeof d !== 'string') { const c = new Uint8Array(d, 0, 1)[0]; if (c >= 65) return on.bytes(c - 65, d.slice(1)); return D.had(c - 48) || on.bytes(c - 48, d.slice(1)) }
    const c = d.charCodeAt(0), o = JSON.parse(d.slice(1)); if (c === 115) { if (o.k === 'over') return end(WHY[4010]); if (o.k === 'slow') return D.slow(o.id, o.n); if (o.k === 'in') { born.set(o.id, o.v); came(o.id, true) } else if (o.k === 'seen') came(o.id); else if (o.k === 'out') went(o.id); else if (o.k === 'all') check(o); if (o.v && !done) D.known(o.v); return }
    const from = c < 65 ? c - 48 : c - 65; if (o.k === '~') return D.signal(from, o); if (c >= 65) return D.fresh(from, o.n) && on.text(from, o); if (D.had(from)) return; if (o.k === 'p') D.fresh(from, o.n); on.text(from, o)
  }
  const send = d => { if (!done && !moving && s.readyState === 1) return s.send(d); if (done || !open) return; if (held > SENT) return end(WHY[4005], true) /* never lose a word in silence: the worlds would differ for good */; wait.push(d); held += d.length ?? d.byteLength }, flush = () => { moving = false; const L = wait; wait = []; held = 0; for (const d of L) s.send(d) }
  /** Through the server: to all ('*') or to a set of players (bits). loose: may be lost, so it never waits. */
  function way(d, to, loose) {
    if (loose && (moving || s.readyState !== 1 || s.bufferedAmount > 48e3)) return; const text = typeof d === 'string', put = h => { if (text) return send(String.fromCharCode(...h) + d); const x = new Uint8Array(d), b = new Uint8Array(x.length + h.length); b.set(h); b.set(x, h.length); send(b) }
    if (to === '*' && !(loose && sets)) return put([42]); if (sets) return put([loose ? 126 : 64, to === '*' ? (1 << MOST) - 1 : to]); for (let i = 0; i < MOST; i++) if (to >> i & 1) put([48 + i])
  }
  function pass(d, to, loose) {
    let f, far = 0, near = false; for (const i of to === '*' ? [...D.peers.keys()] : [+to]) if (D.direct(i) && D.send(i, f ??= frame(d, D.v, posed), loose)) near = true; else far |= 1 << i
    if (to === '*' && !near) way(d, '*', loose); else if (far) way(d, far, loose)
  }
  // A pose replaces the one before it, so it may be lost; but a press, a turn of the wheel and a blow are told once and must come.
  const say = (o, to = '*') => { if (done || !open) return; if (typeof o === 'string') return pass(o, to); let loose = false; if (o.k === 'p' && Array.isArray(o.a)) { o = { ...o, n: ++posed }; loose = sets && !(o.a[11] || o.a[12] || o.a[14]) } pass(JSON.stringify(o), to, loose) }
  const soon = life => { clearTimeout(timer); if (life) timer = setTimeout(move, life * 1000 * (.72 + Math.random() * .08)) }
  /** A second connection first; then the server closes the old one after its last word (4007). What comes on the new one in the meantime waits, so the order stays. */
  function move() {
    if (done) return; shut(next); const old = s, alive = old.readyState === 1, n = new WebSocket(`${place()}?room=${room}&back=${key}&id=${id}`); next = n; n.binaryType = 'arraybuffer'; let mine = false, clear = !alive, life = 0, last
    const swap = () => { if (!mine || !clear || done || s === n || n.readyState !== 1) return; clearTimeout(last); s = n; next = null; n.onmessage = e => take(e.data); n.onclose = lost; tries = 0; for (const d of early.splice(0)) take(d); if (done) return; flush(); soon(life) }, free = () => { clear = true; swap() }, soonFree = () => { clearTimeout(last); last = setTimeout(() => { old.close(); free() }, 1500) } /* silent for so long: it will say no more */
    if (alive) { old.onclose = e => WHY[e.code] ? bye(e.code) : free(); old.onmessage = e => { if (clear) return; take(e.data); if (mine) soonFree() } }
    n.onmessage = e => { if (mine) return early.push(e.data); const o = JSON.parse(e.data.slice(1)); life = o.life; sets = o.v != null; mine = moving = true; if (clear || old.readyState > 2) return free(); soonFree(); if (!sets) old.close() /* a server of before does not close it */ }
    n.onerror = () => { }; n.onclose = e => { clearTimeout(last); if (done || s === n) return; if (next === n) next = null; if (WHY[e.code] && !alive) return bye(e.code); if (old.readyState !== 1) return again(); old.onclose = lost; if (mine) return again(); clearTimeout(timer); timer = setTimeout(move, 4000) }
  }
  const bye = c => end(c === 4003 && open ? 'You were away too long, and your place was taken.' : WHY[c], c === 4005), again = () => { if (done) return; moving = true; if (++tries > 8) return end('The connection is lost.'); clearTimeout(timer); timer = setTimeout(move, Math.min(2000, 150 * tries * tries)) }
  const lost = e => { if (done) return; if (WHY[e.code]) return bye(e.code); if (!open) return end(down); again() }
  const first = n => { s = new WebSocket(`${place()}?room=${room}${make ? '&make=1' : ''}`); s.binaryType = 'arraybuffer'; s.onerror = () => { }; s.onclose = e => e.code === 4001 && WEB && n < 3 && !done ? setTimeout(first, 500, n + 1) : lost(e); s.onmessage = e => { if (open) return take(e.data); const o = JSON.parse(e.data.slice(1)); if (o.k !== 'hi') return; open = true; key = o.key; id = o.id; soon(o.life); sets = o.v != null; D.able &&= sets; D.enter(o.id, o.v); o.here.forEach((i, k) => { D.meet(i); born.set(i, o.born?.[k]) }); on.hi(o.id, o.here) } }; first(0)
  function leave() { done = true; clearTimeout(timer); clearTimeout(grace); D.close(); shut(s); shut(next) } globalThis.addEventListener?.('pagehide', leave, { once: true }) // a closed tab leaves at once and does not hold its place
  return { room, tell: o => send('s' + JSON.stringify(o)), get alive() { return s.readyState === 1 }, behind: id => D.behind(id) + (D.direct(id) ? 0 : s.bufferedAmount + held), get late() { let m = 0; for (const i of D.peers.keys()) m = Math.max(m, this.behind(i)); return m }, say, /** loose: old at once, like the places of flying stones; who is behind does not get it */ give(buf, to = '*', loose = false) { if (!done && open) pass(buf, to, loose) }, ping: id => D.ping(id), direct: id => D.direct(id), leave, move, cut() { s.onclose = null; const x = s; x.close(3999); lost({ code: 1006 }) /* for tests: as if the network broke */ }, snap(id) { const p = D.peers.get(id); if (p) D.drop(p) /* for tests: as if the straight line broke */ }, get pairs() { return [...D.peers.values()].map(p => ({ id: p.id, on: p.on, tries: p.tries, unsaid: p.sent.length, waits: p.hold.length, skip: p.skip, behind: D.behind(p.id), v: D.v })) } }
}
