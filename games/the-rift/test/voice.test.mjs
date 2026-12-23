// node --test games/the-rift/test/voice.test.mjs : a voice fades as in life
import test from 'node:test'; import assert from 'node:assert/strict'; globalThis.location ??= { search: '', protocol: 'http:', hostname: 'x', host: 'x' }
const { heard, FAR } = await import('../voice.js')
test('farther is quieter and duller, never louder; silence beyond the end', () => { let p = heard(0); assert.equal(p.gain, 1); for (let d = 1; d <= FAR; d++) { const h = heard(d); assert.ok(h.gain <= p.gain + 1e-9 && h.low <= p.low + 1e-9, 'at ' + d); p = h } assert.equal(heard(FAR + 1).gain, 0); assert.ok(heard(3).gain > .99); assert.ok(Math.abs(heard(24).gain / heard(12).gain - .5) < .01) })
test('a wall muffles', () => { const a = heard(10), b = heard(10, true); assert.ok(b.gain < a.gain && b.low < a.low * .5) })
