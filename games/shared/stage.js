// The frame loop and the recording interface. Every game runs on this, so tools can drive any of them the same way.
import * as THREE from 'three/webgpu'
import { uTime, uTimePrev, rng, loading } from './core.js'
import { Post } from './post.js'

const query = new URLSearchParams(location.search)
export async function createStage({ name, fov = 60, near = .1, far = 4000, post = {}, seed = 1, maxPixelRatio = 1.5, sixty = false /* a screen of 120 or 144 Hz gets every second picture: twice the work is not worth it */ }) {
  const seeded = rng(+(query.get('seed') ?? seed)); Math.random = seeded // the same run gives the same picture
  const renderer = new THREE.WebGPURenderer({ antialias: false, powerPreference: 'high-performance', trackTimestamp: query.has('timing') })
  await renderer.init(); if (!renderer.backend.isWebGPUBackend) console.warn('WebGPU is not available: running on WebGL 2')
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap
  document.body.prepend(renderer.domElement); renderer.domElement.id = 'view'
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(fov, innerWidth / innerHeight, near, far)
  const S = { name, renderer, scene, camera, time: 0, dt: 0, frame: 0, manual: query.has('manual'), paused: false, updaters: [], views: {}, info: {}, seeded }
  const full = () => +(query.get('dpr') ?? Math.min(devicePixelRatio, S.sharp ?? maxPixelRatio)); let less = 1
  const size = () => { renderer.setPixelRatio(full() * less); renderer.setSize(innerWidth, innerHeight); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix() }
  size(); addEventListener('resize', size)
  if (query.has('aa')) post.aa = query.get('aa'); if (query.has('scale')) { post.scale = +query.get('scale'); post.aa ??= 'taau' } if (query.has('view')) post.view = query.get('view')
  S.post = new Post(renderer, scene, camera, post)
  // three's own shader clock follows ours
  // a tick is a whole frame: without this, several ticks inside one browser frame would reuse old passes and break recording
  const nf = renderer._nodes.nodeFrame; nf.update = () => { }; renderer.info.autoReset = false
  const told = new Set() // a mistake in one part is told once and does not stop the picture
  S.onUpdate = f => (S.updaters.push(f), f)
  S.update = dt => { S.dt = dt; uTimePrev.value = S.time; S.time += dt; uTime.value = S.time; S.frame++; nf.frameId++; nf.deltaTime = dt; nf.time = S.time; renderer.info.frame = nf.frameId; renderer.info.reset(); for (const f of S.updaters) try { f(dt, S.time) } catch (e) { if (!told.has(e.message)) { told.add(e.message); reportError(e) } } }
  S.tick = dt => { S.update(dt); draw() }
  // real frame times, for a rough look only: official numbers come from the bench
  const times = []; let last = 0
  // A graphics card that cannot keep up gets a smaller picture, step by step. If that does not help, the picture was not the reason, and it gets its size back.
  let some = [], before = 0, stay = query.has('dpr') || query.has('manual') || post.aa === 'none'; S.less = () => less
  /** The most pixels for one point of the screen, chosen by the player. */
  S.setSharp = v => { if (S.sharp === v) return; S.sharp = v; less = 1; before = 0; some = []; size() }
  const adapt = ms => { if (stay || document.hidden || S.frame < 200 || ms > 250) return void (some = []); some.push(ms); if (some.length < 100) return; const m = some.reduce((a, b) => a + b) / some.length; some = []; if (before) { if (m > before * .92) { less = 1; stay = true; size(); return } before = 0 } if (m > 18.4 && full() * less > .75) { before = m; less = Math.max(less * .82, .7 / full()); size() } }
  let asks = 0, since = 0, every = 1
  const loop = now => { if (sixty) { asks++; if (now - since > 1000) { const hz = asks * 1000 / (now - since); every = hz >= 105 ? Math.round(hz / 60) : 1; since = now; asks = 0; S.every = every } if (every > 1 && asks % every) return }
    const raw = (now - last) / 1000; last = now; if (S.manual || !S.ready || S.hold) return; times.push(raw * 1000); if (!S.paused) { adapt(raw * 1000); if (raw < .25) S.weak = Math.min(1, Math.max(0, S.weak + (raw > .0215 ? raw * .3 : raw < .0178 ? -raw * .12 : 0))) } if (times.length > 240) times.shift(); S.tick(S.paused ? 0 : Math.min(raw, 1 / 20)) }
  /** 0…1: how long the pictures have been coming late. A game may leave out what is least missed. */
  S.weak = 0
  // the first pictures wait for the graphics card to build its programs: until then the loading screen stays
  const drawn = () => Promise.race([renderer.backend.device?.queue.onSubmittedWorkDone(), new Promise(r => setTimeout(r, 25000))])
  S.start = async () => { S.tick(1 / 60); await drawn(); S.ready = true; S.tick(1 / 60); await drawn(); last = performance.now(); renderer.setAnimationLoop(loop); document.body.classList.add('ready') }
  // while `build` works, the target of the scene stays set, for the shaders are made for it; a picture drawn between two steps needs its own
  let building = 0; const draw = () => { if (!building) return S.post.render(); const rt = renderer.getRenderTarget(); renderer.setRenderTarget(null); renderer.setMRT(null); try { S.post.render() } finally { renderer.setRenderTarget(rt) } }
  // Everything a game may show has to be built for the graphics card first, and that takes long enough to be felt. Better before it is needed.
  const open = roots => { const was = [], go = o => { if (o.isLight) return; was.push([o, o.visible, o.frustumCulled]); o.visible = true; o.frustumCulled = false; o.children.forEach(go) }; roots.forEach(go); return () => { for (const [o, v, f] of was) { o.visible = v; o.frustumCulled = f } } }
  /** Builds these things and all that is in them, hidden or not, a little at a time: the game may go on meanwhile. on(k): how much is done, 0…1. */
  let turn = Promise.resolve() // one after another: the renderer keeps the state of one such work only, and two at once broke each other
  S.build = (roots, on) => { const mine = turn.then(() => make(roots, on)); turn = mine.catch(() => { }); return mine }
  const make = async (roots, on) => {
    const p = S.post.scenePass, z = renderer.getDrawingBufferSize(new THREE.Vector2()), shut = open(roots); let work; building++
    try { try { p.setSize(z.x, z.y); renderer.setRenderTarget(p.renderTarget); renderer.setMRT(p._mrt); work = renderer.compileAsync(scene, camera, null, e => on?.(e.loaded / Math.max(1, e.total))) } finally { shut() } await work } finally { if (!--building) { renderer.setRenderTarget(null); renderer.setMRT(null) } } on?.(1)
  }
  /** One picture with all of them in it, for what `build` does not know: shadows and the passes after the scene. Behind a loading screen only. */
  S.pose = async roots => { const shut = open(roots); try { draw() } finally { shut() } await drawn() }
  /** Recording interface. Tools call it from outside: tools/shoot.mjs, later the data generator. */
  window.__game = {
    get ready() { return !!S.ready }, name, stage: S, loading,
    views: () => Object.keys(S.views), info: () => typeof S.info === 'function' ? S.info() : S.info,
    goto: async (v, ...a) => { await S.views[v](...a) },
    manual: on => { S.manual = on }, step: async (n = 1, dt = 1 / 60) => { for (let i = 0; i < n; i++) { S.tick(dt); if (i % 4 === 3) await renderer.backend.device?.queue.onSubmittedWorkDone() } await renderer.backend.device?.queue.onSubmittedWorkDone() },
    post: o => S.post.set(o), hud: on => document.body.classList.toggle('nohud', !on),
    stats: () => { const t = [...times].sort((a, b) => a - b), r = renderer.info; return { frames: t.length, median: t[t.length >> 1]?.toFixed(1), p95: t[Math.floor(t.length * .95)]?.toFixed(1), calls: r.render.drawCalls, tris: r.render.triangles, geometries: r.memory.geometries, textures: r.memory.textures } },
    gpuFrame: async (n = 20) => { const q = renderer.backend.device.queue, m = S.manual; S.manual = true; await q.onSubmittedWorkDone(); const a = performance.now(); for (let i = 0; i < n; i++) S.tick(1 / 60); await q.onSubmittedWorkDone(); S.manual = m; return (performance.now() - a) / n },
  }
  return S
}
