// Endless sources computed sample by sample on the audio thread. Nothing here is a loop, so nothing repeats.
let seed = 0x9e3779b9 ^ (currentTime * 1e6) ^ (Math.random() * 2 ** 32)
const rnd = () => { seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5; return (seed >>> 0) / 4294967296 }
const P = (name, defaultValue, minValue = 0, maxValue = 1e5) => ({ name, defaultValue, minValue, maxValue, automationRate: 'k-rate' })

/** Noise with a colour (0 white, 1 pink, 2 brown) that breathes: "gust" is a slow random walk of loudness. Two independent channels. */
class Noise extends AudioWorkletProcessor {
  static get parameterDescriptors() { return [P('color', 1, 0, 2), P('gust', 0, 0, 1), P('speed', .4, .01, 20)] }
  constructor() { super(); this.c = [0, 1].map(() => ({ a: 0, b: 0, d: 0, br: 0 })); this.g = [1, 1]; this.to = [1, 1]; this.n = 0 }
  process(_, [o], p) {
    const col = p.color[0], gust = p.gust[0], N = o[0].length
    if ((this.n -= N) <= 0) { this.n = sampleRate / p.speed[0] * (.35 + rnd() * 1.3); const m = Math.pow(rnd(), 1.5) * 1.9; this.to = [m * (.8 + rnd() * .4), m * (.8 + rnd() * .4)] }
    const k = 1 - Math.exp(-p.speed[0] * 2.2 * N / sampleRate)
    for (let c = 0; c < o.length; c++) { const s = this.c[c & 1], out = o[c], g0 = this.g[c & 1], g1 = this.g[c & 1] += (this.to[c & 1] - g0) * k
      for (let i = 0; i < N; i++) { const w = rnd() * 2 - 1; s.a = .99765 * s.a + w * .099; s.b = .963 * s.b + w * .2965; s.d = .57 * s.d + w * 1.0527; const pink = (s.a + s.b + s.d + w * .1848) * .22; s.br = .9965 * s.br + w * .084; const v = col < 1 ? w * .5 * (1 - col) + pink * col : pink * (2 - col) + s.br * (col - 1); out[i] = v * (1 - gust + gust * (g0 + (g1 - g0) * i / N)) } }
    return true } }

/** Separate small events at random moments: drops, crackles, pebbles, leaves. Each has its own pitch, length, strength and side. */
class Grains extends AudioWorkletProcessor {
  static get parameterDescriptors() { return [P('rate', 0, 0, 4000), P('low', 800, 20, 18000), P('high', 4000, 20, 18000), P('decay', .012, .0005, 1), P('tone', .5, 0, 1), P('rare', 2, 0, 8)] }
  constructor() { super(); this.v = Array.from({ length: 40 }, () => ({ e: 0, k: 0, s1: 0, s2: 0, c: 0, l: 0, r: 0, t: 0 })); this.i = 0 }
  process(_, [o], p) {
    const N = o[0].length, L = o[0], R = o[1] ?? o[0], pr = p.rate[0] / sampleRate, lo = Math.log(p.low[0]), hi = Math.log(Math.max(p.low[0] + 1, p.high[0]))
    for (let i = 0; i < N; i++) if (rnd() < pr) { const v = this.v[this.i = (this.i + 1) % 40], f = Math.min(Math.exp(lo + (hi - lo) * rnd()), sampleRate * .45), a = Math.pow(rnd(), p.rare[0]) * (.5 + rnd() * .5), w = 6.28318 * f / sampleRate, side = rnd(); v.e = a; v.k = Math.exp(-1 / (sampleRate * p.decay[0] * (.4 + rnd() * 1.4))); v.c = 2 * Math.cos(w); v.s1 = 0; v.s2 = -Math.sin(w); v.l = Math.sqrt(1 - side); v.r = Math.sqrt(side); v.t = p.tone[0]; v.at = i }
    for (const v of this.v) if (v.e > 1e-4) { for (let i = v.at | 0; i < N; i++) { const s = v.c * v.s1 - v.s2; v.s2 = v.s1; v.s1 = s; const x = v.e * (s * v.t + (rnd() * 2 - 1) * (1 - v.t)); v.e *= v.k; L[i] += x * v.l; if (R !== L) R[i] += x * v.r } v.at = 0 } else v.e = 0
    return true } }

