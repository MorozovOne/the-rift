// How the other players look: one body, one base of recorded movement, a cloak in the colour of the player, sparks of the same colour, a name over the head.
import { THREE as T, clamp, lerp, damp, smooth, noise2, noiseAt, loadModel } from '../shared/core.js'
import { Rig, blank, outfit, loadArt } from '../forgotten-sands/figure.js'
import { CLIPS, hand } from '../forgotten-sands/clips.js'
import { Body, motion } from '../forgotten-sands/body.js'
import { Cloth, follow } from '../forgotten-sands/cloth.js'
import { uniform, uv, vec3, vec4, float, mix, smoothstep, step, abs, dot, pow, normalize, attribute, positionGeometry, positionLocal, positionWorld, normalLocal, normalWorld, cameraPosition, cameraWorldMatrix, modelWorldMatrixInverse, mrt } from 'three/tsl'
export const COLOURS = [
  { name: 'Ember', cloth: 0xb8200f, glow: [1, .13, .035] }, { name: 'Cyan', cloth: 0x0a78b4, glow: [.06, .58, 1] },
  { name: 'Gold', cloth: 0xd69408, glow: [1, .6, .05] }, { name: 'Violet', cloth: 0x6a22c4, glow: [.5, .12, 1] },
  { name: 'Jade', cloth: 0x0f9a55, glow: [.05, 1, .34] }, { name: 'Rose', cloth: 0xd23c7c, glow: [1, .2, .5] }, { name: 'Ivory', cloth: 0xd8d2c2, glow: [.9, .92, 1] }, { name: 'Night', cloth: 0x27325e, glow: [.2, .3, 1] }]
/** Which of the four cloths are worn: cloak, skirt, sash, scarf. */
export const WEAR = [{ name: 'Wanderer', on: [0, 1, 2, 3] }, { name: 'Caped', on: [0, 2] }, { name: 'Monk', on: [1, 2] }, { name: 'Scout', on: [3] }]
export const TONES = [{ name: 'Coal', c: [0x24282c, 0x1b1b1d] }, { name: 'Bone', c: [0x9a9080, 0x4a4239] }, { name: 'Slate', c: [0x44546a, 0x232c3a] }]
const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), Q = () => new T.Quaternion(), UP = V(0, 1, 0), FEET = .85, N = 72, PI = Math.PI, bell = (a, b, c, d, u) => smooth(a, b, u) * (1 - smooth(c, d, u)), after = (t, end) => t >= 0 && t < end
// light and embers have no surface: motion and normals behind them stay as they are
const ghost = m => { m.mrtNode = mrt({ normal: vec4(0), velocity: vec4(0) }); m.userData.mask = 'reactive'; return m }

// ---- materials: shared by everyone, the colour and the state come with the object
const own = (k, v) => uniform(v).onObjectUpdate(({ object }) => object.userData.look[k])
function materials() {
  const glow = own('glow', new T.Color()), flash = own('flash', new T.Color()), gone = own('gone', 0), power = own('power', 0), far = own('far', 0), push = own('push', 0)
  const view = normalize(cameraPosition.sub(positionWorld)), rim = abs(dot(normalWorld, view)).oneMinus()
  // what fades is eaten along the noise, and the edge of the hole burns
  const living = (m, grain, k, rim_ = rim) => { const left = grain.sub(.22).mul(1.75).clamp(.01, .99).sub(gone.mul(1.02)), edge = smoothstep(.16, 0, left).mul(step(.001, gone)); m.maskNode = left.greaterThan(0).or(gone.lessThan(.001)); m.emissiveNode = glow.mul(pow(rim_, 3).mul(k).mul(power.add(far.mul(2)).add(.42)).add(edge.mul(7)).add(far.mul(.22))).add(flash.mul(rim.mul(.8).add(.35))); return m }
  const body = outfit({ colors: [0x1f2830, 0x1c1918, 0x131418, 0x5e2214], tone: [.62, .5, .42], thread: 0x8a8578, eye: [.03, 1.709, .128], wear: 0 }); body.userData.colors.forEach((c, i) => c.onObjectUpdate(({ object }) => object.userData.look.dye[i])); living(body, noiseAt(positionGeometry.xy.mul(1.9).add(positionGeometry.z)).r, .9, rim.mul(step(5.5, attribute('_kind', 'vec2').x).add(step(attribute('_kind', 'vec2').x, 4.5)))) // the eyes do not glow
  const u = uv(), cloth = follow(new T.MeshStandardNodeMaterial({ side: T.DoubleSide, roughness: .86 })), weave = noiseAt(u.mul(vec3(9, 1.3, 0).xy)).g.mul(.3).add(noiseAt(u.mul(vec3(1.2, 13, 0).xy)).g.mul(.25)).add(.7), hem = attribute('hem', 'float'), line = smoothstep(.035, .012, abs(hem.sub(.045)))
  cloth.colorNode = own('cloth', new T.Color()).mul(weave).mul(line.mul(-.7).add(1)); living(cloth, noiseAt(u.mul(1.7).add(.31)).r, .55); cloth.emissiveNode = cloth.emissiveNode.add(glow.mul(line).mul(power.mul(.8).add(1.5)))
  const aura = ghost(new T.MeshBasicNodeMaterial({ side: T.BackSide, transparent: true, depthWrite: false, blending: T.AdditiveBlending, fog: false })); { const out = positionLocal.add(normalLocal.mul(push)); aura.positionNode = out.add(normalize(out.sub(modelWorldMatrixInverse.mul(vec4(cameraPosition, 1)).xyz)).mul(.16)) } // a step away from the camera: the shell shows round the figure, never through its folds
  aura.colorNode = vec4(glow.mul(smoothstep(0, .75, rim.oneMinus())).mul(power.mul(.55).add(far.mul(.9)).add(.13)).mul(gone.oneMinus()), 1)
  const at = attribute('place', 'vec4'), spark = ghost(new T.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, fog: false })), p = positionGeometry.xy, d = p.length().mul(2); spark.positionNode = at.xyz.add(cameraWorldMatrix.mul(vec4(p.mul(at.w), 0, 0)).xyz); spark.colorNode = vec4(attribute('tone', 'vec3').mul(pow(smoothstep(1, 0, d), 2)), 1)
  return { body, cloth, aura, spark }
}

