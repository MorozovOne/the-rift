// Voices of a room. They go straight from computer to computer. A pair that cannot connect (strict networks, some phones and VPNs) hears each other the way round:
// small packets through the room server, which passes them on and keeps nothing.
// The microphone is asked for only when the player turns it on. Everyone can listen without one.
import { STUN } from './net.js'
export const MODES = ['off', 'hold', 'open']
/** As in life: the farther, the quieter and duller, a wall between muffles, and nobody is heard across the whole city. But words must be understood over a fight: full voice up to 8 m, about half at 20, a quarter at 50. → loudness 0…1, brightness in Hz */
export const FAR = 120, heard = (d, wall = false) => { const k = Math.max(0, 1 - Math.max(0, d - FAR * .5) / (FAR * .5)); return { gain: Math.min(1, 8 / Math.max(8, d)) ** .75 * k * k * (3 - 2 * k) * (wall ? .7 : 1), low: (16000 * Math.exp(-d / 40) + 2200) * (wall ? .5 : 1) } }
/** The way round: 20 ms of sound in one packet, at 48 kHz; how long it waits so that the next one is in time (it starts with the least, grows when packets come late, and shrinks again); how much may gather before some is left out. */
const RATE = 48000, STEP = 960, HUSH = .003, WAIT = [.045, .2], MOST = .3, OPUS = { codec: 'opus', sampleRate: RATE, numberOfChannels: 1 }
const TAP = `registerProcessor('tap', class extends AudioWorkletProcessor { constructor() { super(); this.o = new Float32Array(${STEP}); this.n = 0; this.at = 0; this.last = 0 } process([[a]]) { if (a) { const s = sampleRate / ${RATE}; while (this.at < a.length) { const i = Math.floor(this.at), f = this.at - i, x = i ? a[i - 1] : this.last; this.o[this.n++] = x + (a[i] - x) * f; if (this.n === ${STEP}) { this.port.postMessage(this.o.slice()); this.n = 0 } this.at += s } this.at -= a.length; this.last = a[a.length - 1] } return true } })`
const pack = b => btoa(String.fromCharCode(...b)), unpack = s => Uint8Array.from(atob(s), c => c.charCodeAt(0))
/** Without a coder in the browser: every third sample in one byte, as in a telephone. */
const small = f => { const o = new Uint8Array(f.length / 3); for (let i = 0; i < o.length; i++) { const x = Math.max(-1, Math.min(1, (f[i * 3] + f[i * 3 + 1] + f[i * 3 + 2]) / 3)); o[i] = 128 + Math.sign(x) * Math.round(127 * Math.log1p(255 * Math.abs(x)) / Math.log(256)) } return o }, large = b => { const f = new Float32Array(b.length); for (let i = 0; i < b.length; i++) { const x = (b[i] - 128) / 127; f[i] = Math.sign(x) * (256 ** Math.abs(x) - 1) / 255 } return f }
export class Voice {
  /** say(o, to): a message to one player through the room. late(id): bytes that still wait for this player. */
  constructor(say, late = () => 0) { this.say = say; this.late = late; this.quietFor = 99; this.id = 0; this.peers = new Map(); this.mode = 'off'; this.track = null; this.held = false; this.volume = 1; this.muted = new Set(); this.self = null; this.t = 0 }
  /** A page may sound only after a click: called from the buttons. */
  wake() { this.ctx ??= new AudioContext(); if (this.ctx.state === 'suspended') this.ctx.resume(); return this.ctx }
  enter(id) { this.id = id }
  meet(id) { if (this.peers.has(id) || typeof RTCPeerConnection === 'undefined') return; this.peers.set(id, this.link(id)) }
  link(id) {
    const pc = new RTCPeerConnection({ iceServers: STUN ? [{ urls: STUN }] : [], bundlePolicy: 'max-bundle' }), p = { pc, early: [], level: 0, gain: null, tries: 0 }; pc.onicecandidate = e => { if (e.candidate) this.say({ k: 'rtc', ice: e.candidate.toJSON() }, id) }
    pc.ontrack = e => { try { e.receiver.jitterBufferTarget = 20 } catch { /* an older browser waits as it likes */ } const c = this.wake(), s = new MediaStream([e.track]); p.el = new Audio(); p.el.srcObject = s; p.el.muted = true; p.el.play().catch(() => { }) /* Chrome feeds the graph only while an element holds the stream */; c.createMediaStreamSource(s).connect(this.chain(id, p)) }
    pc.onconnectionstatechange = () => { if (pc.connectionState === 'failed' && this.id < id && p.tries++ < 3) { pc.restartIce(); this.offer(id, p) } }
    // the smaller number calls, the other answers: two calls can never cross
    if (this.id < id) { const t = pc.addTransceiver('audio', { direction: 'sendrecv' }); p.out = t.sender; p.out.replaceTrack(this.track); this.offer(id, p) } return p
  }
  /** What a voice goes through on its way to the speakers; both ways lead here. Quiet microphones are lifted, loud ones held. */
  chain(id, p) { if (p.in) return p.in; const c = this.wake(); p.in = c.createGain(); const even = c.createDynamicsCompressor(); even.threshold.value = -32; even.ratio.value = 5; even.attack.value = .004; even.release.value = .2; p.ear = c.createAnalyser(); p.ear.fftSize = 512; p.gain = c.createGain(); p.pan = c.createStereoPanner(); p.air = c.createBiquadFilter(); p.air.type = 'lowpass'; p.air.Q.value = .3; p.air.frequency.value = 20000; p.in.connect(p.ear); p.in.connect(even).connect(p.air).connect(p.gain).connect(p.pan).connect(c.destination); this.level(id); return p.in }
  // ---- the way round ----
  /** Who does not hear us straight. */
  far() { return [...this.peers].filter(([, p]) => p.pc.connectionState !== 'connected').map(([id]) => id) }
  /** 'straight' or 'server': how the voice of this player comes. */
  way(id) { const p = this.peers.get(id); return !p ? '' : p.pc.connectionState === 'connected' ? 'straight' : 'server' }
  /** The sound of our microphone in packets. Runs while the microphone is on; it codes and sends only if somebody needs it. */
  async tap(from) {
    const c = this.ctx; try { await (c.tapped ??= c.audioWorklet.addModule(URL.createObjectURL(new Blob([TAP], { type: 'text/javascript' })))) } catch (e) { return console.info('voice', e.message) } if (this.self?.from !== from) return
    const n = new AudioWorkletNode(c, 'tap', { numberOfInputs: 1, numberOfOutputs: 1, channelCount: 1, channelCountMode: 'explicit' }), none = c.createGain(); none.gain.value = 0; from.connect(n).connect(none).connect(c.destination) /* without a way to the end it would not run */; this.self.tap = n; n.port.onmessage = e => { if (this.self?.tap === n) this.packet(e.data) }
  }
  packet(f) {
    let s = 0; for (const x of f) s += x * x; this.quietFor = Math.sqrt(s / f.length) > HUSH ? 0 : this.quietFor + 1; if (!this.track?.enabled || this.quietFor > 24) return; if (!this.far().length) return
    if (this.coder === undefined && globalThis.AudioEncoder) { this.coder = null; const E = new AudioEncoder({ output: k => { const b = new Uint8Array(k.byteLength); k.copyTo(b); this.send(1, b) }, error: () => { this.coder = null } }); try { E.configure({ ...OPUS, bitrate: 28000 }); this.coder = E; this.time = 0 } catch { /* the simple way */ } }
    if (!this.coder) return this.send(0, small(f)); if (this.coder.encodeQueueSize > 12) return; const d = new AudioData({ format: 'f32', sampleRate: RATE, numberOfFrames: f.length, numberOfChannels: 1, timestamp: this.time, data: f }); this.time += f.length / RATE * 1e6; try { this.coder.encode(d) } catch { this.coder = null } d.close()
  }
  send(c, b) { let o; for (const id of this.far()) if (this.late(id) < 48e3) this.say(o ??= { k: 'air', c, b: pack(b) }, id) }
  /** A packet from another player. */
  air_(id, o) {
    const p = this.peers.get(id); if (!p || !this.ctx || typeof o.b !== 'string' || o.b.length > 4000 || this.muted.has(id)) return; let b; try { b = unpack(o.b) } catch { return } if (!b.length) return
    if (o.c !== 1) return this.play(id, p, large(b), RATE / 3); if (!globalThis.AudioDecoder) return
    if (!p.decoder || p.decoder.state === 'closed') { p.decoder = new AudioDecoder({ output: a => { const f = new Float32Array(a.numberOfFrames), r = a.sampleRate; a.copyTo(f, { planeIndex: 0, format: 'f32-planar' }); a.close(); if (this.peers.get(id) === p) this.play(id, p, f, r) }, error: e => console.info('voice', e.message) }); p.decoder.configure(OPUS); p.time = 0 }
    if (p.decoder.decodeQueueSize < 25) try { p.decoder.decode(new EncodedAudioChunk({ type: 'key', timestamp: p.time, data: b })); p.time += 20000 } catch { p.decoder = null }
  }
  play(id, p, f, rate) { const c = this.ctx, t = c.currentTime; if (c.state !== 'running') return; p.wait ??= .07; if (p.next > t + MOST) { p.wait = Math.max(WAIT[0], p.wait * .8); return } const b = c.createBuffer(1, f.length, rate); b.copyToChannel(f, 0); const s = c.createBufferSource(); s.buffer = b; s.connect(this.chain(id, p)); if (!(p.next > t + .004)) { if (t - p.next < .4) p.wait = Math.min(WAIT[1], p.wait * 1.35) /* it ran dry in the middle of a word */; p.next = t + p.wait } else { p.wait = Math.max(WAIT[0], p.wait - .00004); if (p.next - t > p.wait + .06) s.playbackRate.value = 1.04 /* catches up without being heard */ } s.start(p.next); p.next += b.duration / s.playbackRate.value }
  async offer(id, p) { try { await p.pc.setLocalDescription(await p.pc.createOffer()); this.say({ k: 'rtc', sdp: p.pc.localDescription.toJSON() }, id) } catch (e) { console.info('voice', e.message) } }
  async hear(id, o) {
    const p = this.peers.get(id); if (!p) return; const { pc } = p
    try {
      if (o.sdp && ['offer', 'answer'].includes(o.sdp.type) && typeof o.sdp.sdp === 'string' && o.sdp.sdp.length < 2e4) {
        if (o.sdp.type === 'offer' ? this.id < id : pc.signalingState !== 'have-local-offer') return; await pc.setRemoteDescription(o.sdp); for (const c of p.early.splice(0)) await pc.addIceCandidate(c)
        if (o.sdp.type === 'offer') { const t = pc.getTransceivers()[0]; if (!t) return; t.direction = 'sendrecv'; p.out = t.sender; await p.out.replaceTrack(this.track); await pc.setLocalDescription(await pc.createAnswer()); this.say({ k: 'rtc', sdp: pc.localDescription.toJSON() }, id) }
      } else if (o.ice && typeof o.ice.candidate === 'string') { if (pc.remoteDescription) await pc.addIceCandidate(o.ice); else if (p.early.length < 40) p.early.push(o.ice) }
    } catch (e) { console.info('voice', e.message) }
  }
  part(id) { const p = this.peers.get(id); if (!p) return; this.peers.delete(id); this.muted.delete(id); p.pc.close(); if (p.decoder && p.decoder.state !== 'closed') p.decoder.close(); p.in?.disconnect(); p.air?.disconnect(); p.gain?.disconnect(); p.pan?.disconnect(); if (p.el) p.el.srcObject = null }
  leave() { for (const id of [...this.peers.keys()]) this.part(id); this.muted.clear(); this.quiet() }
  /** The microphone is let go, and a question that is still open will find that it is not wanted. */
  quiet() { this.want = this.mode = 'off'; const t = this.track; this.track = null; t?.stop(); this.self?.from.disconnect(); this.self?.tap?.disconnect(); this.self = null }
  /** off, hold (only while the key is down) or open. Gives back what went wrong, or nothing. */
  async set(mode) {
    this.wake(); this.want = mode; if (mode === 'off') { this.quiet(); await this.give(); return '' }
    if (!this.track) { const why = await (this.asking ??= this.ask().finally(() => { this.asking = null })) /* two clicks, one question */; if (this.want === 'off') return ''; if (why) { this.want = 'off'; return why } if (!this.track) return '' }
    this.mode = this.want; this.gate(); await this.give(); return ''
  }
  /** The question for the microphone. Turned off before the answer: it is let go at once. */
  async ask() {
    if (!navigator.mediaDevices) return 'The browser gives a microphone only to a safe page (https).'; let s; try { s = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } }) } catch (e) { return e.name === 'NotAllowedError' ? 'The microphone is not allowed. Allow it in the address bar of the browser.' : 'No microphone was found.' }
    const [t, ...more] = s.getAudioTracks(); for (const x of more) x.stop(); if (this.want === 'off' || !t) { t?.stop(); return t ? '' : 'No microphone was found.' } this.track = t; t.onended = () => { if (this.track === t) this.set('off') }; const from = this.ctx.createMediaStreamSource(s), ear = this.ctx.createAnalyser(); ear.fftSize = 512; from.connect(ear); this.self = { from, ear, level: 0 }; this.tap(from); return ''
  }
  give() { return Promise.all([...this.peers.values()].map(p => p.out?.replaceTrack(this.track).catch(() => { }))) }
  gate() { if (this.track) this.track.enabled = this.mode === 'open' || this.held }
  hold(on) { if (this.held !== on) { this.held = on; this.gate() } }
  mute(id, on = !this.muted.has(id)) { on ? this.muted.add(id) : this.muted.delete(id); this.level(id) }
  level(id, far = 1, side = 0, low = 20000) { const p = this.peers.get(id); if (!p?.gain) return; const t = this.ctx.currentTime; p.gain.gain.setTargetAtTime(this.muted.has(id) ? 0 : this.volume * far * 1.6, t, .06); p.pan.pan.setTargetAtTime(side, t, .06); p.air?.frequency.setTargetAtTime(low, t, .1) }
  /** where: id → { d, side, wall } of a player, or nothing in the lobby, where all are heard alike. */
  update(dt, where) { if ((this.t -= dt) > 0) return; this.t = .08; const buf = this.buf ??= new Float32Array(512), loud = (ear, was) => { ear.getFloatTimeDomainData(buf); let s = 0; for (const x of buf) s += x * x; return Math.max(Math.sqrt(s / 512), was * .7) }; for (const [id, p] of this.peers) { if (p.ear) p.level = loud(p.ear, p.level); const w = where?.(id); const h = w && heard(w.d, w.wall); this.level(id, h ? h.gain : 1, h ? w.side * Math.min(.85, w.d / 5) : 0, h ? h.low : 20000) } if (this.self) this.self.level = this.track?.enabled ? loud(this.self.ear, this.self.level) : 0 }
  /** Somebody else is heard now. */
  get heard() { for (const [id, p] of this.peers) if (p.level > .012 && !this.muted.has(id) && (p.gain?.gain.value ?? 0) > .1) return true; return false }
  talks(id) { return id === this.id ? (this.self?.level ?? 0) > .012 : !this.muted.has(id) && (this.peers.get(id)?.level ?? 0) > .012 }
}
