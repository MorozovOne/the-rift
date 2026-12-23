// Everything solid in the rift: pieces, what holds what, breaking, and three minutes of memory. No three.js here, so node can test it.
import { solid, clip, section, trim, volume, centre, move, points, bounds, shatter, touch, triangles, dot, sub, add, unit, len, cross } from './hull.js'
import { rng } from '../shared/noise.js'
export const SPAN = 1000, MEMORY = 180, RATE = 1 / 12, REACH = 7
export const worldOf = x => Math.round(x / SPAN)
const qmul = (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]]
export const spin = (q, v) => { const u = [q[0], q[1], q[2]], t = cross(u, v); return add(add(v, t, 2 * q[3]), cross(u, t), 2) }, inv = q => [-q[0], -q[1], -q[2], q[3]]
const arr = v => [v.x, v.y, v.z], quat = q => [q.x, q.y, q.z, q.w], xyz = v => ({ x: v[0], y: v[1], z: v[2] })

const boxOf = F => { const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (const f of F) for (const q of f.p) for (let i = 0; i < 3; i++) { if (q[i] < lo[i]) lo[i] = q[i]; if (q[i] > hi[i]) hi[i] = q[i] } return { lo, hi } }
const apart = (a, b, e = .1) => a.lo[0] > b.hi[0] + e || b.lo[0] > a.hi[0] + e || a.lo[1] > b.hi[1] + e || b.lo[1] > a.hi[1] + e || a.lo[2] > b.hi[2] + e || b.lo[2] > a.hi[2] + e
/** The points a piece breaks round. All of them come from one number, so another computer finds the same ones. [how many, the number, the place of the blow in the space of the piece, how close to it] */
export function seedsOf(faces, [n, s, x, y, z, near]) { const r = rng(s), { lo, hi } = bounds(faces), c = [x, y, z], out = []; for (let i = 0; i < n; i++) { const wide = i % 3 === 0; out.push([0, 1, 2].map(k => wide ? lo[k] + (hi[k] - lo[k]) * r() : Math.min(hi[k], Math.max(lo[k], c[k] + (r() + r() + r() - 1.5) * near)))) } return out }
/** A binary heap: least key first. */
class Heap {
  constructor() { this.K = []; this.V = [] } get size() { return this.K.length }
  push(k, v) { const { K, V } = this; let i = K.length; K.push(k); V.push(v); while (i) { const j = i - 1 >> 1; if (K[j] <= k) break; K[i] = K[j]; V[i] = V[j]; i = j } K[i] = k; V[i] = v }
  pop() { const { K, V } = this, out = V[0], k = K.pop(), v = V.pop(), n = K.length; if (n) { let i = 0; for (;;) { let j = i * 2 + 1; if (j >= n) break; if (j + 1 < n && K[j + 1] < K[j]) j++; if (K[j] >= k) break; K[i] = K[j]; V[i] = V[j]; i = j } K[i] = k; V[i] = v } return out }
}
const KEYS = ['at', 'rot', 'past', 'fixed', 'anchor', 'held', 'look', 'density', 'strength', 'lift', 'stuff', 'links', 'vel', 'ang', 'rest', 'taken', 'fading', 'hot', 'heat'], RING = Array.from({ length: 16 }, (_, i) => [Math.cos(i / 8 * Math.PI), Math.sin(i / 8 * Math.PI)]), kin = (p, k) => p[k] ?? p.origin?.[k]

