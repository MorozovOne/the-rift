// One computer counts what breaks and falls (Host). The others hold a mirror of it (Mirror) and never count anything themselves.
// What is sent is small: not the shape of a shard, but how its stone was broken; every computer breaks it again and gets the same shards.
// Nor is every step of a stone sent: only where it was, how fast it went and whether it fell. All computers carry it on by the same rule, and the host speaks again when the rule is wrong.
import { Matter, worldOf, spin, seedsOf, SPAN } from './matter.js'
import { clip, shatter, section, trim, cross, unit, dot, sub, centre, move, volume, points, len } from './hull.js'
const GRID = 190, FAST = 200, SPINS = 6, FALL = 9.81, ROWS = 150, SQ = Math.SQRT1_2
const same = (a, b, e) => Math.abs(a[0] - b[0]) < e && Math.abs(a[1] - b[1]) < e && Math.abs(a[2] - b[2]) < e
const turned = (a, b) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]) + Math.abs(a[3] - b[3]) > .004
const round = (v, k = 1000) => v.map(x => Math.round(x * k) / k), rim = (x, m = 32767) => Math.max(-m, Math.min(m, Math.round(x)))
const hotOf = p => p.hot > 0 ? Math.round(p.hot * 10) / 10 : -99, heldOf = h => h === 'orb' ? 0 : h === 'art' || h === 'armour' ? 2 : h ? 1 : 0
/** The part of a piece that can change and must look the same everywhere. */
const face = p => ({ fixed: p.fixed ? 1 : 0, look: p.look, hot: hotOf(p), heat: p.heat ?? 0, fade: p.fading ?? null, held: heldOf(p.held) }), fadeOf = f => f && [f.t, f.d, f.kind, f.c]
const raw = p => ({ id: p.id, f: p.faces.map(f => [f.p, f.n, f.cut]), off: p.off, look: p.look, kind: p.kind, stuff: p.stuff, city: p.city ? 1 : 0, gen: p.gen ?? 0, o: p.origin?.id }), full = p => [p.id, ...p.at, ...p.rot, p.fixed ? 1 : 0, p.look, hotOf(p), p.heat ?? 0, fadeOf(p.fading), heldOf(p.held)]

// ---- bytes ----
class Pen {
  constructor() { this.b = new Uint8Array(4096); this.v = new DataView(this.b.buffer); this.n = 0 }
  room(k) { if (this.n + k <= this.b.length) return; const b = new Uint8Array(Math.max(this.b.length * 2, this.n + k + 1024)); b.set(this.b.subarray(0, this.n)); this.b = b; this.v = new DataView(b.buffer) }
  u8(x) { this.room(1); this.b[this.n++] = x } i16(x) { this.room(2); this.v.setInt16(this.n, rim(x)); this.n += 2 } f32(x) { this.room(4); this.v.setFloat32(this.n, x); this.n += 4 } f64(x) { this.room(8); this.v.setFloat64(this.n, x); this.n += 8 }
  /** A whole number: small ones take one byte. */
  num(x) { this.room(8); while (x > 127) { this.b[this.n++] = x % 128 | 128; x = Math.floor(x / 128) } this.b[this.n++] = x }
  str(s) { const u = new TextEncoder().encode(s); this.num(u.length); this.room(u.length); this.b.set(u, this.n); this.n += u.length }
  done() { return this.b.slice(0, this.n).buffer }
}
class Eye {
  constructor(b, at = 0) { this.b = new Uint8Array(b); this.v = new DataView(b); this.n = at }
  u8() { return this.b[this.n++] } i16() { const x = this.v.getInt16(this.n); this.n += 2; return x } f32() { const x = this.v.getFloat32(this.n); this.n += 4; return x } f64() { const x = this.v.getFloat64(this.n); this.n += 8; return x }
  num() { let x = 0, k = 1, c; do { c = this.b[this.n++]; x += (c & 127) * k; k *= 128 } while (c & 128); return x } str() { const n = this.num(), s = new TextDecoder().decode(this.b.subarray(this.n, this.n + n)); this.n += n; return s }
}
/** A turn in five bytes: the greatest of the four numbers is left out. → [which, three numbers 0…4095] */
const small = q => { let m = 0; for (let i = 1; i < 4; i++) if (Math.abs(q[i]) > Math.abs(q[m])) m = i; const s = q[m] < 0 ? -1 : 1, o = [m]; for (let i = 0; i < 4; i++) if (i !== m) o.push(Math.max(0, Math.min(4095, Math.round((q[i] * s / SQ + 1) * 2047.5)))); return o }
const large = (m, a, b, c) => { const v = [(a / 2047.5 - 1) * SQ, (b / 2047.5 - 1) * SQ, (c / 2047.5 - 1) * SQ], w = Math.sqrt(Math.max(0, 1 - v[0] * v[0] - v[1] * v[1] - v[2] * v[2])), q = [0, 0, 0, 0]; let j = 0; for (let i = 0; i < 4; i++) q[i] = i === m ? w : v[j++]; return q }

