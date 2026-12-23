// One neutral body for all recordings and all people. In the neutral pose he stands like a T: legs straight down, arms to the sides with palms down, looking along +z.
// A pose is one turn per bone relative to its parent. Because every bone rests without a turn, a mirrored pose is the same numbers with two signs changed.
import { qbasis, qmul, qdiv, qrot } from './math.js'
export const BONES = ['pelvis', 'spine_01', 'spine_02', 'spine_03', 'neck_01', 'head', 'clavicle_l', 'upperarm_l', 'lowerarm_l', 'hand_l', 'clavicle_r', 'upperarm_r', 'lowerarm_r', 'hand_r', 'thigh_l', 'calf_l', 'foot_l', 'ball_l', 'thigh_r', 'calf_r', 'foot_r', 'ball_r']
export const N = BONES.length, B = Object.fromEntries(BONES.map((b, i) => [b, i]))
const up = { spine_01: 'pelvis', spine_02: 'spine_01', spine_03: 'spine_02', neck_01: 'spine_03', head: 'neck_01', clavicle: 'spine_03', upperarm: 'clavicle', lowerarm: 'upperarm', hand: 'lowerarm', thigh: 'pelvis', calf: 'thigh', foot: 'calf', ball: 'foot' }
export const PARENT = BONES.map(b => { const [n, s] = /_[lr]$/.test(b) ? [b.slice(0, -2), b.slice(-2)] : [b, '']; const p = up[n]; return p === undefined ? -1 : B[p] ?? B[p + s] })
export const TWIN = BONES.map(b => B[b.replace(/_[lr]$/, m => m === '_l' ? '_r' : '_l')])
/** Joints of the neutral man at rest, metres (the build of our traveller). */
const J = { pelvis: [0, .993, .005], spine_01: [0, 1.08, -.028], spine_02: [0, 1.153, -.018], spine_03: [0, 1.218, -.029], neck_01: [0, 1.572, .012], head: [0, 1.67, .043], clavicle: [.023, 1.495, .027], upperarm: [.189, 1.466, .017], lowerarm: [.397, 1.292, .02], hand: [.552, 1.183, .217], thigh: [.112, .983, -.006], calf: [.154, .527, .028], foot: [.2, .075, .009], ball: [.204, .009, .143], index: [.589, 1.146, .325], middle: [.609, 1.135, .306], pinky: [.622, 1.118, .265] }
/** how a body is built: joints (r), offsets from the parents (off), and the turn from its rest pose to the T of the recordings (fix) for every bone. at(name) gives a joint or null */
export function build(at) {
  const r = new Float32Array(N * 3), off = new Float32Array(N * 3), fix = new Float32Array(N * 4), get = b => at(b) ?? J[b.replace(/_01_[lr]$|_[lr]$/, '')].map((x, i) => i || !b.endsWith('_r') ? x : -x)
  BONES.forEach((b, i) => { const p = get(b); r.set(p, i * 3); const q = PARENT[i]; for (let c = 0; c < 3; c++) off[i * 3 + c] = r[i * 3 + c] - (q < 0 ? 0 : r[q * 3 + c]); fix[i * 4 + 3] = 1 })
  const d = (a, b) => { const p = get(a), q = get(b); return [q[0] - p[0], q[1] - p[1], q[2] - p[2]] }, x = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], c = [0, 0, 0, 0], t = [0, 0, 0, 0], put = (b, dir, side, D, S) => { qbasis(...D, ...S, c); qbasis(...dir, ...side, t); qdiv(c, 0, t, 0, fix, B[b] * 4) }
  for (const [s, k] of [['_l', 1], ['_r', -1]]) {
    const u = d('upperarm' + s, 'lowerarm' + s), l = d('lowerarm' + s, 'hand' + s), h = x(u, l), f = d('hand' + s, 'middle_01' + s), w = d('pinky_01' + s, 'index_01' + s), palm = x(f, w).map(v => v * k)
    put('upperarm' + s, u, h, [k, 0, 0], [0, -k, 0]); put('lowerarm' + s, l, h, [k, 0, 0], [0, -k, 0]); put('hand' + s, f, palm, [k, 0, 0], [0, -1, 0])
    put('thigh' + s, d('thigh' + s, 'calf' + s), [1, 0, 0], [0, -1, 0], [1, 0, 0]); put('calf' + s, d('calf' + s, 'foot' + s), [1, 0, 0], [0, -1, 0], [1, 0, 0])
  }
  const len = v => Math.hypot(...v), leg = len(d('thigh_l', 'calf_l')) + len(d('calf_l', 'foot_l')); return { r, off, fix, leg, thigh: len(d('thigh_l', 'calf_l')), calf: len(d('calf_l', 'foot_l')), hip: r[B.thigh_l * 3 + 1], ankle: r[B.foot_l * 3 + 1], ball: r[B.ball_l * 3 + 1], toe: r[B.ball_l * 3 + 2] - r[B.foot_l * 3 + 2], arm: [len(d('upperarm_l', 'lowerarm_l')), len(d('lowerarm_l', 'hand_l'))] }
}
export const MAN = build(() => null)
/** Turns of the recording (relative) -> turns of a real skeleton in the space of the body, and its joints. root: [x, y, z] of the pelvis. */
export function pose(body, rel, root, G, Q, P) {
  const { off, fix } = body; for (let i = 0; i < N; i++) { const p = PARENT[i], a = i * 4, b = i * 3; if (p < 0) { for (let c = 0; c < 4; c++) G[a + c] = rel[a + c]; P[b] = root[0]; P[b + 1] = root[1]; P[b + 2] = root[2] } else { qmul(G, p * 4, rel, a, G, a); qrot(Q, p * 4, off[b], off[b + 1], off[b + 2], P, b); P[b] += P[p * 3]; P[b + 1] += P[p * 3 + 1]; P[b + 2] += P[p * 3 + 2] } qmul(G, a, fix, a, Q, a) }
}