/** Cloth of the shared kind, but down is wherever this player's down is, and it is lighter to solve. */
class Veil extends Cloth {
  constructor(o) { super({ wind: 1, drag: .985, ...o }); const { W, H } = this, h = new Float32Array(W * H); for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) h[j * W + i] = Math.min((1 - j / (H - 1)) * o.long, o.sides ? Math.min(i, W - 1 - i) / (W - 1) * o.wide + .012 : 9); this.geo.setAttribute('hem', new T.BufferAttribute(h, 1)) }
  /** A warp carries the cloth along instead of tearing it across the world. */
  carry(x, y, z) { for (const a of [this.p, this.o]) for (let i = 0; i < a.length; i += 3) { a[i] += x; a[i + 1] += y; a[i + 2] += z } }
  step(dt, M, caps, g, up, floor, t, gust, rate = 120) {
    let long = 0;
    const { p, o, r, w, A, L } = this, n = w * this.h, v = this._v ??= V(), first = this.fresh; if (first) { for (let i = 0; i < n; i++) v.fromArray(r, i * 3).applyMatrix4(M).toArray(p, i * 3); o.set(p); this.fresh = false; long = 24 } else this.b.array.set(this.a.array)
    const S = long || (dt ? clamp(Math.round(dt * rate), 1, 3) : 0), s = long ? 1 / 120 : dt / S, s2 = s * s, D = long ? .9 : this.drag, from = this._f ??= new Float32Array(w * 3); from.set(p.subarray(0, w * 3))
    for (let q = 0; q < S; q++) {
      for (let k = w * 3, i = w; i < n; i++, k += 3) { const x = p[k], y = p[k + 1], z = p[k + 2], f = noise2(x * .9 + z * .7 - t * 2.6, y * 1.1 + t * 1.5 + (i % w) * .11) * gust, e = noise2(z * 1.3 + t * 2.1, y * .8 - x + t) * gust; p[k] += (x - o[k]) * D + (g.x + f) * s2; p[k + 1] += (y - o[k + 1]) * D + (g.y + e * .5) * s2; p[k + 2] += (z - o[k + 2]) * D + (g.z + e) * s2; o[k] = x; o[k + 1] = y; o[k + 2] = z }
      const f = (q + 1) / S; for (let k = 0; k < w * 3; k += 3) { v.fromArray(r, k).applyMatrix4(M); o[k] = p[k] = from[k] + (v.x - from[k]) * f; o[k + 1] = p[k + 1] = from[k + 1] + (v.y - from[k + 1]) * f; o[k + 2] = p[k + 2] = from[k + 2] + (v.z - from[k + 2]) * f }
      for (let it = 0; it < 3; it++) for (let j = 0, e = 0; j < A.length; j += 2, e += 2) { const a = A[j], b = A[j + 1], x = p[b] - p[a], y = p[b + 1] - p[a + 1], z = p[b + 2] - p[a + 2], d = Math.sqrt(x * x + y * y + z * z) || 1e-6, c = (d - L[e]) / d * L[e + 1], pa = a < w * 3, pb = b < w * 3, fa = pa ? 0 : pb ? c : c * .5, fb = pb ? 0 : pa ? c : c * .5; p[a] += x * fa; p[a + 1] += y * fa; p[a + 2] += z * fa; p[b] -= x * fb; p[b + 1] -= y * fb; p[b + 2] -= z * fb }
      for (let k = w * 3; k < n * 3; k += 3) {
        for (const C of caps) { const dx = C[3] - C[0], dy = C[4] - C[1], dz = C[5] - C[2], x0 = p[k] - C[0], y0 = p[k + 1] - C[1], z0 = p[k + 2] - C[2], u = clamp((x0 * dx + y0 * dy + z0 * dz) / (dx * dx + dy * dy + dz * dz || 1)), x = x0 - dx * u, y = y0 - dy * u, z = z0 - dz * u, R = C[6] + (C[7] - C[6]) * u, d = x * x + y * y + z * z; if (d < R * R) { const m = R / Math.sqrt(d || 1e-6) - 1; p[k] += x * m; p[k + 1] += y * m; p[k + 2] += z * m; for (let c = 0; c < 3; c++) o[k + c] += (p[k + c] - o[k + c]) * .25 } }
        if (floor !== null) { const e = floor + .02 - p[k] * up.x - p[k + 1] * up.y - p[k + 2] * up.z; if (e > 0) { p[k] += up.x * e; p[k + 1] += up.y * e; p[k + 2] += up.z * e } }
      }
    } this.draw(); if (first) { o.set(p); this.b.array.set(this.a.array) }
  }
}
// what the cloth must not pass through: bone, place on it, second bone, place, two radii
const CAPS = [['thigh_l', 0, -.02, .01, 'calf_l', 0, .02, .01, .125, .105], ['thigh_r', 0, -.02, .01, 'calf_r', 0, .02, .01, .125, .105], ['calf_l', 0, 0, .01, 'foot_l', 0, .08, 0, .1, .085], ['calf_r', 0, 0, .01, 'foot_r', 0, .08, 0, .1, .085], ['pelvis', -.05, -.02, 0, 'pelvis', .05, -.02, 0, .15, .15], ['spine_01', 0, 0, .01, 'spine_03', 0, .1, 0, .16, .18], ['spine_03', -.1, .2, .02, 'spine_03', .1, .2, .02, .14, .14], ['pelvis', -.12, .06, -.15, 'pelvis', .12, .06, -.15, .095, .095]]
const waist = t => { const s = Math.abs(Math.sin(t)), c = Math.cos(t); return lerp(c > 0 ? .135 : .112, .178, s ** 1.4) + .014 }

