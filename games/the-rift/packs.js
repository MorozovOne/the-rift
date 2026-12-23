// Many pieces in few meshes. Still, cold pieces are written into one mesh per look and per cell of the map (`bake`); flying ones, where a world can have a thousand of them,
// into one mesh per look, with their places in a texture (`fly`). Taking a piece out only wipes its triangles, so nothing has to be built again and nothing is seen twice.
import * as T from 'three/webgpu'
import { cross, vec4 } from 'three/tsl'
import { triangles, spin } from './matter.js'
import { X } from './worlds.js'
/** Turn a vector by a quaternion, in a shader; unturn: the other way. */
export const turnBy = (q, v) => v.add(cross(q.xyz, cross(q.xyz, v).add(v.mul(q.w))).mul(2)), unturn = (q, v) => turnBy(vec4(q.xyz.negate(), q.w), v)
/** Texels for each flying piece: place + size, turn, old place + heat, old turn, edge colour + fade. */
export const SLOT = 5
const CELL = 50, SHARE = 48, VERT = { position: 3, normal: 3, src: 3, cut: 1 }, NO_SHADE = new Set(['pane', 'lamp', 'core'])

export class Pack {
  constructor(group, x, mat, look, loose, cap = loose ? 6000 : 2400) {
    this.loose = loose; this.x = x; this.size = { ...VERT, ...(loose ? { slot: 1 } : { rot: 4 }) }; this.in = new Map(); this.cap = this.used = this.lost = 0; this.lo = [1e9, 1e9, 1e9]; this.hi = [-1e9, -1e9, -1e9]
    const o = this.mesh = new T.Mesh(new T.BufferGeometry(), mat); o.position.x = x; o.receiveShadow = true; o.castShadow = !NO_SHADE.has(look); o.frustumCulled = !loose; if (look === 'pane') o.renderOrder = 2; this.fit(cap); group.add(o)
  }
  /** New buffers with room for n points; what is in them moves together. */
  fit(n) {
    const g = new T.BufferGeometry(), old = this.arr, arr = {}; for (const k in this.size) { arr[k] = new Float32Array(n * this.size[k]); g.setAttribute(k, new T.BufferAttribute(arr[k], this.size[k])) } // not "dynamic": such buffers are sent again every frame, changed or not
    let at = 0; for (const e of this.in.values()) { for (const k in this.size) arr[k].set(old[k].subarray(e.from * this.size[k], (e.from + e.n) * this.size[k]), at * this.size[k]); e.from = at; at += e.n }
    this.arr = arr; this.cap = n; this.used = at; this.lost = 0; this.mesh.geometry.dispose(); this.mesh.geometry = g; g.boundingSphere = new T.Sphere(); this.round(); this.span()
  }
  round() { const { lo, hi } = this; if (lo[0] > hi[0]) return; const s = this.mesh.geometry.boundingSphere; s.center.set((lo[0] + hi[0]) / 2 - this.x, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2); s.radius = Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) / 2 + .1 }
  span() { this.mesh.geometry.setDrawRange(0, Math.max(3, this.used)) }
  /** Only the changed stretch goes to the graphics card. */
  sent(k, from, n) { const a = this.mesh.geometry.attributes[k], s = this.size[k], r = a.updateRanges[0], b = from * s, e = (from + n) * s; if (r) { const end = Math.max(r.start + r.count, e); r.start = Math.min(r.start, b); r.count = end - r.start } else a.addUpdateRange(b, e - b); a.needsUpdate = true }
  put(p, slot) {
    const t = triangles(p.faces, p.off), n = t.C.length; if (this.used + n > this.cap) this.fit(Math.ceil((this.used - this.lost + n) * 1.5 + 1500)); const { arr } = this, f = this.used, e = { from: f, n, pack: this, at: [...p.at], rot: [...p.rot], look: p.look, slot }; this.used += n
    if (this.loose) { arr.position.set(t.P, f * 3); arr.normal.set(t.N, f * 3); arr.slot.fill(slot, f, f + n) } else {
      const q = p.rot, still = q[3] === 1, P = arr.position, N = arr.normal, x = p.at[0] - this.x, y = p.at[1], z = p.at[2]
      for (let i = 0; i < n; i++) { let a = [t.P[i * 3], t.P[i * 3 + 1], t.P[i * 3 + 2]], b = [t.N[i * 3], t.N[i * 3 + 1], t.N[i * 3 + 2]]; if (!still) { a = spin(q, a); b = spin(q, b) } const j = (f + i) * 3; P[j] = a[0] + x; P[j + 1] = a[1] + y; P[j + 2] = a[2] + z; N[j] = b[0]; N[j + 1] = b[1]; N[j + 2] = b[2]; arr.rot.set(q, (f + i) * 4) }
      for (let i = 0; i < 3; i++) { this.lo[i] = Math.min(this.lo[i], p.at[i] - p.size); this.hi[i] = Math.max(this.hi[i], p.at[i] + p.size) } this.round()
    }
    arr.src.set(t.O, f * 3); arr.cut.set(t.C, f); for (const k in this.size) this.sent(k, f, n); this.in.set(p, e); this.span(); return e
  }
  out(p) { const e = this.in.get(p); if (!e) return; this.in.delete(p); this.arr.position.fill(0, e.from * 3, (e.from + e.n) * 3); this.sent('position', e.from, e.n); this.lost += e.n; if (!this.in.size) { this.used = this.lost = 0; this.span() } }
  get loft() { return this.lost > 6000 && this.lost > this.used * .55 }
  end() { this.mesh.removeFromParent(); this.mesh.geometry.dispose() }
}