/** How far behind the last word the picture has to be. Words come unevenly: the time between two of them and nearly all of the unevenness must fit in. A good line gets less.
    The hand of this clock never jumps: it only goes a little faster or slower. Where the other computer cannot keep up and its clock is slow, the hand follows at once. */
export class Pace {
  constructor(step, least = .01) { this.step = step; this.least = least; this.clear() }
  clear() { this.L = []; this.i = 0; this.off = null; this.o = undefined; this.last = null; this.T = -1e9; this.late = 0 }
  /** t: the time the word was said, by the clock of the one who said it; now: my own clock, seconds. */
  hear(t, now) { const o = t - now; if (this.off != null && Math.abs(o - this.off) > 1.5) this.clear(); if (this.L.length < 60) this.L.push(o); else this.L[this.i++ % 60] = o; const S = Float64Array.from(this.L).sort(), n = S.length; this.goal = Math.min(S[Math.floor((n - 1) * .07)], (o + (this.o ?? o)) / 2) - this.step - this.least; this.o = o; this.late = S[n - 1] - this.goal; this.off ??= this.goal }
  /** → which moment of the other one to show now, or null while nothing was heard. */
  at(now) { if (this.off == null) return null; const dt = Math.min(.1, Math.max(0, now - (this.last ?? now))), d = this.goal - this.off; this.last = now; this.off += Math.max(-(.03 - d * (d < -.02 ? 9 : 2)) * dt, Math.min((.05 + d) * dt, d)); return this.T = Math.max(this.T, now + this.off) }
}

// ---- the rule by which a stone goes on ----
/** k: { t, at, rot, v, w, go, fall } → where it is at the time t. */
const carry = (k, t, at, rot) => {
  const d = k.go ? Math.max(0, t - k.t) : 0, { v, w } = k; if (!d) { for (let i = 0; i < 3; i++) at[i] = k.at[i]; for (let i = 0; i < 4; i++) rot[i] = k.rot[i]; return }
  const f = d * (1 - .025 * d) /* the air holds it a little */; at[0] = k.at[0] + v[0] * f; at[1] = k.at[1] + v[1] * f - (k.fall ? FALL / 2 * d * (d + .012) : 0); at[2] = k.at[2] + v[2] * f; const l = Math.hypot(w[0], w[1], w[2]), h = l * d / 2, s = l > 1e-4 ? Math.sin(h) / l : 0, c = Math.cos(h), x = w[0] * s, y = w[1] * s, z = w[2] * s, q = k.rot
  rot[0] = c * q[0] + x * q[3] + y * q[2] - z * q[1]; rot[1] = c * q[1] - x * q[2] + y * q[3] + z * q[0]; rot[2] = c * q[2] + x * q[1] - y * q[0] + z * q[3]; rot[3] = c * q[3] - x * q[0] - y * q[1] - z * q[2]
}
const A = [0, 0, 0], Q = [0, 0, 0, 1], B = [0, 0, 0], Q2 = [0, 0, 0, 1], ZERO = [0, 0, 0]

