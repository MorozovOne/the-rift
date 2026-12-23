// Screen-space reflections for smooth surfaces of any kind: wet asphalt, puddles, ice, paint. Weighted by Fresnel, so rain on a road looks right.
// Returns vec4(colour * a, a): put over the picture as c * (1 - a) + rgb. Where the ray finds nothing, the sky from the environment map stays.
import { uniform, vec2, vec3, vec4, float, Fn, If, Loop, Break, int, screenUV, screenCoordinate, interleavedGradientNoise, getViewPosition, getScreenPosition, perspectiveDepthToViewZ, normalize, reflect, dot, mix, smoothstep, max, min, abs, fract, step } from 'three/tsl'
import { uTime } from './core.js'
export function reflections({ color, depth, normalAt, surface, camera, steps = 26, reach = 150, maxRough = .55 }) {
  const pm = uniform(camera.projectionMatrix), pi = uniform(camera.projectionMatrixInverse), near = uniform(camera.near), far = uniform(camera.far), zAt = q => perspectiveDepthToViewZ(depth.sample(q).r, near, far)
  return Fn(() => {
    const out = vec4(0).toVar(), s = surface.sample(screenUV).toVar(), d = depth.sample(screenUV).r.toVar()
    If(s.g.lessThan(maxRough).and(d.lessThan(.999999)), () => {
      const P = getViewPosition(screenUV, d, pi).toVar(), N = normalize(normalAt.sample(screenUV).xyz).toVar(), V = normalize(P).toVar(), j = fract(interleavedGradientNoise(screenCoordinate.xy).add(uTime.mul(37.7))).toVar(), j2 = fract(j.mul(7.31).add(uTime.mul(13.1)))
      const R = normalize(reflect(V, normalize(N.add(vec3(j.sub(.5), j2.sub(.5), 0).mul(s.g.mul(s.g).mul(.55)))))).toVar(), fr = dot(N, V.negate()).clamp(0, 1).oneMinus().pow(5), F = mix(mix(float(.04), float(.85), s.r), float(1), fr.mul(s.g.oneMinus()))
      If(F.greaterThan(.02), () => {
        const from = P.add(N.mul(P.z.negate().mul(.0025).add(.015))).toVar(), a = float(0).toVar(), b = float(0).toVar(), hit = float(0).toVar(), k = float(reach).pow(1 / steps)
        Loop({ start: int(0), end: int(steps), type: 'int', condition: '<' }, ({ i }) => {
          const t = float(k).pow(float(i).add(j)).sub(1).add(.05).add(float(i).mul(.03)).toVar(), q = from.add(R.mul(t)).toVar(); If(q.z.greaterThan(near.negate()), () => { Break() })
          const uvq = getScreenPosition(q, pm).toVar(); If(uvq.x.lessThan(0).or(uvq.x.greaterThan(1)).or(uvq.y.lessThan(0)).or(uvq.y.greaterThan(1)), () => { Break() })
          const over = zAt(uvq).sub(q.z).toVar(); If(over.greaterThan(0).and(over.lessThan(t.sub(b).mul(1.6).add(.25))), () => { a.assign(b); b.assign(t); hit.assign(1); Break() }); b.assign(t)
        })
        If(hit.greaterThan(.5), () => {
          Loop({ start: int(0), end: int(5), type: 'int', condition: '<' }, () => { const m = a.add(b).mul(.5).toVar(), q = from.add(R.mul(m)).toVar(), inside = step(q.z, zAt(getScreenPosition(q, pm))); a.assign(mix(m, a, inside)); b.assign(mix(b, m, inside)) })
          const uvq = getScreenPosition(from.add(R.mul(b)), pm).toVar(), e = min(uvq, uvq.oneMinus()), edge = smoothstep(0, .08, e.x).mul(smoothstep(0, .06, e.y)), w = F.mul(edge).mul(smoothstep(maxRough, .12, s.g)).mul(smoothstep(reach, reach * .5, b)).clamp(0, 1); out.assign(vec4(color.sample(uvq).rgb.clamp(0, 12).mul(w), w))
        })
      })
    }); return out
  })()
}
