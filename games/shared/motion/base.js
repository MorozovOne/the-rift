// The base of recordings: made by tools/motion/bake.mjs, one for all people of a game. Decoded once, searched by what the body does now and where it is going.
import { qmul, qmix, qrot, wrap, clamp } from './math.js'
import { N, B, PARENT, TWIN, MAN } from './skeleton.js'
export const FPS = 30, D = 33, AHEAD = [10, 20, 30], PAST = 10
// what is compared: 3 points ahead and 1 behind (place, look), feet (place, speed), pelvis speed. How much each group weighs.
const GROUP = [[0, 6, 1], [6, 12, 1.2], [12, 14, .6], [14, 16, .6], [16, 22, .85], [22, 28, 1], [28, 31, .9]], RISE = 7 // and how much higher the ground is 1/3 and 2/3 s ahead: per metre, on flat ground it must never be a step
const FEET = ['l', 'r'].map(s => ['thigh_', 'calf_', 'foot_', 'ball_'].map(b => B[b + s]))
export class Base {
  constructor(buf) {
    const n = new DataView(buf).getUint32(0, true), h = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))), F = this.frames = h.frames, W = 3 + N * 3; let o = 4 + n
    this.clips = h.clips; this.clips.forEach((c, i) => { c.i = i; c.tag = new Set(c.tags.split(' ')) }); this.name = Object.fromEntries(this.clips.filter(c => c.name).map(c => [c.name, c]))
    this.root = new Float32Array(buf.slice(o, o += F * 12)); const p = new Int16Array(buf.slice(o, o += F * W * 2)); const rs = new Int16Array(buf.slice(o, o += F * 6)); this.rise = Float32Array.from(rs, v => v / 1e4); this.touch = new Uint8Array(buf.slice(o, o + F)); this.hip = new Float32Array(F * 3); const R = this.rel = new Float32Array(F * N * 4)
    for (let i = 0; i < F; i++) { const s = i * W; for (let c = 0; c < 3; c++) this.hip[i * 3 + c] = p[s + c] / 1e4; for (let b = 0; b < N; b++) { const q = (i * N + b) * 4, k = s + 3 + b * 3, x = p[k] / 32767, y = p[k + 1] / 32767, z = p[k + 2] / 32767; R[q] = x; R[q + 1] = y; R[q + 2] = z; R[q + 3] = Math.sqrt(Math.max(0, 1 - x * x - y * y - z * z)) } }
    for (const c of this.clips) if (c.name) { let a = -1, b = -1; for (let i = 0; i < c.n; i++) if (!this.touch[c.at + i]) { if (a < 0) a = i; b = i } c.air = [a, b] } // the part without ground: jumps
    this.sets = {}; this.clipAt = new Uint16Array(F); for (const c of this.clips) this.clipAt.fill(c.i, c.at, c.at + c.n)
    // where the balls of the feet are in every frame, how long ago each foot left the ground and how soon it stands again (0: it stands)
    const G = new Float64Array(N * 4), P = new Float64Array(N * 3), feet = this.feet = new Float32Array(F * 6), ago = this.ago = new Uint8Array(F * 2), soon = this.soon = new Uint8Array(F * 2); for (let i = 0; i < F; i++) for (let s = 0; s < 2; s++) { G.set(R.subarray(i * N * 4, i * N * 4 + 4)); for (let k = 0; k < 3; k++) P[k] = this.hip[i * 3 + k]; for (const b of FEET[s]) { const p = PARENT[b]; qrot(G, p * 4, MAN.off[b * 3], MAN.off[b * 3 + 1], MAN.off[b * 3 + 2], P, b * 3); for (let k = 0; k < 3; k++) P[b * 3 + k] += P[p * 3 + k]; qmul(G, p * 4, R, (i * N + b) * 4, G, b * 4) } const b = FEET[s][3] * 3; feet[i * 6 + s * 3] = P[b]; feet[i * 6 + s * 3 + 1] = P[b + 1]; feet[i * 6 + s * 3 + 2] = P[b + 2] }
    for (const c of this.clips) for (let s = 0; s < 2; s++) { const on = i => this.touch[i] >> s * 2 & 3, e = c.at + c.n; for (let i = c.at, k = 0; i < e; i++) { k = on(i) ? 0 : Math.min(60, k + 1); ago[i * 2 + s] = k } for (let i = e - 1, k = 0; i >= c.at; i--) { k = on(i) ? 0 : Math.min(60, k + 1); soon[i * 2 + s] = k } }
  }
  /** pose between frame i and the next one of its clip, along a curve through four frames (straight pieces would jerk a fast foot thirty times a second); m: mirrored */
  pose(i, f, m, rel, hip) {
    const c = this.clips[this.clipAt[i]], last = c.at + c.n - 1, j = i < last ? i + 1 : c.loop ? c.at : i, h = i > c.at ? i - 1 : c.loop ? last : i, l = j < last ? j + 1 : c.loop ? c.at : j, R = this.rel, H = this.hip, g = f * f, e = g * f, A = (2 * g - f - e) / 2, B1 = (3 * e - 5 * g + 2) / 2, C = (4 * g - 3 * e + f) / 2, E = (e - g) / 2, S = N * 4
    for (let b = 0; b < N; b++) { const k = b * 4, s = (m ? TWIN[b] : b) * 4, p = i * S + s, a = h * S + s, n = j * S + s, d = l * S + s, x = R[p], y = R[p + 1], z = R[p + 2], w = R[p + 3], sa = R[a] * x + R[a + 1] * y + R[a + 2] * z + R[a + 3] * w < 0 ? -A : A, sn = R[n] * x + R[n + 1] * y + R[n + 2] * z + R[n + 3] * w < 0 ? -1 : 1, sd = (R[d] * R[n] + R[d + 1] * R[n + 1] + R[d + 2] * R[n + 2] + R[d + 3] * R[n + 3]) * sn < 0 ? -E : E, C1 = C * sn
      const X = R[a] * sa + x * B1 + R[n] * C1 + R[d] * sd, Y = R[a + 1] * sa + y * B1 + R[n + 1] * C1 + R[d + 1] * sd, Z = R[a + 2] * sa + z * B1 + R[n + 2] * C1 + R[d + 2] * sd, W = R[a + 3] * sa + w * B1 + R[n + 3] * C1 + R[d + 3] * sd, q = 1 / (Math.sqrt(X * X + Y * Y + Z * Z + W * W) || 1), v = m ? -q : q; rel[k] = X * q; rel[k + 1] = Y * v; rel[k + 2] = Z * v; rel[k + 3] = W * q }
    for (let c = 0; c < 3; c++) hip[c] = H[h * 3 + c] * A + H[i * 3 + c] * B1 + H[j * 3 + c] * C + H[l * 3 + c] * E; if (m) hip[0] *= -1
  }
  /** single recording of a jump at a part of its flight: k 0 leaves the ground, 1 touches it */
  flight(name, k) { const [a, b] = this.name[name].air; return { name, t: (a + (b - a) * k) / FPS, loose: true } }
  /** how the root goes in this frame: metres a second to the left and forward, turn a second */
  go(i, m, o) { const c = this.clips[this.clipAt[i]], a = Math.min(i, c.at + c.n - 2), R = this.root, x = (R[a * 3 + 3] - R[a * 3]) * FPS, z = (R[a * 3 + 4] - R[a * 3 + 1]) * FPS, y = -R[a * 3 + 2], s = Math.sin(y), k = Math.cos(y); o[0] = (x * k + z * s) * (m ? -1 : 1); o[1] = z * k - x * s; o[2] = wrap(R[a * 3 + 5] - R[a * 3 + 2]) * FPS * (m ? -1 : 1) }
  /** where a foot (0 left, 1 right) will stand next, in metres of the neutral body, seen from the root of now: way of the root till then (x, z) and of the foot against it (x, z), frames left, share of the swing that is over */
  lands(i, f, foot, m, o) {
    const g = m ? 1 - foot : foot, n = this.soon[i * 2 + g], a = this.ago[i * 2 + g], j = i + n, R = this.root, c = this.clips[this.clipAt[i]]; if (!n || j >= c.at + c.n) return false; const t = -R[i * 3 + 2], s = Math.sin(t), k = Math.cos(t), dx = R[j * 3] - R[i * 3], dz = R[j * 3 + 1] - R[i * 3 + 1], w = R[j * 3 + 2] + t, S = Math.sin(w), K = Math.cos(w), x = this.feet[j * 6 + g * 3], z = this.feet[j * 6 + g * 3 + 2], e = Math.min(i + 1, j), x0 = this.feet[i * 6 + g * 3] + (this.feet[e * 6 + g * 3] - this.feet[i * 6 + g * 3]) * f, z0 = this.feet[i * 6 + g * 3 + 2] + (this.feet[e * 6 + g * 3 + 2] - this.feet[i * 6 + g * 3 + 2]) * f
    o[0] = (dx * k + dz * s) * (m ? -1 : 1); o[1] = dz * k - dx * s; o[2] = (x * K + z * S - x0) * (m ? -1 : 1); o[3] = z * K - x * S - z0; o[4] = n - f; o[5] = clamp((a + f) / (a + n)); return true
  }
  touches(i, m) { const t = this.touch[i]; return m ? (t >> 2 | (t & 3) << 2) : t }
  /** Everything that may be used by one kind of walker. */
  set(tag) {
    if (this.sets[tag]) return this.sets[tag]; const clips = this.clips.filter(c => c.tag.has(tag)), n = clips.reduce((a, c) => a + c.n, 0), F = new Float32Array(n * 2 * D), frame = new Int32Array(n * 2), ok = new Uint8Array(n * 2), row = new Int32Array(this.frames * 2).fill(-1), feet = this.feet, idle = new Uint8Array(n * 2), fast = new Uint8Array(n * 2), ter = new Uint8Array(n * 2)
    const R = this.root, U = this.rise
    let r = 0; const at = [0, 0, 0], v = [0, 0, 0]; for (let m = 0; m < 2; m++) for (const c of clips) { const last = c.at + c.n - 1, ends = Math.hypot(...this.speed(last - 1)) > .45, starts = Math.hypot(...this.speed(c.at)) > .45, top = c.top ??= Array.from({ length: c.n - 1 }, (_, i) => Math.hypot(...this.speed(c.at + i))).sort((a, b) => a - b)[Math.floor((c.n - 1) * .85)]
      for (let i = c.at; i <= last; i++, r++) { const o = r * D, y0 = R[i * 3 + 2], s = Math.sin(-y0), k = Math.cos(-y0), sg = m ? -1 : 1, loc = (x, z, p) => { F[p] = (x * k + z * s) * sg; F[p + 1] = z * k - x * s }
        const point = (j, a, b) => { let e = 0, f = 0; if (j > last) { if (ends) e = j - last; j = last } else if (j < c.at) { if (starts) f = j - c.at; j = c.at } let x = R[j * 3], z = R[j * 3 + 1], y = R[j * 3 + 2]; if (e || f) { const w = e ? this.speed(last - 1) : this.speed(c.at); x += w[0] * (e + f) / FPS; z += w[1] * (e + f) / FPS } loc(x - R[i * 3], z - R[i * 3 + 1], a); F[b] = Math.sin(y - y0) * sg; F[b + 1] = Math.cos(y - y0) }
        AHEAD.forEach((d, j) => point(i + d, o + j * 2, o + 6 + j * 2)); point(i - PAST, o + 12, o + 14)
        const a = Math.max(c.at, i - 1), b = Math.min(last, i + 1), dt = (b - a) / FPS; this.go(i, 0, v); for (let f = 0; f < 2; f++) { const g = m ? 1 - f : f; for (let d = 0; d < 3; d++) { const e = d ? 1 : sg; F[o + 16 + f * 3 + d] = feet[i * 6 + g * 3 + d] * e; F[o + 22 + f * 3 + d] = ((feet[b * 6 + g * 3 + d] - feet[a * 6 + g * 3 + d]) / dt + (d === 0 ? v[0] : d === 2 ? v[1] : 0)) * e } }
        for (let d = 0; d < 3; d++) F[o + 28 + d] = ((this.hip[b * 3 + d] - this.hip[a * 3 + d]) / dt + (d === 0 ? v[0] : d === 2 ? v[1] : 0)) * (d ? 1 : sg)
        for (let d = 0; d < 2; d++) F[o + 31 + d] = U[Math.min(last, i + AHEAD[d]) * 3] - U[i * 3]
        frame[r] = i; ter[r] = c.ter ? 1 : 0; row[i * 2 + m] = r; ok[r] = i <= last - 9 ? 1 : 0; fast[r] = top > 2.2 || c.tag.has('run') ? 1 : 0; idle[r] = c.tag.has('idle') ? 1 : 0 } }
    // one measure for all kinds: from the grown walkers
    if (!this.scale) { if (tag !== 'go') { this.set('go'); return this.set(tag) } const mean = this.mean = new Float32Array(D), sc = this.scale = new Float32Array(D); for (let r = 0; r < n * 2; r++) for (let d = 0; d < D; d++) mean[d] += F[r * D + d] / (n * 2); for (const [a, b, w] of GROUP) { let s = 0; for (let d = a; d < b; d++) { let q = 0; for (let r = 0; r < n * 2; r++) q += (F[r * D + d] - mean[d]) ** 2; s += Math.sqrt(q / (n * 2)) / (b - a) } for (let d = a; d < b; d++) sc[d] = w / s } mean[31] = mean[32] = 0; sc[31] = sc[32] = RISE }
    for (let r = 0; r < n * 2; r++) for (let d = 0; d < D; d++) F[r * D + d] = (F[r * D + d] - this.mean[d]) * this.scale[d]
    const nb = Math.ceil(n * 2 / 16), lo = new Float32Array(nb * D).fill(1e9), hi = new Float32Array(nb * D).fill(-1e9); for (let r = 0; r < n * 2; r++) if (ok[r]) { const b = (r >> 4) * D; for (let d = 0; d < D; d++) { const x = F[r * D + d]; if (x < lo[b + d]) lo[b + d] = x; if (x > hi[b + d]) hi[b + d] = x } }
    return this.sets[tag] = { tag, n: n * 2, half: n, F, frame, ok, row, idle, fast, ter, lo, hi, nb }
  }
  speed(a) { const R = this.root; return [(R[a * 3 + 3] - R[a * 3]) * FPS, (R[a * 3 + 4] - R[a * 3 + 1]) * FPS] }
  cost(S, r, q) { const F = S.F; let s = 0; for (let d = 0, o = r * D; d < D; d++, o++) { const x = F[o] - q[d]; s += x * x } return s }
  left(i) { const c = this.clips[this.clipAt[i]]; return c.at + c.n - i }
  /** the row nearest to q that costs less than `best`; shun: clip not wanted now, rest: 1 only standing about, 2 only going, slow: not from recordings of running, flat: not from stairs and slopes, room: frames that must be left in the recording */
  find(S, q, best, shun = -1, rest = 0, slow = false, flat = false, room = 0) {
    const { F, ok, lo, hi, nb, n, idle, fast, ter } = S; let win = -1; for (let b = 0; b < nb; b++) { let s = 0, o = b * D; for (let d = 0; d < D && s < best; d++, o++) { const x = q[d], a = x < lo[o] ? lo[o] - x : x > hi[o] ? x - hi[o] : 0; s += a * a } if (s >= best) continue
      for (let r = b * 16, e = Math.min(n, r + 16); r < e; r++) { if (!ok[r] || rest && idle[r] !== 2 - rest || slow && fast[r] || flat && ter[r] || room && this.left(S.frame[r]) < room || shun >= 0 && this.clipAt[S.frame[r]] === shun) continue; let s = 0, o = r * D; for (let d = 0; d < D && s < best; d++, o++) { const x = F[o] - q[d]; s += x * x } if (s < best) { best = s; win = r } } }
    this.best = best; return win
  }
}
let one; export const loadBase = url => one ??= fetch(url).then(r => { if (!r.ok) throw Error('no motion base: ' + url); return r.arrayBuffer() }).then(b => new Base(b))