export class Host {
  constructor(M) {
    this.M = M; M.tap = this; this.told = new Set(); this.splits = []; this.hits = []; this.gone = new Set(); this.t = 0; this.eyes = []; this.first = new Map(); this.w = 0; this.tilt = false; for (const p of M.pieces) { this.told.add(p.id); this.know(p); this.first.set(p, { at: [...p.at], rot: [...p.rot], ...face(p) }); this.w = worldOf(p.at[0]) }
  }
  /** What the others have been told of a piece. key: the last word about its way, null: it stands where `at` says. */
  know(p) { return p.net = { at: p.at, rot: p.rot, key: null, vy: null, fixed: p.fixed, look: p.look, hot: p.hot, heat: p.heat, fading: p.fading ?? null, held: p.held, kid: null } }
  split(p, kids, recipe, heat) { const r = recipe.r ? { r: recipe.r.map(f => f.map(q => [q.p, q.n, q.cut])) } : recipe, s = { id: p.id, kids, r, at: null, heat, hot: this.M.clock, look: p.look, fading: p.fading ?? null, held: p.held }; this.splits.push(s); for (const k of kids) { this.told.add(k.id); this.know(k).kid = s } }
  broke(p, at) { const s = this.splits.at(-1); if (s?.id === p.id) s.at = at }
  left(p) { if (p.net) this.gone.add(p) }
  hit(p, blow) { if (this.hits.length < 10) this.hits.push([...p.at, p.vol, blow]) }
  /** How far a stone may be from where the others see it: what is far from all eyes, or small, may be further. */
  near(p) { let d = this.eyes.length ? 1e9 : 0; for (const e of this.eyes) d = Math.min(d, (e[0] - p.at[0]) ** 2 + (e[1] - p.at[1]) ** 2 + (e[2] - p.at[2]) ** 2); return .016 + Math.min(.16, Math.sqrt(d) * .0026) + (p.vol < .02 ? .03 : p.vol < .2 ? .012 : 0) }
  /** What changed since the last call. t: the common clock of the match, which never goes back. → { text, bytes }: text is null where bytes say it all. */
  tick(t) {
    const { M } = this, dt = Math.max(1e-3, t - this.t), o = { n: [], e: [], l: [], c: [] }, rows = []; this.t = t; this.rate = Math.min(1, Math.max(0, (M.clock - (this.was ?? M.clock - dt)) / dt)); this.was = M.clock; const back = M.back, still = M.still
    for (const p of this.gone) if (p.gone && p.net) { if (!p.net.kid) o.l.push(p.id); p.net = null } this.gone.clear()
    for (const p of M.pieces) {
      let k = p.net; if (!k) { if (!this.told.has(p.id)) { this.told.add(p.id); o.n.push(raw(p)) } o.e.push(p); k = this.know(p); if (!p.fixed) rows.push([p, 9, this.key(p, k, t, dt)]); continue }
      if (k.fixed !== p.fixed || k.look !== p.look || k.hot !== p.hot || k.fading !== (p.fading ?? null) || k.held !== p.held || k.heat !== p.heat) { if (!k.kid && (k.fixed !== p.fixed || k.look !== p.look || k.fading !== (p.fading ?? null) || heldOf(k.held) !== heldOf(p.held) || hotOf(k) !== hotOf(p))) o.c.push(p); k.odd = !!k.kid && !(k.look === p.look && p.hot === k.kid.hot && p.heat === k.kid.heat && (p.fading ?? null) === k.kid.fading && p.held === k.kid.held); k.fixed = p.fixed; k.look = p.look; k.hot = p.hot; k.heat = p.heat; k.fading = p.fading ?? null; k.held = p.held }
      if (k.kid) { if (!p.fixed || k.at !== p.at) { k.vy = null; rows.push([p, 9, this.key(p, k, t, dt)]) } continue }
      const { key } = k; if (p.at === k.at && p.rot === k.rot && !key?.go && !k.force) continue
      const moves = !p.fixed && !p.rest && !back && (p.held ? !same(k.at, p.at, .003) : !still), was = k.vy; k.vy = p.vy ?? null
      if (key) carry(key, t, A, Q); else { for (let i = 0; i < 3; i++) A[i] = k.at0?.[i] ?? k.at[i]; for (let i = 0; i < 4; i++) Q[i] = k.rot0?.[i] ?? k.rot[i] }
      const e = Math.hypot(A[0] - p.at[0], A[1] - p.at[1], A[2] - p.at[2]), r = Math.abs(Q[0] * p.rot[0] + Q[1] * p.rot[1] + Q[2] * p.rot[2] + Q[3] * p.rot[3]), a = r < 1 ? 2 * Math.sqrt(2 * (1 - r)) * p.size : 0
      if (!key) { k.at0 ??= k.at; k.rot0 ??= k.rot } // it creeps: measured from where it was last told to be
      let much = 0; if (k.force) much = 8; else if (!moves) { if (e > .006 || a > .006 || key?.go) much = back ? 1 + e : 5 } else { const m = Math.max(e, a); if (m > .01) { const n = Math.min(this.near(p), .012 + (p.speed ?? 0) * .1); if (m > n) much = m / n } }
      if (much) { k.vy = was; rows.push([p, much, moves ? this.key(p, k, t, dt) : null]); k.vy = p.vy ?? null } k.at = p.at; k.rot = p.rot
    }
    const top = back ? 1200 : ROWS; if (rows.length > top) { rows.sort((a, b) => b[1] - a[1]); for (const [p, , key] of rows.splice(top)) if (!key) p.net.force = true } // the rest waits for the next word; the most wrong go first
    const bytes = this.pack(t, o, rows); return { text: null, bytes, cut: this.cut, rows: rows.map(r => r[0]) }
  }
  /** How it goes now: speed, turning, falling or not. */
  key(p, k, t, dt) { let v = ZERO, w = ZERO, fall = false; if (this.M.live(p)) { [v, w] = this.M.vels(p); if (this.rate < .93) { v = v.map(x => x * this.rate); w = w.map(x => x * this.rate) } /* a computer that cannot keep up: its stones are slower than the clock */ fall = k.vy == null ? true : (p.vy - k.vy) / dt < -5.5 } else if (p.held) v = p.at.map((x, i) => (x - k.at[i]) / dt); return { t, at: p.at, rot: p.rot, v, w, go: true, fall } }
  /** Everything a new player has to know about a world that differs from the first one. After it each moving stone is told of again to all. */
  whole(t) {
    const { M, first } = this, o = { t, d: [], n: [], e: [], l: [], c: [], h: [], g: M.turned.size ? [...M.turned] : 0 }; for (const [p] of first) if (p.gone) o.l.push(p.id)
    for (const p of M.pieces) { const k = first.get(p), f = face(p); if (!k) o.n.push(raw(p)); else if (k.fixed === f.fixed && k.look === f.look && k.hot === f.hot && k.held === f.held && k.fade === f.fade && same(k.at, p.at, .003) && !turned(k.rot, p.rot)) continue; o.e.push(full(p)); if (p.net && !p.fixed) p.net.force = true }
    return { text: JSON.stringify(o), bytes: this.pack(t, { n: [], e: [], l: [], c: [] }, [], false) }
  }
  pack(t, { n, e, l, c }, rows, own = true, tell = own) {
    const { M, w } = this, X = w * SPAN, P = new Pen(), D = own ? this.splits : [], H = own ? this.hits : []; P.f64(t); P.f64(M.clock); P.u8(w + 100)
    // whole stones become shards
    const odd = [...e], rest = D.flatMap((s, i) => s.r.r ? [[i, s.r.r]] : []); P.num(D.length); for (const s of D) {
      const { r } = s; P.num(s.id); P.num(s.kids[0].id); P.num(s.kids.length); P.f32(s.hot); P.f32(s.heat ?? 0); P.u8((r.b ? 1 : r.c ? 2 : 0) | (s.at ? 4 : 0)); if (r.b) { P.num(r.b[0]); P.num(r.b[1]); for (let i = 2; i < 6; i++) P.f64(r.b[i]) } else if (r.c) for (const x of [...r.c[0], r.c[1], r.c[2]]) P.f64(x); if (s.at) s.at.forEach((x, i) => P.i16((x - (i ? 0 : X)) * GRID))
      let b = 0, m = 0; for (const k of s.kids) { const q = k.net?.kid === s ? k.net : null, on = k.gone || !q ? 0 : q.odd ? (odd.push(k), 3) : k.fixed ? 1 : 2; b |= on << m; if ((m += 2) === 8) { P.u8(b); b = m = 0 } } if (m) P.u8(b); for (const k of s.kids) if (k.net?.kid === s) { k.net.kid = null; k.net.odd = false }
    }
    const look = (p, f = 0) => { const h = hotOf(p), d = p.fading; P.u8((p.fixed ? 1 : 0) | heldOf(p.held) << 1 | (d ? 8 : 0) | (h > 0 ? 16 : 0) | (p.heat ? 32 : 0)); P.str(p.look); if (h > 0) P.f32(h); if (p.heat) P.f32(p.heat); if (d) { P.f32(d.t); P.f32(d.d); P.str(d.kind ?? ''); for (const x of d.c) P.f32(x) } }
    const more = n.length || rest.length || (M.turned.size > 0 || this.tilt) && own; this.tilt = M.turned.size > 0; P.str(more ? JSON.stringify({ n, r: rest, g: M.turned.size ? [...M.turned] : 0 }) : '')
    P.num(odd.length); for (const p of odd) { P.num(p.id); p.at.forEach((x, i) => P.f32(x - (i ? 0 : X))); for (const x of p.rot) P.f32(x); look(p) } P.num(l.length); for (const id of l) P.num(id); P.num(c.length); for (const p of c) { P.num(p.id); look(p) }
    P.num(H.length); for (const [x, y, z, v, b] of H) { P.i16((x - X) * 50); P.i16(y * 50); P.i16(z * 50); P.f32(v); P.u8(Math.min(255, b * 10)) } if (own) { this.splits = []; this.hits = [] }
    // stones on their way, in the order of their numbers: only the steps between the numbers are written
    this.cut = P.n; rows.sort((a, b) => a[0].id - b[0].id); P.num(rows.length); let was = 0; for (const [p, , k] of rows) {
      const go = k && (Math.hypot(...k.v) > .02 || Math.hypot(...k.w) > .05) ? 1 : 0; P.num((p.id - was) * 4 + (go | (go && k.fall ? 2 : 0))); was = p.id; const at = p.at.map((x, i) => rim((x - (i ? 0 : X)) * GRID)), q = small(p.rot); for (const x of at) P.i16(x); const [m, a, b, c] = q; P.u8(a >> 4); P.u8((a & 15) << 4 | b >> 8); P.u8(b & 255); P.u8(c >> 4); P.u8((c & 15) << 4 | m)
      const v = go ? k.v.map(x => rim(x * FAST)) : ZERO, s = go ? k.w.map(x => rim(x * SPINS, 127)) : ZERO; if (go) { for (const x of v) P.i16(x); for (const x of s) P.u8(x + 128) }
      if (!tell) continue; const { net } = p; net.key = { t, at: at.map((x, i) => x / GRID + (i ? 0 : X)), rot: large(m, a, b, c), v: v.map(x => x / FAST), w: s.map(x => x / SPINS), go: !!go, fall: !!(go && k.fall) }; net.at = p.at; net.rot = p.rot; net.at0 = net.rot0 = undefined; net.force = false
    } return P.done()
  }
  /** For a player whose line is slow: the same word without the ways of the stones. They are put down in `owed` and told all at once when the line is free again. */
  slim({ bytes, cut, rows }, owed) { for (const p of rows) owed.add(p); const b = new Uint8Array(cut + 1); b.set(new Uint8Array(bytes, 0, cut)); return b.buffer }
  owing(owed) { const { t } = this, rows = []; for (const p of owed) { const k = p.net?.key; if (p.gone || !k) continue; const at = [0, 0, 0], rot = [0, 0, 0, 1]; carry(k, t, at, rot); rows.push([{ id: p.id, at, rot }, 0, k.go ? { ...k, v: [k.v[0], k.v[1] - (k.fall ? FALL * (t - k.t) : 0), k.v[2]] } : null]) } owed.clear(); return this.pack(t, { n: [], e: [], l: [], c: [] }, rows, false) }
  /** A mirror met a number it does not know. */
  want(ids) { const L = [...this.M.pieces].filter(p => ids.includes(p.id)); return L.length ? JSON.stringify({ t: 0, d: [], n: L.map(raw), e: L.map(full), l: [], c: [], h: [] }) : null }
}

