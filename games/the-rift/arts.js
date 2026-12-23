// The third row of powers: tricks, and things raised out of rubble. A mirror, a change of places, a phantom, armour of stones, hands, swords, a giant.
// What is made of matter is made only where matter is real (the host, or a game alone). The other computers see it come, and draw the sparks themselves.
import * as T from 'three/webgpu'
import { mrt, positionGeometry, normalWorld, positionWorld, cameraPosition, uniform, vec3, vec4, vec2, abs, fract, max, min, pow, dot as dotN, normalize, smoothstep, time } from 'three/tsl'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { box, rock } from './hull.js'
export const ARTS = ['Mirror', 'Swap', 'Phantom', 'Armour', 'Hands', 'Swords', 'Giant', 'Lightning', 'Comet', 'Tornado']
export const ARTTINT = [[.55, .95, 1], [.4, 1, .8], [.72, .7, 1], [.86, .72, .52], [.9, .6, .36], [1, .9, .62], [1, .5, .2], [.45, .72, 1], [1, .42, .14], [.62, .86, .8]]
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), r = (a = -1, b = 1) => a + (b - a) * Math.random(), ease = x => 1 - (1 - clamp(x)) ** 3, plus = (a, b, k = 1) => a.map((x, i) => x + b[i] * k), minus = (a, b) => a.map((x, i) => x - b[i]), size = a => Math.hypot(...a), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], any = (k = 1) => { const a = [r(), r(), r()], l = size(a) || 1; return a.map(x => x / l * k) }, unit = a => { const l = size(a) || 1; return a.map(x => x / l) }
const V = new T.Vector3(), Q = new T.Quaternion(), X = new T.Matrix4(), node = (p, x = 0, y = 0, z = 0) => { const o = new T.Object3D(); o.position.set(x, y, z); p?.add(o); return o }
/** A sword along +y, the point up. */
const SWORD = (() => { const b = new T.CylinderGeometry(.045, .1, 1.35, 4, 1).rotateY(Math.PI / 4).scale(1.25, 1, .28).translate(0, .95, 0), tip = new T.ConeGeometry(.045, .22, 4, 1).rotateY(Math.PI / 4).scale(1.25, 1, .28).translate(0, 1.735, 0), g = new T.BoxGeometry(.46, .06, .08).translate(0, .25, 0), h = new T.CylinderGeometry(.03, .036, .3, 8).translate(0, .08, 0), e = new T.OctahedronGeometry(.06).translate(0, -.1, 0); return mergeGeometries([b, tip, g, h, e].map(q => q.index ? q.toNonIndexed() : q)) })()
let steel = null; const swordOf = () => { if (!steel) { steel = new T.MeshStandardNodeMaterial({ color: 0xffd9a0, metalness: .55, roughness: .3 }); const y = positionGeometry.y, rim = abs(dotN(normalWorld, normalize(cameraPosition.sub(positionWorld)))).oneMinus(); steel.emissiveNode = vec3(1.5, .72, .16).mul(smoothstep(.25, 1.7, y).mul(1.5).add(.25)).add(vec3(3, 2.1, 1).mul(pow(rim, 3))) } const m = new T.Mesh(SWORD, steel); m.castShadow = true; return m }
/** A hand on joints. grip 0: open, 1: a fist. */
function handRig() { const g = node(null), palm = node(g, 0, 1.25, 0), parts = [[palm, [1.5, 1.7, .5]], [node(g, 0, .1, 0), [1.05, 1.5, .55]]], f = []; for (let i = 0; i < 4; i++) { const a = node(palm, -.57 + i * .38, .82, 0), b = node(a, 0, .78 - Math.abs(i - 1.4) * .07, 0); parts.push([node(a, 0, .38, 0), [.33, .74, .36]], [node(b, 0, .33, 0), [.29, .66, .32]]); f.push([a, b, i]) } const t = node(palm, .8, -.3, .1), t2 = node(t, 0, .7, 0); parts.push([node(t, 0, .34, 0), [.36, .7, .4]], [node(t2, 0, .28, 0), [.31, .58, .34]]); return { g, parts, pose(k) { for (const [a, b, i] of f) { a.rotation.set(k * 1.45 - .12, 0, (i - 1.5) * -.09 * (1 - k)); b.rotation.x = k * 1.55 } t.rotation.set(k * .9, 0, -.75 + k * .5); t2.rotation.set(k * .9, 0, k * .7) } } }
/** Nine metres of stones that walk. */
function giantRig() {
  const g = node(null), hips = node(g, 0, 4.1, 0), chest = node(hips, 0, .7, 0), parts = [[node(hips, 0, .1, 0), 1.15, [1.25, .7, .9]], [node(chest, 0, 1.1, 0), 1.75, [1.15, .82, .72]], [node(chest, -.95, 1.75, .05), .95, [1, .8, .9]], [node(chest, .95, 1.75, .05), .95, [1, .8, .9]], [node(chest, 0, 1.9, -.5), 1, [1.3, .8, .7]]], head = node(chest, 0, 2.75, .25); parts.push([head, .72, [.85, 1, .9]]); const L = {}
  for (const s of [-1, 1]) { const a = node(chest, s * 1.75, 1.75, 0), b = node(a, 0, -1.85, 0), h = node(b, 0, -1.95, 0); parts.push([node(a, 0, -.9, 0), .95, [.6, 1.05, .62]], [node(b, 0, -.85, 0), 1, [.62, 1, .66]], [h, .86, [.95, .9, .95]]); const c = node(hips, s * .72, -.2, 0), k = node(c, 0, -1.9, 0), f = node(k, 0, -1.75, .2); parts.push([node(c, 0, -.9, 0), 1.05, [.62, 1, .66]], [node(k, 0, -.8, 0), .95, [.58, 1, .62]], [f, .75, [.85, .5, 1.25]]); L[s] = { a, b, h, c, k } } return { g, hips, chest, head, parts, L }
}

