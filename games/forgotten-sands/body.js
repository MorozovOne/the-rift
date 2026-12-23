// Living legs and trunk for the people of the sands: recorded human movement (shared/motion) under the hand-made clips of this game.
// Same face as the old Gait (place, update, touch, steps, h), so the hero and the townspeople use it the same way.
import { clamp, lerp, smooth } from '../shared/core.js'
import { loadBase, Mover, Puppet, B, N, limb, bend, shift } from '../shared/motion/index.js'
import { fade, qmul, qrot, qyaw, qrel } from '../shared/motion/math.js'
export const motion = () => loadBase(new URL('../../assets/own/motion/base.bin', import.meta.url).href)
const LEGS = [['l', 1, B.thigh_l, 0], ['r', -1, B.thigh_r, 1]], q = new Float64Array(4), w3 = [0, 0, 0], v3 = [0, 0, 0]
const euler = (x, y, z, o) => { const a = Math.cos(x / 2), b = Math.cos(y / 2), c = Math.cos(z / 2), d = Math.sin(x / 2), e = Math.sin(y / 2), f = Math.sin(z / 2); o[0] = d * b * c + a * e * f; o[1] = a * e * c - d * b * f; o[2] = a * b * f - d * e * c; o[3] = a * b * c + d * e * f; return o } // order YXZ
export class Body {
  constructor(rig, base, { kind = 'go', seed = 0 } = {}) { const p = new Puppet(rig.b, rig.r); Object.assign(this, { rig, kind, body: p.body, m: new Mover(base, p.body, { kind, seed }), steps: [], h: 0, G: new Float64Array(N * 4), Q: new Float64Array(N * 4), P: new Float64Array(N * 3), sw: [0, 0], lie: 0 }) }
  place(p, yaw) { this.m.place(p.x, p.y, p.z, yaw); this.h = p.y; this.sw.fill(0) }
  touch(p, yaw) { const { P } = this, c = Math.cos(yaw), s = Math.sin(yaw); for (const [, k, a] of LEGS) { const i = (a + 3) * 3, x = P[i], z = P[i + 2]; this.steps.push([k, p.x + x * c + z * s, p.y, p.z + z * c - x * s, yaw, 2]) } }
  /** Fills the feet of the pose from the recording; the clips then change what they need. o: see Mover.update, plus kind */
  update(dt, pose, p, yaw, vel, ground, o = {}) {
    const { m, G, Q, P } = this; m.use(o.kind ?? this.kind); this.h = p.y; m.update(dt || (m.first ? 1e-3 : 0), { want: [vel.x, vel.z], ...o, x: p.x, y: p.y, z: p.z, yaw, ground })
    for (const [i, x, y, z, a, sp] of m.steps.splice(0)) if (!o.act?.loose) this.steps.push([i ? -1 : 1, x, y, z, a, sp < .25 ? 1 : 0])
    // from the axes of the world to the axes of the figure
    qyaw(-yaw, q); for (let i = 0; i < N; i++) { qmul(q, 0, m.G, i * 4, G, i * 4); qmul(q, 0, m.Q, i * 4, Q, i * 4); qrot(q, 0, m.P[i * 3], m.P[i * 3 + 1], m.P[i * 3 + 2], P, i * 3) }
    if (o.swim) this.water(dt, o.swim); else { const e = fade(.07, dt); this.sw[0] *= e; this.sw[1] *= e; this.lie *= e } if (Math.abs(this.sw[0]) + Math.abs(this.sw[1]) > 1e-4) for (let i = 0; i < N; i++) { P[i * 3 + 1] += this.sw[0]; P[i * 3 + 2] += this.sw[1] }
    for (const [s, , a] of LEGS) { const F = pose.foot[s], f = a + 2, i = f * 3, k = f * 4; F.p.set(P[i], P[i + 1], P[i + 2]); qrot(G, k, 0, 0, 1, v3); F.yaw = Math.atan2(v3[0], v3[2]); F.pitch = -Math.asin(clamp(v3[1], -1, 1)); F.toe = 0; F.w = 0 }
  }
  /** The chest hangs in the water where the game holds it; the whole body turns around it. */
  water(dt, { pitch = 0, roll = 0 }) {
    const { G, Q, P } = this, c = B.spine_03 * 3, n = B.neck_01 * 3, at = i => P[c + i] + (P[n + i] - P[c + i]) * .4, x = at(0), y = at(1), z = at(2); euler(pitch, 0, roll, q); for (let i = 0; i < N; i++) { const j = i * 3; qmul(q, 0, G, i * 4, G, i * 4); qmul(q, 0, Q, i * 4, Q, i * 4); qrot(q, 0, P[j] - x, P[j + 1] - y, P[j + 2] - z, w3, 0); P[j] = x + w3[0]; P[j + 1] = y + w3[1]; P[j + 2] = z + w3[2] }
    const e = this.wet ? fade(.22, dt) : fade(.09, dt), dy = 1.36 - y, dz = .02 - z; this.sw[0] = dy + (this.sw[0] - dy) * e; this.sw[1] = dz + (this.sw[1] - dz) * e // slowly: the breath of the stroke stays
  }
  /** Lays the trunk of the pose over the recording: moves and turns the hips over standing feet, bends the back. */
  trunk(o) {
    const { G, Q, P } = this, keep = LEGS.map(([, , a]) => [G.slice((a + 2) * 4, (a + 4) * 4), Q.slice((a + 2) * 4, (a + 4) * 4), P.slice((a + 2) * 3, (a + 4) * 3)]); let moved = false
    if (Math.abs(o.pitch) + Math.abs(o.yaw) + Math.abs(o.roll) > 1e-5) { bend(G, Q, P, B.pelvis, euler(o.pitch, o.yaw, o.roll, q)); moved = true } if (Math.abs(o.x) + Math.abs(o.y) + Math.abs(o.z) > 1e-5) { for (let i = 0; i < N; i++) { P[i * 3] += o.x; P[i * 3 + 1] += o.y; P[i * 3 + 2] += o.z } moved = true }
    LEGS.forEach(([s, k, a], n) => { const F = o.foot[s]; if (!moved && !F.w && !F.put) return; const [g, r, p] = keep[n], c = (a + 2) * 4, i = (a + 2) * 3; limb(G, Q, P, a, a + 1, a + 2, F.p.x, F.p.y, F.p.z, { soft: .01, pole: [Math.sin(F.yaw) + k * .06, 0, Math.cos(F.yaw)] }); G.set(g, c); Q.set(r, c); for (let j = 0; j < 3; j++) P[i + 3 + j] = P[i + j] + p[3 + j] - p[j] })
    const add = (b, x, y, z) => { if (Math.abs(x) + Math.abs(y) + Math.abs(z) < 1e-5) return; const t = b * 4, e = euler(x, y, z, this.e ??= [0, 0, 0, 1]); qmul(Q, t, e, 0, q, 0); const i = [-Q[t], -Q[t + 1], -Q[t + 2], Q[t + 3]]; qmul(q, 0, i, 0, q, 0); bend(G, Q, P, b, q) }, [sp, sy, sr] = o.spine, h = o.head
    add(B.spine_01, sp * .3, sy * .25, sr * .3); add(B.spine_02, sp * .35, sy * .35, sr * .35); add(B.spine_03, sp * .35, sy * .4, sr * .35); add(B.neck_01, h[0] * .4, h[1] * .4, h[2] * .4); add(B.head, h[0] * .6, h[1] * .6, h[2] * .6)
  }
}
/** Which way to play a stroke. Returns { name, t, half, loose } for Mover; s keeps the time between frames. */
export function stroke(s, dt, base, { speed = 0, depth = 0 }) {
  const lie = speed > (s.lie ? .3 : .5) || depth > .3, fast = speed > (s.name === 'crawl' ? 1.5 : 1.75) && depth < .2, name = lie ? fast ? 'crawl' : 'breast' : 'tread', c = base.name[name]; if (name !== s.name) { s.name = name; s.t = name === 'breast' ? .2 : 0; s.fresh = true } s.lie = lie
  s.t += dt * (name === 'tread' ? 1 : name === 'breast' ? lerp(.62, 1.05, smooth(.3, 1.7, speed)) : lerp(.85, 1.15, smooth(1.5, 2.6, speed))); if (!c.loop && s.t * 30 > c.n - 3) { s.t = .1; s.again = true } return { name, t: s.t, half: s.lie ? .16 : .2, loose: true, head: name === 'crawl' }
}
