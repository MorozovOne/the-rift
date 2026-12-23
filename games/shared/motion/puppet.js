// Pose of a Mover -> bones of a three.js skeleton. The skeleton rests without turns (all our people do); other bones (fingers, twists, face) stay with the game.
import { BONES, N, PARENT, build } from './skeleton.js'
import { qrel, qdiv, qlog, qexp } from './math.js'
const q = new Float64Array(4)
export class Puppet {
  /** bones: { name: Bone }, rest: { name: Vector3 } joints in the space of the figure when it stands in its rest pose */
  constructor(bones, rest) { this.b = BONES.map(n => bones[n]); this.body = build(n => rest[n] ? [rest[n].x, rest[n].y, rest[n].z] : null); const p = bones.pelvis; this.p0 = p.position.clone(); this.r0 = rest.pelvis.clone() }
  /** m: Mover. yaw: how the group of the figure is turned in the world. dx, dy, dz: shift of the body in the space of the group. */
  write(m, yaw, dx = 0, dy = 0, dz = 0) {
    const { b } = this, { Q, P } = m, s = Math.sin(-yaw), c = Math.cos(-yaw), hs = Math.sin(-yaw / 2), hc = Math.cos(-yaw / 2)
    for (let i = 0; i < N; i++) { const o = b[i]; if (!o) continue; const p = PARENT[i], a = i * 4; if (p < 0) { const x = Q[a], y = Q[a + 1], z = Q[a + 2], w = Q[a + 3]; o.quaternion.set(hc * x + hs * z, hc * y + hs * w, hc * z - hs * x, hc * w - hs * y); o.position.set(this.p0.x + P[0] * c + P[2] * s - this.r0.x + dx, this.p0.y + P[1] - this.r0.y + dy, this.p0.z + P[2] * c - P[0] * s - this.r0.z + dz) } else { qrel(Q, p * 4, Q, a, q, 0); o.quaternion.set(q[0], q[1], q[2], q[3]) } }
  }
}
