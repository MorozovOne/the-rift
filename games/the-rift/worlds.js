// Six places on one long line, SPAN metres apart: four worlds to fly between, the pocket, and the District, which only a match builds.
import * as T from 'three/webgpu'
import { uniform, vec2, vec3, float, positionGeometry, normalize, mix, smoothstep, abs, fract, sin, cos, dot, floor, step, atan, length, max, exp, pow } from 'three/tsl'
import { noiseAt, uTime } from '../shared/core.js'
import { rng } from '../shared/noise.js'
import { SPAN } from './matter.js'
import { box, drum, rock, ball, prism } from './hull.js'
import { district, SPOTS, edge5, PLAN } from './district.js'
/** plan: which plan of the city is built next (an older one for a match with somebody whose page is older). */
export const city = { plan: PLAN }, NEWEST = PLAN
const X = i => (i - 2) * SPAN, turn = (a, x = 0) => { const c = Math.cos(a / 2), s = Math.sin(a / 2), d = Math.cos(x / 2), e = Math.sin(x / 2); return [c * e, s * d, -s * e, c * d] }
export const POCKET = 4, idOf = w => w + 2, gravity = w => WORLDS[idOf(w)]?.gravity ?? 1

// ---- skies: colour from the direction of sight ----
const hash = p => fract(sin(dot(p, vec3(127.1, 311.7, 74.7))).mul(43758.5453)), stars = (d, n, k) => { const q = d.mul(n), c = floor(q), h = hash(c), r = length(fract(q).sub(.5).sub(vec3(hash(c.add(3)), hash(c.add(7)), hash(c.add(11))).sub(.5).mul(.6))); return smoothstep(.09, .0, r).mul(step(k, h)).mul(fract(h.mul(97)).mul(3).add(.6)) }
const cloud = (d, s, o = 0) => { const u = vec2(atan(d.z, d.x).mul(.318), d.y.mul(.8)), a = noiseAt(vec2(d.x, d.z).mul(s).add(o)).r, b = noiseAt(vec2(d.y, d.x.add(d.z)).mul(s * 1.7).add(o * 1.7)).g; return a.mul(.6).add(b.mul(.4)).add(u.x.mul(0)) }
/** part: how far the clouds are blown open overhead, 0…1; gloom: light left in the sky. */
export const part = uniform(0), gloom = uniform(1)
const SUN5 = normalize(vec3(-.60, .36, -.71))
/** Dusk over the District without clouds; windows and wet asphalt mirror it too. */
export const dusk = d => { const y = d.y.max(0), s = dot(d, SUN5).max(0), side = pow(s, 2.2); return mix(mix(vec3(.40, .20, .26), vec3(1.30, .52, .22), side), mix(vec3(.075, .055, .125), vec3(.20, .085, .15), side), smoothstep(0, .52, y)).add(vec3(1.3, .5, .18).mul(pow(s, 22))) }
export const SKY = [
  d => mix(vec3(.80, .815, .83), vec3(.40, .45, .52), smoothstep(-.02, .9, d.y)).mul(cloud(d, .16).mul(.35).add(.85)),
  d => { const c = normalize(vec3(-.55, .12, -.83)), b = dot(d, c), r = .52, disc = smoothstep(Math.cos(r) - .0015, Math.cos(r) + .0015, b), up = normalize(vec3(.22, .95, .1)), hit = d.mul(b).sub(c), y = dot(d.sub(c.mul(b)), up), bands = noiseAt(vec2(y.mul(1.3).add(cloud(d, .7).mul(.05)), .3)).r, sun = normalize(vec3(.75, .42, .5)), n = normalize(d.sub(c.mul(b)).mul(1.95).sub(c.mul(.35))), lit = smoothstep(-.12, .7, dot(n, sun)), planet = mix(vec3(.55, .22, .11), vec3(1.05, .74, .46), bands).mul(lit.mul(.62).add(.006)), t = c.dot(up).div(d.dot(up).add(.00001)), p = d.mul(t).sub(c), l = length(p), ring = smoothstep(.62, .66, l).mul(smoothstep(1.18, 1.1, l)).mul(step(0, t)).mul(noiseAt(vec2(l.mul(3.1), .5)).r.mul(1.1).add(.1)).mul(max(step(t, 1), disc.oneMinus())), space = vec3(.004, .005, .011).add(stars(d, 95, .93)).add(stars(d, 44, .975).mul(vec3(1, .75, .5))).add(vec3(.10, .035, .08).mul(cloud(d, .21, 3).pow(2.6))); return mix(mix(space, planet, disc), vec3(.5, .36, .25), ring.mul(.7)).add(vec3(9, 7, 4.6).mul(smoothstep(.9988, .9994, dot(d, sun)))).add(hit.x.mul(0)) },
  d => { const h = d.y.max(0), sun = normalize(vec3(-.45, .13, -.88)), s = dot(d, sun).max(0); return mix(vec3(1.18, .42, .17), vec3(.18, .13, .26), smoothstep(0, .55, h)).mul(cloud(d, .3, 5).mul(.8).add(.55)).add(vec3(1.5, .6, .2).mul(pow(s, 14))).add(vec3(14, 7, 3).mul(smoothstep(.9965, .9975, s))) },
  d => { const n = normalize(vec3(.12, .34, -.93)), u = normalize(vec3(.95, .28, .22)), v = n.cross(u), p = vec2(dot(d, u), dot(d, v).mul(2.3)).div(dot(d, n).max(.05)).mul(1.5), r = length(p), a = atan(p.y, p.x), arm = cos(a.mul(2).add(r.add(.04).log().mul(5.4)).add(uTime.mul(.03))).mul(.5).add(.5), dust = noiseAt(p.mul(.55)).r.mul(noiseAt(p.mul(1.7)).g).mul(2.6), disk = exp(r.mul(-1.35)).mul(arm.pow(1.6).mul(dust).mul(1.6).add(.12)), col = mix(vec3(1.35, .78, .38), vec3(.25, .42, 1.25), smoothstep(.1, 1.5, r)), on = smoothstep(.02, .22, dot(d, n)); return vec3(.004, .004, .012).add(stars(d, 90, .9)).add(stars(d, 38, .97).mul(vec3(.6, .8, 1.3))).add(col.mul(disk).mul(on).mul(1.5)).add(vec3(3.2, 2.1, 1.2).mul(exp(r.mul(-7))).mul(on)).add(vec3(.05, .02, .11).mul(cloud(d, .2, 8).pow(2))) },
  d => mix(vec3(.93, .90, .84), vec3(.62, .60, .60), smoothstep(-.3, .8, abs(d.y))).add(vec3(.5, .18, .05).mul(smoothstep(.02, .0, abs(d.y.sub(.004)))).mul(.35)),
  d => { const y = d.y.max(0), streak = noiseAt(vec2(d.x.div(y.add(.16)).mul(.16).add(uTime.mul(.0016)), d.z.div(y.add(.16)).mul(.34))).r, puff = noiseAt(vec2(d.x, d.z).div(y.add(.3)).mul(.31).add(2)).g, c = smoothstep(.46, .78, streak.mul(.62).add(puff.mul(.45))).mul(smoothstep(.02, .16, y)), s = dot(d, SUN5).max(0); return mix(dusk(d), mix(vec3(.10, .05, .095), vec3(1.15, .30, .17), pow(s, 3).mul(.85).add(smoothstep(.5, .05, y).mul(.22))), c.mul(.8)).add(stars(d, 70, .955).mul(smoothstep(.35, .8, y)).mul(c.oneMinus()).mul(.5)).add(vec3(11, 5.4, 2.2).mul(smoothstep(.9982, .9990, s)).mul(c.mul(-.7).add(1))) },
]
export function sky(i) { const m = new T.MeshBasicNodeMaterial({ side: T.BackSide, depthWrite: false, fog: false }); const d = normalize(positionGeometry), e = float(1.02).sub(part.mul(.62)), n = noiseAt(d.xz.mul(1.3)).r.sub(.5).mul(.16).mul(part), y = d.y.add(n), open = smoothstep(e, e.add(.05), y), rim = exp(abs(y.sub(e)).mul(-24)).mul(part); m.colorNode = mix(SKY[i](d).mul(gloom), vec3(.012, .004, .035).add(stars(d, 80, .9)).add(vec3(.5, .16, 1.3).mul(smoothstep(e, 1.1, y).pow(3)).mul(part)), open).add(vec3(1.5, .5, 3.6).mul(rim)); m.userData.mask = 'keep'; const o = new T.Mesh(new T.IcosahedronGeometry(900, 5), m); o.frustumCulled = false; o.renderOrder = -10; return o }