/** Names over the heads: plain elements over the finished picture, so nothing in the pipeline can smear them. */
const CSS = `.plates{position:absolute;inset:0;overflow:hidden;pointer-events:none;z-index:0}.plate{position:absolute;left:0;top:0;display:none;flex-direction:column;align-items:center;gap:.28em;padding:.22em .55em .36em;border-radius:.3em;background:#0a0c0e8f;font:600 clamp(11px,1.95vh,26px)/1.15 "Helvetica Neue",Arial,sans-serif;letter-spacing:.02em;color:#fff;text-shadow:0 1px 2px #000;white-space:nowrap;transform-origin:50% 100%;will-change:transform}.plate i{position:relative;display:block;width:5.6em;height:.42em;box-sizing:border-box;border:1px solid var(--c);border-radius:.12em;background:#000a;overflow:hidden}.plate b,.plate u{position:absolute;left:0;top:0;width:100%;height:100%;transform-origin:0 0;background:#f4f1ea}.plate u{height:38%;background:#7fd0ff}`

class Avatar {
  constructor(kit, { colour = 0, name = '', wear = 0, tone = 0 }) {
    this.kit = kit; const { S, base, mats } = kit, root = kit.proto.clone(true), g = this.g = new T.Group(); this.look = { glow: new T.Color(), flash: new T.Color(0, 0, 0), cloth: new T.Color(), dye: [new T.Color(), new T.Color(), new T.Color(), new T.Color()], gone: 0, power: 0, far: 0, push: .02 }
    g.add(root); this.rig = new Rig(root); const m = this.rig.mesh; m.material = mats.body; const a = this.aura = new T.SkinnedMesh(m.geometry, mats.aura); a.bind(m.skeleton, m.bindMatrix); a.frustumCulled = false; a.renderOrder = 3; m.parent.add(a)
    this.gait = new Body(this.rig, base, { seed: Math.random() })
    const veil = o => new Veil({ material: mats.cloth, ...o })
    this.cloths = [
      ['spine_03', veil({ w: 9, h: 10, long: .98, wide: .75, sides: true, rest: (u, v, o) => { const x = u * 2 - 1, k = 1 + v * .7; return o.set(x * .17 * k + Math.sin(u * 19) * .012 * v, .262 - Math.abs(x) ** 3 * .02 - v * .98, -.16 + x * x * .03 - v * .1 - .06 * smooth(.1, .4, v) + Math.cos(u * 22) * .03 * v) } })],
      ['pelvis', veil({ w: 19, h: 7, long: .5, rest: (u, v, o) => { const t = lerp(.3, PI * 2 - .3, u), r = waist(t) + v * .1 + v ** .8 * .025 * Math.sin(t * 9 + 1); return o.set(Math.sin(t) * r, .015 - v * .5, Math.cos(t) * r + .009) } })],
      ['pelvis', veil({ w: 4, h: 9, long: .56, wide: .12, sides: true, rest: (u, v, o) => o.set(.07 + u * .1 + v * .02, -v * .56 + .02, .168 - u * .03 + v * .012) })],
      ['head', veil({ w: 4, h: 10, long: .66, wide: .12, sides: true, drag: .988, rest: (u, v, o) => o.set(-.03 + (u - .5) * (.07 + v * .06), .005 - v * .66, -.118 - v * .06) })]]
    this.all = this.cloths; this.tone = tone; this.parts = [m, a, ...this.cloths.map(c => c[1].mesh)]; for (const p of this.parts) { p.userData.look = this.look; p.visible = false } S.scene.add(g, ...this.cloths.map(c => c[1].mesh)); a.castShadow = a.receiveShadow = false
    this.caps = CAPS.map(() => new Float32Array(8)); this.wide = CAPS.map(() => new Float32Array(8)); this.pos = V(); this.at = V(); this.vel = V(); this.lv = V(); this.q = Q(); this.tilt = [0, 0]; this.vy = 0; this.w = { cast: 0, fly: 0, go: 0 }; this.squash = this.sv = 0; this.yaw = 0; this.t = Math.random() * 50; this.first = true; this.shown = true; this.hand = [0, 0, 0]; this.head = [0, 0, 0]; this.headV = V(); this.handV = V(); this.palmN = V(); this.pelV = V(); this.slid = V(); this.went = V(); this.up = V(0, 1, 0); this.s = null
    const el = (t, p) => p.appendChild(document.createElement(t)), d = this.el = el('div', kit.box); d.className = 'plate'; this.label = el('span', d); const bar = el('i', d); this.bar = el('b', bar); this.guard = el('u', bar); this.fade = 0; this.hp = 1; this.name = name; this.setColour(colour); this.setWear(wear)
  }
  get name() { return this._name } set name(s) { this._name = [...String(s ?? '')].slice(0, 14).join(''); this.label.textContent = this._name }
  get visible() { return this.shown } set visible(v) { this.shown = v; if (!v) { for (const p of this.parts) p.visible = false; this.sparks(-1); this.el.style.display = 'none'; this.up_ = false; this.fade = 0; this.first = true } }
  setColour(i) { const c = COLOURS[this.colour = ((i | 0) % COLOURS.length + COLOURS.length) % COLOURS.length], k = this.look; k.glow.setRGB(...c.glow); k.cloth.set(c.cloth); const [a, b] = (TONES[this.tone] ?? TONES[0]).c; k.dye[0].set(a).lerp(k.cloth, .1); k.dye[1].set(b); k.dye[2].copy(k.cloth).multiplyScalar(.8); k.dye[3].copy(k.cloth); this.el.style.setProperty('--c', '#' + new T.Color(...c.glow).lerp(new T.Color(1, 1, 1), .12).getHexString()) }
  setTone(i) { this.tone = i; this.setColour(this.colour) }
  setWear(i) { const on = (WEAR[i] ?? WEAR[0]).on, body = this.parts.slice(0, 2); this.all.forEach(([, c]) => { c.mesh.visible = false; c.fresh = true }); this.cloths = this.all.filter((_, j) => on.includes(j)); this.parts = [...body, ...this.cloths.map(c => c[1].mesh)]; this.first = true }
  /** It leaves the scene but is kept: the next one who comes puts on this body, for a new one takes long to put together. */
  dispose() { const { kit } = this; if (kit.all[this.slot] !== this) return; this.visible = false; this.g.removeFromParent(); for (const [, c] of this.all) c.mesh.removeFromParent(); this.el.remove(); kit.all[this.slot] = null; if (kit.spare.length < 14) { kit.spare.push(this); return } for (const [, c] of this.all) c.geo.dispose(); this.rig.mesh.skeleton.dispose() }
  /** The same body for another player. */
  again({ colour = 0, name = '', wear = 0, tone = 0 }) { const { kit } = this; kit.S.scene.add(this.g, ...this.all.map(c => c[1].mesh)); kit.box.append(this.el); this.tone = tone; this.name = name; this.setColour(colour); this.setWear(wear); this.shown = true; this.s = null; this.state = undefined; this.w.cast = this.w.fly = this.w.go = 0; this.squash = this.sv = this.vy = this.fade = 0; this.tilt[0] = this.tilt[1] = 0; this.hp = 1; this.first = true; this.lit = false; return this }

