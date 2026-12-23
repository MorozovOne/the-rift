// Voices of a room. They go straight from computer to computer; the room server only helps them to find each other and never hears them.
// The microphone is asked for only when the player turns it on. Everyone can listen without one.
import { STUN } from './net.js'
export const MODES = ['off', 'hold', 'open']
/** As in life: twice as far is half as loud, the bright part goes first, a wall between takes most of the rest, and nobody is heard across the whole city. → loudness 0…1, brightness in Hz */
export const FAR = 75, heard = (d, wall = false) => { const k = Math.max(0, 1 - Math.max(0, d - FAR * .6) / (FAR * .4)); return { gain: Math.min(1, 3 / Math.max(3, d)) * k * k * (3 - 2 * k) * (wall ? .5 : 1), low: Math.max(300, 18000 * Math.exp(-d / 20) + 900) * (wall ? .32 : 1) } }
export class Voice {
  /** say(o, to): a message to one player through the room. */
  constructor(say) { this.say = say; this.id = 0; this.peers = new Map(); this.mode = 'off'; this.track = null; this.held = false; this.volume = 1; this.muted = new Set(); this.self = null; this.t = 0 }
  /** A page may sound only after a click: called from the buttons. */
  wake() { this.ctx ??= new AudioContext(); if (this.ctx.state === 'suspended') this.ctx.resume(); return this.ctx }
  enter(id) { this.id = id }
  meet(id) { if (this.peers.has(id) || typeof RTCPeerConnection === 'undefined') return; this.peers.set(id, this.link(id)) }
  link(id) {
    const pc = new RTCPeerConnection({ iceServers: STUN ? [{ urls: STUN }] : [] }), p = { pc, early: [], level: 0, gain: null, tries: 0 }; pc.onicecandidate = e => { if (e.candidate) this.say({ k: 'rtc', ice: e.candidate.toJSON() }, id) }
    pc.ontrack = e => { const c = this.wake(), s = new MediaStream([e.track]); p.el = new Audio(); p.el.srcObject = s; p.el.muted = true; p.el.play().catch(() => { }) /* Chrome feeds the graph only while an element holds the stream */; const from = c.createMediaStreamSource(s); p.ear = c.createAnalyser(); p.ear.fftSize = 512; p.gain = c.createGain(); p.pan = c.createStereoPanner(); p.air = c.createBiquadFilter(); p.air.type = 'lowpass'; p.air.Q.value = .3; p.air.frequency.value = 20000; from.connect(p.ear); from.connect(p.air).connect(p.gain).connect(p.pan).connect(c.destination); this.level(id) }
    pc.onconnectionstatechange = () => { if (pc.connectionState === 'failed' && this.id < id && p.tries++ < 3) { pc.restartIce(); this.offer(id, p) } }
    // the smaller number calls, the other answers: two calls can never cross
    if (this.id < id) { const t = pc.addTransceiver('audio', { direction: 'sendrecv' }); p.out = t.sender; p.out.replaceTrack(this.track); this.offer(id, p) } return p
  }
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
  part(id) { const p = this.peers.get(id); if (!p) return; this.peers.delete(id); this.muted.delete(id); p.pc.close(); p.air?.disconnect(); p.gain?.disconnect(); p.pan?.disconnect(); if (p.el) p.el.srcObject = null }
  leave() { for (const id of [...this.peers.keys()]) this.part(id); this.muted.clear(); this.quiet() }
  /** The microphone is let go, and a question that is still open will find that it is not wanted. */
  quiet() { this.want = this.mode = 'off'; const t = this.track; this.track = null; t?.stop(); this.self?.from.disconnect(); this.self = null }
  /** off, hold (only while the key is down) or open. Gives back what went wrong, or nothing. */
  async set(mode) {
    this.wake(); this.want = mode; if (mode === 'off') { this.quiet(); await this.give(); return '' }
    if (!this.track) { const why = await (this.asking ??= this.ask().finally(() => { this.asking = null })) /* two clicks, one question */; if (this.want === 'off') return ''; if (why) { this.want = 'off'; return why } if (!this.track) return '' }
    this.mode = this.want; this.gate(); await this.give(); return ''
  }
  /** The question for the microphone. Turned off before the answer: it is let go at once. */
  async ask() {
    if (!navigator.mediaDevices) return 'The browser gives a microphone only to a safe page (https).'; let s; try { s = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } }) } catch (e) { return e.name === 'NotAllowedError' ? 'The microphone is not allowed. Allow it in the address bar of the browser.' : 'No microphone was found.' }
    const [t, ...more] = s.getAudioTracks(); for (const x of more) x.stop(); if (this.want === 'off' || !t) { t?.stop(); return t ? '' : 'No microphone was found.' } this.track = t; t.onended = () => { if (this.track === t) this.set('off') }; const from = this.ctx.createMediaStreamSource(s), ear = this.ctx.createAnalyser(); ear.fftSize = 512; from.connect(ear); this.self = { from, ear, level: 0 }; return ''
  }
  give() { return Promise.all([...this.peers.values()].map(p => p.out?.replaceTrack(this.track).catch(() => { }))) }
  gate() { if (this.track) this.track.enabled = this.mode === 'open' || this.held }
  hold(on) { if (this.held !== on) { this.held = on; this.gate() } }
  mute(id, on = !this.muted.has(id)) { on ? this.muted.add(id) : this.muted.delete(id); this.level(id) }
  level(id, far = 1, side = 0, low = 20000) { const p = this.peers.get(id); if (!p?.gain) return; const t = this.ctx.currentTime; p.gain.gain.setTargetAtTime(this.muted.has(id) ? 0 : this.volume * far, t, .06); p.pan.pan.setTargetAtTime(side, t, .06); p.air?.frequency.setTargetAtTime(low, t, .1) }
  /** where: id → { d, side, wall } of a player, or nothing in the lobby, where all are heard alike. */
  update(dt, where) { if ((this.t -= dt) > 0) return; this.t = .08; const buf = this.buf ??= new Float32Array(512), loud = (ear, was) => { ear.getFloatTimeDomainData(buf); let s = 0; for (const x of buf) s += x * x; return Math.max(Math.sqrt(s / 512), was * .7) }; for (const [id, p] of this.peers) { if (p.ear) p.level = loud(p.ear, p.level); const w = where?.(id); const h = w && heard(w.d, w.wall); this.level(id, h ? h.gain : 1, h ? w.side * Math.min(.85, w.d / 5) : 0, h ? h.low : 20000) } if (this.self) this.self.level = this.track?.enabled ? loud(this.self.ear, this.self.level) : 0 }
  talks(id) { return id === this.id ? (this.self?.level ?? 0) > .012 : !this.muted.has(id) && (this.peers.get(id)?.level ?? 0) > .012 }
}
