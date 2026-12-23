// Picture pipeline shared by the games. The inputs of the later passes come from the same scene pass: HDR colour, depth, motion vectors, normals, roughness/metal.
import * as THREE from 'three/webgpu'
import { pass, mrt, output, normalView, velocity, uniform, vec2, vec3, vec4, float, mix, smoothstep, metalness, roughness, screenUV, Fn, renderOutput, packNormalToRGB, unpackRGBToNormal, sample, dot, fract, sin, max, clamp, length, Loop, int, interleavedGradientNoise, screenCoordinate, screenSize, convertToTexture, materialReference } from 'three/tsl'
import { ao } from 'three/addons/tsl/display/GTAONode.js'
import { traa } from 'three/addons/tsl/display/TRAANode.js'
import { taau } from 'three/addons/tsl/display/TAAUNode.js'
import { bloom } from 'three/addons/tsl/display/BloomNode.js'
import { ssr } from 'three/addons/tsl/display/SSRNode.js'
import { dof } from 'three/addons/tsl/display/DepthOfFieldNode.js'
import { sharpen } from 'three/addons/tsl/display/SharpenNode.js'
import { reflections } from './reflect.js'
import { uTime } from './core.js'

export class Post {
  /** options: ao, ssr, bloom, motionBlur, rays, dof — booleans; grade: Fn(vec3 display colour, uv) -> vec3; extra: Fn(hdr vec3) -> vec3 before tone mapping */
  constructor(renderer, scene, camera, options = {}) {
    this.o = { ao: true, ssr: false, bloom: true, motionBlur: false, rays: false, dof: false, aa: 'traa', scale: 1, view: 'final', tone: THREE.AgXToneMapping, ...options }
    Object.assign(this, { renderer, scene, camera })
    this.u = { exposure: uniform(1), aoRadius: uniform(.6), aoPower: uniform(1.25), bloomStrength: uniform(.18), bloomRadius: uniform(.6), bloomThreshold: uniform(1), blur: uniform(.5), raysStrength: uniform(0), raysPos: uniform(new THREE.Vector2(.5, .5)), raysColor: uniform(new THREE.Color(1, 1, 1)), focus: uniform(6), focal: uniform(4), bokeh: uniform(2), vignette: uniform(.25), grain: uniform(.02), saturation: uniform(1.14), contrast: uniform(1.18), tint: uniform(new THREE.Color(1, 1, 1)), lift: uniform(new THREE.Color(0, 0, 0)), fade: uniform(0), ssr: uniform(1), sharp: uniform(.35) }
    this.pipeline = new THREE.RenderPipeline(renderer); this.pipeline.outputColorTransform = false; this.build()
  }
  set(o) { Object.assign(this.o, o); this.build() }
  build() {
    const { renderer, scene, camera, o, u } = this
    for (const n of this.trash ?? []) n.dispose?.(); this.trash = []; camera.clearViewOffset()
    const keep = n => (this.trash.push(n), n), p = this.scenePass = keep(pass(scene, camera)); if (o.aa === 'traa' || o.aa === 'taau') p.renderTarget.samples = 0
    p.setResolutionScale(o.scale); const m = { output, normal: vec4(packNormalToRGB(normalView), 1), velocity: vec4(velocity, 0, 1) }; if (o.ssr || o.reflect) m.surface = vec4(metalness, roughness, 0, 1); if (o.softData) { m.normal = vec4(packNormalToRGB(normalView), output.a); m.velocity = vec4(velocity, 0, output.a) } // see-through things change normals and motion only as much as they cover
    const targets = mrt(m); if (o.softData) for (const k of ['normal', 'velocity', ...(o.ssr ? ['surface'] : [])]) targets.setBlendMode(k, new THREE.BlendMode(THREE.NormalBlending))
    p.setMRT(targets); const color = p.getTextureNode('output'), depth = p.getTextureNode('depth'), nrm = p.getTextureNode('normal'), vel = p.getTextureNode('velocity'); this.tex = { color, depth, normal: nrm, velocity: vel }
    p.getTexture('normal').type = o.reflect ? THREE.HalfFloatType : THREE.UnsignedByteType; if (o.ssr || o.reflect) p.getTexture('surface').type = THREE.UnsignedByteType
    const normalAt = sample(uv => unpackRGBToNormal(nrm.sample(uv))), viewZ = p.getViewZNode()
    let c = color
    if (o.ao) { const g = this.aoNode = keep(ao(depth, normalAt, camera)); g.resolutionScale = .5; g.radius = u.aoRadius; g.samples.value = 10; g.useTemporalFiltering = o.aa !== 'none'; const far = smoothstep(-40, -120, viewZ), k = mix(max(g.getTextureNode().r, .02).pow(u.aoPower), float(1), far); c = vec4(color.rgb.mul(k), color.a) }
    if (o.ssr) { const s = this.ssrNode = keep(ssr(color, depth, normalAt, { metalnessNode: p.getTextureNode('surface').r, roughnessNode: p.getTextureNode('surface').g, camera, ...(o.ssrOptions ?? {}) })); s.resolutionScale = .5; Object.assign(s, o.ssrProps ?? {}); if (o.ssrMix) c = o.ssrMix({ color: c, ssr: s, surface: p.getTextureNode('surface'), strength: u.ssr }); else c = vec4(mix(c.rgb, clamp(s.rgb, 0, 30), clamp(s.a, 0, 1).mul(smoothstep(.85, .6, p.getTextureNode('surface').g)).mul(u.ssr)), c.a) } // rough surfaces do not mirror: SSR leaves bright specks there. SSR may return broken pixels; bloom would spread them over the whole frame
    if (o.reflect) { const t = this.reflectTex = keep(convertToTexture(reflections({ color, depth, normalAt: { sample: uv => unpackRGBToNormal(nrm.sample(uv).rgb) }, surface: p.getTextureNode('surface'), camera, ...(typeof o.reflect === 'object' ? o.reflect : {}) }), null, null, { type: THREE.HalfFloatType })); t.setResolutionScale?.(o.reflect.scale ?? .5); c = vec4(c.rgb.mul(t.a.mul(u.ssr).oneMinus()).add(t.rgb.mul(u.ssr)), c.a) } // for any smooth surface, see reflect.js
    if (o.aa === 'traa') { const t = keep(traa(c, depth, vel, camera)); t.useSubpixelCorrection = true; c = t } else if (o.aa === 'taau') c = keep(taau(c, depth, vel, camera))
    if (o.motionBlur) { const src = keep(convertToTexture(c)); c = Fn(() => { const v = vel.sample(screenUV).xy.mul(vec2(.5, -.5)).mul(u.blur).toVar(), l = length(v), cap = v.mul(float(.05).div(max(l, .05))), j = interleavedGradientNoise(screenCoordinate.xy).sub(.5), s = src.sample(screenUV).toVar(); Loop({ start: int(1), end: int(9), type: 'int', condition: '<' }, ({ i }) => { s.addAssign(src.sample(screenUV.sub(cap.mul(float(i).add(j).div(8).sub(.5))))) }); return s.div(9) })() }
    if (o.dof) c = keep(dof(c, viewZ, u.focus, u.focal, u.bokeh))
    if (o.rays) { // light shafts: bright sky smeared away from the sun on screen
      const sky = keep(convertToTexture(vec4(color.rgb.min(4).mul(smoothstep(.99995, 1, depth.r)), 1), null, null, { type: THREE.HalfFloatType })), shafts = Fn(() => { const d = u.raysPos.sub(screenUV).div(28).mul(.8), q = screenUV.add(d.mul(interleavedGradientNoise(screenCoordinate.xy))).toVar(), s = vec3(0).toVar(), w = float(1).toVar(); Loop(28, () => { q.addAssign(d); s.addAssign(sky.sample(clamp(q, .001, .999)).rgb.mul(w)); w.mulAssign(.955) }); return s.div(16) })
      const rt = keep(convertToTexture(vec4(shafts(), 1), null, null, { type: THREE.HalfFloatType })); rt.setResolutionScale?.(.5); c = vec4(c.rgb.add(rt.rgb.mul(u.raysColor).mul(u.raysStrength)), 1) }
    if (o.bloom) { const b = keep(bloom(c, u.bloomStrength, u.bloomRadius, u.bloomThreshold)); b.smoothWidth.value = .4; c = vec4(c.rgb.add(b.rgb), 1) }
    if (o.lens) { const src = keep(convertToTexture(c)); c = vec4(o.lens(src, screenUV), 1) } // Fn(finished HDR picture, uv) -> vec3: glass in front of the camera
    if (o.extra) c = vec4(o.extra(c.rgb, { depth, viewZ, normal: normalAt }), 1)
    if (o.view === 'hdr') { this.pipeline.outputNode = c; this.pipeline.needsUpdate = true; return }
    let d = renderOutput(vec4(c.rgb.mul(u.exposure), 1), o.tone, renderer.outputColorSpace)
    if (o.sharpen && o.aa !== 'none') d = keep(sharpen(d, u.sharp))
    const final = Fn(() => { const uv = screenUV, x = d.rgb.toVar(); x.assign(mix(vec3(dot(x, vec3(.2126, .7152, .0722))), x, u.saturation)); x.assign(x.sub(.5).mul(u.contrast).add(.5).max(0)); x.assign(x.mul(u.tint).add(u.lift.mul(x.oneMinus()))); if (o.grade) x.assign(o.grade(x, uv)); x.mulAssign(length(uv.sub(.5).mul(vec2(1.1, 1))).smoothstep(.35, .95).mul(u.vignette).oneMinus()); x.addAssign(fract(sin(dot(screenCoordinate.xy.add(fract(uTime.mul(7.13)).mul(311)), vec2(12.9898, 78.233))).mul(43758.5453)).sub(.5).mul(u.grain)); return vec4(mix(x, vec3(0), u.fade), 1) })()
    const views = { final, depth: vec4(vec3(viewZ.negate().div(80)), 1), normal: vec4(nrm.rgb, 1), velocity: vec4(vel.xy.mul(20).add(.5), .5, 1), ao: o.ao ? vec4(vec3(this.aoNode.getTextureNode().r), 1) : final, noaa: renderOutput(vec4(color.rgb.mul(u.exposure), 1), o.tone, renderer.outputColorSpace), reflect: o.reflect ? vec4(this.reflectTex.rgb, 1) : final, ssr: o.ssr ? vec4(this.ssrNode.rgb.mul(this.ssrNode.a), 1) : final }
    this.pipeline.outputNode = views[o.view] ?? final; this.pipeline.needsUpdate = true
  }
  /** Puts the light shafts' source where the sun is on screen; strength fades when it is behind. */
  aimRays(dir, strength) { const v = this._v ??= new THREE.Vector3(); v.copy(dir).multiplyScalar(1000).add(this.camera.position).project(this.camera); const f = this.camera.getWorldDirection(this._f ??= new THREE.Vector3()).dot(dir); this.u.raysPos.value.set(v.x * .5 + .5, .5 - v.y * .5); this.u.raysStrength.value = strength * Math.max(0, Math.min(1, (f - .1) / .5)) }
  render() { this.pipeline.render() }
}
