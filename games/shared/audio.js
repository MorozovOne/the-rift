// Sound made by code: no files, no licences. Starts on the first user gesture, sleeps when the tab is hidden.
// Rules (docs/games/sound.md): no loops, no two identical takes, every sound has a place in the world.
import dsp from './dsp.worklet.js?url'
import { rng } from './noise.js'
const random = rng(Date.now() % 2147483647) // its own: takes are made between frames, and the game's seeded numbers must not depend on that
let ctx, noiseBuf, ready = false, tight = false; const later = [], level = { sfx: 1, ambience: 1, music: 1, ui: 1, voice: 1 }
// Two desks. A context with a worklet is computed on a thread that has to wait for others, so a shot could lose its beginning when rain and wind were being made in the same one.
// "main" has ready-made pieces only and runs on the device's own thread; "base" holds the endless sources and may be a little late.
let main, base; const desks = () => !main ? [] : base === main ? [main] : [main, base]
export const audio = { get ctx() { return ctx }, get bed() { return base?.ctx }, get master() { return main?.master }, get masters() { return desks().map(d => d.master) }, get ready() { return ready }, volume: .7, muted: false, level }
function desk(ctx) {
  const master = ctx.createGain(), buses = {}, rooms = {}; master.gain.value = audio.muted ? 0 : audio.volume; const lim = ctx.createDynamicsCompressor(); lim.threshold.value = -9; lim.ratio.value = 12; lim.attack.value = .002; lim.release.value = .18; const clip = ctx.createWaveShaper(); clip.curve = Float32Array.from({ length: 1025 }, (_, i) => { const x = (i - 512) / 512 * 2; return Math.abs(x) < .7 ? x : Math.sign(x) * (.7 + .29 * Math.tanh((Math.abs(x) - .7) / .29)) }); const half = ctx.createGain(); half.gain.value = .5; master.connect(lim).connect(half).connect(clip).connect(ctx.destination)
  const rev = ctx.createConvolver(), wet = ctx.createGain(); for (const k in level) { buses[k] = ctx.createGain(); buses[k].gain.value = level[k]; buses[k].connect(master); rooms[k] = ctx.createGain(); rooms[k].gain.value = level[k]; rooms[k].connect(rev) } rev.connect(wet).connect(master); return { ctx, master, lim, buses, rooms, rev, wet, lid: null }
}
/** Builds the graph. Tests pass one OfflineAudioContext: same sound, nothing is heard, and everything is on one desk. */
export async function openAudio(context, second = context) {
  ctx = context; main = desk(ctx); base = second === context ? main : desk(second)
  noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = random() * 2 - 1
  space(place0); await second.audioWorklet.addModule(dsp); ready = true; for (const f of later.splice(0)) f()
}
const wake = () => { if (!document.hidden) for (const d of desks()) if (!['running', 'closed'].includes(d.ctx.state)) d.ctx.resume().catch(() => { }) }
export function startAudio() { if (ctx) return wake(); openAudio(new AudioContext({ latencyHint: 'interactive' }), new AudioContext({ latencyHint: tight ? .02 : .06 })); watch() }
/** Sound can stop from outside: headphones come and go, the machine sleeps, a call takes the output. A context then stays suspended, or says "running" while its clock stands. Looks once a second and starts it again. */
function watch() { const seen = desks().map(d => ({ d, at: -1, still: 0 })); for (const d of desks()) d.ctx.onstatechange = () => { if (d.ctx.state !== 'running') setTimeout(wake, 200) }; navigator.mediaDevices?.addEventListener?.('devicechange', () => setTimeout(wake, 300))
  setInterval(() => { for (const q of seen) { const c = q.d.ctx, t = c.currentTime; q.still = !document.hidden && t === q.at ? q.still + 1 : 0; q.at = t; if (q.still > 1 && c.state === 'running') { q.still = 0; c.suspend().then(wake, wake) } } wake() }, 1000) }
