// The rules of a match. Runs on the host's computer only; no screen and no network here, so node can test it.
export const FULL = 100, LONG = 300, WAIT = 3, COUNT = 3, CHARGE = 170
export class Match {
  /** on: { hurt(e), kill(e), spawn(p), phase(s) }; spots: [[x, y, z, yaw]…] where players appear. */
  constructor({ on = {}, spots = [[0, 1, 0, 0]], long = LONG } = {}) { this.on = on; this.spots = spots; this.long = long; this.players = new Map(); this.phase = 'wait'; this.left = long; this.t = 0; this.count = 0; this.dealt = new Map() }
  join(id, o = {}) { const p = { id, name: o.name ?? 'Player', at: [0, 0, 0], hp: FULL, ult: 0, kills: 0, deaths: 0, dead: 0, safe: 0, calm: 0, by: null, byT: -99, shield: 0, shieldT: 0 }; this.players.set(id, p); if (this.phase !== 'wait') this.spawn(p); return p }
  guard(id, n, t) { const p = this.players.get(id); if (p && !p.dead) { p.shield = p.full = n; p.shieldT = t } }
  leave(id) { this.players.delete(id) }
  start() { this.phase = 'count'; this.count = COUNT; this.left = this.long; for (const p of this.players.values()) { p.kills = p.deaths = p.ult = 0; this.spawn(p) } this.on.phase?.(this.phase) }
  /** As far as can be from those who are alive; not always the same place. */
  spawn(p) { const L = [...this.players.values()].filter(q => q !== p && !q.dead), far = s => Math.min(60, ...L.map(q => Math.hypot(q.at[0] - s[0], q.at[2] - s[2]))), s = this.spots.map((s, i) => [far(s) + (i === p.spot ? -12 : 0), s, i]).sort((a, b) => b[0] - a[0])[0]; p.spot = s[2]; p.at = s[1].slice(0, 3); p.hp = FULL; p.dead = 0; p.safe = 1.6; p.calm = 0; p.by = null; this.on.spawn?.(p, s[1]) }
  /** who: { id, k, name, top, n } of the one who did it, or null for a falling stone. → how much was really taken */
  hurt(id, much, who, { push = null, at = null, why = '' } = {}) {
    const p = this.players.get(id); if (!p || p.dead || this.phase !== 'fight' || !(much > 0)) return 0; const own = who?.id === id; if (own) much *= .3; else if (p.safe > 0) return 0
    if (who?.top != null) { const key = `${who.id}:${who.n}:${id}`, was = this.dealt.get(key)?.sum ?? 0; much = Math.min(much, who.top - was); if (much <= 0) { if (push) this.on.hurt?.({ id, n: 0, by: who.id, push, at }); return 0 } this.dealt.set(key, { sum: was + much, t: this.t }) }
    if (p.shield > 0) { const s = Math.min(p.shield, much); p.shield -= s; much -= s; if (much <= 0) { this.on.hurt?.({ id, n: 0, by: who?.id ?? null, push, at, s: 1 }); return 0 } }
    much = Math.min(much, p.hp); p.hp -= much; p.calm = 0; if (who && !own) { p.by = who; p.byT = this.t; const q = this.players.get(who.id); if (q) q.ult = Math.min(1, q.ult + much / CHARGE) }
    this.on.hurt?.({ id, n: much, by: who?.id ?? -1, push, at }); if (p.hp <= .01) this.kill(p, who, why); return much
  }
  /** The one who last struck gets the point, also when a stone or the abyss does the rest. */
  kill(p, who, why = '') { if (p.dead || this.phase !== 'fight') return; p.hp = 0; p.dead = WAIT; p.deaths++; const w = who && who.id !== p.id ? who : p.by && this.t - p.byT < 7 ? p.by : null, q = w && this.players.get(w.id); if (q) q.kills++; this.on.kill?.({ id: p.id, by: q ? w.id : -1, with: q ? w.name ?? why : why }) }
  spend(id) { const p = this.players.get(id); if (!p || p.ult < 1 || p.dead || this.phase !== 'fight') return false; p.ult = 0; return true }
  step(dt) {
    this.t += dt; if (this.phase === 'count' && (this.count -= dt) <= 0) { this.phase = 'fight'; this.on.phase?.(this.phase) } if (this.phase !== 'fight') return
    for (const p of this.players.values()) { if (p.dead) { if ((p.dead -= dt) <= 0) this.spawn(p); continue } p.safe = Math.max(0, p.safe - dt); p.ult = Math.min(1, p.ult + dt / 110); if ((p.calm += dt) > 6) p.hp = Math.min(FULL, p.hp + dt * 6) }
    if (this.dealt.size > 200) for (const [k, d] of this.dealt) if (this.t - d.t > 20) this.dealt.delete(k)
    if ((this.left -= dt) <= 0) { this.left = 0; this.phase = 'end'; this.on.phase?.(this.phase) }
  }
  /** Most kills first, then fewest deaths. */
  table() { return [...this.players.values()].sort((a, b) => b.kills - a.kills || a.deaths - b.deaths || a.id - b.id) }
  state() { return [this.phase, +(this.phase === 'count' ? this.count : this.left).toFixed(1), [...this.players.values()].map(p => [p.id, Math.ceil(p.hp), +p.ult.toFixed(3), p.kills, p.deaths, p.dead ? +p.dead.toFixed(1) : 0, p.safe > 0 ? 1 : 0, +(p.shield / 60).toFixed(2)])] }
}
