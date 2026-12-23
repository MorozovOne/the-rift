// The District: a city quarter of 150 × 150 m made of whole pieces. Houses stand by the same rules as everything else: columns and walls hold slabs, slabs hold the next storey.
import { rng } from '../shared/noise.js'
import { box, drum, rock, prism, clip, solid } from './hull.js'
import { spin } from './matter.js'
export const H = 3.2, KERB = .14, HALF = 75, ROADS = [[-31, -21], [21, 31]], BAY = 5.9
const TH = .24, C = .46, OVER = .3, inRoad = x => ROADS.some(([a, b]) => x > a && x < b)
/** How the parts behave when the house is hit (see matter.js: price, rests). */
const SPAN = { frame: true, span: true, reach: .95 }, POST = { frame: true, reach: .8 }, WALL = { frame: true, span: true, reach: .64 }, GLASS = { frame: true, weak: true, reach: .8, strength: .12, density: 1500 }, FIT = { frame: true, weak: true, reach: .8, strength: .5 }
/** A sloping plate w wide: its side view is P, a list of [z, y]. */
const slope = (P, w) => solid([P.map(([z, y]) => [-w / 2, y, z]), P.map(([z, y]) => [w / 2, y, z]), ...P.map((a, i) => { const b = P[(i + 1) % P.length]; return [[-w / 2, a[1], a[0]], [w / 2, a[1], a[0]], [w / 2, b[1], b[0]], [-w / 2, b[1], b[0]]] })])
/** Metres from a point to the next step in the ground, so that marks do not hang over a kerb. */
export function edge5(x, z) { const d = v => Math.min(...ROADS.flat().map(e => Math.abs(v - e))), rx = inRoad(x), rz = inRoad(z); return Math.max(1.6, rx && rz ? Math.hypot(Math.min(d(x), 5), Math.min(d(z), 5)) + 2 : rx ? d(x) : rz ? d(z) : Math.min(d(x), d(z)), Math.abs(x) > HALF || Math.abs(z) > HALF ? 2 : 0) }
/** Eight places to come back to life: [x, y, z, yaw], spread out, looking at the middle. */
export const SPOTS = [[-26, -66], [26, 66], [-66, 26], [66, -26], [-66, -26], [66, 26], [26, -66], [-26, 66]].map(([x, z]) => [x, 1.2, z, Math.atan2(x, z)])

/** The sign on the main tower: metres from end to end. */
export const NAME = { text: 'Виноград', w: 12, h: 3 }