const pipe = (metres, reflect, damp) => { const n = Math.max(2, Math.round(metres * 2 / 460 * sampleRate)), b = new Float32Array(n); let i = 0, lp = 0; return x => { const y = b[i]; lp += (y - lp) * damp; b[i] = x + lp * reflect; i = (i + 1) % n; return y } } // hot gas carries sound at ~460 m/s
/**
 * Straight-six, four-stroke, two turbos. Every cylinder fires on its own: strength and timing differ a little each cycle.
 * Outputs are places on the car: 0 engine bay (intake, valves, injectors), 1 tailpipes, 2 turbos.
 */
class Engine extends AudioWorkletProcessor {
  static get parameterDescriptors() { return [P('rpm', 900, 0, 9000), P('load', 0, 0, 1), P('on', 1, 0, 1)] }
  constructor() { super(); this.ph = 0; this.cyl = [0, 4, 2, 5, 1, 3].map((id, i) => ({ id, x: i / 6, a: 1, own: 1 + .85 * Math.cos(2.0944 * i + .4) + .34 * Math.cos(1.0472 * i + 1.1), n: 0 })); this.rpm = 900; this.load = 0; this.wob = 0; this.wt = 0; this.boost = 0; this.pop = 0; this.over = 0
    this.exA = pipe(.82, -.36, .4); this.exB = pipe(1.34, -.34, .4); this.mid = pipe(2.3, .42, .3); this.tail = pipe(.62, -.45, .5); this.inl = pipe(.44, -.55, .6); this.lp = [0, 0, 0]; this.hp = 0; this.hpi = 0; this.tw = 0; this.bov = 0; this.tick = 0; this.tp = 0 }
  process(_, outs, p) {
    const [bay, ex, tb] = outs.map(o => o[0]), N = bay.length, dt = 1 / sampleRate, on = p.on[0], R = p.rpm[0], Lw = p.load[0], was = this.load
    for (let i = 0; i < N; i++) {
      this.rpm += (R - this.rpm) * 25 * dt; this.load += (Lw - this.load) * 30 * dt; this.wob += (this.wt - this.wob) * 9 * dt; if (rnd() < 14 * dt) this.wt = (rnd() - .5) * (.012 + .05 * Math.max(0, 1 - this.rpm / 2500)); const rpm = Math.max(1, this.rpm * (1 + this.wob)), load = this.load, hz = rpm / 120; this.ph += hz * dt; if (this.ph >= 1) this.ph -= 1
      let a = 0, b = 0, intake = 0; const idle = Math.max(0, 1 - (rpm - 800) / 2200)
      for (const c of this.cyl) { c.x += hz * dt; if (c.x >= 1) { c.x -= 1; c.x += (rnd() - .5) * (.0022 + .006 * idle); c.a = c.own * (1 - rnd() * (.17 + .16 * idle)); this.tick = .5 + rnd() * .5 }
        const x = c.x < 0 ? 0 : c.x, s = x * 720 / 190; if (s < 1) { const e = s < .1 ? s / .1 : Math.exp(-(s - .1) * 4.6), v = c.a * e * (.16 + .84 * load) * (1 + (rnd() - .5) * (.35 + .5 * load)); if (c.id < 3) a += v; else b += v } // blow-down pulse and its hiss
        const q = (x + .5) % 1 * 720 / 210; if (q < 1) intake -= Math.sin(q * Math.PI) * c.a * (.2 + .8 * load) }
      // overrun: unburnt fuel goes off in the hot pipes
      this.over = load < .08 && rpm > 3200 ? Math.min(1, this.over + dt * 6) : Math.max(0, this.over - dt * 4); if (this.over > .5 && rnd() < dt * 9 * (rpm - 3000) / 4000) this.pop = .5 + rnd() * 1.1; this.pop *= 1 - dt * (170 + rnd() * 120)
      const bang = this.pop > .02 ? this.pop * (rnd() * 2 - 1) : 0, m = this.exA(a + bang * .6) + this.exB(b + bang * .5), mu = this.mid(m), raw = m * .55 + mu * .8; let y = this.tail(raw) + raw * .4
      const open = 430 + rpm * .05 + load * load * (800 + rpm * .28), k = 1 - Math.exp(-6.283 * open * dt); this.lp[0] += (y - this.lp[0]) * k; this.lp[1] += (this.lp[0] - this.lp[1]) * k; y = this.lp[1]; this.hp += (y - this.hp) * 6.283 * 28 * dt; y -= this.hp; y += (rnd() * 2 - 1) * (.0012 + .012 * load * rpm / 7200) * (1 + 3 * Math.abs(y)); ex[i] = Math.tanh(y * (1.1 + load * 1.6)) * (.36 + .5 * load + .1 * rpm / 7200) * on
      // engine bay
      const inn = this.inl(intake + (rnd() - .5) * .25 * load); this.hpi += (inn - this.hpi) * 6.283 * 90 * dt; this.tick *= 1 - dt * 900; this.tp += 6.283 * (2900 + 500 * this.tick) * dt; const mech = this.tick * Math.sin(this.tp) * (.05 + .09 * idle) + (rnd() - .5) * .028 * rpm / 7200 + Math.sin(this.ph * 6.283 * 38) * .012 * rpm / 7200; bay[i] = Math.tanh((inn - this.hpi) * .42 * (.3 + load) + mech) * on
      // turbos: spin up behind the throttle, whistle, dump pressure when it shuts
      const want = load * Math.min(1, Math.max(0, rpm - 1500) / 2600); this.boost += (want - this.boost) * dt * (want > this.boost ? 1.9 : 3.2); if (was > .45 && Lw < .1 && this.boost > .45 && this.bov < .05) this.bov = this.boost; this.bov *= 1 - dt * 5.5; this.tw += 6.283 * (2400 + 7800 * this.boost + Math.sin(this.ph * 6.283) * 25) * dt; this.lp[2] += ((rnd() * 2 - 1) - this.lp[2]) * (.12 + .3 * this.bov); tb[i] = (Math.sin(this.tw) * .035 * this.boost ** 2 + this.lp[2] * (this.boost ** 2 * .1 + this.bov * .55)) * on
    }
    for (const o of outs) for (let c = 1; c < o.length; c++) o[c].set(o[0]); return true } }