export class Matter {
  /** gravity(world) → scale of gravity there; on: { add, remove, broke, hit } called with pieces. */
  constructor(R, { rand = Math.random, gravity = () => 1, on = {} } = {}) {
    this.R = R; this.world = new R.World({ x: 0, y: 0, z: 0 }); this.world.mapNewSoftBodies = this.world.colliders.unmapRemovedColliders = () => { }; /* the wrapper looks through all bodies after each step and each removal for some it has not heard of: there are none, and with 3000 of them it takes longer than the physics */ this.events = new R.EventQueue(true); this.rand = rand; this.gravity = gravity; this.on = on; this.turned = new Map(); this.leak = .2
    this.pieces = new Set(); this.byCollider = new Map(); this.clock = 0; this.log = []; this.nextShot = 0; this.still = false; this.back = false; this.limit = 460; this.memory = MEMORY; this.ids = 0; this.who = null; this.shaken = new Set(); this.allShaken = true
    this.fine = 0; this.crumb = .06; this.blows = 3 // blows: how many may break in one step; rubble smaller than `fine` (m³) does not push other such rubble; a blow breaks nothing smaller than `crumb`
    this.stir = new Set(); this.grain = 4 // grain: how many times over a blow may break a piece
  }
  /** faces in their own space; at = place, rot = turn. fixed pieces hold still until nothing holds them; anchor pieces always hold. */
  add(faces, { at = [0, 0, 0], rot = [0, 0, 0, 1], fixed = false, anchor = false, look = 'stone', src, kind = '', density = 2400, strength = 1, heat = 0, tough = false, held = null } = {}, quiet) {
    const c = centre(faces), p = { id: ++this.ids, faces: move(faces, [-c[0], -c[1], -c[2]]), off: src ? add(src, c) : [...c], at: add(at, spin(rot, c)), rot: [...rot], fixed, anchor, look, kind, density, strength, heat, tough, links: new Map(), past: [], held, hot: -99, vol: volume(faces) }
    p.size = Math.max(...points(p.faces).map(len)); this.enter(p); if (!quiet) this.remember(() => this.leave(p)); return p
  }
  /** Fine rubble is a box of the same volume for the physics: cheap to make and to touch. */
  brick(p) { const { lo, hi } = boxOf(p.faces), d = sub(hi, lo).map(x => Math.max(.02, x)), k = Math.cbrt(p.vol / (d[0] * d[1] * d[2])) / 2; return this.R.ColliderDesc.cuboid(d[0] * k, d[1] * k, d[2] * k).setTranslation((lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2) }
  enter(p) {
    const { R, world } = this, still = p.fixed || p.held || this.still || this.back || this.mirror, D = (still ? R.RigidBodyDesc.fixed() : R.RigidBodyDesc.dynamic()).setTranslation(...p.at).setRotation({ x: p.rot[0], y: p.rot[1], z: p.rot[2], w: p.rot[3] }).setLinearDamping(.05).setAngularDamping(.25)
    p.body = world.createRigidBody(D); const C = p.vol < this.fine ? this.brick(p) : R.ColliderDesc.convexHull(new Float32Array(points(p.faces).flat())) ?? R.ColliderDesc.ball(p.size * .5); C.setDensity(p.density).setFriction(.72).setRestitution(.06).setContactForceEventThreshold(1500 * p.strength * Math.max(.05, p.vol ** .67)); if (!p.fixed && p.vol >= this.fine) C.setActiveEvents(R.ActiveEvents.CONTACT_FORCE_EVENTS)
    p.coll = world.createCollider(C, p.body); if (p.held === 'anchor') p.coll.setSensor(true); if (p.vol < this.fine) p.coll.setCollisionGroups(0x0002fffd); this.byCollider.set(p.coll.handle, p); p.gone = false; if (p.fixed) this.shaken.add(p); this.load(p); this.pieces.add(p); if (!still && p.vel) { p.body.setLinvel(xyz(p.vel), true); p.body.setAngvel(xyz(p.ang), true) } if (!p.past.length) this.shot(p); this.on.add?.(p)
  }
  leave(p) { if (p.gone) return; if (this.fine) this.stirred(p); if (p.fixed) for (const b of p.links.keys()) this.shaken.add(b); this.byCollider.delete(p.coll.handle); this.world.removeRigidBody(p.body); p.body = p.coll = null; p.gone = true; this.pieces.delete(p); this.tap?.left?.(p); this.on.remove?.(p) }
  drop(p) { this.leave(p); this.remember(() => this.enter(p), p) }
  remember(undo, lost) { if (!this.back) this.log.push({ t: this.clock, undo, lost }) }
  get(handle) { return this.byCollider.get(handle) }
  live(p) { return !p.gone && !p.fixed && !p.held && !this.still && !this.back }
  vels(p) { return this.live(p) ? [arr(p.body.linvel()), arr(p.body.angvel())] : [p.vel ?? [0, 0, 0], p.ang ?? [0, 0, 0]] }
  shot(p) { const [v, w] = p.body ? this.vels(p) : [[0, 0, 0], [0, 0, 0]]; p.past.push([this.clock, ...p.at, ...p.rot, ...v, ...w]) }
  push(p, v, w) { if (!v.every(Number.isFinite)) return; if (this.who) { p.who = this.who; p.whoAt = this.clock } if (this.live(p)) { this.wake(p); p.body.setLinvel(xyz(v), true); if (w) p.body.setAngvel(xyz(w), true) } else { p.vel = v; if (w) p.ang = w } }
  kick(p, v, w = 1) { const [a, b] = this.vels(p), s = () => (this.rand() - .5) * w; this.push(p, add(a, v), add(b, [s(), s(), s()])) }
  wake(p) { if (!p.rest) return; this.shot(p); p.rest = false; if (p.park) { p.park = false; p.calm = .5; if (this.live(p)) this.solid(p, false) } }
  /** Where there is a lot of rubble (`fine`) a pile never falls asleep as a whole: one trembling stone keeps all of it awake. So a stone that has hardly moved for a second is parked:
      it stands like a wall and costs nothing, until it is pushed, hit, or what it may lie on goes away. */
  park(p) { this.read(p); p.vel = [0, 0, 0]; p.ang = [0, 0, 0]; p.body.setBodyType(this.R.RigidBodyType.Fixed, false); this.shot(p); p.rest = p.park = true; p.speed = 0; p.plot = this.bounds_(p) }
  stirred(p) { if (p.vol > .003) this.stir.add({ at: [...p.at], vol: p.vol, box: p.park ? p.plot : this.bounds_(p) }) }
  /** Parked stones above the places where something went away wake up; if they do move, those above them wake in turn, and if not they are parked again soon. */
  unpark() { if (!this.stir.size) return; const L = [...this.pieces].filter(p => p.park); for (const s of this.stir) for (const q of L) if (q.park && q.at[1] > s.at[1] - .1 && s.vol > q.vol * .04 && q.plot.lo.every((x, i) => x < s.box.hi[i] + .08 && q.plot.hi[i] > s.box.lo[i] - .08)) this.wake(q); this.stir.clear() }
  solid(p, on) { const { R } = this; if (p.gone) return; p.park = false; if (on) { p.body.setBodyType(R.RigidBodyType.Fixed, false) } else { p.body.setBodyType(R.RigidBodyType.Dynamic, true); this.load(p); if (p.vol >= this.fine) p.coll.setActiveEvents(R.ActiveEvents.CONTACT_FORCE_EVENTS); p.body.setLinvel(xyz(p.vel ?? [0, 0, 0]), true); p.body.setAngvel(xyz(p.ang ?? [0, 0, 0]), true) } }
  /** One piece stops in the air, or goes on with the speed it had. */
  hold(p, on = true, why = 'seal') { if (p.fixed || !!p.held === on) return; const was = p.held; if (on) { [p.vel, p.ang] = this.vels(p); this.wake(p); p.held = why; if (!this.still) this.solid(p, true) } else { p.held = null; p.coll.setSensor(false); if (!this.still) this.solid(p, false) } this.shot(p); this.remember(() => { p.held = was; if (!p.gone) { p.coll.setSensor(was === 'anchor'); if (!this.still && !this.back) this.solid(p, !!was) } }) }
  /** All of it stops: the clock too, so dust hangs. */
  stop(on) { if (on === this.still || this.back) return; if (on) { for (const p of this.pieces) if (this.live(p)) { [p.vel, p.ang] = this.vels(p); this.solid(p, true) } this.still = true } else { this.still = false; for (const p of this.pieces) if (!p.fixed && !p.held) this.solid(p, false) } }
  place(p, at, rot = p.rot, vel) { this.wake(p); this.shot(p); p.at = [...at]; p.rot = [...rot]; if (vel) p.vel = vel; p.body.setTranslation(xyz(at), true); p.body.setRotation({ x: rot[0], y: rot[1], z: rot[2], w: rot[3] }, true); this.load(p); if (vel && this.live(p)) p.body.setLinvel(xyz(vel), true); this.shot(p); if (p.fixed) this.shaken.add(p); this.on.moved?.(p) }
  local(p, v) { return spin(inv(p.rot), sub(v, p.at)) } dir(p, v) { return spin(inv(p.rot), v) } out(p, v) { return add(p.at, spin(p.rot, v)) }

  // ---- gravity: a direction for each world, in g ----
  /** The worlds touch: what is turned in one leans in all the others. */
  pull(w) { const own = [0, -this.gravity(w), 0], me = this.turned.get(w), v = me ? [...me] : own; for (const [k, t] of this.turned) if (k !== w && w !== 2) { const d = add(t, [0, this.gravity(k), 0]); for (let i = 0; i < 3; i++) v[i] += d[i] * this.leak } return v }
  up(w) { const g = this.pull(w), l = len(g); return l < .02 ? [0, 1, 0] : g.map(x => -x / l) }
  load(p) { if (!p.body) return; const g = this.pull(worldOf(p.at[0])), m = p.vol * p.density * 9.81 * (p.lift ?? 1); p.body.resetForces(false); p.body.addForce(xyz(g.map(x => x * m)), false) }
  /** vec: where things fall in world w, in g; null gives back its own. Towers built for the old one come down. */
  turn(w, vec) { const was = this.turned.get(w) ?? null, set = v => { v ? this.turned.set(w, v) : this.turned.delete(w); this.allShaken = true; for (const p of this.pieces) { this.load(p); if (this.live(p)) { this.wake(p); p.body.wakeUp() } } }; set(vec); this.remember(() => set(was)); return this.settle(p => this.kick(p, this.pull(worldOf(p.at[0])).map(x => x * .6), .3)) }
  /** Everything in reach is thrown the way things fall, k times as hard. */
  press(at, radius, k, dt, top = 48) { this.on.press?.(at, radius, k, dt); const w = worldOf(at[0]), d = this.up(w).map(x => -x), L = []; for (const p of this.pieces) { if (p.anchor || p.held === 'anchor' || p.held === 'pocket' || worldOf(p.at[0]) !== w) continue; const l = len(sub(p.at, at)); if (l > radius + p.size) continue; L.push(p); if (p.held === 'drift') this.hold(p, false); if (!this.live(p)) continue; const v = this.vels(p)[0], s = dot(v, d), a = k * 9.81 * dt * (1 - .5 * l / (radius + p.size)); if (k > 0 ? s < top : s > -9) this.push(p, add(v, d, a).map(x => k < 0 ? x * .985 : x)) } return L }
  /** A piece becomes something else, and remembers what it was. */
  become(p, m) { const was = { look: p.look, density: p.density, strength: p.strength, lift: p.lift, stuff: p.stuff }, set = q => { Object.assign(p, { lift: undefined, stuff: undefined }, q); if (p.coll) { p.coll.setDensity(p.density); p.coll.setContactForceEventThreshold(1500 * p.strength * Math.max(.05, p.vol ** .67)); this.load(p); if (this.live(p)) { this.wake(p); p.body.wakeUp() } } this.on.changed?.(p) }; set(m); this.remember(() => set(was)) }

  // ---- what holds what ----
  world_(p) { const F = p.faces.map(f => ({ p: f.p.map(q => this.out(p, q)), n: spin(p.rot, f.n) })); F.box = boxOf(F); return F }
  /** The upright box round a still piece, kept while it stays where it is. */
  bounds_(p) { if (p.bx?.at !== p.at) { const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (const f of p.faces) for (const v of f.p) { const q = spin(p.rot, v); for (let i = 0; i < 3; i++) { if (q[i] < lo[i]) lo[i] = q[i]; if (q[i] > hi[i]) hi[i] = q[i] } } p.bx = { at: p.at, lo: add(lo, p.at), hi: add(hi, p.at) } } return p.bx }
  near(a, b) { return len(sub(a.at, b.at)) < a.size + b.size + .1 }
  join(a, b, fa = this.world_(a), fb = this.world_(b), soft = false) { const t = this.near(a, b) && !(fa.box && fb.box && apart(fa.box, fb.box)) && touch(fa, fb); if (t) { a.links.set(b, { n: t.n, area: t.area, soft }); b.links.set(a, { n: [-t.n[0], -t.n[1], -t.n[2]], area: t.area, soft }); this.shaken.add(a); this.shaken.add(b) } }
  /** Still pieces of this list that reach into each other are fastened, though no faces of theirs meet: slanting legs, branches, wings. Before `weld`. */
  tie(L) {
    const B = L.map(p => this.bounds_(p)); for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) {
      if ([0, 1, 2].some(k => Math.min(B[i].hi[k], B[j].hi[k]) - Math.max(B[i].lo[k], B[j].lo[k]) < -.03)) continue; const up = L[j].at[1] >= L[i].at[1] ? 1 : -1; L[i].links.set(L[j], { n: [0, up, 0], area: .5, soft: false }); L[j].links.set(L[i], { n: [0, -up, 0], area: .5, soft: false }) }
  }
  /** Call once a world is built: finds every pair of still pieces that touch. Pieces are laid out in cells first, so that only those close by are compared. */
  weld() {
    const L = [...this.pieces].filter(p => p.fixed), F = L.map(p => this.world_(p)), grid = new Map(), C = 7, each = (b, f) => { for (let x = Math.floor((b.lo[0] - .1) / C); x <= (b.hi[0] + .1) / C; x++) for (let y = Math.floor((b.lo[1] - .1) / C); y <= (b.hi[1] + .1) / C; y++) for (let z = Math.floor((b.lo[2] - .1) / C); z <= (b.hi[2] + .1) / C; z++) f((x + 2000) * 1e6 + (y + 200) * 1e3 + z + 500) }
    F.forEach((f, i) => each(f.box, k => { const c = grid.get(k); if (c) c.push(i); else grid.set(k, [i]) })); const seen = new Int32Array(L.length).fill(-1)
    for (let i = 0; i < L.length; i++) { const near = []; each(F[i].box, k => { for (const j of grid.get(k)) if (j > i && seen[j] !== i) { seen[j] = i; near.push(j) } }); for (const j of near.sort((a, b) => a - b)) this.join(L[i], L[j], F[i], F[j]) }
    let n = 0; for (const p of this.held_(new Set(L.filter(p => !p.anchor))).keys()) p.rank = ++n; this.allShaken = true
  }
  /** What it costs piece b to be held by its neighbour a. Going sideways or hanging costs reach. Pieces of a `frame` measure from where they touch, others from middle to middle. */
  price(a, b, l, u) {
    const side = d => { const k = dot(d, u); return Math.sqrt(Math.max(0, dot(d, d) - k * k)) }, n = dot(l.n, u), weak = l.soft ? .3 : l.area < .05 ? 3 : 1
    if (!kin(b, 'frame')) { const d = sub(b.at, a.at); return (n > .15 ? Math.max(0, side(d) - b.size) : n < -.5 ? b.size + 1 : side(d)) * weak }
    const A = this.bounds_(a), B = this.bounds_(b), s = side(b.at.map((x, i) => { const lo = Math.max(A.lo[i], B.lo[i]), hi = Math.max(lo, Math.min(A.hi[i], B.hi[i])); return x - Math.min(hi, Math.max(lo, x)) })); return (n > .15 ? Math.max(0, s - b.size * (b.span ? 1 : .25)) : n < -.5 ? b.size + 1 : s + .5) * weak
  }
  /** One more place where a slab rests. → true once its middle lies between such places, so that it does not tip over. */
  rests(a, b, got, u) {
    const A = this.bounds_(a), B = this.bounds_(b), x = Math.abs(u[1]) > .8 ? [1, 0, 0] : [0, 1, 0], e = unit(sub(x, u.map(q => q * dot(x, u)))), f = cross(u, e), lo = A.lo.map((q, i) => Math.max(q, B.lo[i])), hi = A.hi.map((q, i) => Math.min(q, B.hi[i])); let ok = true
    for (let k = 0; k < 16; k++) { const d = [0, 1, 2].map(i => e[i] * RING[k][0] + f[i] * RING[k][1]); let m = 0; for (let i = 0; i < 3; i++) m += d[i] * ((d[i] > 0 ? hi[i] : lo[i]) - b.at[i]); if (m > got[k]) got[k] = m; if (got[k] < -.1 * b.size) ok = false } return ok
  }
  /** Which of these pieces are held, the surest first: Map(piece → cost). Holding starts at the anchors and goes from neighbour to neighbour, cheapest way first; a `span` needs several places to rest on; `weak` things (glass) hold nothing. */
  held_(G) {
    const cost = new Map(), Q = new Heap(), rest = new Map(), ups = new Map(), upOf = p => { const w = worldOf(p.at[0]); let u = ups.get(w); if (!u) ups.set(w, u = this.up(w)); return u }
    const offer = (a, b, l, c) => { const w = c + this.price(a, b, l, upOf(b)); if (w < REACH * (b.reach ?? 1)) Q.push(w, [a, b]) }
    for (const b of G) for (const [a, l] of b.links) if (a.anchor && a.fixed && !a.gone) { const m = a.links.get(b); if (m) offer(a, b, m, 0) }
    while (Q.size) { const w = Q.K[0], [a, b] = Q.pop(); if (cost.has(b)) continue; if (b.span) { let got = rest.get(b); if (!got) rest.set(b, got = new Float64Array(16).fill(-1e9)); if (!this.rests(a, b, got, upOf(b))) continue } cost.set(b, w); const weak = kin(b, 'weak'); for (const [n, l] of b.links) if (!n.gone && n.fixed && !cost.has(n) && G.has(n) && !(weak && !kin(n, 'weak'))) offer(b, n, l, w) }
    return cost
  }
  /** Pieces no longer held by an anchor fall. Only what stands together with something touched since the last time can have changed. */
  settle(nudge) {
    const G = new Set(), Q = [], ok = p => !p.gone && p.fixed && !p.anchor, from = this.allShaken ? this.pieces : this.shaken; for (const p of from) if (ok(p)) { G.add(p); Q.push(p) } if (!this.allShaken) while (Q.length) for (const b of Q.pop().links.keys()) if (ok(b) && !G.has(b)) { G.add(b); Q.push(b) }
    this.shaken.clear(); this.allShaken = false; const cost = this.held_(G), fell = []; if (cost.size < G.size) for (const p of [...this.pieces]) if (G.has(p) && !cost.has(p)) { this.free(p); fell.push(p) } this.shaken.clear(); for (const p of fell) nudge?.(p); return fell
  }
  free(p) { if (!p.fixed || p.floor) return; if (this.fine) this.stirred(p); this.shot(p); p.fixed = false; const was = p.links; p.links = new Map(); p.vel = p.ang = [0, 0, 0]; for (const [b] of was) { const l = b.links.get(p); b.links.delete(p); this.shaken.add(b); if (l) this.remember(() => b.links.set(p, l)) } this.remember(() => { p.fixed = true; p.links = was; if (!p.gone) this.solid(p, true) }); if (!this.still && !p.held) this.solid(p, false) }
  /** Swap a piece for its parts; parts stay in place. loose(i) → true: the part is held by nothing. */
  split(p, parts, { loose = () => false, heat = 1, soft = false, recipe } = {}) {
    const [v, w] = this.vels(p), old = [...p.links], was = p.fixed; this.drop(p); for (const [b] of old) { const l = b.links.get(p); b.links.delete(p); this.remember(() => b.links.set(p, l)) }
    const kids = parts.map((f, i) => { const c = centre(f), r = spin(p.rot, c), k = this.add(f, { at: p.at, rot: p.rot, src: p.off, fixed: was && !loose(i), anchor: p.anchor && !loose(i), look: p.look, kind: p.kind === 'core' ? 'dead' : '', density: p.density, strength: p.strength, tough: p.tough }); k.stuff = p.stuff; k.origin = p.origin ?? p; k.city = p.city; k.fading = p.fading; if (p.lift != null) { k.lift = p.lift; this.load(k) } k.hot = this.clock; k.heat = heat; k.gen = (p.gen ?? 0) + 1; k.who = this.who ?? p.who; k.held = p.held; if (p.held) this.solid(k, true); k.vel = add(v, cross(w, r)); k.ang = w; if (this.live(k)) { k.body.setLinvel(xyz(k.vel), true); k.body.setAngvel(xyz(w), true) } return k })
    this.tap?.split(p, kids, recipe ?? { r: parts }, heat); if (was) { const F = new Map(); for (const k of kids) if (k.fixed) { const fk = this.world_(k); F.set(k, fk); for (const [b] of old) if (!b.gone && b.fixed) this.join(k, b, fk) } if (soft) { const L = [...F.keys()]; for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) this.join(L[i], L[j], F.get(L[i]), F.get(L[j]), true) } }
    if (p.inside) { const inside = p.inside; for (const q of inside) this.place(q, add(this.at_(p), [0, 0, 0]), q.rot) } return kids
  }
  at_(p) { return p.at }

  // ---- the cut ----
  /** eye and a line of directions drawn on the screen (world space, unit). A closed line takes a plug out; an open one splits. → { made, points } */
  slice(eye, line, { closed = false, range = 45, ground = false, world = worldOf(eye[0]) } = {}) {
    const made = [], sparks = [], all = [...this.pieces].filter(p => worldOf(p.at[0]) === world && len(sub(p.at, eye)) < range + p.size && p.kind !== 'core' && !p.floor && (ground || !p.anchor)), gap = .004
    if (closed) {
      const mid = unit(line.reduce((s, d) => add(s, d), [0, 0, 0])), planes = line.map((a, i) => { let n = unit(cross(a, line[(i + 1) % line.length])); if (dot(n, mid) > 0) n = [-n[0], -n[1], -n[2]]; return n })
      for (const p of all) { const e = this.local(p, eye), N = planes.map(n => this.dir(p, n)); if (dot(sub(p.at, eye), mid) < -p.size) continue; let core = p.faces; const outer = []; for (const n of N) { const [a, b] = clip(core, n, dot(n, e)); if (b && b !== core) outer.push(b); core = a; if (!core) break } if (!core || !outer.length) continue
        for (const n of N) core = core && clip(core, n, dot(n, e) - gap)[0]; if (!core) continue
        const front = Math.min(...points(core).map(q => dot(sub(this.out(p, q), eye), mid))); if (front > range || front < -.5) continue
        for (const f of core) if (f.cut) for (const q of f.p) sparks.push(this.out(p, q)); const kids = this.split(p, [core, ...outer], { loose: i => i === 0, soft: true }); made.push(...kids); this.kick(kids[0], add(mid.map(x => x * 4.6), [0, .3, 0]), .5) }
    } else for (let s = 0; s < line.length - 1; s++) {
      const a = line[s], b = line[s + 1], n = unit(cross(a, b)), s0 = unit(cross(n, a)), s1 = unit(cross(b, n)), pool = [...new Set([...all, ...made])].filter(p => !p.gone)
      for (const p of pool) { if (Math.abs(dot(n, sub(p.at, eye))) > p.size + .01) continue /* the plane does not reach it */; const e = this.local(p, eye), N = this.dir(p, n), d = dot(N, e); let cap = section(p.faces, N, d); if (!cap) continue; const A = this.dir(p, s0), B = this.dir(p, s1); cap = trim(trim(cap, [-A[0], -A[1], -A[2]], -dot(A, e)), [-B[0], -B[1], -B[2]], -dot(B, e)); if (cap.length < 3 || Math.min(...cap.map(q => len(sub(q, e)))) > range) continue
        const parts = clip(p.faces, N, d, gap); if (!parts[0] || !parts[1] || Math.min(volume(parts[0]), volume(parts[1])) < 2e-4) continue; for (const q of cap) sparks.push(this.out(p, q)); const kids = this.split(p, parts, { recipe: { c: [N, d, gap] } }); made.push(...kids); kids.forEach((k, i) => this.live(k) && this.kick(k, n.map(x => x * (i ? .55 : -.55)), .3)) }
    }
    const fell = made.length ? this.settle(p => this.kick(p, [0, -.1, 0], .15)) : []; return { made: made.filter(p => !p.gone), points: sparks, fell }
  }

  // ---- breaking ----
  // Pieces marked `floor` are never cut, broken, freed or eaten: there is always ground to stand on.
  /** Break one piece round a point (world space). */
  break(p, at, { count = 10, force = 0, dir, out, reach = .85 } = {}) {
    if (p.gone || p.floor || p.held === 'art' || p.vol < .004) return []; if (this.pieces.size > this.limit - 40 && !this.back) this.room(40, .35, p); if (this.pieces.size > this.limit && p.kind !== 'core') return []; const { lo, hi } = bounds(p.faces), c = this.local(p, at).map((x, i) => Math.min(hi[i], Math.max(lo[i], x))), near = Math.max(.25, Math.min(reach, p.size * .5)), n = Math.min(count, 4 + Math.ceil(p.vol * 12)), recipe = { b: [n, this.rand() * 2 ** 31 >>> 0, ...c, near] }, parts = shatter(p.faces, seedsOf(p.faces, recipe.b)); if (parts.length < 2) return []; const cs = parts.map(f => len(sub(centre(f), c))), blast = near * (out && p.fixed ? 2.1 : 1.5), kids = this.split(p, parts, { heat: .25, soft: true, recipe, loose: i => cs[i] < blast || !p.fixed })
    for (const k of kids) if (!k.fixed && force && out && p.fixed) { const s = force * (.35 + this.rand() * .55) / Math.cbrt(1 + k.vol * 6); this.kick(k, out.map((x, i) => x * s + (this.rand() - .5) * force * .4 + (i === 1 ? force * .18 : 0)), force * .8) } else if (!k.fixed && force) { const d = sub(k.at, at), l = Math.max(.3, len(d)); this.kick(k, add(d.map(x => x / l * force / (1 + l)), dir ?? [0, 0, 0], force * .5 / (1 + l)), force * .7) } const bits = this.back ? [] : kids.filter(k => !k.fixed && !k.gone && !k.held && k.vol < .009); for (const k of bits) this.drop(k); this.tap?.broke(p, at); this.on.broke?.(p, at, kids, bits); return kids.filter(k => !k.gone)
  }
  /** Push from a point; close pieces break. */
  blast(at, radius, force, dir) { this.on.blast?.(at, radius, force); const world = worldOf(at[0]), L = [...this.pieces].filter(p => worldOf(p.at[0]) === world && len(sub(p.at, at)) < radius + p.size), made = []; for (const p of L) { if (p.gone) continue; const q = this.local(p, at), inside = Math.max(...p.faces.map(f => dot(f.n, sub(q, f.p[0])))); if (inside > radius || p.held === 'art') continue; if (p.floor) continue; if (inside < radius * .5 && p.kind !== 'core') { const face = p.faces.reduce((a, f) => dot(f.n, sub(q, f.p[0])) > dot(a.n, sub(q, a.p[0])) ? f : a); made.push(...this.break(p, at, { count: radius > 2 ? 44 : 32, force, dir, out: spin(p.rot, face.n), reach: Math.max(.85, radius * .62) })); if (!p.gone && !p.fixed) this.kick(p, this.away(p, at, force)) } else if (!p.fixed) this.kick(p, this.away(p, at, force / (1 + inside)), 2) } this.settle(p => this.kick(p, this.away(p, at, 1))); return made }
  away(p, at, f) { const d = sub(p.at, at), l = Math.max(.4, len(d)); return d.map(x => x / l * f / Math.max(1, p.vol ** .4)) }

  // ---- ground and origins ----
  /** What every piece was when the world was made: so that it can be made whole again. */
  keep() { this.first = [...this.pieces]; for (const p of this.first) p.home = { at: [...p.at], rot: [...p.rot], fixed: p.fixed, anchor: p.anchor, held: p.held, look: p.look, density: p.density, strength: p.strength, lift: p.lift, stuff: p.stuff, links: new Map(p.links) } }
  /** A place in the first world for a piece or a shard of it. */
  place0(p) { const o = p.origin ?? p; return { at: add(o.home.at, spin(o.home.rot, sub(p.off, o.off))), rot: o.home.rot } }
  /** Everything of world w is what it was at the start; shards become the stones they came from. Things in the pocket stay there. */
  restore(w) {
    const out = new Set(), mine = p => (p.origin ?? p).home && worldOf((p.origin ?? p).home.at[0]) === w; for (const p of this.pieces) if (p.stored && mine(p)) out.add(p.origin ?? p); let n = 0
    for (const p of [...this.pieces]) if (p.origin && !p.stored && p.origin.home && mine(p) && !out.has(p.origin)) this.drop(p)
    for (const o of this.first) { const h = o.home; if (worldOf(h.at[0]) !== w || out.has(o)) continue; if (o.gone || o.fixed !== h.fixed || o.look !== h.look || o.held !== h.held || o.fading || len(sub(o.at, h.at)) > .01) { this.mend(o); n++ }
      const old = o.links; o.links = new Map([...h.links].filter(([b]) => !out.has(b))); this.remember(() => { o.links = old }) } this.allShaken = true; return n
  }
  /** One piece is at home again and whole, as it was at the start. */
  mend(o) {
    const h = o.home; if (!o.gone) this.drop(o); const was = Object.fromEntries(KEYS.map(k => [k, o[k]])); if (o.look !== h.look) this.on.forget?.(o); const { links, ...s } = h; Object.assign(o, s, { at: [...h.at], rot: [...h.rot], past: [], vel: [0, 0, 0], ang: [0, 0, 0], rest: false, taken: false, fading: null, hot: this.clock, heat: 1 })
    this.enter(o); this.remember(() => { this.leave(o); if (was.look !== o.look) this.on.forget?.(o); Object.assign(o, was) })
  }
  /** Destroyed things slowly come back. A piece that has been away for `wait` seconds returns once all that holds it stands, nothing moves about there and near(place) is false; the lowest first, `rate` a second. → how many came back now. */
  regrow(dt, { wait = 25, rate = 6, near = () => false, all = false } = {}) { // all: the whole city at once, whatever flies about
    if (this.back || this.still || !this.first || this.turned.size) return 0; this.due = Math.min(Math.max(1, rate * .3), (this.due ?? 0) + dt * rate); if (this.due < 1 || this.clock < (this.looked ?? -1) + .15 && this.clock > this.looked) return 0; this.looked = this.clock
    const ok = o => { const h = o.home; return !o.gone && o.fixed && o.look === h.look && !o.fading && Math.abs(o.at[0] - h.at[0]) + Math.abs(o.at[1] - h.at[1]) + Math.abs(o.at[2] - h.at[2]) < .01 }, L = []
    for (const o of this.first) { if (!o.home.fixed || o.anchor && o.fixed || o.kind) continue; if (ok(o)) { o.lost = null; continue } if (o.lost == null || o.lost > this.clock) o.lost = this.clock; if (this.clock - o.lost > wait) L.push(o) } if (!L.length) return 0
    const moving = [], shards = new Map(); for (const p of this.pieces) { if (!p.fixed && !p.rest && (p.speed ?? 0) > .8) moving.push(p); if (p.origin) { const s = shards.get(p.origin); if (s) s.push(p); else shards.set(p.origin, [p]) } } let n = 0
    for (const o of L.sort((a, b) => (a.rank ?? 1e9) - (b.rank ?? 1e9))) {
      if (this.due < 1) break; const h = o.home, S = shards.get(o) ?? [], mine = p => p.held || p.stored; if (!o.gone && mine(o) || S.some(mine)) continue; let held = true; for (const b of h.links.keys()) if (!b.anchor && (b.rank ?? 1e9) < (o.rank ?? 1e9) && !kin(b, 'weak') && !ok(b)) { held = false; break }
      if (!held || !all && moving.some(p => p !== o && len(sub(p.at, h.at)) < o.size + p.size + .6) || near(h.at, o)) continue
      for (const p of S) if (!p.gone) this.drop(p); this.mend(o); this.due--; n++; o.lost = null; const B = this.bounds_(o); for (const p of [...this.pieces]) if (!p.fixed && !p.held && !p.kind && !p.stored && p.at.every((x, i) => x > B.lo[i] - .05 && x < B.hi[i] + .05)) { this.drop(p); this.on.dust?.(p) } // rubble lying in its place
      const links = o.links = new Map(); for (const [b, l] of h.links) if (b.home && ok(b)) { links.set(b, l); const m = b.links.get(o), k = b.home.links.get(o); b.links.set(o, k); this.remember(() => m ? b.links.set(o, m) : b.links.delete(o)); this.shaken.add(b) }
      const F = this.world_(o); for (const p of this.pieces) if (p.fixed && !p.home && this.near(o, p)) { this.join(o, p, F); if (links.has(p)) this.remember(() => p.links.delete(o)) } this.on.mended?.(o) // broken neighbours that still hang there
    }
    if (n) this.settle(); return n
  }

  // ---- time ----
  step(dt) {
    if (this.back || !dt) return; const { world } = this, calm = this.fine > 0 && !this.still && !this.turned.size; if (calm) this.unpark(); for (const p of this.pieces) if (this.live(p) && !p.rest) { const v = p.body.linvel(), w = p.body.angvel(); p.vy = v.y; p.speed = Math.hypot(v.x, v.y, v.z) + Math.hypot(w.x, w.y, w.z) * p.size * .4 } else p.speed = 0; world.timestep = Math.max(1e-4, dt); world.step(this.events); if (this.still) return; this.clock += dt; const hits = []
    this.events.drainContactForceEvents(e => { const a = this.get(e.collider1()), b = this.get(e.collider2()); if (a && b) hits.push([a, b, e.maxForceMagnitude()]) })
    for (const p of this.pieces) if (this.live(p) && !p.park) { if (p.body.isSleeping()) { if (!p.rest) { this.read(p); this.shot(p); p.rest = true } continue } if (p.rest) this.wake(p); this.read(p); if (calm) { const k = p.mark ??= [...p.at]; if (p.speed < 1 && Math.abs(p.at[0] - k[0]) + Math.abs(p.at[1] - k[1]) + Math.abs(p.at[2] - k[2]) < .07 && p.lift == null && !p.kind) { // by the way it has gone: speed alone trembles
      if ((p.calm = (p.calm ?? 0) + dt) > 1) this.park(p) } else { if (p.calm > .3) this.stirred(p); p.calm = 0; p.mark = null } } }
    if (this.pieces.size > this.limit - 130) this.room(6); if (this.clock >= this.nextShot) { this.nextShot = this.clock + RATE; for (const p of this.pieces) if (this.live(p) && !p.rest) this.shot(p); this.forget() }
    let n = 0; for (const [a, b, f] of hits.sort((x, y) => y[2] - x[2])) for (const p of [a, b]) { const blow = Math.max(a.speed ?? 0, b.speed ?? 0); if (blow < 1.3) continue; if (p.park && f > p.vol * p.density * 20) this.wake(p); if (p.gone || p.tough || p.held || this.clock - p.hot < .3) continue; const need = 26000 * p.strength * Math.max(.12, p.vol ** .67) * (1 + (p.gen ?? 0) * .55); if (f > need * .25) { if (blow > 2.2 && p.vol > .05) this.tap?.hit(p, blow); this.on.hit?.(p, p === a ? b : a, f / need, blow) } if (f > need && (n < this.blows || p.kind === 'core') && (p.kind || p.vol > this.crumb && (p.gen ?? 0) < this.grain) && !p.anchor) { const o = p === a ? b : a, at = this.contact(p, o); if (p.kind === 'orb') { this.on.burst?.(p); n++; continue } n++; this.break(p, at, { count: 9, force: 1.2 }); if (p.fixed || p.gone) this.settle() } }
    for (const p of this.pieces) if (!p.fixed && !p.stored && (Math.abs(p.at[1]) > 150 || Math.abs(p.at[2]) > 260 || Math.abs(p.at[0] - worldOf(p.at[0]) * SPAN) > 260)) this.drop(p)
  }
  /** Old small rubble turns to dust when there is too much of it, so that breaking never has to stop. Time gives it back. */
  room(n, age = 1.6, not) {
    if (this.fine && n < 10) { if (this.clock < this.swept && this.swept < this.clock + 1) return; this.swept = this.clock + .4; n *= 14 } // where there is a lot of it, seldom and many at once: every stone taken away wakes its neighbours
    const L = []; for (const p of this.pieces) if (!p.fixed && p !== not && !p.held && !p.kind && !p.stored && (p.gen ?? 0) > 0 && this.clock - p.hot > age) { if (L.length === n && p.vol >= L[n - 1].vol) continue; let i = Math.min(L.length, n - 1); while (i && L[i - 1].vol > p.vol) { L[i] = L[i - 1]; i-- } L[i] = p } for (const p of L) { this.drop(p); this.on.dust?.(p) } }
  contact(a, b) { let at = null; if (a.coll && b.coll) this.world.contactPair(a.coll, b.coll, m => { if (m.numSolverContacts()) { const q = m.solverContactPoint(0); if (q) at = arr(q) } }); return at && at.every(Number.isFinite) ? at : a.at.map((x, i) => (x * b.size + b.at[i] * a.size) / (a.size + b.size)) }
  read(p) { const t = p.body.translation(), q = p.body.rotation(); if (Number.isFinite(t.x)) { p.at = arr(t); p.rot = quat(q) } }
  forget() { const t = this.clock - this.memory; let i = 0; while (i < this.log.length && this.log[i].t < t) i++; if (i) for (const l of this.log.splice(0, i)) if (l.lost?.gone) this.on.forget?.(l.lost); for (const p of this.pieces) if (p.past.length > 2 && p.past[1][0] < t) { let k = 1; while (k < p.past.length - 1 && p.past[k][0] < t) k++; p.past.splice(0, k - 1) } }
  /** Time runs back: begin, then rewind(dt) each frame, then end. The present is lost, as it should be. */
  begin() { if (this.back) return; this.stop(false); for (const p of this.pieces) if (this.live(p)) { [p.vel, p.ang] = this.vels(p); this.shot(p); this.solid(p, true) } this.back = true; this.from = this.clock }
  get oldest() { return Math.max(0, (this.from ?? this.clock) - this.memory) }
  rewind(dt) {
    if (!this.back) return false; const t = Math.max(this.oldest, this.clock - dt); this.clock = t; while (this.log.length && this.log.at(-1).t > t) this.log.pop().undo()
    for (const p of this.pieces) { const h = p.past; let b = null; while (h.length > 1 && h.at(-1)[0] > t) b = h.pop(); const a = h.at(-1); if (!a) continue; if (b) { const k = Math.min(1, Math.max(0, (t - a[0]) / Math.max(1e-6, b[0] - a[0]))), far = Math.abs(a[1] - b[1]) > SPAN / 2, m = i => far ? a[i] : a[i] + (b[i] - a[i]) * k, s = a[4] * b[4] + a[5] * b[5] + a[6] * b[6] + a[7] * b[7] < 0 ? -1 : 1, q = [4, 5, 6, 7].map(i => a[i] + (b[i] * s - a[i]) * k), l = Math.hypot(...q) || 1; p.at = [m(1), m(2), m(3)]; p.rot = q.map(x => x / l); p.vel = [m(8), m(9), m(10)]; p.ang = [m(11), m(12), m(13)]; h.push([t, ...p.at, ...p.rot, ...p.vel, ...p.ang]) } else { p.at = a.slice(1, 4); p.rot = a.slice(4, 8); p.vel = a.slice(8, 11); p.ang = a.slice(11, 14) } p.rest = false; p.body.setTranslation(xyz(p.at), false); p.body.setRotation({ x: p.rot[0], y: p.rot[1], z: p.rot[2], w: p.rot[3] }, false); this.on.moved?.(p) }
    this.world.timestep = 1e-4; this.world.step(this.events); this.events.clear(); return t > this.oldest
  }
  end() { if (!this.back) return; this.back = false; this.allShaken = true; this.nextShot = this.clock; for (const p of this.pieces) if (!p.fixed && !p.held) this.solid(p, false) }
}
export { triangles }