  /** Who is far, behind me or behind a wall needs no new pose each frame: he is only moved along until the next one is due. */
  rare(dt, s) {
    const cam = this.kit.S.camera, p = kitCam(this.kit), d = V1.set(...s.at).sub(p), l = d.length(), e = cam.matrixWorld.elements, away = l > 3 && -(d.x * e[8] + d.y * e[9] + d.z * e[10]) < l * .38, busy = this.first || s.dead >= 0 || after(s.born, .7) || !away && (after(s.punch, .6) || after(s.dash, .5) || after(s.hit, .4)); this.owe = (this.owe ?? 0) + dt; const far = l < 42; if (far !== this.casts) { this.casts = far; this.all.forEach(c => { c[1].mesh.castShadow = far }); this.parts[0].castShadow = far }
    const every = busy ? 0 : away ? .1 : this.kit.S.weak > .5 && l > 9 ? .05 : l > 45 ? .045 : l > 22 || s.seen === false ? .031 : 0, m = this.slid.set(...s.at).sub(this.at); if (this.owe >= every || m.lengthSq() > 2.2) { for (const [, c] of this.cloths) c.mesh.position.set(0, 0, 0); return false }
    const step = V2.copy(m).sub(this.went); this.went.copy(m); this.g.position.add(step); this.headV.add(step); this.handV.add(step); this.pelV.add(step); for (const [, c] of this.cloths) c.mesh.position.copy(m); this.handV.toArray(this.hand); this.headV.toArray(this.head); return true
  }
  update(dt, s) {
    if (!this.shown) return; this.s = s; if (this.rare(dt, s)) return; dt = Math.min(.12, this.owe); this.owe = 0; this.went.set(0, 0, 0); this.t += dt
    const { rig, gait, look, w, tilt, t } = this, o = blank(), at = V1.set(...s.at), up = this.up.set(...s.up).normalize(), dead = s.dead >= 0, fly = s.fly && !dead, falling = !s.ground && !s.fly, first = this.first, moved = V2.copy(at).sub(this.at), warp = first || moved.length() > Math.max(1.5, Math.hypot(...s.v) * dt * 3 + .8)
    // which way is up for him; the turn is shown softly, unless he has just appeared here
    const q = Q1; if (s.q) q.fromArray(s.q); else q.setFromUnitVectors(UP, up); if (warp) this.q.copy(q); else this.q.slerp(q, 1 - Math.exp(-dt * 9)); const inv = Q2.copy(this.q).invert()
    if (warp) for (const [, c] of this.cloths) if (first || Math.cos(s.yaw + PI - this.yaw) < .5) c.fresh = true; else c.carry(moved.x, moved.y, moved.z); else { const k = smooth(5, 20, moved.length() / (dt || 1)) * .5; if (k) for (const [, c] of this.cloths) c.carry(moved.x * k, moved.y * k, moved.z * k) } this.at.copy(at) // at full speed the air goes half along with him, or the cloak would stand on end
    this.vel.set(...s.v); if (dead && !falling) this.vel.set(0, 0, 0); const v = this.lv.copy(this.vel).applyQuaternion(inv), yaw = this.yaw = s.yaw + PI, sy = Math.sin(yaw), cy = Math.cos(yaw), speed = v.length() // the figure looks along +Z when it is not turned
    // the feet live on a floor of their own, unrolled under him: it does not care where up is and stands still while he flies
    if (warp) gait.place(this.pos, yaw); else if (!fly) { const m = moved.applyQuaternion(inv); this.pos.x += m.x; this.pos.z += m.z; this.pos.y += m.y }
    const state = dead ? 'dead' : fly ? 'fly' : falling ? 'air' : 'go'; if (state !== this.state) { if (!first) rig.cut(state === 'fly' || this.state === 'fly' ? .32 : .2); if (this.state === 'air' && state === 'go') this.sv -= clamp(-this.vy * .5, .5, 5); if (state === 'air') this.leap = v.y > 0 ? Math.hypot(v.x, v.z) > 1.8 ? 'leap' : 'hop' : 'hop'; this.state = state; if (first) rig.pending = false }
    this.vy = warp ? v.y : damp(this.vy, v.y, 14, dt); this.sv += (-this.squash * 190 - this.sv * 19) * dt; this.squash += this.sv * dt
    w.cast = damp(w.cast, dead ? 0 : Math.max(s.cast ?? 0, clamp((s.charge ?? 0) * 3)), 16, dt); w.fly = warp ? +fly : damp(w.fly, +fly, 8, dt)
    // ---- the lean of the whole body: along the flight, head first when he is fast
    const fw = v.x * sy + v.z * cy, sd = v.x * cy - v.z * sy, flat = Math.hypot(fw, sd), rush = after(s.dash, .45) ? bell(0, .07, .16, .45, s.dash) : 0; let a = fly ? Math.atan2(flat, Math.max(v.y, -flat * .5, .001)) * smooth(1.5, 17, speed) : 0; a = Math.min(a + rush * .55, fw > 0 ? 1.32 : .55); const dive = fly && v.y < -6 ? smooth(6, 20, -v.y) * .7 * (1 - flat / (speed || 1)) : 0, ka = flat > .1 ? a / flat : 0
    const want = [fw * ka + dive, clamp(sd * ka, -.75, .75)], lagF = want[0] - tilt[0]; for (const i of [0, 1]) tilt[i] = warp ? want[i] : damp(tilt[i], want[i], 6.5, dt)
    const limp = dead && falling ? smooth(0, .5, s.dead) : 0, lean = Math.hypot(tilt[0], tilt[1]), G = this.g, turn = Q3.setFromAxisAngle(UP, yaw); if (lean > 1e-4) turn.multiply(Q4.setFromAxisAngle(V3.set(tilt[0] / lean, 0, -tilt[1] / lean), lean)); if (limp) turn.multiply(Q4.setFromAxisAngle(V3.set(1, 0, 0), -limp * .9))
    G.quaternion.copy(this.q).multiply(turn); const pivot = fly || limp || lean > .01 ? .98 : 0, sway = w.fly * (1 - smooth(1, 7, speed)); V3.set(0, pivot, 0).applyQuaternion(G.quaternion); G.position.copy(at).addScaledVector(up, pivot - FEET + Math.sin(t * 1.7) * .035 * sway).sub(V3)
    // where he aims, seen from the body: whatever the lean, the hand and the head go there
    const cp = Math.cos(s.pitch), aim = V3.set(-Math.sin(s.yaw) * cp, Math.sin(s.pitch), -Math.cos(s.yaw) * cp).applyQuaternion(this.q).applyQuaternion(Q4.copy(G.quaternion).invert()); this.aimL.copy(aim); const aimUp = Math.atan2(aim.y, Math.hypot(aim.x, aim.z)), aimSide = Math.atan2(aim.x, Math.max(aim.z, .35))
    // ---- the recording under everything
    let act = null, hip = null; if (state === 'air') { act = v.y < -7 ? { ...gait.m.base.flight('drop', .35), half: .2 } : gait.m.base.flight(this.leap, clamp(.5 - this.vy / 10.5, .02, .97)); hip = y => .95 + (y - .95) * .3 }
    const lift = this.pos.y, still = fly || dead; gait.update(dt, o, this.pos, yaw, still ? NIL : v, () => lift, { act, hip, look: still ? [0, 0] : [0, clamp(s.pitch, -.9, .8) * .75], air: state !== 'go', still, aim: state === 'go', want: still ? [0, 0] : act ? undefined : [v.x, v.z], tired: clamp((flat - 3) / 4), quick: .1, far: +(this.look.far > .4) }); gait.steps.length = 0
    if (state === 'go') { CLIPS.breathe(o, 0, t, null, .5 * (1 - smooth(.2, 1, flat))); if (this.squash < -.002) CLIPS.land(o, 0, t, { k: Math.min(1, -this.squash * 3.2) }, 1) }
    if (state === 'air' && v.y < -6) CLIPS.flail(o, t, smooth(-6, -10, v.y)); if (fly) this.flight(o, t, smooth(2, 14, speed), lagF, aimUp, aimSide); if (rush) for (const k of ['l', 'r']) arm(o, k, rush, -.7, .28, .25)
    if (w.cast > .01) this.cast(o, w.cast, aim); if (after(s.punch, .5) && !dead) this.punch(o, s.punch, aim); const hurt = after(s.hit, .4) && !dead ? bell(0, .05, .1, .4, s.hit) : 0; if (hurt) { o.spine[0] -= .42 * hurt; o.spine[2] += .2 * hurt; o.head[0] += .35 * hurt; o.z -= .06 * hurt; for (const [k, e] of [['l', .5], ['r', .35]]) arm(o, k, hurt * .7 * (k === 'r' ? 1 - w.cast : 1), .35, e, .9) }
    if (dead) { if (falling) { o.spine[0] -= .35 * limp; o.head[0] -= .35 * limp; arm(o, 'l', limp, -.5, 1.0, .4); arm(o, 'r', limp, -.3, 1.2, .5); foot(o, 'l', .12, .16, -.16, .9, limp); foot(o, 'r', .12, .26, -.3, 1.1, limp) } else CLIPS.fallen(o, clamp(s.dead / 1.25)) }
    rig.solve(o, dt, gait); if (after(s.punch, .5) && !dead) for (const n of ['thumb_01_', 'thumb_02_', 'thumb_03_']) for (const k of ['l', 'r']) rig.b[n + k]?.quaternion.slerp(Q1.identity(), .75 * smooth(0, .07, s.punch) * (1 - smooth(.3, .5, s.punch))); // the shared fist lets the thumb hang: lay it along the fingers
    G.updateMatrixWorld(true); this.first = false
    // ---- light of the body
    const cam = kitCam(this.kit), dist = cam.distanceTo(at), born = after(s.born, .6) ? s.born / .6 : 1; look.gone = dead ? smooth(.4, 1.38, s.dead) : 1 - smooth(0, 1, born); look.far = smooth(14, 60, dist); look.power = (s.shield ?? 0) * (.8 + .2 * Math.sin(t * 5)) + rush * 1.6 + (1 - born) * 2 + (s.charge ?? 0) * .35; look.push = Math.max(.016 + (s.shield ?? 0) * .02 + rush * .03, dist * .0016)
    const fl = after(s.hit, .3) ? Math.exp(-s.hit * 9) * (1 - smooth(.2, .3, s.hit)) : 0; look.flash.setRGB(2.1 * fl, 1.3 * fl * Math.exp(-Math.max(0, s.hit) * 14), 1.2 * fl * Math.exp(-Math.max(0, s.hit) * 14)); const solid = look.gone < .999; for (const p of this.parts) p.visible = solid
    const B = rig.b, hr = B.hand_r.matrixWorld; this.handV.copy(rig.arm.r.hand).multiplyScalar(.085).addScaledVector(rig.arm.r.palm, .035).applyMatrix4(hr).toArray(this.hand); this.palmN.copy(rig.arm.r.palm).transformDirection(hr); this.headV.set(0, .08, .02).applyMatrix4(B.head.matrixWorld).toArray(this.head); this.pelV.setFromMatrixPosition(B.pelvis.matrixWorld)
    if (solid) { CAPS.forEach((c, i) => { const C = this.caps[i]; V4.set(c[1], c[2], c[3]).applyMatrix4(B[c[0]].matrixWorld).toArray(C, 0); V4.set(c[5], c[6], c[7]).applyMatrix4(B[c[4]].matrixWorld).toArray(C, 3); C[6] = c[8]; C[7] = c[9]; const D = this.wide[i]; D.set(C); D[6] += .06; D[7] += .06 }); const g = V4.copy(up).multiplyScalar(fly ? -5.5 : -9.8), floor = s.ground ? at.dot(up) - FEET : null, gust = 1.6 + Math.min(speed, 24) * .9; for (const [b, c] of this.cloths) c.step(dt, B[b].matrixWorld, b === 'head' ? this.wide : this.caps, g, up, floor, t, gust, dist > 30 ? 60 : 120) }
    this.sparks(s.dead ?? -1, s.born ?? -1, dead ? 0 : s.charge ?? 0, dt)
  }
  /** Hanging in the air upright, or stretched out along the way with the legs behind. */
  flight(o, t, k, lag, aimUp, aimSide) {
    const a = Math.sin(t * 1.3), b = Math.sin(t * 1.3 + 2.1), tr = -clamp(lag, -.6, .6) * .35; foot(o, 'l', lerp(.11, .075, k), lerp(.1, .05, k) + a * .02, lerp(-.07, -.1, k) + tr + a * .03, lerp(.75, 1.25, k)); foot(o, 'r', lerp(.1, .075, k), lerp(.25, .13, k) + b * .025, lerp(-.2, -.24, k) + tr + b * .03, lerp(1.0, 1.35, k))
    arm(o, 'l', 1, lerp(.12, -.42, k) + a * .05, lerp(.42, .26, k), lerp(.55, .22, k)); arm(o, 'r', 1, lerp(.05, -.42, k) + b * .05, lerp(.4, .26, k), lerp(.6, .22, k)); o.arm.l.curl = o.arm.r.curl = .2; o.spine[0] -= .22 * k; o.spine[2] += a * .03 * (1 - k); const u = clamp(aimUp + .1 * k, -.8, 1.15); o.head[0] -= u * .8; o.spine[0] -= u * .25; o.head[1] += clamp(aimSide, -.9, .9) * .8
  }
  /** Open palm toward the aim. */
  cast(o, k, aim) {
    const sh = this.rig.P.upperarm_r, e = smooth(0, 1, k), ref = V5.set(0, 1 - Math.abs(aim.y), -aim.y); ref.addScaledVector(aim, -ref.dot(aim)).normalize(); const p = V6.copy(sh).addScaledVector(aim, .47).addScaledVector(ref, -.03)
    hand(o, 'r', p, k, { dir: V7.copy(ref).multiplyScalar(.86).addScaledVector(aim, .62), palm: V8.copy(aim).addScaledVector(ref, -.35), curl: .1, pole: V9.set(-.75, -.8, -.1) }); o.spine[1] += .3 * e; o.head[1] -= .24 * e
  }
  /** Back, through, home: a third of a second and a bit. */
  punch(o, t, aim) {
    const w = smooth(0, .07, t) * (1 - smooth(.3, .5, t)), out = smooth(.09, .17, t) * (1 - smooth(.28, .46, t)), sh = this.rig.P.upperarm_r, ref = V5.set(0, 1 - Math.abs(aim.y), -aim.y); ref.addScaledVector(aim, -ref.dot(aim)).normalize(); const p = V6.set(sh.x - .05, sh.y - .27, sh.z - .06).lerp(V10.copy(sh).addScaledVector(aim, .56), out)
    hand(o, 'r', p, w * 1.001, { dir: V7.copy(aim), palm: V8.copy(ref).negate(), curl: .8, pole: V9.set(-.6, -.75, -.5) }); o.spine[1] += w * lerp(-.45, .6, out); o.head[1] -= w * lerp(-.4, .5, out); o.spine[0] += .16 * out; o.z += .07 * out; arm(o, 'l', w, .55, .12, 1.95); o.arm.l.in = lerp(.25, -.75, w); o.arm.l.curl = lerp(.25, .75, w)
  }
  /** Embers of a death, the way back out of them, and the light that gathers in the hand. */
  sparks(dead, born, charge, dt) {
    const { kit, up, headV: h, pelV: c, handV: p } = this, on = after(dead, 2.4) || after(born, .75) || charge > .01, P = kit.place, K = kit.tone, at = this.slot * N, g = this.look.glow; if (!on && !this.lit) return; this.lit = on; kit.dirty = true
    for (let i = 0; i < N; i++) {
      const j = (at + i) * 4, m = (at + i) * 3, r = kit.rnd, a = r[i * 4], b = r[i * 4 + 1], d = r[i * 4 + 2], e = r[i * 4 + 3]; let x = 0, y = 0, z = 0, size = 0, l = 0
      if (after(dead, 2.4)) { const k = (dead - .35 - e * .85) / (.6 + a * .55); if (k > 0 && k < 1) { const f = a * 1.7 - .55, sw = k * .5 + .16, rise = k * .35 + k * k * .75; x = c.x + (h.x - c.x) * f + b2(b) * sw + Math.sin(k * 5 + d * 9) * .06; y = c.y + (h.y - c.y) * f + b2(d) * sw * .7; z = c.z + (h.z - c.z) * f + b2(b * 7 % 1) * sw + Math.cos(k * 4 + b * 9) * .06; x += up.x * rise; y += up.y * rise; z += up.z * rise; size = .075 * (1 - k * k) * (.45 + e); l = 5.5 * (1 - k) } }
      else if (after(born, .75)) { const k = clamp(born / (.4 + e * .3)); if (k < 1) { const f = a * 2.3 - 1.1, s = (1 - k) ** 1.5 * 1.1 + .12; x = c.x + (h.x - c.x) * f + b2(b) * s; y = c.y + (h.y - c.y) * f + b2(d) * s; z = c.z + (h.z - c.z) * f + b2(b * 7 % 1) * s; size = .07 * (.4 + e) * smooth(0, .2, k); l = 5 } }
      else if (charge > .01) { const n = this.palmN; if (i < 2) { const s = i ? .1 + charge * .11 : .3 + charge * .45, q = .05 + charge * .03; x = p.x + n.x * q; y = p.y + n.y * q; z = p.z + n.z * q; size = s * (1 + Math.sin(this.t * 31) * .05); l = i ? 8 * charge : .75 * charge } else if (i < 34) { const k = (this.t * (1 + charge) + e) % 1, s = (1 - k) ** 1.4 * .38, q = .06; x = p.x + n.x * q + b2(a) * s; y = p.y + n.y * q + b2(b) * s; z = p.z + n.z * q + b2(d) * s; size = .034 * Math.sin(k * PI) * (.5 + e) * (.4 + charge); l = 6 } }
      const hot = i === 1 && charge > .01 && dead < 0 ? .55 : .12; P[j] = x; P[j + 1] = y; P[j + 2] = z; P[j + 3] = size; K[m] = l * lerp(g.r, 1, hot); K[m + 1] = l * lerp(g.g, 1, hot); K[m + 2] = l * lerp(g.b, 1, hot)
    }
  }
  /** Put the name over the head as the camera of this very frame sees it; under a head that hangs down. */
  plate(dt, cam, W, H) {
    const { el, s } = this; if (!this.shown || !s) return; const st = el.style, cu = V3.setFromMatrixColumn(cam.matrixWorld, 1), k = cu.dot(this.up), p = V1.copy(this.headV).addScaledVector(this.up, .27 * Math.abs(k)).addScaledVector(cu, .27 * (1 - Math.abs(k))), d = p.distanceTo(V2.setFromMatrixPosition(cam.matrixWorld)), above = -100 * smooth(-.85, -.3, k); p.project(cam); const ahead = p.z < 1 && p.z > -1 && Math.abs(p.x) < 1.15 && Math.abs(p.y) < 1.15, on = s.seen !== false && !(s.dead >= 0)
    this.fade = clamp(this.fade + (on ? dt : -dt) / .15); const show = ahead && this.fade > .001; if (show !== this.up_) { this.up_ = show; st.display = show ? 'flex' : 'none' } if (!show) return
    if (el.style.opacity !== '' + this.fade) st.opacity = this.fade; st.transform = `translate(${((p.x * .5 + .5) * W).toFixed(1)}px,${((.5 - p.y * .5) * H).toFixed(1)}px) translate(-50%,${above.toFixed(0)}%) scale(${lerp(1, .84, smooth(32, 48, d)).toFixed(3)})`; st.zIndex = 9999 - Math.min(9998, d * 10 | 0)
    this.hp = damp(this.hp, clamp(s.hp ?? 1), 14, dt); const hp = this.hp.toFixed(3), sh = clamp(s.shield ?? 0).toFixed(3); if (hp !== this._hp) this.bar.style.transform = `scaleX(${this._hp = hp})`; if (sh !== this._sh) this.guard.style.transform = `scaleX(${this._sh = sh})`
  }
}
Avatar.prototype.aimL = V()
const [V1, V2, V3, V4, V5, V6, V7, V8, V9, V10, VC] = Array.from({ length: 11 }, () => V()), [Q1, Q2, Q3, Q4] = [Q(), Q(), Q(), Q()], NIL = V(), b2 = x => x * 2 - 1, kitCam = k => VC.setFromMatrixPosition(k.S.camera.matrixWorld)
const arm = (o, s, w, pitch, out, elbow) => { const a = o.arm[s]; a.pitch = lerp(a.pitch, pitch, w); a.out = lerp(a.out, out, w); a.elbow = lerp(a.elbow, elbow, w); a.w = Math.max(a.w ?? 0, Math.min(1, w)) }
const foot = (o, s, x, y, z, pitch, w = 1) => { const f = o.foot[s], k = s === 'l' ? 1 : -1; f.p.lerp(V10.set(k * x, y, z), w); f.pitch = lerp(f.pitch, pitch, w); f.yaw = lerp(f.yaw, k * .1, w); f.w = Math.max(f.w ?? 0, w) }