if (typeof document !== 'undefined') { for (const e of ['pointerdown', 'keydown']) addEventListener(e, startAudio, { passive: true }); document.addEventListener('visibilitychange', () => { if (document.hidden) for (const d of desks()) d.ctx.suspend?.(); else wake() }) }
export const whenAudio = f => ready ? f() : later.push(f)
const all = (v, k = .05) => { for (const d of desks()) d.master.gain.setTargetAtTime(v, d.ctx.currentTime, k) }
export const setMuted = m => { audio.muted = m; all(m ? 0 : audio.volume) }
export const setVolume = v => { audio.volume = v; if (!audio.muted) all(v) }
/** Head under water: 0 air, 1 deep. The filter joins the chain on the first call, so games without water are untouched. */
export function muffle(k, glide = .06) { for (const d of desks()) { const { ctx, master } = d; if (!k && !d.lid) continue; if (!d.lid) { d.lid = [0, 1].map(() => { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 20000; f.Q.value = .5; return f }); master.disconnect(); master.connect(d.lid[0]).connect(d.lid[1]).connect(d.lim) } for (const f of d.lid) f.frequency.setTargetAtTime(20000 * (380 / 20000) ** Math.min(1, k), ctx.currentTime, glide) } }
let frozen = false; const glide = bus => { for (const d of desks()) for (const b of [d.buses[bus], d.rooms[bus]]) b.gain.setTargetAtTime(frozen && bus !== 'ui' ? 0 : level[bus], d.ctx.currentTime, .05) }
export const setLevel = (bus, v) => { level[bus] = v; glide(bus) }
/** The game stands still: everything but the interface goes quiet, endless sources keep their values and come back as they were. */
export const freeze = on => { if (on === frozen) return; frozen = on; for (const k in level) glide(k) }

// ---- the room around the listener: [seconds, first reflections ms, brightness, loudness]
const SPACES = { open: [.7, 60, .25, .08], forest: [1.3, 34, .3, .16], street: [2.1, 18, .5, .3], room: [.5, 5, .55, .28], hall: [3.4, 24, .4, .42], canyon: [2.8, 90, .35, .26] }; let place0 = 'street'
export function space(name) { place0 = name; if (!ctx) return; const [sec, first, bright, loud] = SPACES[name], sr = ctx.sampleRate, n0 = Math.ceil(sr * sec), chans = [0, 1].map(() => { const q = new Float32Array(n0); let lp = 0; for (let i = first / 1000 * sr | 0; i < q.length; i++) { const u = i / q.length, k = bright * (1 - u) ** 2 + .02; lp += ((random() * 2 - 1) - lp) * k; q[i] = lp * Math.exp(-u * 6.2) / Math.sqrt(k) } for (let n = 0; n < 9; n++) { const i = first / 1000 * sr * (1 + n * .7 + random()) | 0; if (i < q.length) q[i] += (random() < .5 ? -1 : 1) * (1 - n / 10) * 3 } return q })
  for (const d of desks()) { const ir = d.ctx.createBuffer(2, n0, d.ctx.sampleRate); chans.forEach((q, c) => ir.getChannelData(c).set(q)); d.rev.buffer = ir; d.wet.gain.setTargetAtTime(loud, d.ctx.currentTime, .3) } }