/** Rubber sliding on asphalt: it grips and lets go hundreds of times a second. One singing tone that climbs as the slide builds, bands from the turning wheel beside it, a shiver of about ten a second, and tearing noise. */
class Squeal extends AudioWorkletProcessor {
  static get parameterDescriptors() { return [P('slip', 0, 0, 1), P('pitch', 450, 80, 1600), P('roll', 55, 0, 200), P('rough', .5, 0, 1)] }
  constructor() { super(); this.f = 140; this.e = 0; this.p = 0; this.w = 0; this.q = 0; this.sh = 10; this.d = 0; this.dt = 0; this.lo = this.ba = this.l2 = 0; this.k = 1 }
  process(_, [o], p) { const slip = p.slip[0], top = p.pitch[0], roll = p.roll[0], rough = p.rough[0], N = o[0].length, dt = 1 / sampleRate
    if (rnd() < N * dt * 5) { this.dt = (rnd() - .5) * .07; this.sh = 8.5 + rnd() * 4 }
    for (let i = 0; i < N; i++) { const up = slip > this.e; this.e += (slip - this.e) * dt * (up ? 9 : 6); this.d += (this.dt - this.d) * dt * 6; const want = top * (.3 + .7 * Math.sqrt(this.e)) * (1 + this.d); this.f += (want - this.f) * dt * (up ? 7 : 5)
      this.w += 6.283 * this.sh * dt; this.q += 6.283 * roll * dt; const n = rnd() * 2 - 1; this.k += (n - this.k) * .02; this.p += 6.283 * this.f * (1 + this.k * .09) * dt; if (this.p > 6.283) { this.p -= 6.283; }
      const am = 1 + .2 * Math.sin(this.w) + .16 * Math.sin(this.q) + .1 * this.k * 6, s = Math.sin(this.p + .16 * Math.sin(this.q)) + .42 * Math.sin(this.p * 2 + .7) + .13 * Math.sin(this.p * 3) + .06 * Math.sin(this.p * 5), tear = n * (.6 + .4 * Math.abs(Math.sin(this.p * .5)))
      const g = 2 * Math.sin(3.1416 * 1500 * dt), hi = tear - this.lo - 1.6 * this.ba; this.ba += g * hi; this.lo += g * this.ba; this.l2 += (tear - this.l2) * .55
      const v = this.e * (Math.tanh(s * am * 1.1) * .34 * Math.min(1, this.e * 1.6) + (this.ba * .8 + this.l2 * .13) * (.35 + rough * .9) * am); for (let c = 0; c < o.length; c++) o[c][i] = v }
    return true } }
registerProcessor('squeal', Squeal); registerProcessor('noise', Noise); registerProcessor('grains', Grains); registerProcessor('engine', Engine)
