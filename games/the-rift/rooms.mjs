// The rooms of The Rift: passes messages between up to seven players of a room and knows nothing about the game. Used by server.mjs (Mac, home Wi-Fi) and by games/web/api/rooms.mjs (the internet).
// Most of the talk goes straight from player to player (direct.js); this is where they meet, and the way round for a pair that cannot connect.
import { WebSocketServer } from 'ws'
import { randomBytes } from 'node:crypto'
export const MAX = 7
/** AWAY: how long a broken line keeps its place, ms. HELD: bytes that may wait for one player. SLOW: with so much waiting, what may be lost (poses, pings) is lost. FLOOD: messages and bytes a second from one player; a full room played wholly through here stays under a tenth of it. */
const AWAY = 12000, HELD = 8e6, SLOW = 48e3, FLOOD = [3000, 24e6], ALL = (1 << MAX) - 1
/** Rooms: code → [socket or null] ×7. Number 0 is the one who made it and whose computer runs the match.
 *  epoch: the first letters of every key. A new epoch ends all rooms of the one before: their players are told so when they move to a new connection.
 *  moved: { old code: new code }: who comes by an old link gets into the new room.
 *  life: seconds a connection may live here (0: for ever); the player moves to a new one before that and keeps the place by its key. */
export function rooms(server, { allow = () => true, log = () => { }, life = 0, away = AWAY, held = HELD, flood = FLOOD, epoch = '', moved = {} } = {}) {
  const all = new Map(), wss = new WebSocketServer({ server, maxPayload: 8 << 20, perMessageDeflate: false, verifyClient: ({ req }) => allow(req.headers.origin ?? '', req) })
  const tell = (s, o) => s?.readyState === 1 && s.send('s' + JSON.stringify(o)), taken = (r, i) => r[i] || r.keys[i], later = (...a) => { const t = setTimeout(...a); t.unref(); return t }
  // v counts who came and who left: the players put it on what they say directly, so that nobody hears about a person before the person is there.
  const start = code => { const r = Array(MAX).fill(null); r.v = 0; r.info = { name: '', open: false, stage: 'lobby' }; r.keys = Array(MAX).fill(''); r.gone = Array(MAX).fill(null); r.mail = Array.from({ length: MAX }, () => []); r.size = Array(MAX).fill(0); r.slow = Array(MAX).fill(0); r.born = Array(MAX).fill(0) /* v when this one came: a place may change hands */; r.left = new Set(); all.set(code, r); return r }
  // Open rooms are shown to everyone who looks at the list; the others are found by their code only.
  const dead = new Map() /* rooms that ended a moment ago: who was away hears of it */, lookers = new Set(); let due = null; const list = () => [...all].filter(([, r]) => r.info.open && r[0]).map(([code, r]) => ({ code, name: r.info.name, stage: r.info.stage, n: r.filter(Boolean).length, of: MAX })), news = () => { if (lookers.size) due ??= later(() => { due = null; const L = 's' + JSON.stringify({ k: 'rooms', list: list() }); for (const s of lookers) if (s.readyState === 1) s.send(L) }, 120) }
  const out = (code, r, id, why = '') => {
    if (!taken(r, id)) return; clearTimeout(r.gone[id]); r[id] = r.gone[id] = null; r.keys[id] = ''; r.left.add(id); r.mail[id] = []; r.size[id] = 0; log(code, 'out', id, why); news()
    if (id === 0) { if (all.get(code) === r) all.delete(code); dead.set(code, r); later(() => dead.get(code) === r && dead.delete(code), 60000); r.forEach((x, i) => { clearTimeout(r.gone[i]); r.keys[i] = ''; r.mail[i] = []; r[i] = null; tell(x, { k: 'over' }); x?.close(4010, 'over') }) }
    else { note(code, r, id, { k: 'out', id, v: ++r.v }); if (all.get(code) === r && !r.keys.some(Boolean)) { clearTimeout(r.gone[0]); all.delete(code) } }
  }
  /** To one player. Who is changing connections finds it waiting. Nothing is lost silently: a player who cannot keep up at all is let go. */
  const post = (code, r, i, data, binary, loose) => {
    const x = r[i]; if (x?.readyState === 1) { const b = x.bufferedAmount; if (b > SLOW) { const t = Date.now(); if (t - r.slow[i] > 400) { r.slow[i] = t; const w = 's' + JSON.stringify({ k: 'slow', id: i, n: b }); r.forEach((y, j) => j !== i && y?.readyState === 1 && y.send(w)) } if (loose) return } if (b < held) return x.send(data, { binary }); return kick(code, r, i, 4005) }
    if (loose || !r.keys[i]) return; if ((r.size[i] += data.length) > held) return out(code, r, i, 'far behind'); r.mail[i].push([Buffer.from(data), binary])
  }
  const kick = (code, r, i, why) => { const x = r[i]; x.close(why); later(() => x.terminate(), 2000); out(code, r, i, why) }
  const note = (code, r, id, o) => { const d = Buffer.from('s' + JSON.stringify(o)); for (let i = 0; i < MAX; i++) if (i !== id && r.keys[i]) post(code, r, i, d, false) }
  wss.on('connection', (s, req) => {
    s.on('error', () => { }); let q; try { q = new URL(req.url, 'http://x').searchParams } catch { return s.terminate() } s.alive = true; s.on('pong', () => { s.alive = true }); s._socket?.setNoDelay?.(true); if (q.get('list') === '1') { s.on('message', () => s.close()); s.on('close', () => lookers.delete(s)); lookers.add(s); return tell(s, { k: 'rooms', list: list() }) }
    const asked = (q.get('room') ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6), code = Object.hasOwn(moved, asked) ? moved[asked] : asked, make = q.get('make') === '1', back = (q.get('back') ?? '').slice(0, 40), num = +(q.get('id') ?? -1); if (code.length < 4) return s.close(4000, 'bad'); let r = all.get(code), id
    const here = () => r.flatMap((x, i) => taken(r, i) && i !== id ? [i] : [])
    if (back) { // the same player on a new connection; on another machine of the same service the room is put together again from those who come
      if (!(Number.isInteger(num) && num >= 0 && num < MAX)) return s.close(4000, 'bad'); if (!back.startsWith(epoch)) { tell(s, { k: 'hi', id: num, back: true, life, v: 0, here: [] }); return later(() => num ? s.close(4005, 'moved') /* a guest comes in again by itself, by the same code */ : (tell(s, { k: 'over' }), s.close(4010, 'over')), 3000) } if (dead.has(code) && r?.keys[num] !== back) return s.close(4010, 'over'); if (!r) { if (all.size > 200) return s.close(4004, 'busy'); r = start(code); r.fresh = true; if (num) { const q = r; r.gone[0] = later(() => { q.keys[0] ||= '-'; out(code, q, 0) }, life * 1000 + AWAY) } /* the host moves at its own time; if it does not come, it is over */ } if (r.keys[num] && r.keys[num] !== back) return s.close(4003, 'taken'); id = num; clearTimeout(r.gone[id]); r.gone[id] = null; const first = !r.keys[id]; r.keys[id] = back; const was = r[id]; r[id] = s
      if (r.left.delete(id)) note(code, r, id, { k: 'in', id, v: r.born[id] = ++r.v }) /* they had been told that this one left */; else if (first) note(code, r, id, { k: 'seen', id }); tell(s, { k: 'hi', id, back: true, life, v: r.v, here: here() }); r.size[id] = 0; for (const [d, b] of r.mail[id].splice(0)) s.send(d, { binary: b }); tell(s, { k: 'all', v: r.v, fresh: !!r.fresh, here: here(), born: here().map(i => r.born[i]) }); if (was && was !== s) was.close(4007, 'moved') /* it goes after its last word, so the player hears all of it; after what waited: who is really here */; log(code, 'back', id); news()
    } else {
      if (make && r) return s.close(4003, 'taken'); if (!r) { if (!make) return s.close(4001, 'none'); if (all.size > 200) return s.close(4004, 'busy'); r = start(code) } id = r.findIndex((x, i) => !taken(r, i)); if (id < 0) return s.close(4002, 'full'); if (id === 0 && !make) return s.close(4001, 'none'); r[id] = s; r.left.delete(id); r.keys[id] = epoch + randomBytes(12).toString('hex')
      note(code, r, id, { k: 'in', id, v: r.born[id] = ++r.v }); tell(s, { k: 'hi', id, key: r.keys[id], life, v: r.v, here: here(), born: here().map(i => r.born[i]) }); log(code, 'in', id); news()
    }
    // The first byte says for whom: a number, * for all, @ and one more byte for a set of numbers (its bits), ~ and the same byte for what may be lost.
    // It is replaced by who sent it: a number, or a letter from A for what may be lost.
    let sec = 0, n = 0, size = 0; const key = r.keys[id]
    s.on('message', (data, binary) => {
      if (r.keys[id] !== key || !data.length) return /* a player who moves may still finish a word on the old line */; const t = Date.now() / 1000 | 0; if (t !== sec) { sec = t; n = size = 0 } size += data.length; if (++n > flood[0] || size > flood[1]) { log(code, 'flood', id); r[id] = s; return kick(code, r, id, 4006) }
      const c = data[0]; if (c === 115) { if (id === 0 && data.length < 400) try { const o = JSON.parse(data.subarray(1)); r.info = { name: String(o.name ?? '').replace(/[^\p{L}\p{N} _.-]/gu, '').slice(0, 14), open: o.open === true, stage: o.stage === 'match' ? 'match' : 'lobby' }; news() } catch { /* not for us */ } return }
      const loose = c === 126; let to = c === 42 ? ALL : c === 64 || loose ? data[1] & ALL : c >= 48 && c < 48 + MAX ? 1 << c - 48 : 0; if (c === 64 || loose) data = data.subarray(1); if (!(to &= ~(1 << id)) || !data.length) return
      data[0] = loose ? 65 + id : 48 + id; for (let i = 0; to; i++, to >>= 1) if (to & 1) post(code, r, i, data, binary, loose)
    })
    // Left on purpose: the place is free at once. A broken line: it is kept for a while.
    s.on('close', why => { if (r[id] !== s) return; if ((why === 1006 || why === 3999) && away) { r[id] = null; r.gone[id] = later(out, away, code, r, id, 'lost'); log(code, 'away', id, why); return } out(code, r, id, why) })
  })
  const beat = setInterval(() => { for (const s of wss.clients) { /* a page that builds a city may be silent for a while: only the third miss in a row counts */ s.missed = s.alive ? 0 : (s.missed ?? 0) + 1; if (s.missed > 2) { s.terminate(); continue } s.alive = false; s.ping() } }, 15000); beat.unref(); return { all, wss }
}
