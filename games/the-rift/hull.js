// Convex solids that can be cut by any plane. No scene, no physics: plain numbers, so node can test it.
// A solid is a list of faces { p: [[x, y, z]…] counter-clockwise from outside, n: [x, y, z], cut: 0 old surface | 1 fresh cut }.
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k]
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
export const len = a => Math.hypot(a[0], a[1], a[2]), unit = a => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l] }
const EPS = 1e-5
export const face = (p, cut = 0) => { let n = [0, 0, 0]; for (let i = 1; i < p.length - 1; i++) n = add(n, cross(sub(p[i], p[0]), sub(p[i + 1], p[0]))); return { p, n: unit(n), cut } }

/** Prism over a counter-clockwise outline in xz (seen from above), from y0 to y1; top may be scaled and moved. */
export function prism(outline, y0, y1, { top = 1, shift = [0, 0] } = {}) {
  const n = outline.length, a = outline.map(([x, z]) => [x, y0, z]), b = outline.map(([x, z]) => [x * top + shift[0], y1, z * top + shift[1]]), f = [face([...a]), face([...b].reverse())]
  for (let i = 0; i < n; i++) { const j = (i + 1) % n; f.push(face([a[j], a[i], b[i], b[j]])) }
  return f[0].n[1] > 0 ? f.map(q => face([...q.p].reverse())) : f
}
/** A convex solid from its sides, wound any way round; `fresh` sides show raw stone. */
export function solid(sides, fresh = () => 0) { const all = sides.flat(), c = all.reduce((s, q) => add(s, q, 1 / all.length), [0, 0, 0]); return sides.map((p, i) => { const f = face(p, fresh(i)); return dot(f.n, sub(p[0], c)) < 0 ? face([...p].reverse(), fresh(i)) : f }) }
export const box = (w, h, d) => prism([[-w / 2, -d / 2], [-w / 2, d / 2], [w / 2, d / 2], [w / 2, -d / 2]], -h / 2, h / 2)
export const drum = (r, h, n = 14, o) => prism(Array.from({ length: n }, (_, i) => { const a = i / n * Math.PI * 2; return [Math.cos(a) * r, -Math.sin(a) * r] }), -h / 2, h / 2, o)
/** Ball made of flat rings. */
export function ball(r, n = 12, m = 7) {
  const at = (i, j) => { const a = i / n * Math.PI * 2, b = j / m * Math.PI; return [Math.cos(a) * Math.sin(b) * r, Math.cos(b) * r, -Math.sin(a) * Math.sin(b) * r] }, f = []
  for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) { const q = j === 0 ? [at(0, 0), at(i, 1), at(i + 1, 1)] : j === m - 1 ? [at(i, j), at(0, m), at(i + 1, j)] : [at(i, j), at(i, j + 1), at(i + 1, j + 1), at(i + 1, j)]; f.push(face(q)) }
  return f
}
/** Rough rock: a ball with planes knocked off. */
export function rock(r, rand, cuts = 9, flat = 1) { let f = ball(r, 9, 6); for (let i = 0; i < cuts; i++) { const n = unit([rand() - .5, rand() - .5, rand() - .5]); f = clip(f, n, r * (.62 + rand() * .3))[0] ?? f } return flat === 1 ? f : f.map(q => face(q.p.map(p => [p[0], p[1] * flat, p[2]]), 0)) }

