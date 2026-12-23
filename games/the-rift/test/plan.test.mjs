// node games/the-rift/test/plan.test.mjs : what plan 2 of the city adds: the old plan is its beginning, nothing new stands in the old, and all of it stands by itself
import test from 'node:test'; import assert from 'node:assert/strict'; import R from '@dimforge/rapier3d-compat'
import { Matter } from '../matter.js'; import { raise, DISTRICT, X, city, SPOTS5 } from '../worlds.js'; import { rng } from '../../shared/noise.js'
await R.init(); const X0 = X(DISTRICT), make = plan => { city.plan = plan; const m = new Matter(R, { rand: rng(4) }); raise(m, DISTRICT - 2); city.plan = 2; return m }
const lohi = (m, p) => { const P = p.faces.flatMap(f => f.p.map(q => m.out(p, q))); return [0, 1, 2].map(i => [Math.min(...P.map(q => q[i])), Math.max(...P.map(q => q[i]))]) }
test('plan 2 begins with plan 1, stands free of it and does not fall', () => {
  const a = [...make(1).pieces], m = make(2), b = [...m.pieces], n = a.length; a.forEach((p, i) => { assert.equal(b[i].id, p.id); assert.deepEqual(b[i].at, p.at) }); console.log('pieces', n, '→', b.length)
  const B = b.map(p => lohi(m, p)), bad = []; for (let i = n; i < b.length; i++) for (let j = 0; j < n; j++) { if (b[j].floor) continue; const d = [0, 1, 2].map(k => Math.min(B[i][k][1], B[j][k][1]) - Math.max(B[i][k][0], B[j][k][0])); if (Math.min(...d) > .06) bad.push([b[i].look, b[i].at.map((x, k) => +(k ? x : x - X0).toFixed(1)), 'in', b[j].look, b[j].at.map((x, k) => +(k ? x : x - X0).toFixed(1))].join(' ')) } console.log(bad.join('\n'))
  const near = SPOTS5.filter(s => B.slice(n).some(q => q[0][0] - X0 < s[0] + .8 && q[0][1] - X0 > s[0] - .8 && q[2][0] < s[2] + .8 && q[2][1] > s[2] - .8 && q[1][0] < 2.5)); assert.equal(near.length, 0, 'somebody would be born inside'); assert.equal(bad.length, 0)
  m.settle(); console.log('AT ONCE ' + b.slice(n).filter(p => !p.fixed).map(p => p.look + p.at.map((x, k) => (k ? x : x - X0).toFixed(1))).join(' | ')); for (let i = 0; i < 180; i++) m.step(1 / 60); const fell = b.slice(n).filter(p => p.gone || !p.fixed); console.log(fell.map(p => p.look + p.at.map((x, k) => (k ? x : x - X0).toFixed(1))).join('\n')); assert.equal(fell.length, 0, 'fell')
})