// ---- places
/** Call every frame with the camera (or the player's head). */
export function listen(cam) { for (const d of desks()) hear(d.ctx, cam) }
function hear(ctx, cam) { const l = ctx.listener, e = cam.matrixWorld.elements, t = ctx.currentTime, s = (p, v) => p.setTargetAtTime(v, t, .015); if (!l.positionX) { l.setPosition(e[12], e[13], e[14]); l.setOrientation(-e[8], -e[9], -e[10], e[4], e[5], e[6]); return } s(l.positionX, e[12]); s(l.positionY, e[13]); s(l.positionZ, e[14]); s(l.forwardX, -e[8]); s(l.forwardY, -e[9]); s(l.forwardZ, -e[10]); s(l.upX, e[4]); s(l.upY, e[5]); s(l.upZ, e[6]) }
const panner = ([x, y, z], { near = 2, rolloff = 1, far = 400, ears = true, desk = main } = {}) => new PannerNode(desk.ctx, { panningModel: ears ? 'HRTF' : 'equalpower', distanceModel: 'inverse', refDistance: near, rolloffFactor: rolloff, maxDistance: far, positionX: x, positionY: y, positionZ: z })
const spread = c => c * (.94 + random() * .12), dB = d => 10 ** (d / 20)
/** node -> (place) -> bus, with a send to the room. Returns the panner so a moving thing can carry its sound. */
const out = (node, { pan = 0, reverb = 0, at, near, rolloff, far, ears, desk = main, bus = 'sfx' } = {}) => { let p; if (at) p = panner(at, { near, rolloff, far, ears, desk }); else { p = desk.ctx.createStereoPanner(); p.pan.value = pan } node.connect(p).connect(desk.buses[bus]); if (reverb) { const g = desk.ctx.createGain(); g.gain.value = reverb; p.connect(g).connect(desk.rooms[bus]) } return p }
const mover = get => (x, y, z) => { const p = get(); if (!p?.positionX) return; const t = p.context?.currentTime ?? ctx.currentTime; p.positionX.setTargetAtTime(x, t, .02); p.positionY.setTargetAtTime(y, t, .02); p.positionZ.setTargetAtTime(z, t, .02) }

/**
 * A family of takes made by a generator from synth.js. Never the same take twice in a row; a take that was played is thrown away and made anew while idle.
 *   const step = sfx(foot('snow')); step({ at: [x, y, z], gain: .5, reverb: .2 })
 */
export function sfx(make, { takes = 5, vary = 1 } = {}) { const bag = []; let last = -1, busy = false; const idle = globalThis.requestIdleCallback ?? (f => setTimeout(f, 30)); const cook = i => { const d = make(ctx.sampleRate, random), b = ctx.createBuffer(1, d.length, ctx.sampleRate); b.copyToChannel(d, 0); bag[i] = b }; const fill = () => { if (busy) return; busy = true; idle(function one() { const i = Array.from({ length: takes }, (_, k) => k).find(k => !bag[k]); if (i == null) { busy = false; return } cook(i); idle(one) }) }; whenAudio(fill)
  return ({ gain = .5, rate = 1, delay = 0, ...o } = {}) => { if (!ready || ctx.state === 'suspended') return; const have = [...bag.keys()].filter(k => bag[k] && k !== last); let i = have.length ? have[random() * have.length | 0] : 0; if (!bag[i]) cook(i); const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = bag[i]; s.playbackRate.value = rate * (1 + (random() - .5) * .07 * vary); g.gain.value = gain * dB((random() - .5) * 3 * vary); s.connect(g); const p = out(g, o); s.start(ctx.currentTime + delay); s.onended = () => p.disconnect(); last = i; if (have.length > 1) { bag[i] = null; fill() } return p } }

/** Plays a ready buffer once, for spoken lines. radio: { low, high, drive } = a small loudspeaker. */
export function clip(buffer, { gain = .8, rate = 1, radio, ...o } = {}) {
  if (!ready) return null; const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = buffer; s.playbackRate.value = rate; g.gain.value = gain; let n = s
  if (radio) { const { low = 420, high = 2900, drive = 2 } = radio, f = (type, freq) => { const q = ctx.createBiquadFilter(); q.type = type; q.frequency.value = freq; q.Q.value = .8; n.connect(q); n = q }, w = ctx.createWaveShaper(); w.curve = Float32Array.from({ length: 513 }, (_, i) => Math.tanh((i - 256) / 256 * drive) / Math.tanh(drive)); f('highpass', low); f('highpass', low); n.connect(w); n = w; f('lowpass', high); f('lowpass', high) }
  n.connect(g); const p = out(g, o); let t0 = ctx.currentTime, run = 0, held = false; s.start(); s.onended = () => p.disconnect()
  return { move: mover(() => p), time: () => held ? run : run + (ctx.currentTime - t0) * rate, stop(fade = .05) { g.gain.setTargetAtTime(0, ctx.currentTime, fade / 2); try { s.stop(ctx.currentTime + fade * 3) } catch { /* it has ended */ } }, hold(on) { if (on === held) return; if (on) run += (ctx.currentTime - t0) * rate; else t0 = ctx.currentTime; held = on; s.playbackRate.setValueAtTime(on ? 0 : rate, ctx.currentTime) } }
}

