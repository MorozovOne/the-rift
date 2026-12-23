// Small shared tools: seeded randomness, noise, math, asset loading, one game clock for shaders and logic.
import * as THREE from 'three/webgpu'
import { uniform, texture, Fn, positionLocal, positionPrevious } from 'three/tsl'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'

import { rng, clamp, lerp, smooth, damp, noise2, fbm, ridged, fade } from './noise.js'
export { rng, clamp, lerp, smooth, damp, noise2, fbm, ridged }

// ---- one clock. Shaders use uTime / uTimePrev, never TSL `time`, so a frozen frame is really frozen.
export const uTime = uniform(0), uTimePrev = uniform(0), uWind = uniform(new THREE.Vector3(.8, 0, .6)) // xz direction, y unused; length = strength
/** Vertex movement with correct motion vectors. `offset(time, position)` returns a vec3 in local space (after instancing). */
export const moving = offset => Fn(() => { positionPrevious.addAssign(offset(uTimePrev, positionPrevious)); return positionLocal.add(offset(uTime, positionLocal)) })()

// ---- tileable noise picture: r = fbm, g = finer fbm, b = cells, a = white. Cheaper than noise in shaders.
let _noise
export function noiseTexture() {
  if (_noise) return _noise
  const N = 256, d = new Uint8Array(N * N * 4), r = rng(11)
  const grid = n => { const a = new Float32Array(n * n); for (let i = 0; i < a.length; i++) a[i] = r(); return (x, y) => { x *= n; y *= n; const X = Math.floor(x), Y = Math.floor(y), u = fade(x - X), v = fade(y - Y), q = (i, j) => a[((Y + j) % n) * n + (X + i) % n]; return lerp(lerp(q(0, 0), q(1, 0), u), lerp(q(0, 1), q(1, 1), u), v) } }
  const oct = b => { const g = [0, 1, 2, 3, 4].map(i => grid(b << i)); return (x, y) => { let s = 0, a = .5; for (const f of g) { s += a * f(x, y); a *= .5 } return s / .96875 } }, A = oct(4), B = oct(8)
  const pts = [...Array(64)].map(() => [r(), r()])
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const u = x / N, v = y / N; let m = 9; for (const p of pts) { let dx = Math.abs(u - p[0]), dy = Math.abs(v - p[1]); dx = Math.min(dx, 1 - dx); dy = Math.min(dy, 1 - dy); m = Math.min(m, dx * dx + dy * dy) } const i = (y * N + x) * 4; d[i] = clamp((A(u, v) - .5) * 1.7 + .5) * 255; d[i + 1] = clamp((B(u, v) - .5) * 1.7 + .5) * 255; d[i + 2] = clamp(Math.sqrt(m) * 7) * 255; d[i + 3] = r() * 255 }
  _noise = new THREE.DataTexture(d, N, N); _noise.wrapS = _noise.wrapT = THREE.RepeatWrapping; _noise.magFilter = THREE.LinearFilter; _noise.minFilter = THREE.LinearMipmapLinearFilter; _noise.generateMipmaps = true; _noise.anisotropy = 4; _noise.needsUpdate = true
  return _noise
}
export const noiseAt = uv => texture(noiseTexture(), uv)

// ---- loading. All urls are relative to assets/ (served at the site root)
export const loading = { total: 0, done: 0, onchange: null }
const track = p => { loading.total++; loading.onchange?.(); return p.finally(() => { loading.done++; loading.onchange?.() }) }
const gltf = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder), tl = new THREE.TextureLoader(), models = new Map(), base = import.meta.env?.BASE_URL === './' ? '../' : '/'
export const asset = p => (import.meta.env?.DEV ? '/' : base) + p
/** Loads a glb once; every call returns its own clone of the scene (materials and geometry shared). */
export const loadModel = async p => { if (!models.has(p)) models.set(p, track(gltf.loadAsync(asset(p)))); return (await models.get(p)).scene.clone(true) }
export const loadTexture = (p, { srgb = false, repeat = true, aniso = 8 } = {}) => track(tl.loadAsync(asset(p))).then(t => { if (srgb) t.colorSpace = THREE.SRGBColorSpace; if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = aniso; return t })
/** A photographed surface from assets/polyhaven/ground/<name>: color, normal, arm (r AO, g roughness, b metal), height when asked. */
export const loadSurface = async (name, { height = false } = {}) => { const d = `polyhaven/ground/${name}/`, [color, normal, arm, h] = await Promise.all([loadTexture(d + 'color.jpg', { srgb: true }), loadTexture(d + 'normal.jpg'), loadTexture(d + 'arm.jpg'), height ? loadTexture(d + 'height.jpg') : null]); return { color, normal, arm, height: h } }
/** All meshes of a model flattened: [{ geometry (in model space), material }]. */
export function meshParts(root) { root.updateMatrixWorld(true); const inv = root.matrixWorld.clone().invert(), out = []; root.traverse(o => { if (o.isMesh) { const g = o.geometry.clone(); for (const k in g.attributes) { const a = g.attributes[k]; if (a.isInterleavedBufferAttribute || a.normalized || !(a.array instanceof Float32Array)) { const f = new Float32Array(a.count * a.itemSize); for (let i = 0; i < a.count; i++) for (let c = 0; c < a.itemSize; c++) f[i * a.itemSize + c] = a.getComponent(i, c); g.setAttribute(k, new THREE.BufferAttribute(f, a.itemSize)) } } g.applyMatrix4(inv.clone().multiply(o.matrixWorld)); out.push({ geometry: g, material: o.material, name: o.name }) } }); return out }
export { THREE }