/** Cut by the plane n·x = d. → [part behind the plane, part in front of it], null where nothing is left. */
export function clip(faces, n, d, gap = 0) { return [half(faces, n, d - gap), half(faces, [-n[0], -n[1], -n[2]], -d - gap)] }
function half(faces, n, d) {
  const out = [], cap = []; let some = false
  for (const f of faces) { const m = f.p.length, D = f.p.map(q => dot(q, n) - d); if (D.some(x => x > EPS)) some = true; if (D.every(x => x >= -EPS)) { if (D.every(x => x <= EPS)) { if (dot(f.n, n) > 0) out.push(f) } continue }
    const p = []; for (let i = 0; i < m; i++) { const j = (i + 1) % m, a = D[i], b = D[j]; if (a <= EPS) p.push(f.p[i]); if (a > EPS && b < -EPS || a < -EPS && b > EPS) { const t = a / (a - b), x = add(f.p[i], sub(f.p[j], f.p[i]), t); p.push(x); cap.push(x) } else if (Math.abs(a) <= EPS) cap.push(f.p[i]) }
    if (p.length > 2) out.push(p.length === m && !D.some(x => x > EPS) ? f : { p, n: f.n, cut: f.cut }) }
  if (!out.length) return null; if (!some) return faces
  const c = []; for (const q of cap) if (!c.some(o => Math.abs(o[0] - q[0]) + Math.abs(o[1] - q[1]) + Math.abs(o[2] - q[2]) < 1e-4)) c.push(q)
  if (c.length > 2) { const m = c.reduce((s, q) => add(s, q, 1 / c.length), [0, 0, 0]), u = unit(sub(c[0], m)), v = cross(n, u); c.sort((a, b) => Math.atan2(dot(sub(a, m), v), dot(sub(a, m), u)) - Math.atan2(dot(sub(b, m), v), dot(sub(b, m), u))); out.push({ p: c, n: [...n], cut: 1 }) }
  return out.length > 3 && volume(out) > 1e-6 ? out : null
}
/** The outline of the solid in the plane n·x = d, or null. */
export const section = (faces, n, d) => { const h = half(faces, n, d); if (!h || h === faces) return null; const f = h.at(-1); return f.cut && dot(f.n, n) > .999 ? f.p : null }
/** Flat polygon cut by a half-space. */
export function trim(p, n, d) { const o = []; for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length], x = dot(a, n) - d, y = dot(b, n) - d; if (x <= 0) o.push(a); if (x > 0 !== y > 0) o.push(add(a, sub(b, a), x / (x - y))) } return o }
export function volume(faces) { let v = 0; for (const { p } of faces) for (let i = 1; i < p.length - 1; i++) v += dot(p[0], cross(p[i], p[i + 1])); return v / 6 }
export function centre(faces) { let v = 0, c = [0, 0, 0]; for (const { p } of faces) for (let i = 1; i < p.length - 1; i++) { const w = dot(p[0], cross(p[i], p[i + 1])); v += w; c = add(add(add(c, p[0], w), p[i], w), p[i + 1], w) } return [c[0] / v / 4, c[1] / v / 4, c[2] / v / 4] }
export const move = (faces, o) => faces.map(f => ({ ...f, p: f.p.map(q => add(q, o)) }))
export function points(faces) { const s = new Map(); for (const f of faces) for (const q of f.p) s.set(`${q[0].toFixed(4)},${q[1].toFixed(4)},${q[2].toFixed(4)}`, q); return [...s.values()] }
export function bounds(faces) { const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (const f of faces) for (const q of f.p) for (let i = 0; i < 3; i++) { lo[i] = Math.min(lo[i], q[i]); hi[i] = Math.max(hi[i], q[i]) } return { lo, hi } }
/** Break into cells round the seeds (Voronoi): each cell keeps what is nearer to its own seed. */
export function shatter(faces, seeds) { return seeds.map((s, i) => { let f = faces; for (let j = 0; f && j < seeds.length; j++) if (j !== i) { const n = sub(seeds[j], s), l = len(n); if (l < 1e-4) continue; const u = [n[0] / l, n[1] / l, n[2] / l]; f = half(f, u, dot(u, s) + l / 2) } return f }).filter(f => f && volume(f) > 1e-5) }
/** Do two solids in one space share a piece of face? → { area, n } with n pointing from a to b. */
export function touch(a, b, gap = .03) {
  let best = null
  for (const f of a) for (const g of b) { if (dot(f.n, g.n) > -.995) continue; const d = dot(f.n, f.p[0]); if (Math.abs(dot(f.n, g.p[0]) - d) > gap) continue
    let p = g.p; for (let i = 0; p.length > 2 && i < f.p.length; i++) { const q = f.p[i], e = sub(f.p[(i + 1) % f.p.length], q), o = unit(cross(e, f.n)); p = trim(p, o, dot(o, q)) }
    if (p.length < 3) continue; let s = [0, 0, 0]; for (let i = 1; i < p.length - 1; i++) s = add(s, cross(sub(p[i], p[0]), sub(p[i + 1], p[0]))); const area = len(s) / 2; if (area > .004 && area > (best?.area ?? 0)) best = { area, n: f.n } }
  return best
}
/** Flat-shaded triangles: position, normal, src (the place in the first uncut block, for a pattern that runs on) and cut. */
export function triangles(faces, off) { const P = [], N = [], O = [], C = []; for (const f of faces) for (let i = 1; i < f.p.length - 1; i++) for (const q of [f.p[0], f.p[i], f.p[i + 1]]) { P.push(...q); N.push(...f.n); O.push(q[0] + off[0], q[1] + off[1], q[2] + off[2]); C.push(f.cut) } return { P: new Float32Array(P), N: new Float32Array(N), O: new Float32Array(O), C: new Float32Array(C) } }