export class Packs {
  static W = 1280
  static MAX = 4096
  static texture() { const h = Packs.MAX * SLOT / Packs.W, t = new T.DataTexture(new Float32Array(Packs.W * h * 4), Packs.W, h, T.RGBAFormat, T.FloatType); t.minFilter = t.magFilter = T.NearestFilter; t.generateMipmaps = false; t.needsUpdate = true; return t }
  /** many: the numbers of the worlds where flying pieces share meshes. */
  constructor(groups, mats, many) { this.groups = groups; this.mats = mats; this.many = many; this.tex = mats.data; this.a = this.tex.image.data; this.now = 0; this.clear() }
  clear() { for (const m of [this.cells, this.flocks]) if (m) for (const k of m.values()) k.end(); this.cells = new Map(); this.flocks = new Map(); this.free = Array.from({ length: Packs.MAX }, (_, i) => Packs.MAX - 1 - i); this.young = true; this.left = 0 }
  /** The first picture takes all of the world at once; later a few pieces a frame come to rest in their cell. */
  begin(now) { this.now = now; this.left = this.young ? 1e9 : SHARE } room() { return this.left-- > 0 }
  end() {
    if (this.young) { this.young = false; for (const i of this.many) if ([...this.cells.keys()].some(k => k.startsWith(i + '|'))) for (const look of this.mats.city) this.flock(i, look) } // ready before the first blow
    for (const c of this.flocks.values()) c.mesh.visible = c.in.size > 0
    for (const m of [this.cells, this.flocks]) for (const c of m.values()) if (c.loft) { c.fit(Math.max(3000, Math.ceil((c.used - c.lost) * 1.4))); return } // one of them a frame gives back the wiped room
  }
  same(p) { const e = p.show, a = e.at, b = e.rot, q = p.rot; if (e.was === p.at && e.wasRot === q) return e.look === p.look; e.was = p.at; e.wasRot = q; return e.look === p.look && Math.abs(a[0] - p.at[0]) + Math.abs(a[1] - p.at[1]) + Math.abs(a[2] - p.at[2]) < 1e-3 && Math.abs(b[0] - q[0]) + Math.abs(b[1] - q[1]) + Math.abs(b[2] - q[2]) + Math.abs(b[3] - q[3]) < 1e-3 }
  bake(p, i) { this.out(p); if (!this.groups[i]) return; const k = `${i}|${Math.floor((p.at[0] - X(i)) / CELL + .5)}|${Math.floor(p.at[2] / CELL + .5)}|${p.look}`; let c = this.cells.get(k); if (!c) this.cells.set(k, c = new Pack(this.groups[i], X(i), this.mats.of('cell', p.look), p.look, false)); p.show = c.put(p); p.show.cell = true }
  flock(i, look) { const k = i + '|' + look; let c = this.flocks.get(k); if (!c) this.flocks.set(k, c = new Pack(this.groups[i], X(i), this.mats.of('loose', look), look, true)); return c }
  /** Among the flying ones: joins them if need be and writes down where the piece is now. */
  fly(p, i, heat) {
    let e = p.show; const { a } = this; if (e && (e.cell || e.look !== p.look || e.world !== i)) { this.out(p); e = null } const fresh = !e; if (!e) { const s = this.free.pop(); if (s === undefined) return; e = p.show = this.flock(i, p.look).put(p, s); e.world = i; e.pack.mesh.visible = true } const o = e.slot * SLOT * 4, x = X(i), f = p.fading, q = p.rot
    if (fresh) { a[o + 8] = p.at[0] - x; a[o + 9] = p.at[1]; a[o + 10] = p.at[2]; a.set(q, o + 12) } else if (e.told !== this.now) { a[o + 8] = a[o]; a[o + 9] = a[o + 1]; a[o + 10] = a[o + 2]; a.copyWithin(o + 12, o + 4, o + 8) } e.told = this.now
    a[o] = p.at[0] - x; a[o + 1] = p.at[1]; a[o + 2] = p.at[2]; a[o + 3] = p.squeeze ?? 1; a[o + 4] = q[0]; a[o + 5] = q[1]; a[o + 6] = q[2]; a[o + 7] = q[3]; a[o + 11] = heat; a[o + 16] = f ? f.c[0] : 0; a[o + 17] = f ? f.c[1] : 0; a[o + 18] = f ? f.c[2] : 0; a[o + 19] = f ? Math.min(1, Math.max(0, (this.now - f.t) / f.d)) : 0; this.tex.needsUpdate = true
  }
  out(p) { const e = p.show; if (!e) return; p.show = null; if (e.pack.in.get(p) !== e) return; e.pack.out(p); if (e.slot !== undefined) this.free.push(e.slot) }
}
