// Straight lines between the players of a room: a pair that can connect talks without the server. The room server only introduces them (messages {k:'~'}) and stays the way round.
// The game never notices which way a word went. For each pair and side there is one stream of words, in order, none lost or doubled:
//   to the straight line:  "go" is said through the server, then all goes straight; the other side holds what came straight until it hears "go";
//   back to the server:    "off" is said through the server with how much was confirmed, and all that was not is told again after it; the other side skips what it has already.
// Two channels: a (in order, nothing lost) for words, b (whatever comes) for poses, pings and confirmations.
const HEAD = 9, PART = 16000, HIGH = 256e3, SLOW = 16e3, BEHIND = 64e3, EVERY = 2000, OPENS = 15000, SILENT = 8000, FULL = 8e6, WORD = 0, BYTES = 1, MORE = 4, LAST = 5, PING = 8, PONG = 9, GOT = 10
/** Seconds before the next try to connect. */
export const REST = [2, 6, 15, 40, 60, 60, 60, 60]
const utf = new TextEncoder(), plain = new TextDecoder(), now = () => performance.now(), middle = L => [...L].sort((a, b) => a - b)[L.length >> 1]
/** One word for the straight line: kind, how many came and left (v), number of the last pose (n), then the word itself. The same for every player. */
export function frame(d, v, n) { const text = typeof d === 'string', b = text ? utf.encode(d) : new Uint8Array(d), f = new Uint8Array(HEAD + b.length), w = new DataView(f.buffer); f[0] = text ? WORD : BYTES; w.setUint32(1, v); w.setUint32(5, n); f.set(b, HEAD); return f }
export class Direct {
  /** on: { far(o, ids, loose): a message through the server; again(frame, id): a word through the server; text(id, o), bytes(id, buffer) }
   *  stun: address of a STUN server or nothing. able: straight lines may be tried. */
  constructor(on, { stun, able = true } = {}) { this.on = on; this.stun = stun; this.able = able && typeof globalThis.RTCPeerConnection === 'function'; this.id = -1; this.v = 0; this.peers = new Map(); this.done = false; this.epoch = Date.now(); this.last = now(); this.timer = setInterval(() => this.beat(), EVERY); this.timer.unref?.() }
  enter(id, v = 0) { this.id = id; this.v = v }
  meet(id) {
    this.part(id); const p = { id, link: null, on: false, sent: [], acked: 0, from: { e: 0, got: 0, live: false }, hold: [], late: 0, skip: 0, slow: 0, slowAt: -1e9, n: 0, rtt: [], ms: null, tries: 0, timer: 0 }; this.peers.set(id, p)
    if (this.able && this.id < id) p.timer = setTimeout(() => this.call(p), 50) /* the smaller number calls, the other answers: two calls never cross */; setTimeout(() => this.peers.get(id) === p && !this.done && !p.on && this.ask([id]), 300)
  }
  part(id) { const p = this.peers.get(id); if (!p) return; this.peers.delete(id); clearTimeout(p.timer); clearTimeout(p.late); this.shut(p) }
  close() { this.done = true; clearInterval(this.timer); for (const id of [...this.peers.keys()]) this.part(id) }
  /** Somebody came or left, as the server told it. */
  known(v) { if (v > this.v) { this.v = v; for (const p of this.peers.values()) this.drain(p) } }
  ping(id) { return this.peers.get(id)?.ms ?? null }
  direct(id) { return !!this.peers.get(id)?.on }
  /** Bytes that still wait here for this player, or, on the way round, at the server, as it said a moment ago. */
  behind(id) { const p = this.peers.get(id); return !p ? 0 : p.on ? p.link.size + p.link.a.bufferedAmount : now() - p.slowAt < 1500 ? p.slow : 0 }
  slow(id, n) { const p = this.peers.get(id); if (p) { p.slow = n; p.slowAt = now() } }
  // ---- to connect ----
  link(p, e) {
    const pc = new globalThis.RTCPeerConnection({ iceServers: this.stun ? [{ urls: this.stun }] : [] }), a = pc.createDataChannel('a', { negotiated: true, id: 0 }), b = pc.createDataChannel('b', { negotiated: true, id: 1, ordered: false, maxRetransmits: 0 })
    const l = p.link = { e, pc, a, b, early: [], out: [], size: 0, cut: 0, part: [], wait: 0, since: 0, unsaid: [0, 0], heard: now() }, mine = () => p.link === l && !this.done; a.binaryType = b.binaryType = 'arraybuffer'; a.bufferedAmountLowThreshold = HIGH / 4
    pc.onicecandidate = c => { if (c.candidate && mine()) this.on.far({ k: '~', e, ice: c.candidate.toJSON?.() ?? c.candidate }, [p.id]) }
    pc.onconnectionstatechange = () => { const s = pc.connectionState; if (mine() && (s === 'failed' || s === 'closed' || s === 'disconnected' && l.since)) this.drop(p) }
    a.onopen = b.onopen = () => { if (mine() && !l.since && a.readyState === 'open' && b.readyState === 'open') this.go(p) }; a.onclose = b.onclose = () => { if (mine()) this.drop(p) }; a.onbufferedamountlow = () => { if (mine()) this.pump(p) }
    a.onmessage = m => { if (mine()) this.hear(p, l, m.data, false) }; b.onmessage = m => { if (mine()) this.hear(p, l, m.data, true) }; clearTimeout(p.timer); p.timer = setTimeout(() => { if (mine() && !l.since) this.drop(p) }, OPENS); return l
  }
  async call(p) { if (this.done || p.link || this.peers.get(p.id) !== p) return; let l; try { l = this.link(p, ++this.epoch); await l.pc.setLocalDescription(await l.pc.createOffer()); if (p.link === l) this.on.far({ k: '~', e: l.e, sdp: l.pc.localDescription.toJSON?.() ?? l.pc.localDescription }, [p.id]) } catch (e) { console.info('direct', e.message); if (l && p.link === l) this.drop(p) } }
  /** What the players' computers say to each other through the server. */
  async signal(id, o) {
    const p = this.peers.get(id); if (!p || this.done) return
    if (Number.isFinite(o.i)) return this.on.far({ k: '~', o: o.i }, [id], true); if (Number.isFinite(o.o)) { if (!p.on) this.took(p, o.o); return }
    if (o.go) { p.from = { e: o.go, got: 0, live: true }; return this.drain(p) }
    if (o.off) { if (p.link?.e === o.off) this.drop(p); p.skip = p.from.e === o.off && Number.isInteger(o.ack) ? Math.max(0, p.from.got - o.ack) : 0; p.from.live = false; return }
    if (!this.able || !Number.isFinite(o.e)) return; let l = p.link
    try {
      if (o.sdp && ['offer', 'answer'].includes(o.sdp.type) && typeof o.sdp.sdp === 'string' && o.sdp.sdp.length < 2e4) {
        if (o.sdp.type === 'offer') { if (this.id < id || l?.e === o.e) return; if (l) this.drop(p); l = this.link(p, o.e) } else if (l?.e !== o.e || l.pc.signalingState !== 'have-local-offer') return
        await l.pc.setRemoteDescription(o.sdp); l.ready = true; for (const c of l.early.splice(0)) await l.pc.addIceCandidate(c); if (o.sdp.type === 'offer') { await l.pc.setLocalDescription(await l.pc.createAnswer()); if (p.link === l) this.on.far({ k: '~', e: l.e, sdp: l.pc.localDescription.toJSON?.() ?? l.pc.localDescription }, [id]) }
      } else if (o.ice && typeof o.ice.candidate === 'string' && l?.e === o.e) { if (l.ready) await l.pc.addIceCandidate(o.ice); else if (l.early.length < 40) l.early.push(o.ice) }
    } catch (e) { if (p.link === l && l) console.info('direct', e.message) }
  }
  go(p) { const l = p.link; l.since = l.heard = now(); clearTimeout(p.timer); this.on.far({ k: '~', go: l.e }, [p.id]); p.on = true; p.sent = []; p.acked = 0; p.rtt = []; this.control(p, PING, now()) }
  shut(p) { const l = p.link; p.link = null; p.on = false; p.hold = []; if (l) { for (const x of [l.a, l.b]) x.onopen = x.onclose = x.onmessage = x.onbufferedamountlow = null; l.pc.onicecandidate = l.pc.onconnectionstatechange = null; try { l.pc.close() } catch { /* closed already */ } } return l }
  /** The straight line is no more: what was not confirmed goes through the server, and a new try comes later. */
  drop(p) {
    const was = p.on, l = this.shut(p), again = p.sent; p.sent = []; p.rtt = []; if (!l || this.done) return; clearTimeout(p.timer); if (p.from.e === l.e) p.from.live = false; this.on.far({ k: '~', off: l.e, ...(was ? { ack: p.acked } : {}) }, [p.id]); for (const f of again) this.on.again(f, p.id)
    if (l.since && now() - l.since > 60000) p.tries = 0; if (this.able && this.id < p.id && p.tries < REST.length) p.timer = setTimeout(() => this.call(p), REST[p.tries++] * 1000)
  }
  // ---- to say ----
  /** One word to one player; false: it must go through the server. loose: a pose may be lost, bytes are left out for who is behind. */
  send(id, f, loose) {
    const p = this.peers.get(id); if (!p?.on) return false; const l = p.link
    if (loose && f[0] === BYTES) { if (l.size + l.a.bufferedAmount > BEHIND) return true } else if (loose) { if (l.b.readyState === 'open' && l.b.bufferedAmount < SLOW) try { l.b.send(f) } catch { /* the next one */ } return true }
    p.sent.push(f); l.out.push(f); l.size += f.length; if (l.size > FULL) this.drop(p); else this.pump(p); return true
  }
  pump(p) {
    const l = p.link; if (!l) return
    try {
      while (l.out.length && l.a.bufferedAmount < HIGH) {
        const f = l.out[0]; if (f.length <= PART) l.a.send(f); else { const end = Math.min(f.length, l.cut + PART), q = new Uint8Array(end - l.cut + 1); q[0] = end < f.length ? MORE : LAST; q.set(f.subarray(l.cut, end), 1); l.a.send(q); l.cut = end; if (end < f.length) continue; l.cut = 0 }
        l.out.shift(); l.size -= f.length
      }
    } catch { this.drop(p) }
  }
  control(p, kind, t = 0) { const l = p.link, f = new Uint8Array(13), w = new DataView(f.buffer); f[0] = kind; w.setFloat64(1, t); w.setUint32(9, p.from.e === l.e ? p.from.got : 0); l.unsaid = [0, 0]; try { l.b.send(f) } catch { /* the next one */ } }
  // ---- to hear ----
  hear(p, l, data, loose) {
    if (typeof data === 'string' || !data.byteLength) return; let f = new Uint8Array(data); l.heard = now(); const c = f[0]
    if (c >= PING) { if (f.length < 13) return; const w = new DataView(data), t = w.getFloat64(1); this.confirmed(p, w.getUint32(9)); if (c === PING) this.control(p, PONG, t); else if (c === PONG && p.on) this.took(p, t); return }
    if (c === MORE || c === LAST) { if (loose) return; l.part.push(f.subarray(1)); l.wait += f.length; if (l.wait > FULL) return this.drop(p); if (c === MORE) return; const L = l.part.splice(0); f = new Uint8Array(L.reduce((n, x) => n + x.length, 0)); let at = 0; for (const x of L) { f.set(x, at); at += x.length } l.wait -= f.length + L.length }
    if (f.length < HEAD) return; const w = new DataView(f.buffer, f.byteOffset), m = { f, v: w.getUint32(1), n: w.getUint32(5) }
    if (loose) { if (p.from.live && p.from.e === l.e && !p.hold.length && m.v <= this.v && this.fresh(p.id, m.n)) this.tell(p, f); return } p.hold.push(m); if ((l.wait += f.length) > FULL) return this.drop(p) /* nobody means so much to wait */; this.drain(p)
  }
  /** Say to the game what is due. Somebody the word may be about is not here yet: wait for the server a little. */
  drain(p) {
    while (p.hold.length && p.from.live && p.link && p.from.e === p.link.e) {
      const l = p.link, m = p.hold[0]; if (m.v > this.v) { p.late ||= setTimeout(() => { p.late = 0; this.known(m.v) }, 2000); return }
      p.hold.shift(); l.wait -= m.f.length; p.from.got++; p.n = Math.max(p.n, m.n); l.unsaid[0]++; l.unsaid[1] += m.f.length; if (l.unsaid[0] >= 32 || l.unsaid[1] > 128e3) this.control(p, GOT); this.tell(p, m.f)
    }
  }
  tell(p, f) { try { if (f[0] === WORD) this.on.text(p.id, JSON.parse(plain.decode(f.subarray(HEAD)))); else this.on.bytes(p.id, f.slice(HEAD).buffer) } catch (e) { console.error(e) } }
  confirmed(p, got) { const k = Math.min(got - p.acked, p.sent.length); if (p.on && k > 0) { p.sent.splice(0, k); p.acked += k } }
  /** A pose number: is it newer than all before? */
  fresh(id, n) { const p = this.peers.get(id); if (!p || !(n > p.n)) return false; p.n = n; return true }
  /** The server brought a word from this player: true when it had come straight already. */
  had(id) { const p = this.peers.get(id); if (!p?.skip) return false; p.skip--; return true }
  // ---- the time there and back ----
  took(p, t) { const ms = now() - t; if (!(ms >= 0 && ms < 60000)) return; p.rtt.push(ms); if (p.rtt.length > 5) p.rtt.shift(); p.ms = Math.round(middle(p.rtt)) }
  ask(ids) { this.on.far({ k: '~', i: now() }, ids, true) }
  beat() { const t = now(), slept = t - this.last > EVERY * 2.5, far = []; this.last = t; for (const p of [...this.peers.values()]) { if (p.on) { if (slept) p.link.heard = t; else if (t - p.link.heard > SILENT) { this.drop(p); continue } this.control(p, PING, t) } else far.push(p.id) } if (far.length) this.ask(far) }
}
