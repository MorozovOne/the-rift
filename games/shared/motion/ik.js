// Two bones to a point. Works on the turns of the pose: the bend stays in the plane where the recording had it, the twist of the bones is kept.
import { qbetween, qmul, qrot, clamp } from './math.js'
import { N, PARENT } from './skeleton.js'
const q = new Float64Array(4), PV = [0, 0, 0]
/** G, Q: turns in the space of the body (recorded and real), P: joints. a, b, c: thigh, calf, foot (or upper arm, forearm, hand). t: where c goes. pole: where the middle joint looks when the limb is straight. */
export function limb(G, Q, P, a, b, c, tx, ty, tz, { pole, stretch = .9985, soft = 0, w = 1 } = {}) {
  const A = a * 3, K = b * 3, C = c * 3, ax = P[A], ay = P[A + 1], az = P[A + 2]; if (w < 1) { tx = P[C] + (tx - P[C]) * w; ty = P[C + 1] + (ty - P[C + 1]) * w; tz = P[C + 2] + (tz - P[C + 2]) * w }
  const ux = P[K] - ax, uy = P[K + 1] - ay, uz = P[K + 2] - az, lx = P[C] - P[K], ly = P[C + 1] - P[K + 1], lz = P[C + 2] - P[K + 2], l1 = Math.hypot(ux, uy, uz), l2 = Math.hypot(lx, ly, lz); let dx = tx - ax, dy = ty - ay, dz = tz - az; const far = Math.hypot(dx, dy, dz) || 1e-6, full = (l1 + l2) * stretch, s0 = (l1 + l2) * soft, len = Math.max(Math.abs(l1 - l2) + .02, soft && far > full - s0 ? full - s0 * Math.exp(-(far - full + s0) / s0) : Math.min(far, full)); dx /= far; dy /= far; dz /= far
  let px, py, pz; const p3 = PV; { const ex = P[C] - ax, ey = P[C + 1] - ay, ez = P[C + 2] - az, el = ex * ex + ey * ey + ez * ez || 1, s = (ux * ex + uy * ey + uz * ez) / el; px = ux - ex * s; py = uy - ey * s; pz = uz - ez * s; if (pole) { const h = Math.hypot(px, py, pz), c = px * pole[0] + py * pole[1] + pz * pole[2], k = Math.max(0, .07 - c) * (c < 0 ? 1 : clamp((.14 - h) / .07)); px += pole[0] * k; py += pole[1] * k; pz += pole[2] * k /* nearly straight: the joint looks along the pole and never turns inside out */ } }
  { qbetween(P[C] - ax, P[C + 1] - ay, P[C + 2] - az, dx, dy, dz, q); qrot(q, 0, px, py, pz, p3); px = p3[0]; py = p3[1]; pz = p3[2] } // the bend turns together with the limb: a foot put high in front does not throw the knee over
  { const s = px * dx + py * dy + pz * dz; px -= dx * s; py -= dy * s; pz -= dz * s; const h = Math.hypot(px, py, pz) || 1; px /= h; py /= h; pz /= h }
  const x = (l1 * l1 + len * len - l2 * l2) / (2 * len), h = Math.sqrt(Math.max(0, l1 * l1 - x * x)), kx = dx * x + px * h, ky = dy * x + py * h, kz = dz * x + pz * h, ex = dx * len, ey = dy * len, ez = dz * len
  qbetween(ux, uy, uz, kx, ky, kz, q); qmul(q, 0, G, a * 4, G, a * 4); qmul(q, 0, Q, a * 4, Q, a * 4); qbetween(lx, ly, lz, ex - kx, ey - ky, ez - kz, q); qmul(q, 0, G, b * 4, G, b * 4); qmul(q, 0, Q, b * 4, Q, b * 4)
  P[K] = ax + kx; P[K + 1] = ay + ky; P[K + 2] = az + kz; P[C] = ax + ex; P[C + 1] = ay + ey; P[C + 2] = az + ez; return far - len
}
/** the bones that hang on a bone, itself included */
export const BELOW = Array.from({ length: N }, (_, i) => { const l = [i]; for (let j = i + 1; j < N; j++) if (l.includes(PARENT[j])) l.push(j); return l })
/** Turns a bone with all that hangs on it by qt, given in the space of the body. */
export function bend(G, Q, P, i, qt) { const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2]; for (const j of BELOW[i]) { qmul(qt, 0, G, j * 4, G, j * 4); qmul(qt, 0, Q, j * 4, Q, j * 4); if (j !== i) { const k = j * 3; qrot(qt, 0, P[k] - x, P[k + 1] - y, P[k + 2] - z, P, k); P[k] += x; P[k + 1] += y; P[k + 2] += z } } }
/** Moves the trunk by d and leaves the feet where they are. */
export function shift(G, Q, P, dx, dy, dz, pole, { feet = [14, 18] } = {}) {
  const keep = feet.map(a => [P[a * 3 + 6], P[a * 3 + 7], P[a * 3 + 8]]); for (let i = 0; i < N; i++) { P[i * 3] += dx; P[i * 3 + 1] += dy; P[i * 3 + 2] += dz }
  feet.forEach((a, n) => { const c = (a + 2) * 4, g = G.slice(c, c + 8), r = Q.slice(c, c + 8), d = (a + 3) * 3, f = (a + 2) * 3, ox = P[d] - P[f], oy = P[d + 1] - P[f + 1], oz = P[d + 2] - P[f + 2]; limb(G, Q, P, a, a + 1, a + 2, ...keep[n], { pole }); G.set(g, c); Q.set(r, c); P[d] = P[f] + ox; P[d + 1] = P[f + 1] + oy; P[d + 2] = P[f + 2] + oz })
}