const unraw = f => f.map(([p, n, cut]) => ({ p, n, cut }))
/** The same world, moved by what the host says. All that would change it does nothing here. */
export class Mirror extends Matter {
  constructor(R, o) { super(R, o); this.mirror = true; this.byId = new Map(); this.queue = []; this.T = 0; this.lost = new Set(); this.active = new Set(); this.next = null; this.newest = -1 }
  weld() { } keep() { super.keep(); for (const p of this.first) this.byId.set(p.id, p) }
  live() { return false } remember() { } settle() { return [] } free() { } hold() { } push() { } kick() { } drop() { } become() { } restore() { return 0 } turn() { return [] } stop() { } begin() { } rewind() { return false } end() { } room() { } wake() { }
  split() { return [] } break() { return [] } /** Nothing is cut here, but the sparks run where the host will cut. */
  slice(eye, line, { closed = false, range = 45 } = {}) {
    const out = [], L = closed ? [...line, line[0]] : line; for (const p of this.pieces) { if (p.floor || p.stub || len(sub(p.at, eye)) > range + p.size) continue; const e = this.local(p, eye); for (let s = 0; s < L.length - 1; s++) { const a = L[s], b = L[s + 1], n = unit(cross(a, b)), N = this.dir(p, n), cap = section(p.faces, N, dot(N, e)); if (!cap) continue; const A = this.dir(p, unit(cross(n, a))), B = this.dir(p, unit(cross(b, n))), q = trim(trim(cap, [-A[0], -A[1], -A[2]], -dot(A, e)), [-B[0], -B[1], -B[2]], -dot(B, e)); if (q.length > 2) for (const x of q) out.push(this.out(p, x)) } }
    return { made: [], points: out, fell: [] }
  }
  blast(at, r, f) { this.on.blast?.(at, r, f); return [] }
  press(at, r, k, dt) { this.on.press?.(at, r, k, dt); return [...this.pieces].filter(p => !p.anchor && len([p.at[0] - at[0], p.at[1] - at[1], p.at[2] - at[2]]) < r + p.size) }
  add(faces, o, quiet) { return this.raised ? { stub: true, gone: false, at: [...o.at], rot: o.rot ?? [0, 0, 0, 1], size: 1, vol: volume(faces), links: new Map(), past: [], held: null } : super.add(faces, o, true) }
  place(p, at, rot = p.rot) { if (p.stub || this.raised) return; super.place(p, at, rot) } load() { } solid() { } leave(p) { if (!p.stub) super.leave(p) }
  /** From the network, in the order of sending. */
  take(t, clock, rows, o) { if (o) this.queue.push({ t, o }); this.queue.push({ t, clock, rows }); this.newest = Math.max(this.newest, t) } tell(o) { this.queue.push({ t: o.t, o }) }
  /** → [time, clock of the matter, stones on their way, what else changed (or null)] */
  static read(b, from = 0) {
    const E = new Eye(b, from), t = E.f64(), clock = E.f64(), X = (E.u8() - 100) * SPAN, o = { t, d: [], n: [], e: [], l: [], c: [], h: [] }, rows = []; let k = E.num(), some = k; const place = () => [E.i16() / GRID + X, E.i16() / GRID, E.i16() / GRID]
    while (k--) { const id = E.num(), first = E.num(), n = E.num(), hot = E.f32(), heat = E.f32(), f = E.u8(), r = f & 1 ? { b: [E.num(), E.num(), E.f64(), E.f64(), E.f64(), E.f64()] } : f & 2 ? { c: [[E.f64(), E.f64(), E.f64()], E.f64(), E.f64()] } : { r: [] }, at = f & 4 ? place() : null, on = []; for (let i = 0, x = 0; i < n; i++) { if (i % 4 === 0) x = E.u8(); on.push(x >> i % 4 * 2 & 3) } o.d.push([id, first, n, r, at, { hot: hot > 0 ? hot : -99, heat, on }]) }
    const look = () => { const f = E.u8(), s = E.str(), hot = f & 16 ? E.f32() : -99, heat = f & 32 ? E.f32() : 0; return [f & 1, s, hot, heat, f & 8 ? [E.f32(), E.f32(), E.str(), [E.f32(), E.f32(), E.f32()]] : null, f >> 1 & 3] }
    const s = E.str(); if (s) { const j = JSON.parse(s); o.n = j.n; o.g = j.g; for (const [i, r] of j.r) o.d[i][3] = { r }; some++ } k = E.num(); some += k; while (k--) o.e.push([E.num(), E.f32() + X, E.f32(), E.f32(), E.f32(), E.f32(), E.f32(), E.f32(), ...look()]); k = E.num(); some += k; while (k--) o.l.push(E.num()); k = E.num(); some += k; while (k--) o.c.push([E.num(), ...look()])
    k = E.num(); some += k; while (k--) o.h.push([E.i16() / 50 + X, E.i16() / 50, E.i16() / 50, E.f32(), E.u8() / 10]); k = E.num(); let id = 0
    while (k--) { const x = E.num(), go = x & 1; id += Math.floor(x / 4); const at = place(), a = E.u8(), b = E.u8(), c = E.u8(), d = E.u8(), e = E.u8(); rows.push({ id, t, at, rot: large(e & 3, a << 4 | b >> 4, (b & 15) << 8 | c, d << 4 | e >> 4), go: !!go, fall: !!(x & 2), v: go ? [E.i16() / FAST, E.i16() / FAST, E.i16() / FAST] : ZERO, w: go ? [(E.u8() - 128) / SPINS, (E.u8() - 128) / SPINS, (E.u8() - 128) / SPINS] : ZERO }) }
    return [t, clock, rows, some ? o : null]
  }
  define(id, faces, o) { const p = { id, faces, off: o.off, at: [0, 0, 0], rot: [0, 0, 0, 1], fixed: false, anchor: false, look: o.look, kind: o.kind ?? '', density: 2400, strength: 1, heat: 0, links: new Map(), past: [[0]], held: null, hot: -99, vol: volume(faces), stuff: o.stuff, city: !!o.city, gen: o.gen, origin: o.origin, gone: true, vel: [0, 0, 0], ang: [0, 0, 0], since: this.T, key: null, to: null }; p.size = Math.max(...points(faces).map(len)); this.byId.set(id, p); return p }
  do(o) {
    const { byId, on } = this, burst = [], news = []; if (o.g !== undefined) { this.turned = new Map(o.g || []) }
    for (const [pid, first, n, r, at, s] of o.d) {
      const p = byId.get(pid); if (!p) { for (let i = 0; i < n; i++) if (s.on[i]) this.lost.add(first + i); continue } const parts = r.b ? shatter(p.faces, seedsOf(p.faces, r.b)) : r.c ? clip(p.faces, r.c[0], r.c[1], r.c[2]) : r.r.map(unraw), kids = parts.map((f, i) => { const c = centre(f); return this.define(first + i, move(f, [-c[0], -c[1], -c[2]]), { off: [p.off[0] + c[0], p.off[1] + c[1], p.off[2] + c[2]], look: p.look, kind: p.kind === 'core' ? 'dead' : '', stuff: p.stuff, city: p.city, gen: (p.gen ?? 0) + 1, origin: p.origin ?? p }) }); if (kids.length !== n) this.odd = (this.odd ?? 0) + 1
      kids.forEach((k, i) => { const c = spin(p.rot, k.off.map((y, j) => y - p.off[j])); k.at = p.at.map((x, j) => x + c[j]); k.rot = [...p.rot]; if (s.on[i] === 1 || s.on[i] === 2) news.push([k, s.on[i] === 1, s, p.fading, p.held]) }); if (at) burst.push([p, at, kids])
    }
    for (const r of o.n) this.define(r.id, unraw(r.f), { ...r, origin: byId.get(r.o) })
    for (const id of o.l) { const p = byId.get(id); this.lost.delete(id); if (!p || p.gone) continue; if (p.fading) on.faded?.(p); this.out_(p) }
    for (const [k, fixed, s, fading, held] of news) { k.fixed = fixed; k.hot = s.hot; k.heat = s.heat; k.fading = fading; k.held = held; super.enter(k) }
    for (const [id, x, y, z, a, b, c, d, fixed, ...f] of o.e) { const p = byId.get(id); if (!p) { this.lost.add(id); continue } this.lost.delete(id); p.at = [x, y, z]; p.rot = [a, b, c, d]; p.key = null; if (p.look !== f[0]) on.forget?.(p); this.paint(p, fixed, ...f); p.vel = [0, 0, 0]; if (p.gone) super.enter(p); else super.place(p, p.at, p.rot); if (p.thin) p.coll.setEnabled(false) }
    for (const [id, fixed, look, ...f] of o.c) { const p = byId.get(id); if (!p) continue; const other = p.look !== look; this.paint(p, fixed, look, ...f); if (other) on.changed?.(p); on.warm?.(p) }
    for (const [p, at, kids] of burst) on.broke?.(p, at, kids.filter(k => !k.gone), kids.filter(k => k.vol < .009)); for (const [x, y, z, vol, blow] of o.h) on.knock?.([x, y, z], vol, blow)
  }
  out_(p) { this.active.delete(p); p.key = p.to = null; super.leave(p); p.since = this.T }
  paint(p, fixed, look, hot, heat, fade, held) { p.fixed = !!fixed; p.look = look; p.hot = hot; p.heat = heat; p.fading = fade ? { t: fade[0], d: fade[1], kind: fade[2], c: fade[3] } : null; p.held = held ? 'net' : null; p.thin = held === 2; p.coll?.setEnabled(!p.thin) }
  put(p) { const { body, at, rot } = p; body.setTranslation(V.set(at), false); body.setRotation(V4.set(rot), false); this.on.moved?.(p) }
  /** Show the world as it was at the common time T: all that was said before it is done, the rest is on the way. */
  show(T) {
    const { queue, active, byId } = this; T = Math.min(T, Math.max(this.newest, this.T) + .12) /* nobody knows what comes next: a stone goes on by itself only so long */; this.T = T; let done = 0
    while (done < queue.length && queue[done].t <= T) { const q = queue[done++]; if (q.o) { this.do(q.o); continue } for (const r of q.rows) { const p = byId.get(r.id); if (!p || p.gone) continue; p.key = r; p.to = null; active.add(p) } this.was = this.last; this.last = q; this.clock = q.clock }
    if (done) queue.splice(0, done); let q = null; for (const x of queue) if (x.rows) { q = x; break } const l = this.last
    if (q && q !== this.next) { this.next = q; for (const r of q.rows) { const p = byId.get(r.id); if (!p || p.gone) continue; p.to = r; p.key ??= { t: 0, at: p.at, rot: p.rot, v: ZERO, w: ZERO, go: false, fall: false }; active.add(p) } }
    const gap = q && l ? Math.max(1e-3, q.t - l.t) : 1, k = q && l ? Math.min(1, Math.max(0, (T - l.t) / gap)) : 0; if (q && l) this.clock = l.clock + (q.clock - l.clock) * k; else if (l && this.was && l.t > this.was.t) this.clock = l.clock + (T - l.t) * Math.max(-9, Math.min(1, (l.clock - this.was.clock) / (l.t - this.was.t)))
    for (const p of active) {
      const { key, to } = p; if (p.gone || !key) { active.delete(p); continue } const at = [0, 0, 0], rot = [0, 0, 0, 1]; carry(key, T, at, rot); p.vel = [key.v[0], key.v[1] - (key.fall ? FALL * Math.max(0, T - key.t) : 0), key.v[2]]
      if (to && q) { carry(key, to.t, B, Q2); const dx = to.at[0] - B[0], dy = to.at[1] - B[1], dz = to.at[2] - B[2]; if (Math.abs(dx) + Math.abs(dy) + Math.abs(dz) < 14) { at[0] += dx * k; at[1] += dy * k; at[2] += dz * k; const r = to.rot, s = rot[0] * r[0] + rot[1] * r[1] + rot[2] * r[2] + rot[3] * r[3] < 0 ? -k : k; for (let i = 0; i < 4; i++) rot[i] = rot[i] * (1 - k) + r[i] * s; if (!key.go) p.vel = [dx / gap, dy / gap, dz / gap] } }
      const m = Math.hypot(rot[0], rot[1], rot[2], rot[3]) || 1; for (let i = 0; i < 4; i++) rot[i] /= m; p.at = at; p.rot = rot; if (key.go || to) { p.rest = false; p.speed = Math.hypot(...p.vel) } else { p.rest = true; p.speed = 0; p.vel = [0, 0, 0]; active.delete(p) } this.put(p)
    }
    this.world.timestep = 1e-4; this.world.step(this.events); this.events.clear()
    if (byId.size > this.first.length + 1500 && (this.swept ?? -9) < T - 1) { this.swept = T; for (const [id, p] of byId) if (p.gone && !p.home && T - p.since > 30) { this.on.forget?.(p); byId.delete(id) } }
  }
  step() { }
}
/** One and the same small thing for the physics, filled anew each time. */
const V = { x: 0, y: 0, z: 0, set(a) { this.x = a[0]; this.y = a[1]; this.z = a[2]; return this } }, V4 = { x: 0, y: 0, z: 0, w: 1, set(a) { this.x = a[0]; this.y = a[1]; this.z = a[2]; this.w = a[3]; return this } }