export function arts(C) {
  const { A } = C; let mirror = null, armour = null, giant = null, hands = [], swords = [], fan = null, shell = null, comet = null, storm = null
  const real = () => !C.M.mirror, sparks = (at, n, v, c, s = .02) => { for (let i = 0; i < n; i++) C.show.sparks.emit(at, any(v * Math.random()), r(.3, .9), c, s) }, dust = (at, n, v, s = .8) => { for (let i = 0; i < n; i++) C.show.dust.emit(plus(at, any(.6)), [r() * v, r(.2, v * .6), r() * v], r(1.4, 3), [.66, .62, .57], r(.5, 1) * s) }
  const ground = at => { const u = C.up(), h = C.cast(plus(at, u, 1.2), u.map(x => -x), 60, true); return h ? h.at : at }, flat = () => { const u = C.up(), d = C.dirOf(), v = plus(d, u, -dot(d, u)); return size(v) > .05 ? unit(v) : C.sides(u)[0] }
  /** Things of these spells stand in nobody's way and are not a part of the past. */
  const made = (faces, at, rot, o = {}) => { const { M } = C, p = M.add(faces, { at, rot, look: 'stone', density: 1800, ...o }, true); if (p.stub) return null; p.held = 'art'; p.taken = true; M.solid(p, true); if (!o.solid) p.coll.setEnabled(false); return p }
  const put = (p, o, k = 1, from) => { if (!p || p.gone) return; o.updateWorldMatrix(true, false); o.matrixWorld.decompose(V, Q, VS); const at = V.toArray(); C.M.place(p, from ? at.map((x, i) => from[i] + (x - from[i]) * k) : at, Q.toArray()); p.past.length = 1 }
  /** Let a piece fall. It belongs to the past from now on. */
  const loose = (p, v, w) => { const { M } = C; if (!p || p.gone) return; p.coll.setEnabled(true); p.vel = [0, 0, 0]; p.ang = [0, 0, 0]; p.held = null; M.solid(p, false); p.past = []; p.hot = M.clock; M.shot(p); M.remember(() => { M.leave(p) }, p); if (v) M.push(p, v, w) }
  const away = p => { if (p && !p.gone) C.M.leave(p) }, stand = (g, at, f, u, s) => { const x = new T.Vector3().crossVectors(V.set(...u), VF.set(...f)).normalize(); X.makeBasis(x, new T.Vector3(...u), new T.Vector3(...f)); g.quaternion.setFromRotationMatrix(X); g.position.set(...at); g.scale.setScalar(s) }

  // ---- mirror: what flies at me flies back ----
  function reflecting(dt) {
    const m = mirror, d = C.dirOf(), at = C.eye(), { M } = C; if ((m.t += dt) > 1.7) { mirror = null; shell.visible = false; return } shell.visible = true; shell.position.set(...plus(at, d, C.local ? .35 : .15)); shell.quaternion.copy(C.camera.quaternion); shell.userData.k.value = clamp(m.t / .12) * clamp((1.7 - m.t) / .3); shell.userData.hit.value = Math.max(0, shell.userData.hit.value - dt * 3)
    const back = (pos, v) => { const h = C.look(d, 80), to = unit(minus(h?.at ?? plus(at, d, 60), pos)); shell.userData.hit.value = 1; sparks(pos, 26, 9, [3, 8, 10]); C.ring(pos, d, .4, 7, 16, .3); A.shatter?.(pos); C.tremble(.35); return to.map(x => x * Math.max(26, size(v) * 1.15)) }
    for (const b of C.shots()) if (b.who?.id !== C.id && size(minus(b.at, at)) < 3.4 + b.s && dot(b.v, minus(at, b.at)) > 0) { b.v = back(b.at, b.v); b.who = M.who; b.t = 0; b.seen = null }
    if (real()) for (const p of M.pieces) if (!p.fixed && !p.held && p.speed > 5 && size(minus(p.at, at)) < 2.8 + p.size && dot(M.vels(p)[0], minus(at, p.at)) > 0) M.push(p, back(p.at, M.vels(p)[0]))
  }

  // ---- armour: rubble flies up and goes round me ----
  function dress(dt) {
    const a = armour, { M } = C, u = C.up(), at = C.me.at; a.t += dt; if (real()) {
      if (a.t < 1.1 && a.list.length < 14 && (a.next -= dt) < 0) { a.next = .05; const free = [...M.pieces].filter(p => M.live(p) && !p.floor && p.kind !== 'core' && p.vol > .003 && p.size < .62 && size(minus(p.at, at)) < 11).sort((x, y) => size(minus(x.at, at)) - size(minus(y.at, at)))[0]; if (free) { M.hold(free, true, 'armour'); free.coll.setEnabled(false); free.taken = true; a.list.push({ p: free, from: [...free.at], t: 0, a: a.list.length * 2.4, y: r(-.75, -.12), w: r(1.05, 1.5) }) } else if (a.tries++ < 3) { const s = [...M.pieces].filter(p => p.fixed && !p.anchor && !p.floor && p.kind !== 'core' && size(minus(p.at, at)) < 9 + p.size).sort((x, y) => size(minus(x.at, at)) - size(minus(y.at, at)))[0]; if (s) { M.break(s, at, { count: 14, force: 2, reach: 1.6 }); M.settle() } } }
      const left = C.guardLeft?.() ?? 1; while (a.list.length && a.t > 1.2 && a.list.length > Math.ceil(a.full * left)) fall(a.list.pop()); if (a.t < 1.2) a.full = a.list.length; const [x, y] = C.sides(u)
      for (const s of a.list) { if (s.p.gone) continue; s.t += dt; s.a += dt * 2.2; const q = plus(plus(plus(at, x, Math.cos(s.a) * s.w), y, Math.sin(s.a) * s.w), u, s.y + Math.sin(s.t * 2 + s.w * 9) * .06), k = ease(s.t / .45); V.set(...u); Q.setFromAxisAngle(V, s.a); M.place(s.p, s.from.map((x, i) => x + (q[i] - x) * k), Q.toArray()) } }
    if (Math.random() < .3) C.show.dust.emit(plus(at, any(1.2)), [r() * .5, .4, r() * .5], 1, [.7, .64, .55], .22); if (a.t > 13 || a.t > 1.5 && (C.guardLeft?.() ?? 1) <= 0) undress()
  }
  const fall = s => { const { M } = C; if (!s.p.gone) { s.p.coll.setEnabled(true); M.hold(s.p, false) } }
  function undress(v) { const a = armour; armour = null; if (!a) return; for (const s of a.list) { fall(s); if (v && !s.p.gone) C.M.push(s.p, plus(v, any(3))) } C.guard(0, 0) }

  // ---- hands of the ground ----
  function raise(at, f, wall) { const R = handRig(), u = C.up(), h = { R, at, f, u, wall, t: 0, s: wall ? 1.75 : 1.85, list: null, met: new Set(), who: C.M.who }; if (real()) h.list = R.parts.map(([, d]) => made(box(...d.map(x => x * h.s)), at, [0, 0, 0, 1], { look: 'stone', solid: wall })); hands.push(h); A.rise?.(at); C.tremble(.4, at); C.scar(at, 2.4, { burn: .2, heat: .2 }); for (let i = 1; i < 3; i++) C.ring(at, u, i, 7, 26, .8) }
  function grow(h, dt) {
    const { M } = C; h.t += dt; const long = h.wall ? 6 : 2.1, up = ease(h.t / .32), sink = clamp((h.t - long) / .45), grip = h.wall ? .1 : ease((h.t - .26) / .22), top = plus(h.at, h.u, 2.6 * h.s * .6); stand(h.R.g, plus(h.at, h.u, (up - 1 - sink) * 4.6 * h.s * .62), h.f, h.u, h.s); h.R.pose(grip); if (h.list) h.R.parts.forEach(([o], i) => put(h.list[i], o)); if (h.t < .4) dust(plus(h.at, any(1)), 3, 3)
    if (!h.wall && h.t > .24 && !h.done) { h.done = true; A.crash?.(top); C.quake(top, .7); C.zone(top, 2.9, 32, 0, { bind: 1.5, through: true }); M.blast(top, 1.8, 9); sparks(top, 30, 7, [9, 3, .6]); dust(top, 14, 4) } if (h.wall && !h.done && h.t > .05) { h.done = true; C.zone(plus(h.at, h.u, 1.5), 2.2, 16, 11, {}) }
    if (sink < 1) return true; h.list?.forEach(away); dust(h.at, 12, 3); return false
  }

  // ---- swords ----
  const aimAt = far => C.look(C.dirOf(), far)?.at ?? plus(C.eye(), C.dirOf(), far * .7)
  const pool = [], lay = (m, at, d) => { m.position.set(...at); m.quaternion.setFromUnitVectors(VY, V.set(...d)) }, sheathe = b => { b.m.removeFromParent(); pool.push(b.m) }
  const forge = (at, d) => { sparks(at, 10, 2.5, [9, 7, 3], .016); const m = pool.pop() ?? swordOf(); shell.parent.add(m); lay(m, at, d); return { m, at, d, t: 0, who: C.M.who } }
  function fanOut(dt, L) {
    const F = fan, u = C.up(), d = C.dirOf(), s = unit([-(d[1] * u[2] - d[2] * u[1]), -(d[2] * u[0] - d[0] * u[2]), -(d[0] * u[1] - d[1] * u[0])]); F.t += dt; if (F.list.length < 9 && (F.next -= dt) < 0) { F.next = .1; F.list.push(forge(plus(C.eye(), u, 1), d)); A.ready?.() }
    F.list.forEach((b, i) => { const k = (i % 2 ? 1 : -1) * Math.ceil(i / 2) * .34, to = plus(plus(plus(C.eye(), d, .9), s, Math.sin(k) * 2.1), u, Math.cos(k) * 1.35 - .1); b.at = b.at.map((x, j) => x + (to[j] - x) * Math.min(1, dt * 16)); b.d = unit(minus(aimAt(70), b.at)); lay(b.m, b.at, b.d); if (Math.random() < .2) C.show.sparks.emit(plus(b.at, b.d, r(0, 2)), any(.5), .4, [8, 6, 2.6], .01) })
    if (!L) { fan = null; F.list.forEach((b, i) => { b.wait = i * .045; b.to = null; b.v = 78; swords.push(b) }); C.kick(1.2); C.hurl(.6); A.launch?.() }
  }
  function rain() { const h = C.look(C.dirOf(), 70), at = h?.at ?? ground(plus(C.eye(), C.dirOf(), 22)), u = C.up(), [x, y] = C.sides(u), s0 = C.seed(), q = k => { const v = Math.sin(s0 * 91.7 + k * 78.233) * 43758.5453; return v - Math.floor(v) }; A.riser?.(); for (let i = 0; i < 24; i++) C.after(.25 + i * .07, () => { const a = q(i) * 6.283, l = Math.sqrt(q(i + 40)) * 5, to = plus(plus(at, x, Math.cos(a) * l), y, Math.sin(a) * l), from = plus(plus(to, u, 26), x, 5), b = forge(from, unit(minus(to, from))); b.wait = .16; b.v = 62; b.rain = true; swords.push(b) }) }
  function flyBlade(b, dt0) {
    const { M } = C, dt = dt0 * C.slow(b.at); b.t += dt0; if (b.stuck) { if (b.t < b.stuck) return true; sparks(plus(b.at, b.d, .8), 14, 2, [8, 6, 2.6], .014); sheathe(b); return false } if ((b.wait -= dt) > 0) return true
    const step = b.v * dt, was = M.who; M.who = b.who; const h = C.cast(plus(b.at, b.d, .5), b.d, step + 1.5, true); for (let i = 0; i < 3; i++) C.show.sparks.emit(plus(b.at, b.d, -step * i / 3), any(.6), .3, [9, 6.5, 2.4], .014)
    if (h || b.t > 3) { if (h) { b.at = plus(h.at, b.d, -1.4); C.zone(h.at, b.rain ? 1.7 : 1.15, b.rain ? 12 : 9, 2.5); sparks(h.at, 14, 6, [9, 5, 1.6]); if (h.p) { dust(h.at, 3, 1.6, .5); A.knock(h.at, .2, .8, 'iron') } if (real() && h.p && !h.p.floor && !h.p.held && M.pieces.size < M.limit - 20) { const kids = M.break(h.p, h.at, { count: 5, force: 4, dir: b.d.map(x => x * 5), reach: .5 }); if (kids.length) M.settle() } } b.stuck = b.t + (h && h.p ? 2.4 : 0) } else b.at = plus(b.at, b.d, step)
    lay(b.m, b.at, b.d); M.who = was; return true
  }

  // ---- the giant ----
  function wake() { const u = [0, 1, 0], f = flat(), at = ground(plus(C.me.at, f, 7)), R = giantRig(); let n = 7; const rand = () => (n = n * 16807 % 2147483647) / 2147483647; giant = { R, at, f, u, t: 0, walk: 0, hit: 1.2, blow: null, who: C.M.who, list: real() ? R.parts.map(([, s, k]) => { const faces = rock(s, rand, 9).map(q => ({ ...q, p: q.p.map(v => [v[0] * k[0], v[1] * k[1], v[2] * k[2]]) })).map(q => ({ ...q, n: plane(q.p) })), from = plus(plus(at, any(6)), u, -1); return Object.assign(made(faces, from, [0, 0, 0, 1], { look: 'stone', strength: 3 }), { from }) }) : null }; A.rise?.(at); C.quake(at, 1); C.scar(at, 5, { burn: .4, heat: .9 }); if (C.local) C.word('Rise', 1.4); for (let i = 1; i < 5; i++) C.ring(at, u, i, 8 + i * 3, 40, 1.2) }
  function stride(dt) {
    const g = giant, { M } = C, { L } = g.R; g.t += dt; const foes = C.foes().filter(q => size(minus(q, g.at)) < 60).sort((a, b) => size(minus(a, g.at)) - size(minus(b, g.at))), aim = foes[0] ?? aimAt(60), to = minus(aim, g.at); to[1] = 0; const far = size(to), w = far > .1 ? unit(to) : g.f, k = Math.min(1, dt * 3); g.f = unit(plus(g.f.map(x => x * (1 - k)), w, k)); const go = g.t > 1.1 && far > 4.6 && !g.blow; if (go) { g.at = plus(g.at, g.f, dt * 6.4); g.walk += dt * 3.9 } const y = ground(plus(g.at, [0, 1, 0], .6))[1]; g.at[1] += (y - g.at[1]) * Math.min(1, dt * 5)
    const s = Math.sin(g.walk), n = Math.floor(g.walk / Math.PI); if (go && n !== g.step) { g.step = n; const f = plus(plus(g.at, C.sides([0, 1, 0])[0], 0), g.f, 1.2); C.quake(f, .5); dust(f, 10, 4); A.knock(f, 6, 1.2, 'stone'); M.blast(plus(g.at, [0, 1, 0], 3.2), 2.4, 7) }
    if (!g.blow && g.t > 1.2 && far < 7.5 && (g.hit -= dt) < 0) g.blow = { t: 0, s: g.side = -(g.side ?? 1) }; let arm = 0; if (g.blow) { const b = g.blow; b.t += dt; arm = b.t < .5 ? ease(b.t / .5) : b.t < .62 ? 1 - (b.t - .5) / .12 * 1.75 : -.75 * clamp((1.25 - b.t) / .5); if (b.t > .62 && !b.done) { b.done = true; const at = plus(g.at, g.f, 4.4); C.explode(plus(at, [0, .5, 0]), 1.5, false); A.crash?.(at); C.quake(at, 1.1); C.scar(at, 3.6, { burn: .2, heat: .4 }); C.zone(plus(at, [0, .8, 0]), 4.4, 38, 15); M.blast(plus(at, [0, 1, 0]), 3.4, 19); for (let i = 1; i < 5; i++) C.ring(at, [0, 1, 0], i, 9 + i * 4, 40, 1.1) } if (b.t > 1.25) { g.blow = null; g.hit = .55 } }
    stand(g.R.g, g.at, g.f, [0, 1, 0], 1); g.R.hips.position.y = 4.1 - Math.abs(s) * .16 * (go ? 1 : 0) - (arm < 0 ? .5 : 0); g.R.chest.rotation.set(arm < 0 ? .5 : -arm * .16 + .08, s * .12, 0); for (const q of [-1, 1]) { const l = L[q], x = go ? s * q : 0, hit = g.blow?.s === q ? arm : 0; l.c.rotation.x = -x * .5 - (arm < 0 ? .4 : 0); l.k.rotation.x = Math.max(0, x) * .7 + (arm < 0 ? .7 : .08); l.a.rotation.set(hit > 0 ? -hit * 2.9 : hit < 0 ? hit * 1.5 : x * .45, 0, q * .22); l.b.rotation.x = hit > 0 ? -.9 * hit : -.35 }
    if (g.list) g.R.parts.forEach(([o], i) => put(g.list[i], o, ease((g.t - i * .03) / .7), g.t < 1.6 ? g.list[i]?.from : null)); g.R.head.updateWorldMatrix(true, false); for (const x of [-.24, .24]) { V.set(x, .1, .62).applyMatrix4(g.R.head.matrixWorld); C.show.sparks.emit(V.toArray(), any(.2), .14, [12, 4, .6], .07) } if (Math.random() < .5) C.show.dust.emit(plus(plus(g.at, [0, 1, 0], r(1, 7)), any(1.6)), [0, -.6, 0], 2, [.62, .57, .5], .7)
    if (g.t > 13) crumble()
  }
  function crumble() { const g = giant; giant = null; if (!g) return; A.crash?.(g.at); C.quake(g.at, .8); dust(plus(g.at, [0, 3, 0]), 40, 5, 1.6); g.list?.forEach((p, i) => { loose(p, any(3)); if (i % 3 === 0) C.after(2.2, () => { if (!p.gone) C.vanish(p, 2.5, 'ash') }) }) }

  // ---- lightning: a mark on the ground, then the strike ----
  function strike(at, wait, k = 1) {
    const u = C.up(), [x, y] = C.sides(u); C.ring(at, u, 2.2 * k, -3, 22, .3); C.after(wait, () => {
      let p = plus(at, u, 34); const n = 17; for (let i = 1; i <= n; i++) { const q = plus(plus(plus(at, u, 34 * (1 - i / n)), x, i === n ? 0 : r(-1.3, 1.3)), y, i === n ? 0 : r(-1.3, 1.3)), d = minus(q, p); for (let j = 0; j < 9; j++) C.show.sparks.emit(plus(p, d, j / 9), any(.25), r(.12, .34), j % 3 ? [5, 9, 16] : [14, 15, 18], .05 * k); if (i % 4 === 2) { let b = q; const e = any(1.6); for (let j = 0; j < 12; j++) { b = plus(plus(b, e, .3), any(.22)); C.show.sparks.emit(b, any(.2), .2, [4, 7, 14], .025) } } p = q }
      sparks(plus(at, u, .2), 46, 11, [6, 9, 15], .02); C.explode(plus(at, u, .3), .7 * k, false); C.scar(at, 1.8 * k, { burn: 1, heat: 1.2 }); C.ring(at, u, .5, 11, 26, .4); C.zone(plus(at, u, .9), 2.5 * k, 40 * k, 7); C.quake(at, .5 * k); A.thunder?.(at, k); if (real()) { C.M.blast(plus(at, u, .2), 1.4 * k, 11); C.M.settle() } })
  }
  function thunderstorm() { const at = ground(aimAt(80)), u = C.up(), [x, y] = C.sides(u), s0 = C.seed(), q = k => { const v = Math.sin(s0 * 91.7 + k * 78.233) * 43758.5453; return v - Math.floor(v) }; A.riser?.(); for (let i = 0; i < 6; i++) { const a = q(i) * 6.283, l = i ? 2 + q(i + 20) * 5 : 0; strike(ground(plus(plus(plus(at, x, Math.cos(a) * l), y, Math.sin(a) * l), u, 4)), .5 + i * .24, .85) } }

  // ---- the comet: everybody sees where it will fall, and has three seconds to run ----
  const FALLS = 3.1, WIDE = 11
  function call() { const at = ground(aimAt(90)), u = C.up(), [x] = C.sides(u), from = plus(plus(at, u, 95), x, 52); let n = 11; const rand = () => (n = n * 16807 % 2147483647) / 2147483647; comet = { at, u, from, t: 0, next: 0, who: C.M.who, p: real() ? made(rock(2.3, rand, 10), from, [0, 0, 0, 1], { look: 'stone', strength: 3 }) : null }; A.atomRise?.(false); A.fall_?.(at); if (C.local) C.word('Comet', 1.6) }
  function falling(dt) {
    const c = comet, { M, show } = C, k = clamp(c.t / FALLS), [x, y] = C.sides(c.u); c.t += dt; const q = k * k * (1.6 - .6 * k), at = c.from.map((v, i) => v + (c.at[i] - v) * q), back = unit(minus(c.from, c.at))
    if (c.p && !c.p.gone) { Q.setFromAxisAngle(V.set(.6, .7, .39).normalize(), c.t * 3); M.place(c.p, at, Q.toArray()); c.p.past.length = 1 } for (let i = 0; i < 12; i++) { const a = plus(plus(at, any(1.9)), back, r(0, 5)); show.fire.emit(a, plus(any(2), back, 6), r(.35, .9), [1, 1, 1], r(1.1, 2.6)); show.sparks.emit(a, plus(any(6), back, 14), r(.4, 1.1), [12, 4, .7], r(.03, .08)) } if (Math.random() < .7) show.dust.emit(plus(at, back, 6), any(1), 2.4, [.3, .26, .24], 2.6)
    for (let i = 0; i < 5; i++) { const a = r(0, 6.283), e = plus(plus(c.at, x, Math.cos(a) * WIDE), y, Math.sin(a) * WIDE); show.sparks.emit(plus(e, c.u, .15), c.u.map(v => v * r(1, 4)), r(.4, .9), [10, 3, .5], .03) } if ((c.next -= dt) < 0) { c.next = .5 - k * .3; C.ring(c.at, c.u, WIDE, -WIDE * 1.6, 40, .5) } C.tremble(.1 + k * .5, c.at); if (k < 1) return
    comet = null; away(c.p); const g = plus(c.at, c.u, 1); C.explode(g, 4.4); A.crash?.(c.at); A.boom?.(c.at); C.quake(c.at, 1.8); C.scar(c.at, 10, { burn: 1, heat: 1.8 }); for (let i = 0; i < 5; i++) C.ring(c.at, c.u, 1 + i, 14 + i * 7, 50, 1.4); for (let i = 0; i < 260; i++) show.sparks.emit(g, plus(any(r(6, 26)), c.u, r(2, 12)), r(.6, 2), [11, 4, .8], r(.02, .07)); dust(c.at, 40, 9, 2.4)
    C.zone(g, WIDE, d => 125 * clamp(1.2 - d / WIDE, .3), 18, { through: true }); if (real()) { M.blast(g, 5.5, 24); M.blast(plus(c.at, c.u, 4.5), 4, 17); M.settle() }
  }

  // ---- the tornado: it walks to who is nearest, lifts what lies loose and tears a little off the houses ----
  function whirl() { const f = flat(), at = ground(plus(C.me.at, f, 7)); storm = { at, f, t: 0, hurt: .4, tear: .3, took: 0, roar: 0, a: 0, who: C.M.who }; if (C.local) C.word('Tornado', 1.6); A.riser?.(); C.ring(at, C.up(), 2, 9, 36, .8) }
  function spinning(dt) {
    const w = storm, { M, show } = C, u = C.up(); w.t += dt; const k = ease(w.t / .9) * clamp((10 - w.t) / .8), foe = C.foes().filter(q => size(minus(q, w.at)) < 70).sort((a, b) => size(minus(a, w.at)) - size(minus(b, w.at)))[0], to = foe && minus(foe, w.at); if (to) { const d = unit(plus(to, u, -dot(to, u))), e = Math.min(1, dt * 1.5); w.f = unit(w.f.map((x, i) => x * (1 - e) + d[i] * e)) } if (!to || size(to) > 1.5) w.at = plus(w.at, w.f, dt * 5.6); { const g = ground(plus(w.at, u, 1.5)), rise = dot(minus(g, w.at), u); w.at = plus(w.at, u, Math.max(-1, Math.min(1, rise)) * Math.min(1, dt * 4)) } w.a += dt * 7
    const [x, y] = C.sides(u); for (let i = 0; i < 30; i++) { const h = r(0, 1) ** 1.3 * 21 * k, R = (.7 + h * .27) * r(.8, 1.15), a = w.a + r(0, 6.283), c = Math.cos(a), s = Math.sin(a), sway = Math.sin(w.t * 1.7 + h * .22) * h * .07, p = plus(plus(plus(w.at, x, c * R + sway), y, s * R), u, h), v = plus(plus(x.map(q => -q * s * (9 + h * .5)), y, c * (9 + h * .5)), u, 5); if (i % 3) show.dust.emit(p, v, r(.35, .8), i % 2 ? [.52, .50, .47] : [.36, .36, .38], .7 + h * .07); else show.chips.emit(p, v, r(.4, .9), [.4, .37, .33], r(.03, .11)); if (i % 10 === 0) show.sparks.emit(p, v, .5, [2, 6, 5], .02) }
    if ((w.roar -= dt) < 0) { w.roar = .55; A.roar?.(w.at) } C.tremble(.25 * k, w.at); if ((w.hurt -= dt) < 0) { w.hurt = .4; C.zone(plus(w.at, u, 2.4), 4.4, 13, 0, {}) }
    if (!C.local) { const me = C.self, d = minus(me.at, w.at), h = dot(d, u), o = plus(d, u, -h), l = size(o) || 1; if (l < 8 && h > -2 && h < 16) { const e = (1 - l / 8) * k, side = [u[1] * o[2] - u[2] * o[1], u[2] * o[0] - u[0] * o[2], u[0] * o[1] - u[1] * o[0]]; me.v = plus(plus(plus(me.v, u, dt * 46 * e), side, dt * 50 * e / l), o, -dt * 22 * e / l); if (e > .3) me.ground = false } }
    if (real()) {
      for (const p of M.pieces) { if (!M.live(p) || p.vol > 12) continue; const d = minus(p.at, w.at), h = dot(d, u), o = plus(d, u, -h), l = size(o) || 1; if (l > 11 || h > 22 || h < -2) continue; const e = (1 - l / 11) * k, v = M.vels(p)[0], side = [u[1] * o[2] - u[2] * o[1], u[2] * o[0] - u[0] * o[2], u[0] * o[1] - u[1] * o[0]], want = plus(plus(side.map(q => q / l * 13), u, 7 - h * .3), o, (1.5 + h * .25 - l) * 1.2 / l), b = Math.min(1, dt * 5 * e); M.push(p, v.map((q, i) => q + (want[i] - q) * b)) }
      if ((w.tear -= dt) < 0 && w.took < 40) { w.tear = .22; const p = [...M.pieces].filter(p => p.fixed && !p.anchor && !p.floor && !p.city && p.kind !== 'core' && !p.held && size(minus(p.at, plus(w.at, u, 3))) < 4.5 + p.size * .5).sort((a, b) => a.vol - b.vol)[0]; if (p) { w.took++; if (p.vol > .6 && M.pieces.size < M.limit - 20) M.break(p, plus(w.at, u, 2), { count: 6, force: 3 }); if (!p.gone) M.free(p); M.settle() } } }
    if (w.t > 10) storm = null
  }

  const Y = {
    get busy() { return !!fan }, state: { get mirror() { return !!mirror }, get armour() { return !!armour }, get giant() { return !!giant } }, get counts() { return { hands: hands.length, swords: swords.length, armour: armour?.list.length ?? 0 } },
    init(scene) { const k = uniform(0), hit = uniform(0), p = positionGeometry, near = smoothstep(.5, 1.5, vec2(p.x, p.y).length()), q = p.xy.mul(2.6), hex = v => { const a = abs(fract(v).sub(.5)); return a }, e = max(hex(vec2(q.x, q.y.add(q.x.mul(.5)))).x, max(hex(vec2(q.y.sub(q.x.mul(.5)), 0)).x, hex(vec2(q.y.add(q.x.mul(.5)), 0)).x)), rim = abs(dotN(normalWorld, normalize(cameraPosition.sub(positionWorld)))).oneMinus(), m = new T.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, fog: false, side: T.DoubleSide, blending: T.AdditiveBlending }); m.colorNode = vec3(.5, 1.5, 2).mul(pow(rim, 2).mul(.5).add(smoothstep(.47, .5, e).mul(near.mul(.13).add(.015)).mul(hit.mul(3).add(1))).add(hit.mul(.35)).add(pow(fract(p.y.sub(time.mul(.9))), 9).mul(.08))); m.opacityNode = k.mul(min(1, 1)); m.mrtNode = mrt({ normal: vec4(0), velocity: vec4(0) }); m.userData.mask = 'reactive'; { const s = swordOf(); s.visible = false; scene.add(s) } /* never shown: with it the steel is ready */ shell = new T.Mesh(new T.SphereGeometry(2.1, 40, 20, Math.PI * 1.15, Math.PI * .7, Math.PI * .28, Math.PI * .44), m); shell.userData = { k, hit }; shell.frustumCulled = false; shell.visible = false; shell.renderOrder = 7; scene.add(shell) },
    control(i, cl, L, R, dt) {
      const { M } = C; if (cl & 3 && M.still) M.stop(false)
      if (i === 0) { if (cl & 3 && !mirror) { mirror = { t: 0 }; A.ward(C.me.at) } }
      else if (i === 1) { if (cl & 1) swap() }
      else if (i === 2) { if (cl & 1) { const f = flat(); C.phantom([...C.me.at], f); sparks(C.me.at, 40, 4, [3, 3, 9]); A.surge(C.me.at, .5); C.aim(.6) } }
      else if (i === 3) { if (cl & 1 && !armour) { armour = { t: 0, next: 0, list: [], tries: 0, full: 0 }; C.guard(46, 13); A.gravity?.(C.me.at); C.ring(plus(C.me.at, C.up(), -.8), C.up(), 3, -4, 30, .6) } else if (cl & 3 && armour && armour.t > .6) { undress(C.dirOf().map(x => x * 34)); A.launch?.(); C.kick(1.3) } }
      else if (i === 4) { if (cl & 1) { const at = ground(aimAt(42)); raise(at, unit(minus(plus(C.me.at, C.up(), -dot(minus(C.me.at, at), C.up())), at)), false) } else if (cl & 2) { const f = flat(); raise(ground(plus(C.me.at, f, 2.9)), f, true) } }
      else if (i === 5) { if (cl & 1 && !fan) fan = { t: 0, next: 0, list: [] }; else if (cl & 2) rain(); if (fan) fanOut(dt, L) }
      else if (i === 6) { if (cl & 1 && !giant) wake() }
      else if (i === 7) { if (cl & 1) strike(ground(aimAt(80)), .28); else if (cl & 2) thunderstorm() }
      else if (i === 8) { if (cl & 1 && !comet) call() }
      else if (i === 9) { if (cl & 1 && !storm) whirl() }
    },
    update(dt) { if (!shell || C.M.back || C.M.still || !dt) return; const was = C.M.who; if (mirror) reflecting(dt); if (armour) dress(dt); hands = hands.filter(h => { C.M.who = h.who; return grow(h, dt) }); swords = swords.filter(b => flyBlade(b, dt)); if (giant) { C.M.who = giant.who; stride(dt) } if (comet) { C.M.who = comet.who; falling(dt) } if (storm) { C.M.who = storm.who; spinning(dt) } C.M.who = was },
    /** The one who wears all this is down. */
    fall() { mirror = null; if (shell) shell.visible = false; undress(); for (const b of fan?.list ?? []) sheathe(b); fan = null }, glint(at) { shell.userData.hit.value = 1; sparks(at ?? C.eye(), 20, 7, [3, 8, 10]) },
    /** Time runs back, a new city, death: nothing of these spells stays in the air. */
    back() { mirror = null; if (shell) shell.visible = false; undress(); for (const h of hands) h.list?.forEach(away); for (const b of [...swords, ...(fan?.list ?? [])]) sheathe(b); giant?.list?.forEach(away); away(comet?.p); hands = []; swords = []; fan = giant = comet = storm = null },
    forget() { for (const b of [...swords, ...(fan?.list ?? [])]) sheathe(b); mirror = armour = fan = giant = comet = storm = null; hands = []; swords = []; if (shell) shell.visible = false }
  }
  function swap() {
    const a = [...C.me.at], done = C.swap?.(C.dirOf()); if (done === 'skip') return; if (done) { flashOf(a); flashOf(done); return } const h = C.aimed(), p = h?.p; if (!p || p.floor || p.anchor || p.kind === 'core' || p.vol > 14 || p.held) { C.say('Look at a player or a stone.', 3); return } const { M } = C, b = [...p.at]; if (p.fixed) { M.free(p); M.settle() } M.place(p, a, p.rot); M.push(p, [0, 0, 0]); p.taken = true; C.swapStone?.(p, a); if (C.local) C.leap(plus(b, C.up(), Math.max(0, .9 - p.size * .5))); flashOf(a); flashOf(b)
  }
  const flashOf = at => { sparks(at, 34, 5, [1.4, 9, 6]); C.ring(at, C.up(), .4, 6, 20, .35); if (C.local) A.warp() }
  return Y
}
const VS = new T.Vector3(), VF = new T.Vector3(), VY = new T.Vector3(0, 1, 0), plane = p => { const a = minus(p[1], p[0]), b = minus(p[2], p[0]); return unit([a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]) }