// ---- endless sources (dsp.worklet.js). gain() and set() glide; move() carries the sound with its thing.
function endless(name, params, { gain = 0, type, freq = 1000, q = .7, ...o } = {}, options) { let n, f, g, p; const want = { gain, freq, ...params };
  let on = true, timer = 0; const last = () => p, rest = () => { clearTimeout(timer); if (want.gain > 0) { if (!on && g) { g.connect(last()); on = true } } else if (on) timer = setTimeout(() => { if (g?.disconnect && want.gain <= 0) { g.disconnect(); on = false } }, 2500) } // a silent source costs nothing: it leaves the graph until it is wanted
  whenAudio(() => { const ctx = base.ctx; n = new AudioWorkletNode(ctx, name, { numberOfInputs: 0, outputChannelCount: [2], ...options }); for (const k in params) n.parameters.get(k).value = want[k]; g = ctx.createGain(); g.gain.value = want.gain; if (type) { f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = want.freq; f.Q.value = q; n.connect(f).connect(g) } else n.connect(g); p = out(g, { bus: 'ambience', ears: false, ...o, desk: base }); rest() });
  const to = (a, v, k) => a?.setTargetAtTime(v, base.ctx.currentTime, k)
  return { gain: (v, k = .2) => { const was = want.gain > 0; want.gain = v; to(g?.gain, v, k); if (was !== v > 0) rest() }, freq: (v, k = .2) => { want.freq = v; to(f?.frequency, v, k) }, set: (key, v, k = .05) => { want[key] = v; to(n?.parameters.get(key), v, k) }, move: mover(() => p), stop: () => { clearTimeout(timer); g?.disconnect(); n?.disconnect() } } }