/** name, gravity, sun: [direction, colour, strength], fill: [sky, ground, strength], fog: [colour, near, far], spawn: [x, y, z, yaw]. */
export const WORLDS = [
  { name: 'The Foundation', gravity: 1, sun: [[-.55, .8, .42], 0xfff2de, 4.4], fill: [0xdfe8f4, 0xb9ab98, 1.05], fog: [[.72, .745, .77], 40, 190], spawn: [0, 1.2, 21, 0], task: 'The anchor sits inside the block. Cut your way to it.' },
  { name: 'The Orbit', gravity: .28, sun: [[.75, .42, .5], 0xffd9a8, 5.2], fill: [0x6a5a78, 0x35201a, .42], fog: [[.012, .010, .018], 90, 900], spawn: [0, 1.6, 9, 0], task: 'The anchor is on the far island. There is no weight here: look and press W.' },
  { name: 'The Red Tower', gravity: 1, sun: [[-.45, .34, -.6], 0xff9a5c, 5], fill: [0x9a7fb0, 0x8a4326, .95], fog: [[.70, .30, .165], 40, 260], spawn: [0, 1.2, 27, 0], task: 'The tower is about to fall on the anchor. If it does, hold R.' },
  { name: 'The Core', gravity: 0, sun: [[.25, .75, .6], 0xbfd0ff, 3.4], fill: [0x5668b8, 0x40203c, .7], fog: [[.010, .010, .025], 90, 900], spawn: [0, 1.4, 16, 0], task: 'A swarm guards the anchor. Stop it with F, or crush it into a ball.' },
  { name: 'The Pocket', gravity: 0, sun: [[.4, .85, .3], 0xfff1dd, 3.2], fill: [0xfffaf0, 0xe2d5c4, 1.5], fog: [[.80, .775, .74], 18, 80], spawn: [0, 1.2, 9, 0], task: 'Everything you store waits here.' },
  { name: 'The District', gravity: 1, sun: [[-.60, .36, -.71], 0xff9c62, 4.6], fill: [0x8a86b8, 0x5c4a4e, 1.05], fog: [[.34, .21, .27], 35, 330], spawn: [-26, 1.05, 66, Math.atan2(-26, 66)], task: 'A quarter of the city. All of it can fall.', shade: { w: 106, h: 58, size: [4096, 2304], y: 7 }, air: { shade: [.27, .21, .30], sun: [.98, .50, .27] }, many: true },
]
export const DISTRICT = 5, SPOTS5 = SPOTS
/** The city quarter alone: nothing else is built next to it, so everyone gets the same numbers for the same pieces. */
function raiseDistrict(M) {
  const w = DISTRICT - 2; M.fine = .22; M.crumb = .3; M.blows = 1; M.grain = 2; const more = district((faces, x, y, z, o = {}) => M.add(faces, { at: [X(DISTRICT) + x, y, z], src: [x, y, z], ...o }, true), city.plan); if (more) M.tie(more); M.weld(); for (const p of M.pieces) { p.past = []; M.shot(p) } M.log.length = 0; M.keep(); M.limit = M.pieces.size + 650 /* flying and lying rubble is what the computer of the host works on most */
  return { cores: [], edge: at => edge5(at[0] - w * SPAN, at[2]), slot: () => [X(DISTRICT), -30, 0], tick() { } }
}
/** Fill the matter with all five places. → { cores, slot(i), tick(clock) } */
export function raise(M, only = null) {
  if (only === DISTRICT - 2) return raiseDistrict(M)
  const r = rng(77), cores = [], put = (w, faces, x, y, z, o = {}) => M.add(faces, { at: [X(w) + x, y, z], src: [x, y, z], ...o }, true), still = { fixed: true }, base = { fixed: true, anchor: true }
  const core = (w, x, y, z, o) => { const c = put(w, ball(.42, 10, 6), x, y, z, { look: 'core', kind: 'core', density: 1500, strength: 1, ...o }); c.place = w; cores[w] = c; return c }
  // The Foundation: a slab, a colonnade, a wall to spoil and the block
  for (let i = -3; i < 3; i++) for (let j = -3; j < 3; j++) put(0, box(12, 2, 12), i * 12 + 6, -1, j * 12 + 6, { ...base, look: 'floor' }).floor = true
  for (const s of [-1, 1]) for (let k = 0; k < 5; k++) { const x = s * 9, z = 14 - k * 7; for (let h = 0; h < 3; h++) put(0, drum(.72 - h * .03, 2.5, 12), x, 1.25 + h * 2.5, z, { ...still, look: 'stone' }); put(0, box(2, .6, 2), x, 7.8, z, { ...still, look: 'board' }); if (k < 4) put(0, box(1.3, 1.1, 7), x, 8.65, z - 3.5, { ...still, look: 'board' }) }
  for (let k = 0; k < 5; k += 2) for (const s of [-1, 1]) put(0, box(9.65, .9, 1.1), s * 4.825, 9.65, 14 - k * 7 + (k ? 0 : -.6), { ...still, look: 'board' })
  for (let i = 0; i < 7; i++) for (let h = 0; h < 3; h++) put(0, box(4, 3.4, .7), (i - 3) * 4, 1.7 + h * 3.4, -21, { ...still, look: h === 1 ? 'board' : 'stone' })
  put(0, box(4.4, 5.2, 4.4), 0, 2.6, -8, { ...still, look: 'board', strength: 2 }); core(0, 0, 2.5, -8, { held: 'anchor', tough: true })
  for (let i = 0; i < 6; i++) put(0, box(2.2 - i * .2, .8, 2.2 - i * .2), 16, .4 + i * .8, -4, { ...still, look: i % 2 ? 'stone' : 'board' })
  for (let i = 0; i < 8; i++) { const a = r() * 6.28, d = 48 + r() * 34; put(0, box(5 + r() * 6, 30 + r() * 46, 5 + r() * 6), Math.cos(a) * d, 4, -Math.abs(Math.sin(a) * d) - 8, { ...base, look: 'stone' }).city = true }
  { const c = rng(911); for (let i = 0; i < 22; i++) { const a = i / 22 * 6.283 + c() * .2, d = 58 + c() * 62, h = 24 + c() * 62; put(0, box(7 + c() * 9, h, 7 + c() * 9), Math.cos(a) * d, h / 2 - 22, Math.sin(a) * d, { ...base, look: i % 3 ? 'stone' : 'board' }).city = true } }
  // The Orbit: islands of rock with ruins on them
  const isle = (x, y, z, R) => { put(1, rock(R, r, 10, .42), x, y - R * .36, z, { ...base, look: 'dark' }).floor = true }; isle(0, -.6, 4, 15); isle(-24, 5, -20, 9); isle(20, 9, -34, 10); isle(-6, 17, -62, 11); isle(34, 20, -78, 7); isle(8, 27, -112, 13)
  const top = (x, z, y = 30) => { const R = M.R, h = (M.world.step(), M.world.castRay(new R.Ray({ x: X(1) + x, y, z }, { x: 0, y: -1, z: 0 }), 60, true)); return h ? y - h.timeOfImpact : 0 }
  const arch = (x, z, y, s = 1, a = 0) => { const q = turn(a), g = top(x, z, y), P = (f, dx, dy, look = 'pale') => put(1, f, x + Math.cos(a) * dx, g + dy, z - Math.sin(a) * dx, { ...still, look, rot: q }); for (const e of [-1, 1]) { P(box(1.1 * s, 5 * s, 1.1 * s), e * 2.4 * s, 1.6 * s).root = true; P(box(1.4 * s, .5 * s, 1.4 * s), e * 2.4 * s, 4.35 * s) } P(box(6.6 * s, .9 * s, 1.2 * s), 0, 5.05 * s) }
  arch(0, -4, 20); arch(-24, -20, 25, .8, .7); arch(20, -34, 30, .9, -.5); arch(-6, -60, 40, 1); arch(8, -108, 50, 1.3); { const y = top(8, -114, 50); core(1, 8, y + 1.5, -114, { held: 'anchor', tough: true }) }
  for (let i = 0; i < 26; i++) put(1, rock(.5 + r() * 1.5, r, 6), (r() - .5) * 60, 4 + r() * 26, -r() * 100, { look: 'dark', held: 'drift' })
  // The Red Tower: it falls soon after you come
  for (let i = -3; i < 3; i++) for (let j = -3; j < 3; j++) put(2, box(14, 2, 14), i * 14 + 7, -1, j * 14 + 7, { ...base, look: 'sand' }).floor = true
  for (let h = 0; h < 9; h++) for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2, w = 4.6 - h * .16, q = turn(a), d = w / 2; put(2, box(w - .9, 2.6, .9), Math.sin(a) * d, 1.3 + h * 2.6, -14 + Math.cos(a) * d, { ...still, look: h % 3 === 2 ? 'gold' : 'red', rot: q, strength: 1.2 }) }
  put(2, box(5.4, .7, 5.4), 0, 23.75, -14, { ...still, look: 'gold' }); put(2, prism([[-2, -2], [-2, 2], [2, 2], [2, -2]], 24.1, 29, { top: .05 }), 0, 0, -14, { ...still, look: 'red' }); core(2, 0, 1.6, 0, { held: 'anchor', strength: .3 }); put(2, drum(1.1, .9, 10), 0, .45, 0, { ...still, look: 'gold' })
  for (let i = 0; i < 9; i++) { const a = -2.7 + i * .29, d = 30; put(2, box(2.4, 6 + (i * 7 % 5) * 2.2, 2.4), Math.cos(a) * d, 3 + (i * 7 % 5) * 1.1, Math.sin(a) * d, { ...still, look: 'red', rot: turn(-a) }) }
  // The Core: glass-black stones in a slow storm
  put(3, prism(Array.from({ length: 8 }, (_, i) => [Math.cos(i * .785) * 7, -Math.sin(i * .785) * 7]), -1.4, 0), 0, 0, 14, { ...base, look: 'glass' }).floor = true
  for (let i = 0; i < 9; i++) { const a = i / 9 * 6.283, d = 34 + (i % 3) * 9; put(3, box(3, 16 + (i % 4) * 7, 3), Math.cos(a) * d, (i % 3 - 1) * 6, -30 + Math.sin(a) * d, { ...base, look: 'glass', rot: turn(a, .25) }).city = true }
  core(3, 0, 3, -26, { held: 'anchor', tough: true }); const swarm = []; for (let i = 0; i < 64; i++) { const p = put(3, rock(.45 + r() * .75, r, 5), 0, 3, -26, { look: 'dark', density: 900, tough: true }); p.ring = [2.6 + r() * 3.2, r() * 6.28, (r() - .5) * 2.4, .5 + r() * .7]; swarm.push(p); M.place(p, [X(3) + Math.cos(p.ring[1]) * p.ring[0], 3, -26 + Math.sin(p.ring[1]) * p.ring[0]]) }
  // The Pocket
  put(4, prism(Array.from({ length: 24 }, (_, i) => [Math.cos(i * .2618) * 16, -Math.sin(i * .2618) * 16]), -.8, 0), 0, 0, 0, { ...base, look: 'pale' }).floor = true; for (let i = 0; i < 14; i++) { const a = i / 14 * 6.283, q = turn(-a); put(4, box(.7, 6 + (i % 2) * 2, .7), Math.cos(a) * 14, 3 + (i % 2), Math.sin(a) * 14, { ...still, look: i % 2 ? 'gold' : 'pale', rot: q }) } put(4, drum(2.2, .35, 20), 0, .175, -1, { ...still, look: 'gold' }); for (let i = 0; i < 7; i++) put(4, rock(.35 + r() * .5, r, 6), (r() - .5) * 16, 4 + r() * 4, (r() - .5) * 16, { look: 'pale', held: 'drift' })
  if (only != null) for (const p of [...M.pieces]) if (Math.round(p.at[0] / SPAN) !== only || p.kind === 'core') M.leave(p)
  for (const p of M.pieces) if (p.held) M.solid(p, true); M.fine = .03; M.weld(); for (const p of M.pieces) if (p.root) { const a = [...M.pieces].filter(q => q.anchor).sort((a, b) => Math.hypot(a.at[0] - p.at[0], a.at[2] - p.at[2]) - Math.hypot(b.at[0] - p.at[0], b.at[2] - p.at[2]))[0]; a.links.set(p, { n: [0, 1, 0], area: 1 }); p.links.set(a, { n: [0, -1, 0], area: 1 }) } for (const p of M.pieces) { p.past = []; M.shot(p) } M.log.length = 0; M.keep(); M.limit = M.pieces.size + 560
  /** Metres from a point to the edge of the flat floor it is over. */
  const edge = at => { const w = Math.round(at[0] / SPAN), x = Math.abs(at[0] - w * SPAN), z = Math.abs(at[2]), i = idOf(w); return Math.max(.5, i === 0 ? 36 - Math.max(x, z) : i === 2 ? 42 - Math.max(x, z) : i === 3 ? 6.4 - Math.hypot(x, at[2] - 14) : i === 4 ? 15.8 - Math.hypot(x, z) : 2) }
  return { cores, edge, slot: i => { const a = i * 2.39996, d = 2.6 + Math.sqrt(i) * 1.9; return [X(4) + Math.cos(a) * d, 1.7 + (i % 3) * .5, Math.sin(a) * d - 1] },
    /** Things that happen by the clock, so going back in time brings them back too. */
    tick(start) { for (const p of swarm) if (M.live(p) && !p.taken) { const t = M.clock * p.ring[3] + p.ring[1], c = [X(3) + Math.cos(t) * p.ring[0], 3 + Math.sin(t * 1.3 + p.ring[2]) * p.ring[2], -26 + Math.sin(t) * p.ring[0]], v = c.map((x, i) => (x - p.at[i]) * 3), l = Math.hypot(...v); if (l < 60) M.push(p, l > 14 ? v.map(x => x / l * 14) : v) }
      if (start.at != null && !start.done && M.clock - start.at > 7) { start.done = true; const was = start.at; M.remember(() => { start.done = false; start.at = was }); M.blast([X(2), 1.6, -11.6], 2.6, 7, [0, 1, 2]); M.blast([X(2) + 1.4, 1.2, -12.6], 2.2, 6, [0, 0, 2]); for (const p of [...M.pieces]) if (p.fixed && !p.anchor && Math.abs(p.at[0] - X(2)) < 3.2 && Math.abs(p.at[2] + 14) < 3.4) { M.free(p); const h = p.at[1]; M.push(p, [0, -.2, h * .34], [h * .012 + .05, 0, 0]) } if (cores[2] && !cores[2].gone && cores[2].held === 'anchor') M.hold(cores[2], false); return true } } }
}
export { X }
