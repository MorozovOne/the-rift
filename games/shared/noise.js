// Seeded randomness and landform noise: plain maths, no three.js, so tools can use it too.
export const rng = (seed = 1) => { let a = seed >>> 0; const f = () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 }; f.range = (lo, hi) => lo + (hi - lo) * f(); f.int = (lo, hi) => Math.floor(f.range(lo, hi + 1)); f.pick = a => a[Math.floor(f() * a.length)]; return f }
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), lerp = (a, b, t) => a + (b - a) * t, smooth = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x) }
/** Frame-rate independent approach: moves `a` to `b`, `rate` per second. */
export const damp = (a, b, rate, dt) => lerp(a, b, 1 - Math.exp(-rate * dt))

// ---- value-gradient noise for landforms (JS side)
const P = new Uint8Array(512); { const r = rng(7), p = [...Array(256).keys()]; for (let i = 255; i > 0; i--) { const j = Math.floor(r() * (i + 1));[p[i], p[j]] = [p[j], p[i]] } for (let i = 0; i < 512; i++) P[i] = p[i & 255] }
const G = [[1, 0], [-1, 0], [0, 1], [0, -1], [.7071, .7071], [-.7071, .7071], [.7071, -.7071], [-.7071, -.7071]], _f = 0; export const fade = t => t * t * t * (t * (t * 6 - 15) + 10)
export function noise2(x, y) { const X = Math.floor(x), Y = Math.floor(y), fx = x - X, fy = y - Y, a = X & 255, b = Y & 255, g = (i, j, dx, dy) => { const v = G[P[P[a + i & 255] + (b + j & 255)] & 7]; return v[0] * dx + v[1] * dy }, u = fade(fx), v = fade(fy); return lerp(lerp(g(0, 0, fx, fy), g(1, 0, fx - 1, fy), u), lerp(g(0, 1, fx, fy - 1), g(1, 1, fx - 1, fy - 1), u), v) * 1.5 }
export function fbm(x, y, oct = 5, gain = .5, lac = 2.03) { let s = 0, a = 1, n = 0; for (let i = 0; i < oct; i++) { s += a * noise2(x + i * 17.3, y - i * 9.1); n += a; a *= gain; x *= lac; y *= lac } return s / n }
export function ridged(x, y, oct = 5, gain = .5, lac = 2.05) { let s = 0, a = 1, n = 0, w = 1; for (let i = 0; i < oct; i++) { let v = 1 - Math.abs(noise2(x + i * 31.7, y + i * 12.9)); v *= v * w; w = clamp(v * 2); s += a * v; n += a; a *= gain; x *= lac; y *= lac } return s / n }

