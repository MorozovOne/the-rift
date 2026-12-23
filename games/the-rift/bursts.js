// The drawn part of a blow, on flat sheets: a white cross for two or three frames, long rays, and rings of pressure with a torn edge that stand across the way of the blow.
import * as T from 'three/webgpu'
import { mrt, uniform, uv, vec2, vec3, vec4, float, atan, length, smoothstep, abs, pow, max, mix, exp, step } from 'three/tsl'
import { noiseAt } from '../shared/core.js'
const own = (k, v) => uniform(v).onObjectUpdate(({ object }) => object.userData[k])
const sheet = (color, opacity, blending) => { const m = new T.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, fog: false, side: T.DoubleSide, blending }); m.colorNode = color; m.opacityNode = opacity; m.mrtNode = mrt({ normal: vec4(0), velocity: vec4(0) }); m.userData.mask = 'reactive'; return m }
export class Bursts {
  constructor(scene, stars = 5, rings = 14) {
    const p = uv().sub(.5).mul(2), r = length(p), a = atan(p.y, p.x).mul(.15915), t = own('t', 0), c = own('c', new T.Color()), seed = own('seed', 0), wide = own('wide', .2)
    // the cross lives a moment, the rays a little longer; each ray has its own length and dies from the middle
    const line = (u, v) => exp(abs(u).mul(-46)).mul(smoothstep(1, .1, abs(v))), cross = max(line(p.x, p.y), line(p.y, p.x)).mul(smoothstep(.28, .1, t)), n = noiseAt(vec2(a.mul(3.7).add(seed), seed)).r, m = noiseAt(vec2(a.mul(11).add(seed.mul(3)), seed.add(.4))).g, ray = pow(n.mul(m).mul(3.3), 5).mul(smoothstep(n.mul(.9).add(.15), .02, r)).mul(smoothstep(t.mul(1.1).sub(.35), t.mul(1.1), r)).mul(t.oneMinus()), core = exp(r.mul(-9)).mul(smoothstep(.45, 0, t)).mul(3)
    const star = sheet(vec3(c).mul(ray.mul(2.4)).add(vec3(1, .95, .88).mul(cross.mul(9).add(core.mul(3)))), smoothstep(1, .8, r), T.AdditiveBlending)
    // a ring: the outer edge is sharp and torn, needles run back inside
    const tear = noiseAt(vec2(a.mul(2.3).add(seed), t.mul(.12).add(seed))).r.mul(.34).add(noiseAt(vec2(a.mul(9).add(seed), seed)).g.mul(.13)), edge = float(.98).sub(tear), body = smoothstep(edge.sub(wide), edge, r).mul(step(r, edge)), needle = smoothstep(.55, .8, noiseAt(vec2(a.mul(17).add(seed), r.mul(.09).add(seed))).b), k = pow(t.oneMinus(), 1.6), ring = sheet(mix(vec3(c), vec3(1), .35).mul(body.mul(needle.mul(.9).add(.35))).mul(1.6), body.mul(k), T.AdditiveBlending)
    const g = new T.PlaneGeometry(2, 2), make = (m, order) => { const o = new T.Mesh(g, m); o.visible = false; o.frustumCulled = false; o.renderOrder = order; o.userData = { t: 0, c: new T.Color(), seed: 0, wide: .2, from: -99, life: 1 }; scene.add(o); return o }; this.stars = Array.from({ length: stars }, () => make(star, 8)); this.rings = Array.from({ length: rings }, () => make(ring, 7)); this.clock = 0
  }
  take(L, at, life, c) { const o = L.sort((a, b) => a.userData.from - b.userData.from)[0], u = o.userData; o.position.set(...at); u.from = this.clock; u.life = life; u.c.setRGB(...c); u.seed = Math.random() * 7; return o }
  star(at, size, c = [9, 4.4, 1.4], life = .3) { const o = this.take(this.stars, at, life, c); o.userData.size = size; o.userData.roll = (Math.random() - .5) * .5 }
  /** n: which way the blow goes. It grows from a to b. */
  ring(at, n, a, b, { c = [1.5, 1.35, 1.2], life = .5, wide = .24, wait = 0, drift = 0 } = {}) { const o = this.take(this.rings, at, life, c), u = o.userData; u.from += wait; u.a = a; u.b = b; u.wide = wide; u.n = n; u.drift = drift; u.at = at; o.quaternion.setFromUnitVectors(Z, N.set(...n).normalize()) }
  clear() { for (const o of [...this.stars, ...this.rings]) { o.visible = false; o.userData.from = -99 } }
  update(clock, camera) {
    this.clock = clock; for (const o of this.stars) { const u = o.userData, t = (clock - u.from) / u.life; if (!(o.visible = t >= 0 && t < 1)) continue; u.t = t; o.quaternion.copy(camera.quaternion); o.rotateZ(u.roll); o.scale.setScalar(u.size * (.72 + t * .5)) }
    for (const o of this.rings) { const u = o.userData, t = (clock - u.from) / u.life; if (!(o.visible = t >= 0 && t < 1)) continue; u.t = t; const e = 1 - (1 - t) ** 3; o.scale.setScalar(u.a + (u.b - u.a) * e); if (u.drift) o.position.set(...u.at.map((x, i) => x + u.n[i] * u.drift * e)) }
  }
}
const Z = new T.Vector3(0, 0, 1), N = new T.Vector3()