export function district(put) {
  const r = rng(5150), pick = L => L[Math.floor(r() * L.length)], yaw = a => [0, Math.sin(a / 2), 0, Math.cos(a / 2)]
  let id = 0; const card = tall => { id++; return [64 * ((id % 16) * 2 + (tall ? 1 : 0)), 64 * (id >> 4 & 15), 64 * (id >> 8 & 15)] } // a place of its own in the pattern: windows, cars and signs know their middle and their number
  /** One still piece on the ground plan. */
  const add = (f, x, y, z, look, { reach, frame = true, span, weak, city, floor, lamp, ...o } = {}) => { const p = put(f, x, y, z, { fixed: true, look, ...o }); p.frame = frame; if (reach) p.reach = reach; if (span) p.span = true; if (weak) p.weak = true; if (city) p.city = true; if (floor) p.floor = true; if (lamp) p.lamp = lamp; return p }

  // ---- ground: nothing breaks it ----
  const base = { anchor: true, floor: true, frame: false }, cuts = [-75, -53, -31, -21, 0, 21, 31, 53, 75]
  for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) { const x0 = cuts[i], x1 = cuts[i + 1], z0 = cuts[j], z1 = cuts[j + 1], x = (x0 + x1) / 2, z = (z0 + z1) / 2, road = inRoad(x) || inRoad(z), top = road ? 0 : KERB; add(box(x1 - x0, 1 + top, z1 - z0), x, (top - 1) / 2, z, road ? 'asphalt' : 'pave', base) }
  for (const s of [-1, 1]) { add(box(300, 1, 75), 0, -.5, s * 112.5, 'asphalt', base); add(box(75, 1, 150), s * 112.5, -.5, 0, 'asphalt', base) }
  for (let i = 0; i < 44; i++) { const a = i / 44 * 6.283 + r() * .1, d = 104 + (i % 3) * 13 + r() * 8, h = 16 + r() ** 2 * 58 + (i % 3) * 9, w = 10 + r() * 9, l = 10 + r() * 9; add(box(w, h, l), Math.cos(a) * d * 1.06, h / 2, Math.sin(a) * d * 1.06, 'far', { anchor: true, city: true, frame: false, src: [Math.round(r() * 40) * 12, h / 2, Math.round(r() * 40) * 12] }) }

  // ---- houses ----
  /** nx × nz bays of sx × sz metres, n storeys. side(k, s, i) → what fills bay i of side s (0 north, 1 south, 2 west, 3 east) of storey k. turn: the whole house leans about its foot. */
  function house({ x, z, nx = 2, nz = 2, sx = BAY, sz = BAY, n, look = 'plaster', trim = 'conc', side = () => 'win', inner = true, stairs = true, roof = true, lit = .3, lean, gone = () => false, y0 = KERB, sink = 0, extra }) {
    const gx = i => (i - nx / 2) * sx, gz = j => (j - nz / 2) * sz, h = H - TH, shift = [Math.round(r() * 30), 0, Math.round(r() * 30)]
    const emit = (f, px, py, pz, look, o = {}) => {
      const src = o.src ?? [px + shift[0], py, pz + shift[2]]; if (!lean) return add(f, x + px, y0 + py, z + pz, look, { ...o, src }); const q = lean, w = spin(q, [px, py - sink, pz]), at = [x + w[0], y0 + w[1], z + w[2]], N = spin([-q[0], -q[1], -q[2], q[3]], [0, -1, 0]), part = clip(f, N, at[1] - KERB)[0]; if (part) return add(part, ...at, look, { ...o, src, rot: q }) }
    /** A wall between two columns: part of length l at a along it, from y to y + t. */
    const wall = (s, i, k) => { const along = s < 2 ? 0 : 1, c = along ? gz(i) + sz / 2 : gx(i) + sx / 2, o = s === 0 ? gz(0) : s === 1 ? gz(nz) : s === 2 ? gx(0) : gx(nx), L = (along ? sz : sx) - C; return { L, bit: (a, l, y, t, th, look, e) => emit(along ? box(th, t, l) : box(l, t, th), along ? o : c + a, k * H + y + t / 2, along ? c + a : o, look, e) } }
    const fill = (kind, W, k) => {
      const { L, bit } = W, pane = (a, l, y, t) => { if (r() < .06) return; bit(a, l, y, t, .06, r() < lit ? 'lit' : 'pane', { ...GLASS, src: card(t > 1.8) }) }
      if (kind === 'blind') bit(0, L, 0, h, .2, look, WALL); else if (kind === 'win') { bit(0, L, 0, .94, .22, look, WALL); bit(0, L, 2.5, h - 2.5, .22, look, WALL); pane(0, L, .94, 1.56) }
      else if (kind === 'half') { const l = 1.36 * 2; bit(-(l / 2), L - l, 0, h, .22, look, WALL); const a = (L - l) / 2; bit(a, l, 0, .94, .22, look, WALL); bit(a, l, 2.5, h - 2.5, .22, look, WALL); pane(a, l, .94, 1.56) }
      else if (kind === 'door') { const w = 1.7, l = (L - w) / 2; bit(-(w + l) / 2, l, 0, 2.3, .22, look, WALL); bit((w + l) / 2, l, 0, 2.3, .22, look, WALL); bit(0, L, 2.3, h - 2.3, .22, look, WALL) }
      else if (kind === 'shop') { bit(0, L, 0, .3, .3, trim, WALL); pane(0, L, .3, 2.1); bit(0, L, 2.4, h - 2.4, .3, r() < .5 ? 'sign' : trim, r() < 2 ? { ...WALL, src: card() } : WALL) }
      else if (kind === 'rail') bit(0, L, 0, 1, .16, trim, WALL); else if (kind === 'low') { bit(0, L, 0, .94, .22, look, WALL); bit(-L * .3, L * .4, .94, .5, .22, look, WALL) } else if (kind === 'over') bit(0, L, 2.3, h - 2.3, .22, look, WALL)
    }
    for (let k = 0; k < n; k++) {
      const y = k * H
      for (let i = 0; i <= nx; i++) for (let j = 0; j <= nz; j++) if (!gone('post', k, i, j)) emit(box(C, h, C), gx(i), y + h / 2, gz(j), trim, POST)
      for (let s = 0; s < 4; s++) for (let i = 0; i < (s < 2 ? nx : nz); i++) if (!gone('wall', k, s, i)) fill(side(k, s, i), wall(s, i, k), k)
      // slabs: one for each bay; the bay with the stairs is left open along its west side
      const top = y + H, slab = (x0, x1, z0, z1, e) => emit(box(x1 - x0, TH, z1 - z0), (x0 + x1) / 2, top - TH / 2, (z0 + z1) / 2, k === n - 1 && roof ? 'roof' : trim, e), O = OVER, last = k === n - 1
      for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
        if (gone('slab', k, i, j)) continue; const x0 = gx(i) - (i ? 0 : O), x1 = gx(i + 1) + (i === nx - 1 ? O : 0), z0 = gz(j) - (j ? 0 : O), z1 = gz(j + 1) + (j === nz - 1 ? O : 0); if (!stairs || i || j) { slab(x0, x1, z0, z1, SPAN); continue }
        const a = gx(0) + 1.72, b = gx(0) + .2, c = gz(0) + .66, d = gz(1) - .66; slab(a, x1, z0, z1, SPAN); slab(x0, a, z0, c, WALL); slab(x0, a, d, z1, WALL); slab(x0, b, c, d, WALL)
      }
      if (stairs && !gone('stairs', k)) { const w = 1.5, z0 = gz(0) + .66, z1 = gz(1) - .66, P = [[z0, 0], [z1, H], [z1, H - .24], k ? [z0, -.24] : [z0 + .36, 0]], m = (z0 + z1) / 2, f = slope(P.map(([a, b]) => [a - m, b]), w); emit(f, gx(0) + .21 + w / 2, y, m, 'stair', { ...POST, reach: 1.2 }); if (!gone('inner', k, 9)) emit(box(.14, h, 2.5), gx(0) + 1.8, y + h / 2, (z0 + z1) / 2, 'inner', WALL) }
      if (inner) for (let i = 1; i < nx; i++) for (let j = 0; j < nz; j++) { if (gone('inner', k, i, j)) continue; const L = sz - C, X = gx(i), Z = gz(j) + sz / 2, t = (a, l, yy, q) => emit(box(.14, q, l), X, y + yy + q / 2, Z + a, 'inner', WALL); if ((i + j + k) % 2) { const w = 1.3, l = (L - w) / 2 - .5; t(-L / 2 + l / 2, l, 0, 2.2); t(L / 2 - (L - l - w) / 2, L - l - w, 0, 2.2); t(0, L, 2.2, h - 2.2) } else if (r() < .4) t(-L / 4, L / 2, 0, h) }
      if (inner && !gone('fit', k)) { // a lamp under the ceiling and something to hide behind
        const i = nx - 1, j = (k + 1) % nz, X = gx(i) + sx / 2, Z = gz(j) + sz / 2; if (r() < lit * 1.6 && !gone('slab', k, i, j)) emit(box(1.5, .07, .3), X, y + h - .035, Z, 'lamp', { ...FIT, lamp: [1, .72, .42, 5] })
        if (r() < .7) { const dx = X + r() - .5; emit(box(1.7, .06, .8), dx, y + .77, Z + 1.2, 'wood', FIT); emit(box(1.5, .74, .1), dx, y + .37, Z + 1.2, 'wood', FIT) } if (r() < .6) emit(box(.5, 1.9, 1.1), gx(nx) - .5, y + .95, gz(j) + 1.2, 'steel2', FIT) }
    }
    if (roof) {
      const t = n * H; for (let s = 0; s < 4; s++) if (!gone('rail', s)) { const a = s > 1, W = nx * sx + OVER * 2, D = nz * sz + OVER * 2 - .4; emit(a ? box(.2, .8, D) : box(W, .8, .2), a ? (s === 2 ? -1 : 1) * (W / 2 - .1) : 0, t + .4, a ? 0 : (s ? 1 : -1) * (D / 2 + .1), trim, { ...WALL, weak: true, reach: .3 }) }
      if (roof === 'tank') { const X = gx(nx) - 2.2, Z = gz(nz) - 2.2; for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) emit(box(.14, 1.5, .14), X + a * .85, t + .75, Z + b * .85, 'steel', POST); emit(box(2.1, .14, 2.1), X, t + 1.57, Z, 'steel', SPAN); emit(drum(1.05, 1.9, 14), X, t + 2.59, Z, 'wood', POST); emit(drum(1.2, .6, 14, { top: .12 }), X, t + 3.84, Z, 'steel', POST) }
      const X = gx(nx) - 1.9, Z = gz(0) + 1.8; emit(box(1.5, 1, 1.2), X, t + .5, Z, 'vent', POST); if (roof !== 'plain') emit(box(.8, .7, .8), X - 2, t + .35, Z + .3, 'vent', POST)
      if (roof === 'sign') { const L = nx * sx * .7, zz = gz(nz) - .5; for (const a of [-1, 1]) emit(box(.16, 1.3, .16), a * L * .36, t + .65, zz, 'steel', POST); emit(box(L, 2.7, .16), 0, t + 2.65, zz, 'sign', { ...POST, src: card(true) }) }
    }
    extra?.({ emit, gx, gz, wall })
  }
  const face = (front, else_ = 'blind') => (k, s, i) => front.includes(s) ? 'win' : else_

  /** The name of the tower on its roof, to the two sides that look at the middle: a bunch of grapes and eight letters, each a board of its own. The letters are in the look 'grape' (show.js), by the place on the whole sign. */
  const name = ({ emit }) => { const t = 8 * H, h = NAME.h, W = NAME.w / 9; for (const e of [0, 1]) { const P = (b, out, y, l, q, d, look, o) => { const a = b + (e ? .75 : -.75) /* the two do not meet at the corner */; emit(e ? box(d, q, l) : box(l, q, d), e ? 5.62 + out : a, y, e ? -a : 5.62 + out, look, o) }; for (const a of [-4.6, -1.5, 1.5, 4.6]) P(a, -.1, t + .75, .18, 1.5, .18, 'steel', { ...POST, reach: 4 }); P(0, -.1, t + 1.58, NAME.w, .16, .3, 'steel', { ...POST, reach: 8 }); for (let i = 0; i < 9; i++) { const a = (i - 4) * W; P(a, -.1, t + 1.66 + h / 2, W, h, .2, 'grape', { ...POST, reach: 4, src: e ? [0, 0, -a] : [a, 0, 0], ...(i % 3 === 1 ? { lamp: [.62, .22, 1, 7] } : {}) }) } } }
  // The tower with the lit windows, north-west
  house({ x: -41.4, z: -41.4, extra: name, n: 8, look: 'tile', roof: 'tank', lit: .42, side: (k, s, i) => k ? s === 1 || s === 3 ? 'win' : i ? 'half' : 'blind' : s === 3 ? i ? 'door' : 'shop' : s === 1 ? 'shop' : 'blind' })
  house({ x: -61, z: -42, nx: 2, nz: 2, n: 2, look: 'plaster', roof: 'plain', side: (k, s, i) => k ? s === 1 ? 'win' : i ? 'half' : 'blind' : s === 1 ? i ? 'shop' : 'door' : 'blind' })
  // A house that was never finished, and its crane
  house({ x: 4, z: -42, nx: 3, nz: 2, n: 5, trim: 'raw', look: 'block', inner: false, roof: false, lit: 0, side: (k, s, i) => k === 0 ? s === 0 ? 'blind' : 'open' : k === 1 && s < 2 && i !== 1 ? 'low' : k < 3 && s === 2 ? 'low' : 'open', gone: (t, k, i, j) => t === 'slab' && (k === 4 && i !== 0 || k === 3 && i === 2 && j === 1) || t === 'post' && k === 4 && i === 3,
    extra: ({ emit, gx, gz }) => { for (const [i, j] of [[2, 0], [2, 1], [2, 2]]) for (const a of [-.12, .12]) emit(box(.09, 1.1, .09), gx(i) + a, 5 * H - TH + .55, gz(j) + a, 'steel', { ...POST, weak: true }); for (let k = 0; k < 3; k++) { emit(box(1.2, .8, 1), gx(1) + 1.6 + k, k * H + .4, gz(1) + 1.8, 'block', POST); emit(box(2.8, .24, .5), gx(2) + 2, k * H + .12, gz(0) + 2 + k * .4, 'wood', POST) } } })
  { const x = -13.5, z = -41, m = { ...POST, reach: 4 }; add(box(2.6, .9, 2.6), x, KERB + .45, z, 'raw', m); for (let i = 0; i < 5; i++) add(box(1, 4.6, 1), x, KERB + .9 + 2.3 + i * 4.6, z, 'crane', { ...m, src: [0, i * 4.6, 0] }); const y = KERB + 23.9; add(box(1.5, 1.3, 1.5), x, y + .65, z, 'steel', m); for (const [l, a] of [[9, 4], [9, 13], [5.4, -3.2]]) add(box(l, 1, 1), x + a, y + 1.8, z, 'crane', { ...m, src: [64 + a, 0, 0] }); add(box(1.6, 1.5, 1.3), x - 4.8, y + .55, z, 'raw', m) }
  // North-east: an office with a bridge from its third storey
  house({ x: 43.05, z: -41.3, n: 4, look: 'panel', roof: 'sign', lit: .34, side: (k, s, i) => k === 2 && s === 1 && i === 0 ? 'door' : k ? s === 1 || s === 2 ? 'win' : i ? 'half' : 'blind' : s === 1 ? i ? 'door' : 'shop' : s === 2 && i ? 'shop' : 'blind' })
  house({ x: 60, z: -42, nx: 2, nz: 1, n: 1, look: 'tile', roof: 'plain', stairs: false, side: (k, s, i) => s === 1 ? i ? 'door' : 'shop' : 'blind' })
  // West: two houses and an alley; a bridge goes over the road from the first
  house({ x: -41, z: -11.05, n: 4, look: 'plaster', roof: 'tank', side: (k, s, i) => k === 1 && s === 3 && i === 0 ? 'door' : k ? s === 3 || s === 0 ? 'win' : i ? 'half' : 'blind' : s === 3 ? i ? 'door' : 'shop' : s === 1 && i ? 'half' : 'blind' })
  house({ x: -41, z: 8.6, n: 3, look: 'panel', roof: 'sign', side: (k, s, i) => k ? s === 3 || s === 1 ? 'win' : i ? 'half' : 'blind' : s === 3 ? i ? 'shop' : 'door' : s === 1 ? 'shop' : 'blind' })
  // The middle: a long low house with an arcade and a way through
  const AZ = 7.26; house({ x: 0, z: -14, nx: 6, nz: 1, sz: AZ, n: 2, look: 'plaster', roof: 'plain', lit: .45, side: (k, s, i) => k ? s === 2 ? 'door' : s === 3 ? 'blind' : (i + s) % 3 ? 'win' : 'half' : s === 1 ? 'open' : s === 0 ? i === 2 ? 'open' : i % 2 ? 'shop' : 'door' : 'open' })
  // East: a car park, open on all sides
  house({ x: 51, z: -2, nx: 4, nz: 3, sx: 7.26, sz: 7.26, n: 2, trim: 'conc', look: 'conc', inner: false, roof: false, lit: 0, side: (k, s, i) => k ? s === 2 && i === 2 || s === 3 && i === 0 ? 'open' : 'rail' : s === 0 || s === 3 && i !== 1 ? 'low' : 'open',
    extra: ({ gx, gz }) => { const t = KERB + H * 2; for (let s = 0; s < 4; s++) for (let i = 0; i < (s < 2 ? 4 : 3); i++) { if (s === 0 && i === 0 || s === 3 && i === 2) continue; const a = s > 1; add(a ? box(.18, .95, 7) : box(7, .95, .18), 51 + (a ? (s === 2 ? gx(0) : gx(4)) : gx(i) + 3.63), t + .475, -2 + (a ? gz(i) + 3.63 : s ? gz(3) : gz(0)), 'conc', WALL) }
      const ramp = (x, z, y, dir) => { for (let i = 0; i < 2; i++) { const l = 6.4, g = H / 2, a = -l / 2, b = l / 2, y0 = i * g, P = [[a, 0], [b, g], [b, g - .3], i || y > 1 ? [a, -.3] : [a + 1.2, 0]], f = slope(P.map(([u, v]) => [u * dir, v]), 4.4); add(f, x, y + y0, z + dir * (i * l + l / 2), 'conc', { ...POST, reach: 1.6 }) } const hh = y + H / 2 - .3 - KERB; add(box(4.2, hh, .3), x, KERB + hh / 2, z + dir * 6.4, 'conc', POST) }
      ramp(51 + gx(0) - 2.55, -2 + gz(2) + 3.6 - 12.8, KERB, 1); ramp(51 + gx(4) + 2.55, -2 + gz(2) + 3.6 - 12.8, KERB + H, 1); for (const e of [-1, 1]) add(box(4.3, .3, 6), 51 + e * (14.52 + 2.45), KERB + (e < 0 ? H : H * 2) - .15, -2 + gz(2) + 6.6, 'conc', { ...SPAN, reach: 1.4 }); add(box(4.2, H - .3, .3), 51 - 16.97, KERB + (H - .3) / 2, 10.9, 'conc', POST); add(box(4.2, H * 2 - .3, .3), 51 + 16.97, KERB + (H * 2 - .3) / 2, 10.9, 'conc', POST); add(box(4.3, .3, 6), 51 + 16.97, KERB + H - .15, -2 + gz(2) + 3.6 - 15.8, 'conc', { ...SPAN, reach: 1.4 }); add(box(4.2, H - .3, .3), 51 + 16.97, KERB + (H - .3) / 2, -12.8, 'conc', POST) } })
  // South-west: flats and a row of shops
  house({ x: -41.4, z: 41.4, n: 5, look: 'plaster', roof: 'tank', lit: .4, side: (k, s, i) => k ? s === 0 || s === 3 ? 'win' : i ? 'half' : 'blind' : s === 0 ? i ? 'door' : 'shop' : s === 3 ? 'shop' : 'blind' })
  house({ x: -61, z: 41.4, n: 2, look: 'tile', roof: 'sign', side: (k, s, i) => k ? s === 0 ? 'win' : i ? 'half' : 'blind' : s === 0 ? i ? 'shop' : 'door' : 'blind' })
  // South: the tower that has already begun to fall
  { const q = 8 * Math.PI / 180, R = [0, 0, -Math.sin(q / 2), Math.cos(q / 2)], hurt = (k, a, b) => { const x = Math.sin(k * 91.7 + a * 37.1 + b * 17.3) * 43758.5; return x - Math.floor(x) }
    house({ x: -5, z: 43, n: 7, look: 'block', trim: 'conc', lean: R, sink: .95, roof: false, lit: .1, side: (k, s, i) => k ? hurt(k, s, i) < .25 ? 'low' : s === 0 || s === 3 ? 'win' : 'blind' : s === 0 && i ? 'open' : s % 2 ? 'blind' : 'low', gone: (t, k, i = 0, j = 0) => t === 'wall' ? k === 6 || k === 5 && (i === 3 || i < 2) || k > 0 && k < 5 && hurt(k, i + 3, j) < .1 + k * .05 : t === 'slab' ? k === 6 || k === 5 && (i || !j) : t === 'post' ? k === 6 && (i || !j) || k === 5 && i === 2 : t === 'stairs' ? k > 4 : t === 'inner' || t === 'fit' ? k > 3 : false })
    for (let i = 0; i < 20; i++) { const a = r() * 6.283, R0 = .35 + r() ** 2 * 1.1, d = 8 + r() * 4, f = clip(rock(R0, r, 7), [0, -1, 0], R0 * .35)[0]; if (f) add(f, -5 + Math.cos(a) * d * 1.1 + 1.2, KERB + R0 * .35, 43 + Math.sin(a) * d, 'raw', FIT) } }
  house({ x: 13.5, z: 41, nx: 1, nz: 1, n: 1, sx: 7.26, stairs: false, look: 'tile', roof: 'plain', side: (k, s) => s === 0 ? 'door' : s === 3 ? 'half' : 'blind' })
  // South-east
  house({ x: 42, z: 41.4, n: 3, nx: 2, look: 'panel', roof: 'tank', lit: .36, side: (k, s, i) => k ? s === 0 || s === 2 ? 'win' : i ? 'half' : 'blind' : s === 0 ? i ? 'shop' : 'door' : s === 2 ? 'shop' : 'blind' })
  house({ x: 61, z: 41, n: 1, nx: 2, nz: 2, look: 'block', roof: 'plain', side: (k, s, i) => s === 0 ? i ? 'over' : 'half' : 'blind' })

  // ---- two foot bridges ----
  const bridge = (x, z, y, L, alongX) => { const w = 2.4, B = (f0, a, yy, look, o) => add(alongX ? box(f0[0], f0[1], f0[2]) : box(f0[2], f0[1], f0[0]), x + (alongX ? a[0] : a[1]), yy, z + (alongX ? a[1] : a[0]), look, { ...POST, reach: 2, ...o }), cut = [-L / 2, -L / 2 + (L - 12) / 2, L / 2 - (L - 12) / 2, L / 2]; for (let i = 0; i < 3; i++) { const l = cut[i + 1] - cut[i], m = (cut[i] + cut[i + 1]) / 2; B([l, .3, w], [m, 0], y - .15, 'steel2', { span: i === 1 }); for (const s of [-1, 1]) B([l, 1, .08], [m, s * (w / 2 - .04)], y + .5, 'rail', { strength: .5, weak: true, src: card() }) } for (const a of [cut[1], cut[2]]) B([.5, y - .3 - KERB, 1.7], [a, 0], KERB + (y - .3 - KERB) / 2, 'conc') }
  { const a = -41 + BAY + OVER, b = -3 * BAY - OVER; bridge((a + b) / 2, -14, KERB + H, b - a, true) } { const a = -41.3 + BAY + OVER, b = -2 - 1.5 * 7.26 - OVER; bridge(40.1, (a + b) / 2, KERB + H * 2, b - a, false) }

  // ---- the street ----
  const lampAt = (x, z, a, y = inRoad(x) || inRoad(z) ? 0 : KERB) => { const q = yaw(a), d = [Math.cos(a), -Math.sin(a)]; add(box(.34, .5, .34), x, y + .25, z, 'steel', POST); add(drum(.085, 5.4, 6), x, y + 3.2, z, 'steel', { ...POST, reach: 2 }); add(box(1.9, .09, .1), x + d[0] * .85, y + 5.945, z + d[1] * .85, 'steel', { ...POST, rot: q, reach: 2 }); add(box(.7, .1, .26), x + d[0] * 1.4, y + 5.85, z + d[1] * 1.4, 'lamp', { ...FIT, rot: q, reach: 2, lamp: [1, .56, .22, 15] }) }
  for (const s of [-1, 1]) for (const p of [-62, -40, -12, 12, 40, 62]) { lampAt(s * 32, p + s * 2, s < 0 ? 0 : Math.PI); if (Math.abs(p) > 20 || p > 0) lampAt(p - s * 2, s * 32, s < 0 ? -Math.PI / 2 : Math.PI / 2) }
  const PAINT = ['paint0', 'paint1', 'paint2']
  function car(x, z, a, y = 0) { const q = yaw(a), at = (u, v) => [x + u * Math.cos(a) + v * Math.sin(a), z - u * Math.sin(a) + v * Math.cos(a)], P = (f, u, h, v, look, o) => { const [X, Z] = at(u, v); return add(f, X, y + h, Z, look, { ...POST, rot: q, reach: 1, ...o }) }, R0 = .33, wheel = drum(R0, .22, 10).map(g => ({ ...g, p: g.p.map(([i, j, k]) => [i, -k, j]), n: [g.n[0], -g.n[2], g.n[1]] })), van = r() < .22
    for (const u of [-1.32, 1.32]) for (const v of [-.78, .78]) P(wheel, u, R0 * .951, v, 'rubber', { strength: .6 }); P(box(4, .34, 1.34), 0, .4, 0, 'rubber'); const paint = pick(PAINT), s = card(), O = (w, d, c) => [[-w / 2, -d / 2 + c], [-w / 2, d / 2 - c], [-w / 2 + c, d / 2], [w / 2 - c, d / 2], [w / 2, d / 2 - c], [w / 2, -d / 2 + c], [w / 2 - c, -d / 2], [-w / 2 + c, -d / 2]]
    if (van) { P(prism(O(4.4, 1.86, .12), -.7, .7, { top: .96 }), 0, 1.27, 0, paint, { src: s }); P(prism(O(3.9, 1.7, .1), -.1, .1, { top: .95 }), -.1, 2.07, 0, paint, { src: [s[0], s[1] + 9, s[2]] }) } else { P(prism(O(4.3, 1.8, .2), -.22, .22, { top: .97 }), 0, .79, 0, paint, { src: s }); P(prism(O(2.5, 1.62, .16), -.27, .27, { top: .74, shift: [-.05, 0] }), -.2, 1.28, 0, 'cabin', { src: s, strength: .4 }) } }
  for (const [x, z, a, y] of [[-29.6, -52, 1.57], [-29.7, -8, 1.6], [-22.4, 16, -1.57], [-29.6, 58, 1.54], [22.4, -46, 1.57], [29.6, -8, -1.55], [22.5, 9, 1.57], [26.4, 44, .5], [-52, -22.4, 0], [-8, -29.6, 3.14], [12, -22.3, .05], [57, -29.5, 3.1], [-10, 22.4, 0], [6, 29.7, 3.16], [55, 22.5, .03], [-56, 29.6, 3.14], [-24.5, -25.6, .7], [41, -7, 1.57, KERB], [56, 2, 1.57, KERB], [55.4, -8, 1.6, KERB + H], [48, 5, -1.57, KERB + H], [62, -8, 1.57, KERB + H * 2]]) car(x, z, a, y)
  // the square
  { const X = 0, Z = 6; add(box(4.6, .3, 4.6), X, KERB + .15, Z, 'conc', POST); add(box(3.4, .3, 3.4), X, KERB + .45, Z, 'conc', POST); add(box(2, 1.7, 2), X, KERB + 1.45, Z, 'block', POST); add(box(2.3, .2, 2.3), X, KERB + 2.4, Z, 'conc', POST); const y = KERB + 2.5, S = (f, a, b, c) => add(f, X + a, y + b, Z + c, 'bronze', { ...POST, reach: 2, density: 5200, strength: 3 }); S(prism([[-.75, -.6], [-.85, .5], [.85, .5], [.75, -.6]], 0, 1.75, { top: .6 }), 0, 0, 0); S(prism([[-.46, -.27], [-.46, .27], [.46, .27], [.46, -.27]], 0, 1.05), 0, 1.75, 0); S(box(1.36, .26, .56), 0, 2.93, 0); S(drum(.15, .16, 8), 0, 3.14, 0); S(drum(.25, .46, 9, { top: .8 }), 0, 3.45, 0); S(drum(.31, .1, 9, { top: .6 }), 0, 3.73, 0); S(box(.24, 1.1, .3), .58, 2.25, 0); S(box(.26, 1.25, .3), -.55, 3.685, 0); S(box(.34, .34, .34), -.55, 4.48, 0); S(prism([[-.7, -.16], [-.62, .12], [.62, .12], [.7, -.16]], 0, 2.5, { top: .78 }), 0, 0, .66) }
  const bench = (x, z, a) => { const q = yaw(a), c = Math.cos(a), s = Math.sin(a); for (const e of [-.75, .75]) add(box(.16, .42, .46), x + e * c, KERB + .21, z - e * s, 'conc', { ...POST, rot: q }); add(box(2.1, .1, .52), x, KERB + .47, z, 'wood', { ...POST, rot: q }) }
  const green = (x, z, w = 2, d = 2) => { add(box(w, .6, d), x, KERB + .3, z, 'conc', POST); const f = clip(rock(w * .52, r, 9, .85), [0, -1, 0], w * .2)[0]; add(f, x, KERB + .6 + w * .2, z, 'leaf', { ...FIT, strength: .15, density: 300 }) }
  for (const [x, z, a] of [[-7, 2, 1.57], [-7, 10, 1.57], [7, 2, 1.57], [7, 10, 1.57], [-3, 14, 0], [3, 14, 0], [-14, -4.5, 0], [14, -4.5, 0]]) bench(x, z, a); for (const [x, z] of [[-11, 0], [-11, 12], [11, 0], [11, 12], [-18, 18], [18, 18], [0, 17.5]]) green(x, z); for (const s of [-1, 1]) lampAt(s * 9, 6, s < 0 ? 0 : Math.PI)
  const kiosk = (x, z, a) => { const q = yaw(a), c = Math.cos(a), s = Math.sin(a), P = (f, u, y, v, look, o) => add(f, x + u * c + v * s, KERB + y, z - u * s + v * c, look, { ...WALL, rot: q, ...o }); P(box(3, 2.5, .12), 0, 1.25, -1.14, 'paint1', { src: card() }); for (const e of [-1, 1]) P(box(.12, 2.5, 2.16), e * 1.44, 1.25, 0, 'steel2'); P(box(2.76, 1, .12), 0, .5, 1.02, 'steel2'); P(box(2.72, 1.1, .05), 0, 1.55, 1.02, 'lit', { ...GLASS, src: card() }); P(box(2.76, .4, .12), 0, 2.3, 1.02, 'sign', { src: card() }); P(box(3.4, .14, 3), 0, 2.57, .2, 'steel', SPAN) }
  kiosk(-15.5, 6, 1.57); kiosk(16, 7, -1.57); kiosk(52, 17.6, 0); kiosk(-51, -17.8, 3.14)
  const shelter = (x, z, a) => { const q = yaw(a), c = Math.cos(a), s = Math.sin(a), P = (f, u, y, v, look, o) => add(f, x + u * c + v * s, KERB + y, z - u * s + v * c, look, { ...POST, rot: q, ...o }); for (const e of [-1.9, 1.9]) P(box(.1, 2.4, 1.3), e, 1.2, 0, 'steel'); P(box(3.7, 1.8, .05), 0, 1.3, -.6, 'pane', { ...GLASS, src: card(true) }); P(box(4.2, .12, 1.7), 0, 2.46, .1, 'steel', SPAN); P(box(2.4, .45, .4), 0, .225, -.3, 'wood') }
  shelter(-19, -2, 1.57 + Math.PI); shelter(-9, 33.2, Math.PI)
  for (let i = 0; i < 18; i++) { const s = i < 9 ? -1 : 1, k = i % 9; const [x, z, a] = k < 4 ? [ROADS[k >> 1][0] + 2.6 + (k & 1) * 4.6, s * 74, 0] : k < 8 ? [s * 74, ROADS[k - 4 >> 1][0] + 2.6 + (k & 1) * 4.6, Math.PI / 2] : [s * 8, s * 25.5, .35 * s]; add(prism([[-1.9, -.32], [-1.9, .32], [1.9, .32], [1.9, -.32]], 0, .95, { top: .72 }), x, 0, z, 'raw', { ...POST, rot: yaw(a) }) } // what closes the roads
  const board = (x, z, a) => { const q = yaw(a), c = Math.cos(a), s = Math.sin(a); for (const e of [-1.9, 1.9]) add(box(.22, 3.4, .22), x + e * c, KERB + 1.7, z - e * s, 'steel', { ...POST, rot: q }); add(box(6, 2.9, .22), x, KERB + 4.85, z, 'sign', { ...POST, rot: q, reach: 1.2, src: card(true) }) }; board(17.8, -26 + 46, .0); board(-34, 17.6, 1.57); board(34.5, 34, 2.4); board(-18, -34.5, .4)
  for (const [x, z, n] of [[-52, -8, 3], [-34, 19.5, 0], [-50, 12, 3], [36, -58, 2], [14.6, -53, 3], [-62, -30, 0], [58, 55, 3], [-14, 56, 2]]) for (let i = 0; i < n; i++) add(i === 1 ? box(2, 1.25, 1.1) : box(1, 1, 1), x + i * 1.9, KERB + (i === 1 ? .625 : .5), z + (i & 1) * .4, i === 1 ? 'paint2' : 'wood', { ...POST, rot: yaw(r() * .6), src: i === 1 ? card() : undefined })
}
