// node games/the-rift/test/direct.test.mjs : the straight lines between players, with made-up channels (no browser): nothing lost, doubled or out of order while lines come and go
import test, { after } from 'node:test'; import assert from 'node:assert/strict'; import { createServer } from 'node:http'; import WebSocket from 'ws'; import { rooms, MAX } from '../rooms.mjs'
const wait = ms => new Promise(r => setTimeout(r, ms)), rnd = (a, b) => a + Math.random() * (b - a)
/** A made-up RTCPeerConnection: two of them find each other by the number in the offer. Closing loses what is on the way, as a real one does. */
const all = new Map(); let count = 0, blocked = false, jam = false
class Channel {
  constructor(pc, o) { this.pc = pc; this.o = o; this.readyState = 'connecting'; this.bufferedAmount = 0; this.line = []; this.at = 0 } get twin() { return this.pc.twin?.ch[this.o.id] }
  send(d) {
    if (this.readyState !== 'open') throw new Error('not open'); const b = d.buffer.slice(d.byteOffset, d.byteOffset + d.byteLength), loose = this.o.ordered === false, t = performance.now(); assert.ok(b.byteLength <= 16001, 'too long'); if (loose && (jam || Math.random() < .1)) return; this.bufferedAmount += b.byteLength; if (jam) return
    const at = loose ? t + rnd(1, 25) : this.at = Math.max(this.at, t + rnd(1, 12)), come = x => { const q = this.twin; if (this.pc.shut || this.pc.cut || !q) return; if (q.readyState === 'connecting') (q.early ??= []).push(x); else if (q.readyState === 'open') q.onmessage?.({ data: x }) }; if (!loose) this.line.push(b)
    setTimeout(() => { this.bufferedAmount -= b.byteLength; come(loose ? b : this.line.shift()); if (this.bufferedAmount < 7e4) this.onbufferedamountlow?.() }, at - t)
  }
}
class Fake {
  constructor() { this.n = ++count; all.set(this.n, this); this.ch = {}; this.connectionState = 'new'; this.signalingState = 'stable' }
  createDataChannel(name, o) { return this.ch[o.id] = new Channel(this, o) } async createOffer() { return { type: 'offer', sdp: String(this.n) } } async createAnswer() { return { type: 'answer', sdp: String(this.n) } }
  async setLocalDescription(d) { await wait(1); this.localDescription = d; this.signalingState = d.type === 'offer' ? 'have-local-offer' : 'stable'; this.onicecandidate?.({ candidate: { candidate: 'x' + this.n } }) }
  async setRemoteDescription(d) { await wait(1); this.twin = all.get(+d.sdp); if (d.type !== 'answer') return; this.signalingState = 'stable'; this.twin.twin = this; if (!blocked) for (const p of [this, this.twin]) setTimeout(() => { if (p.shut || p.twin.shut) return; p.connectionState = 'connected'; for (const c of Object.values(p.ch)) c.readyState = 'open'; for (const c of Object.values(p.ch)) { c.onopen?.(); for (const x of c.early?.splice(0) ?? []) c.onmessage?.({ data: x }) } }, rnd(1, 20)) }
  async addIceCandidate(c) { assert.ok(this.twin, 'a candidate before the offer'); assert.match(c.candidate, /^x/) }
  close() { this.shut = true; this.connectionState = 'closed'; for (const c of Object.values(this.ch)) c.readyState = 'closed'; const t = this.twin; if (t && !t.shut && !this.cut) setTimeout(() => { for (const c of Object.values(t.ch)) { c.readyState = 'closed'; c.onclose?.() } }, 5) }
  /** the cable is out: nothing comes any more, and after a while the browser notices */
  static unplug() { for (const p of all.values()) if (!p.shut) { p.cut = true; setTimeout(() => { p.connectionState = 'disconnected'; p.onconnectionstatechange?.() }, rnd(30, 60)) } }
}
globalThis.RTCPeerConnection = Fake; globalThis.WebSocket = WebSocket; globalThis.location = { search: '' }; const { connect, MOST } = await import('../net.js'), { Direct, frame, REST } = await import('../direct.js'); REST.length = 0; for (let i = 0; i < 1000; i++) REST.push(.03)
const lines = [], room = async (n, o = {}) => {
  const srv = createServer((q, a) => a.end()), R = rooms(srv, o); await new Promise(r => srv.listen(0, '127.0.0.1', r)); location.search = `?rooms=ws://127.0.0.1:${srv.address().port}/`; const L = [], got = [], over = [], r = { L, got, over, R, srv, heard: 0 }; R.wss.on('connection', s => s.on('message', () => r.heard++))
  for (let i = 0; i < n; i++) { got[i] = Array.from({ length: n }, () => ({ words: [], poses: [], clicks: [] })); await new Promise(ok => { L[i] = connect('WXYZ', !i, { hi: ok, in() { }, out: x => over.push('out' + x), over: w => over.push(w), text: (f, o) => { const g = got[i][f]; if (o.k === 'p') { g.poses.push([o.a[0], o.a[11]]); if (o.a[11]) g.clicks.push(o.a[11]) } else g.words.push(o.w) }, bytes: (f, b) => { const a = new Uint32Array(b); assert.equal(a[a.length - 1], a[0]); got[i][f].words.push(a[0]) } }); lines.push(L[i]) }) } return r
}
after(() => { for (const l of lines) l.leave(); setTimeout(() => process.exit(), 1500).unref() })
const pose = (n, click = 0) => ({ k: 'p', a: [n, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, click, 0, 0, 0, 0] }), until = async (f, ms = 4000) => { for (const t = Date.now(); !f() && Date.now() - t < ms;) await wait(10); return f() }, upTo = n => Array.from({ length: n }, (_, i) => i + 1)
const pairs = L => L.flatMap((l, i) => L.flatMap((_, j) => i === j ? [] : [[l, j]])), any = L => { const P = pairs(L); return P[Math.random() * P.length | 0] }
test('the number of players is the same on both sides', () => assert.equal(MOST, MAX))
test('seven connect straight, the server is nearly idle, the time is measured', async () => {
  const r = await room(7), { L, got } = r; assert.ok(await until(() => pairs(L).every(([l, j]) => l.direct(j)))); assert.equal(L[0].direct(0), false); assert.equal(L[0].ping(0), null); await wait(350); r.heard = 0
  for (let n = 1; n <= 60; n++) { for (const l of L) l.say(pose(n)); L[0].give(new Uint32Array(200).fill(n).buffer); await wait(10) } await wait(200); assert.ok(r.heard < 5, 'the server heard ' + r.heard)
  for (let j = 1; j < 7; j++) { assert.deepEqual(got[j][0].words, upTo(60)); assert.ok(got[j][0].poses.length > 8) } await until(() => pairs(L).every(([l, j]) => l.ping(j) != null), 9000); assert.ok(pairs(L).every(([l, j]) => l.ping(j) > 0 && l.ping(j) < 200), JSON.stringify(pairs(L).map(([l, j]) => l.ping(j)))); assert.deepEqual(r.over, []); L[0].leave(); r.srv.close()
})
const storm = async (o, n, ms, trouble) => {
  const r = await room(n, o), { L, got } = r, t = Date.now(); let w = 0, c = 0, straight = 0, round = 0
  while (Date.now() - t < ms) { w++; if (w % 5 === 0) c++; for (const l of L) { if (w % 40 === 0) l.give(new Uint32Array(30000).fill(w).buffer); else if (w % 3) l.say({ k: 'w', w }); else l.give(new Uint32Array([w]).buffer); l.say(pose(w, w % 5 ? 0 : w)) } for (const [l, j] of pairs(L)) l.direct(j) ? straight++ : round++; trouble(L, w); await wait(4) }
  await until(() => got.every((g, i) => g.every((x, f) => i === f || x.words.length >= w && x.clicks.length >= c)), 5000); await wait(150)
  for (const [i, g] of got.entries()) for (const [f, x] of g.entries()) if (i !== f) { assert.deepEqual(x.words, upTo(w), `${f} → ${i}`); assert.deepEqual(x.clicks, upTo(c).map(n => n * 5)); let top = 0; for (const [n, click] of x.poses) { assert.ok(n > top || click, 'an old pose'); top = Math.max(top, n) } }
  assert.deepEqual(r.over, []); assert.ok(straight && round, `${straight} ${round}`); console.log(`  ${w} words each way; straight ${straight}, round ${round}`); for (const l of L) l.leave(); r.srv.close()
}
test('lines break and come back all the time: every word once and in order', () => storm({}, 3, 4000, (L, w) => { if (w % 23 === 0) { const [l, j] = any(L); l.snap(j) } }))
test('the cable is pulled again and again', () => storm({}, 3, 3000, (L, w) => { if (w % 90 === 0) Fake.unplug() }))
test('and the server line is changed at the same time', () => storm({ life: 1 }, 3, 4000, (L, w) => { if (w % 31 === 0) { const [l, j] = any(L); l.snap(j) } }))
test('a pair that cannot connect goes through the server', async () => {
  blocked = true; const r = await room(2), { L, got } = r; await wait(200); for (const n of upTo(50)) { L[0].say({ k: 'w', w: n }); L[0].say(pose(n)); await wait(2) } await until(() => got[1][0].words.length === 50); assert.deepEqual(got[1][0].words, upTo(50)); assert.equal(got[1][0].poses.length, 50); assert.equal(L[0].direct(1), false); await wait(400); assert.ok(L[0].ping(1) != null && L[0].ping(1) < 100); blocked = false; L[0].leave(); r.srv.close()
})
test('who is behind: it is seen, what is loose is left out, words are kept', async () => {
  const r = await room(2), { L, got } = r; await until(() => L[0].direct(1) && L[1].direct(0)); await wait(60); assert.equal(L[0].behind(1), 0); jam = true; for (const n of upTo(20)) L[0].give(new Uint32Array(20000).fill(n).buffer); const b = L[0].behind(1); assert.ok(b >= 1.6e6 && b < 1.7e6, 'behind ' + b); assert.equal(L[0].late, b)
  L[0].give(new Uint32Array([99]).buffer, '*', true); assert.equal(L[0].behind(1), b); jam = false; L[0].snap(1); await until(() => got[1][0].words.length >= 20); await wait(50); assert.deepEqual(got[1][0].words, upTo(20)); L[0].leave(); r.srv.close()
})
test('nobody hears about a person before the person is there; an old pose is dropped', async () => {
  const said = [], D = new Direct({ far() { }, again() { }, text: (i, o) => said.push(o.w ?? 'p' + o.n), bytes() { } }, {}); D.enter(1, 1); D.meet(0); await D.signal(0, { k: '~', e: 5, sdp: { type: 'offer', sdp: String(new Fake().n) } }); const p = D.peers.get(0), l = p.link, put = (o, v, n, loose = false) => D.hear(p, l, frame(JSON.stringify(o), v, n).buffer, loose)
  put({ w: 'a' }, 1, 0); assert.deepEqual(said, [], 'not before go'); await D.signal(0, { k: '~', go: 5 }); assert.deepEqual(said, ['a']); put({ w: 'about 2' }, 2, 0); put({ w: 'b' }, 2, 0); assert.deepEqual(said, ['a']); D.known(2); assert.deepEqual(said, ['a', 'about 2', 'b']); put({ n: 4 }, 2, 4, true); put({ n: 3 }, 2, 3, true); put({ w: 'c' }, 2, 6); put({ n: 5 }, 2, 5, true); put({ n: 7 }, 2, 7, true); assert.deepEqual(said.slice(3), ['p4', 'c', 'p7'])
  const huge = frame(new ArrayBuffer(3e6), 9, 7).buffer; for (let i = 0; i < 3; i++) if (p.link) D.hear(p, l, huge, false); assert.equal(p.link, null, 'what waits has a limit'); D.close()
})
test('the microphone: two clicks ask once, off before the answer wins', async () => {
  const node = () => ({ connect() { }, disconnect() { } }); globalThis.AudioContext = class { state = 'running'; createMediaStreamSource = node; createAnalyser = node }; const tracks = []; let answer; Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { mediaDevices: { getUserMedia: () => new Promise(ok => { answer = () => { const t = { stop() { t.stopped = true } }; tracks.push(t); ok({ getAudioTracks: () => [t] }) } }) } } }); const { Voice } = await import('../voice.js'), v = new Voice(() => { })
  const a = v.set('open'), b = v.set('hold'); answer(); assert.deepEqual(await Promise.all([a, b]), ['', '']); assert.equal(tracks.length, 1); assert.equal(v.mode, 'hold'); assert.equal(v.track, tracks[0]); await v.set('off'); assert.ok(tracks[0].stopped); assert.equal(v.track, null)
  const d = v.set('open'); v.leave(); answer(); assert.equal(await d, ''); assert.equal(v.track, null); assert.ok(tracks[1].stopped); await Promise.all([v.set('open'), answer()]); assert.equal(v.mode, 'open'); v.leave(); assert.equal(v.mode, 'off'); assert.equal(v.track, null); assert.ok(tracks[2].stopped, 'not on the air in the next room')
  const c = v.set('open'); await v.set('off'); answer(); assert.equal(await c, ''); assert.equal(v.mode, 'off'); assert.equal(v.track, null); assert.ok(tracks[3].stopped)
})
