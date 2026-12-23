// Quaternions and vectors in flat arrays: the pose code runs for every bone of every person, so nothing is allocated here.
export const PI = Math.PI, TAU = PI * 2
export const clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x
export const lerp = (a, b, k) => a + (b - a) * k
export const smooth = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x) }
export const wrap = a => Math.atan2(Math.sin(a), Math.cos(a))
/** what is left of a difference after dt when half of it goes every `half` seconds */
export const fade = (half, dt) => Math.exp(-.69314718 * dt / (half + 1e-5))
// ---- quaternion x y z w at an offset
export const qmul = (a, i, b, j, o, k) => { const ax = a[i], ay = a[i + 1], az = a[i + 2], aw = a[i + 3], bx = b[j], by = b[j + 1], bz = b[j + 2], bw = b[j + 3]; o[k] = aw * bx + ax * bw + ay * bz - az * by; o[k + 1] = aw * by - ax * bz + ay * bw + az * bx; o[k + 2] = aw * bz + ax * by - ay * bx + az * bw; o[k + 3] = aw * bw - ax * bx - ay * by - az * bz }
/** conj(a) * b */
export const qrel = (a, i, b, j, o, k) => { const ax = -a[i], ay = -a[i + 1], az = -a[i + 2], aw = a[i + 3], bx = b[j], by = b[j + 1], bz = b[j + 2], bw = b[j + 3]; o[k] = aw * bx + ax * bw + ay * bz - az * by; o[k + 1] = aw * by - ax * bz + ay * bw + az * bx; o[k + 2] = aw * bz + ax * by - ay * bx + az * bw; o[k + 3] = aw * bw - ax * bx - ay * by - az * bz }
/** a * conj(b) */
export const qdiv = (a, i, b, j, o, k) => { const ax = a[i], ay = a[i + 1], az = a[i + 2], aw = a[i + 3], bx = -b[j], by = -b[j + 1], bz = -b[j + 2], bw = b[j + 3]; o[k] = aw * bx + ax * bw + ay * bz - az * by; o[k + 1] = aw * by - ax * bz + ay * bw + az * bx; o[k + 2] = aw * bz + ax * by - ay * bx + az * bw; o[k + 3] = aw * bw - ax * bx - ay * by - az * bz }
export const qnorm = (o, k) => { const l = 1 / (Math.hypot(o[k], o[k + 1], o[k + 2], o[k + 3]) || 1); o[k] *= l; o[k + 1] *= l; o[k + 2] *= l; o[k + 3] *= l }
/** short way from a to b; good enough for neighbouring frames and for small turns */
export const qmix = (a, i, b, j, t, o, k) => { const s = a[i] * b[j] + a[i + 1] * b[j + 1] + a[i + 2] * b[j + 2] + a[i + 3] * b[j + 3] < 0 ? -t : t, u = 1 - t; o[k] = a[i] * u + b[j] * s; o[k + 1] = a[i + 1] * u + b[j + 1] * s; o[k + 2] = a[i + 2] * u + b[j + 2] * s; o[k + 3] = a[i + 3] * u + b[j + 3] * s; qnorm(o, k) }
export const qrot = (q, i, x, y, z, o, k = 0) => { const a = q[i], b = q[i + 1], c = q[i + 2], w = q[i + 3], tx = 2 * (b * z - c * y), ty = 2 * (c * x - a * z), tz = 2 * (a * y - b * x); o[k] = x + w * tx + b * tz - c * ty; o[k + 1] = y + w * ty + c * tx - a * tz; o[k + 2] = z + w * tz + a * ty - b * tx }
export const qaxis = (x, y, z, a, o, k = 0) => { const s = Math.sin(a / 2) / (Math.hypot(x, y, z) || 1); o[k] = x * s; o[k + 1] = y * s; o[k + 2] = z * s; o[k + 3] = Math.cos(a / 2) }
export const qyaw = (a, o, k = 0) => { o[k] = o[k + 2] = 0; o[k + 1] = Math.sin(a / 2); o[k + 3] = Math.cos(a / 2) }
/** turn as a vector: direction of the axis, length of the angle. Short way. */
export const qlog = (q, i, o, k) => { let x = q[i], y = q[i + 1], z = q[i + 2], w = q[i + 3]; if (w < 0) { x = -x; y = -y; z = -z; w = -w } const s = Math.hypot(x, y, z), f = s < 1e-6 ? 2 : 2 * Math.atan2(s, w) / s; o[k] = x * f; o[k + 1] = y * f; o[k + 2] = z * f }
export const qexp = (v, i, o, k) => { const x = v[i], y = v[i + 1], z = v[i + 2], a = Math.hypot(x, y, z), f = a < 1e-6 ? .5 : Math.sin(a / 2) / a; o[k] = x * f; o[k + 1] = y * f; o[k + 2] = z * f; o[k + 3] = Math.cos(a / 2) }
/** turn whose first axis looks along d and whose second lies on the side of h */
export const qbasis = (dx, dy, dz, hx, hy, hz, o, k = 0) => {
  let l = 1 / (Math.hypot(dx, dy, dz) || 1); dx *= l; dy *= l; dz *= l; let cx = dy * hz - dz * hy, cy = dz * hx - dx * hz, cz = dx * hy - dy * hx; l = Math.hypot(cx, cy, cz); if (l < 1e-7) { cx = 0; cy = -dz; cz = dy; l = Math.hypot(cx, cy, cz) || 1 } cx /= l; cy /= l; cz /= l
  const bx = cy * dz - cz * dy, by = cz * dx - cx * dz, bz = cx * dy - cy * dx, t = dx + by + cz // columns d, b, c
  if (t > 0) { const s = Math.sqrt(t + 1) * 2; o[k + 3] = s / 4; o[k] = (bz - cy) / s; o[k + 1] = (cx - dz) / s; o[k + 2] = (dy - bx) / s } else if (dx > by && dx > cz) { const s = Math.sqrt(1 + dx - by - cz) * 2; o[k + 3] = (bz - cy) / s; o[k] = s / 4; o[k + 1] = (bx + dy) / s; o[k + 2] = (cx + dz) / s } else if (by > cz) { const s = Math.sqrt(1 + by - dx - cz) * 2; o[k + 3] = (cx - dz) / s; o[k] = (bx + dy) / s; o[k + 1] = s / 4; o[k + 2] = (cy + bz) / s } else { const s = Math.sqrt(1 + cz - dx - by) * 2; o[k + 3] = (dy - bx) / s; o[k] = (cx + dz) / s; o[k + 1] = (cy + bz) / s; o[k + 2] = s / 4 }
}
/** critically damped springs. c: [x, v] at an offset; moves towards `to` */
export const spring = (c, i, to, half, dt) => { const y = 2 * .69314718 / (half + 1e-5), j0 = c[i] - to, j1 = c[i + 1] + j0 * y, e = Math.exp(-y * dt); c[i] = e * (j0 + j1 * dt) + to; c[i + 1] = e * (c[i + 1] - j1 * y * dt) }
/** the same towards nothing: how a difference dies after a transition */
export const decay = (x, v, i, half, dt) => { const y = 2 * .69314718 / (half + 1e-5), j1 = v[i] + x[i] * y, e = Math.exp(-y * dt); x[i] = e * (x[i] + j1 * dt); v[i] = e * (v[i] - j1 * y * dt) }
/** the smallest turn from direction u to direction v */
export const qbetween = (ux, uy, uz, vx, vy, vz, o, k = 0) => { const l = 1 / Math.sqrt((ux * ux + uy * uy + uz * uz) * (vx * vx + vy * vy + vz * vz) || 1), w = (ux * vx + uy * vy + uz * vz) * l + 1; if (w < 1e-6) { o[k] = 1; o[k + 1] = o[k + 2] = o[k + 3] = 0; return } o[k] = (uy * vz - uz * vy) * l; o[k + 1] = (uz * vx - ux * vz) * l; o[k + 2] = (ux * vy - uy * vx) * l; o[k + 3] = w; qnorm(o, k) }