/** Wind, rain far away, rivers, hum, roar. color 0 white 1 pink 2 brown; gust 0..1 lets it breathe on its own. */
export const noise = ({ color = 1, gust = 0, speed = .4, ...o } = {}) => endless('noise', { color, gust, speed }, o)
/** Drops, crackles, pebbles, leaves: separate events, rate per second. */
export const grains = ({ rate = 0, low = 800, high = 4000, decay = .012, tone = .5, rare = 2, ...o } = {}) => endless('grains', { rate, low, high, decay, tone, rare }, o)
/** One tyre. drive({ slip 0..1, at, pitch, rough }) every frame; pitch near 450 for a wide road tyre, lower when heavy or wet. */
export function squeal({ gain = .5, near = 2.2, reverb = .25, ...o } = {}) { const s = endless('squeal', { slip: 0, pitch: 450, roll: 55, rough: .5 }, { gain, near, reverb, at: [0, 0, 0], bus: 'sfx', ...o }); return { ...s, drive({ slip, pitch, roll, rough, at }) { s.set('slip', slip, .03); if (pitch) s.set('pitch', pitch, .06); if (roll != null) s.set('roll', roll, .06); if (rough != null) s.set('rough', rough, .1); if (at) s.move(...at) } } }
/** Rain around the listener. set(0..1): from a quiet bed with separate drops to a downpour where drops merge and the low end wakes up. cover: how much the listener is under a roof. */
export function rain({ gain = 1 } = {}) { const bed = noise({ color: .92, gust: .25, speed: .25, type: 'highpass', freq: 110 }), body = noise({ color: 1.35, gust: .35, speed: .5, type: 'bandpass', freq: 210, q: .5 }), fine = grains({ low: 1600, high: 11000, decay: .0022, tone: .35, rare: 2 }), drops = grains({ low: 500, high: 5200, decay: .007, tone: .55, rare: 3, reverb: .1 }); return { set(v, cover = 0, k = .4) { const a = v * v, c = 1 - cover * .75; bed.gain(gain * (v ? .012 + .22 * a : 0) * c, k); body.gain(gain * .5 * a * c, k); fine.gain(gain * (.05 + .3 * v) * c * (v > 0), k); fine.set('rate', 30 * v + 1500 * a * v, k); drops.gain(gain * (.5 + .25 * v) * (v > 0), k); drops.set('rate', v ? 3 + 40 * a : 0, k) }, stop() { for (const s of [bed, body, fine, drops]) s.stop() } } }
/** Straight-six with two turbos. Three places on the car: bay, tail, turbo. drive({ rpm, load, bay: [x,y,z], tail: [x,y,z] }) every frame. */
export function engine({ gain = 1 } = {}) { let n; const g = {}, p = {}; let on = 1; tight = true; whenAudio(() => { const ctx = base.ctx; n = new AudioWorkletNode(ctx, 'engine', { numberOfInputs: 0, numberOfOutputs: 3, outputChannelCount: [1, 1, 1] }); [['bay', .5, 1.6], ['tail', 1, 2.4], ['turbo', .5, 1.4]].forEach(([k, v, near], i) => { g[k] = ctx.createGain(); g[k].gain.value = v * gain; n.connect(g[k], i); p[k] = out(g[k], { at: [0, 0, 0], near, reverb: k === 'tail' ? .5 : .15, desk: base }) }) })
  return { drive({ rpm, load, bay, tail }) { if (!n) return; const t = base.ctx.currentTime; n.parameters.get('rpm').setTargetAtTime(rpm, t, .02); n.parameters.get('load').setTargetAtTime(load, t, .02); if (bay) { mover(() => p.bay)(...bay); mover(() => p.turbo)(...bay) } if (tail) mover(() => p.tail)(...tail) }, mix: (k, v) => g[k]?.gain.setTargetAtTime(v * gain, base.ctx.currentTime, .1), run: v => { on = v; n?.parameters.get('on').setTargetAtTime(v, base.ctx.currentTime, .1) } } }

// ---- quick one-offs, kept from the first version; each call now differs a little
export function burst({ freq = 1000, to = freq, q = 1, type = 'bandpass', attack = .002, decay = .15, gain = .5, rate = 1, delay = 0, ...o } = {}) { if (!ready) return; const t = ctx.currentTime + delay, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(), k = spread(1); decay *= .85 + random() * .3; gain *= dB((random() - .5) * 2.4); s.buffer = noiseBuf; s.playbackRate.value = rate; f.type = type; f.Q.value = q; f.frequency.setValueAtTime(freq * k, t); f.frequency.exponentialRampToValueAtTime(Math.max(20, to * k), t + attack + decay); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + attack); g.gain.exponentialRampToValueAtTime(.0001, t + attack + decay); s.connect(f).connect(g); out(g, o); s.start(t, random() * 2); s.stop(t + attack + decay + .05) }
export function tone({ freq = 440, to = freq, type = 'sine', attack = .005, decay = .3, gain = .3, delay = 0, ...o } = {}) { if (!ready) return; const t = ctx.currentTime + delay, s = ctx.createOscillator(), g = ctx.createGain(); s.type = type; s.frequency.setValueAtTime(freq, t); s.frequency.exponentialRampToValueAtTime(Math.max(1, to), t + attack + decay); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + attack); g.gain.exponentialRampToValueAtTime(.0001, t + attack + decay); s.connect(g); out(g, o); s.start(t); s.stop(t + attack + decay + .05) }
/** First version's filtered noise; it no longer loops. */
export const bed = ({ freq = 800, q = .5, type = 'lowpass', gain = 0 } = {}) => noise({ color: 0, gust: .12, speed: .5, freq, q, type, gain })