export async function loadAvatars(S, { most = 18 } = {}) {
  await loadArt(null); const [proto, base] = await Promise.all([loadModel('own/forgotten-sands/hero.glb'), motion()]), mats = materials()
  if (!document.querySelector('#plates-css')) { const c = document.createElement('style'); c.id = 'plates-css'; c.textContent = CSS; document.head.append(c) } let hud = document.querySelector('#hud'); if (!hud) { hud = document.createElement('div'); hud.id = 'hud'; hud.style.cssText = 'position:absolute;inset:0;pointer-events:none'; document.body.append(hud) } const box = document.createElement('div'); box.className = 'plates'; hud.prepend(box)
  const g = new T.InstancedBufferGeometry(), q = new T.PlaneGeometry(1, 1), n = most * N; g.setIndex(q.index); g.setAttribute('position', q.attributes.position); const place = new T.InstancedBufferAttribute(new Float32Array(n * 4), 4).setUsage(T.DynamicDrawUsage), tone = new T.InstancedBufferAttribute(new Float32Array(n * 3), 3).setUsage(T.DynamicDrawUsage); g.setAttribute('place', place); g.setAttribute('tone', tone); g.instanceCount = n; const mesh = new T.Mesh(g, mats.spark); mesh.frustumCulled = false; mesh.renderOrder = 4; S.scene.add(mesh)
  const kit = { S, proto, base, mats, box, all: Array(most).fill(null), spare: [], place: place.array, tone: tone.array, rnd: Float32Array.from({ length: N * 4 }, () => Math.random()), dirty: false,
    make(o = {}) { const i = kit.all.indexOf(null); if (i < 0) throw Error('too many avatars'); const a = kit.spare.pop()?.again(o) ?? new Avatar(kit, o); a.slot = i; return kit.all[i] = a },
    /** After the camera of the frame is set. The stage calls it by itself; a second call in one frame does no harm. */
    plates(dt = 0) { const c = S.camera; c.updateMatrixWorld(); for (const a of kit.all) a?.plate(dt, c, innerWidth, innerHeight); if (kit.dirty) { place.needsUpdate = tone.needsUpdate = true; kit.dirty = false } } }
  S.onUpdate(() => kit.plates(S.dt)); return kit
}
