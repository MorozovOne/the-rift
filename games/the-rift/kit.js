// What a player can take into a match. tool: the number of the power in the game, L and R: which of its two uses each button gives (0: none),
// mana: what each use takes, drain: what a second of holding takes, cd: seconds until it can be used again. Light powers have only a short beat between two uses and live on mana;
// the heavy ones (heavy: which buttons) also have to rest. hold: longest press, top: most harm one use can do to one player, cost: points of the set.
const one = (id, name, tool, L, R, mana, cd, top, cost, note, o = {}) => ({ id, name, tool, L, R, mana, cd, top, cost, note, heavy: cd.map(x => x > 2), drain: [0, 0], ...o })
export const KIT = [
  one('cut', 'Cut', 0, 1, 0, [16, 0], [1.2, 1], [38, 0], 3, 'Draw a line: walls and people on it are cut', { hold: 4 }),
  one('break', 'Break', 1, 1, 2, [9, 34], [.7, 3], [22, 58], 2, 'Shock wave. Right button: a chain of blasts'),
  one('hold', 'Hold', 2, 1, 2, [5, 5], [.8, .4], [55, 0], 2, 'Lift a stone and throw it. Right button: stop it in the air', { hold: 12, drain: [3, 0] }),
  one('crush', 'Crush', 3, 1, 0, [25, 0], [8, 1], [75, 0], 4, 'Press all near you into a ball, throw it, it bursts', { hold: 4 }),
  one('warp', 'Warp', 4, 1, 2, [17, 6], [1.5, .8], [0, 0], 3, 'Jump to where you look. Right button: carry a stone there'),
  one('gravity', 'Gravity', 6, 1, 2, [8, 0], [.8, .3], [0, 0], 2, 'Walk on the wall you look at. Right button: back to the ground'),
  one('press', 'Press', 7, 1, 2, [12, 28], [7, 11], [60, 55], 3, 'Crushing weight where you look. Right button: lift, then slam', { hold: 3.2, drain: [16, 0] }),
  one('matter', 'Matter', 8, 1, 2, [9, 10], [.6, .8], [0, 0], 1, 'Make a block to hide behind. Right button: change a wall. T: which matter', { hold: 2 }),
  one('fire', 'Fireball', 9, 1, 2, [11, 32], [2, 12], [46, 70], 3, 'Hold to grow it. Right button: meteor rain', { hold: 6, drain: [9, 0] }),
  one('boil', 'Boil', 10, 1, 2, [24, 24], [8, 8], [50, 50], 3, 'Blood rises round you, then burns. Right button: where you look', { hold: 2.4 }),
  one('rot', 'Rot', 11, 2, 0, [22, 0], [7, 1], [45, 0], 2, 'All that is near the place turns to dust'),
  one('erase', 'Erase', 12, 1, 2, [26, 20], [7, 4], [62, 32], 4, 'A ball that leaves nothing behind. Right button: wipe out one place', { hold: 3 }),
  one('rupture', 'Rupture', 13, 1, 0, [28, 0], [8, 1], [60, 0], 3, 'Break space like glass'),
  one('rewrite', 'Rewrite', 14, 1, 2, [10, 10], [22, 120], [0, 0], 1, 'Change what the city is made of. Right button: all is whole again'),
  one('infinity', 'Infinity', 15, 2, 0, [28, 0], [13, 1], [0, 0], 4, 'For four seconds nothing reaches you'),
  one('spark', 'Violet spark', 16, 2, 0, [36, 0], [14, 1], [52, 0], 4, 'A small Atomic: it goes through every wall'),
  one('aura', 'Aura', 17, 1, 2, [14, 20], [8, 11], [55, 40], 3, 'Gather it and let it go. Right button: run through walls', { hold: 3.4, drain: [10, 0] }),
  one('mirror', 'Mirror', 18, 1, 0, [18, 0], [4, 1], [0, 0], 3, 'For a moment all that flies at you flies back, blasts too'),
  one('swap', 'Swap', 19, 1, 0, [22, 0], [4, 1], [0, 0], 2, 'Change places with the player or the stone you look at'),
  one('phantom', 'Phantom', 20, 1, 0, [20, 0], [8, 1], [0, 0], 2, 'Your double runs on, and nobody sees you for a moment'),
  one('armour', 'Armour', 21, 1, 2, [26, 0], [10, .3], [0, 40], 3, 'Rubble flies up and covers you. Right button: throw it all'),
  one('hands', 'Hands', 22, 1, 2, [20, 14], [2, 2], [34, 16], 3, 'A stone hand grabs whoever stands there. Right button: a hand to hide behind'),
  one('swords', 'Swords', 23, 1, 2, [9, 34], [1.5, 9], [48, 50], 3, 'Hold: up to nine swords, let go to send them. Right button: rain of swords', { hold: 5, drain: [20, 0] }),
  one('bolt', 'Lightning', 25, 1, 2, [14, 34], [1.8, 10], [44, 56], 3, 'Lightning strikes where you look. Right button: a whole storm of it'),
  one('domain', 'Domain', 15, 1, 0, [0, 0], [1, 1], [90, 0], 0, 'The void: no weight, no shelter from it', { ult: true }),
  one('atomic', 'Atomic', 16, 1, 0, [0, 0], [1, 1], [140, 0], 0, 'Say the words', { ult: true }),
  one('decay', 'Decay', 11, 1, 0, [0, 0], [1, 1], [58, 0], 0, 'All round you turns to dust, and everybody in the city is hurt', { ult: true }),
  one('hole', 'Black hole', 13, 2, 0, [0, 0], [1, 1], [130, 0], 0, 'It takes everything in, then gives it back', { ult: true }),
  one('giant', 'Giant', 24, 1, 0, [0, 0], [1, 1], [120, 0], 0, 'Rubble stands up, nine metres tall, and fights for you', { ult: true }),
  one('comet', 'Comet', 26, 1, 0, [0, 0], [1, 1], [125, 0], 0, 'A burning rock falls where you look', { ult: true }),
  one('tornado', 'Tornado', 27, 1, 0, [0, 0], [1, 1], [110, 0], 0, 'It hunts whoever is nearest and lifts everything', { ult: true }),
]
// How each spell is told to a player: what sort it is, then in two or three words (the bar of the fight) and in one line (the card) what the left and the right button do.
export const KINDS = { attack: 'Attack', defence: 'Defence', move: 'Movement', trick: 'Trick' }
const TELL = {
  cut: ['attack', ['Hold and draw a line', ''], ['Hold and draw a line: it cuts walls and people']],
  break: ['attack', ['Shock wave', 'Chain of blasts'], ['A shock wave where you look', 'A chain of blasts, much stronger']],
  hold: ['attack', ['Hold, then throw', 'Stop it in the air'], ['Hold to lift a stone, let go to throw it', 'Stop the stone in the air']],
  crush: ['attack', ['Hold, then throw the ball', ''], ['Hold to press all near you into a ball, let go to throw it. It bursts']],
  warp: ['move', ['Jump there', 'Carry a stone'], ['Jump at once to where you look', 'Carry a stone to where you look']],
  gravity: ['move', ['Walk on that wall', 'Back to the ground'], ['Walk on the wall you look at', 'Come back to the ground']],
  press: ['attack', ['Hold to crush', 'Lift and slam'], ['Hold: a great weight falls where you look', 'Lift everything there, then slam it down']],
  matter: ['defence', ['Hold to make a block', 'Change a wall'], ['Make a block to hide behind', 'Turn a wall into other matter. T chooses which']],
  fire: ['attack', ['Hold to grow, let go', 'Meteor rain'], ['A fireball. Hold to grow it, let go to throw', 'Meteors rain where you look']],
  boil: ['attack', ['Hold: round you', 'Hold: where you look'], ['Hold: blood rises round you, then burns', 'The same, but where you look']],
  rot: ['attack', ['Turn it to dust', ''], ['All near the place you look at turns to dust']],
  erase: ['attack', ['Hold, let go: a ball', 'Wipe out a place'], ['Hold, let go: a ball that leaves nothing behind', 'Wipe out one place at once']],
  rupture: ['attack', ['Break space', ''], ['Space breaks like glass where you look']],
  rewrite: ['trick', ['Change the city', 'Make it whole'], ['Change what the city is made of', 'Make the whole city new again']],
  infinity: ['defence', ['Nothing reaches you', ''], ['For four seconds nothing can reach you']],
  spark: ['attack', ['Blast through walls', ''], ['A small Atomic: it goes through every wall']],
  aura: ['attack', ['Hold, let go: burst', 'Run through walls'], ['Hold to gather power, let go: it bursts round you', 'Run through walls for a moment']],
  mirror: ['defence', ['Send it back', ''], ['For a moment all that flies at you flies back, blasts too']],
  swap: ['move', ['Change places', ''], ['Change places with the player or the stone you look at']],
  phantom: ['trick', ['Send your double', ''], ['Your double runs on, and nobody sees you for a moment']],
  armour: ['defence', ['Cover yourself', 'Throw it all'], ['Rubble flies up and covers you', 'Throw all that rubble at them']],
  hands: ['trick', ['Grab them', 'Hand to hide behind'], ['A stone hand grabs whoever stands there', 'A stone hand to hide behind']],
  swords: ['attack', ['Hold, let go: swords', 'Rain of swords'], ['Hold for up to nine swords, let go to send them', 'Swords rain where you look']],
  bolt: ['attack', ['Lightning', 'Lightning storm'], ['Lightning strikes where you look, a moment later', 'Six strikes, one after another, round that place']],
  comet: ['attack', ['Call the comet', ''], ['A burning rock falls where you look. They have three seconds to run']],
  tornado: ['attack', ['Let it loose', ''], ['It hunts whoever is nearest, lifts them and all that lies loose']],
  domain: ['attack', ['Open the void', ''], ['The void opens: no weight, no shelter from it']],
  atomic: ['attack', ['Say the words', ''], ['Say the words. A blast that nobody can hide from']],
  decay: ['attack', ['All to dust', ''], ['All round you turns to dust, and everybody in the city is hurt']],
  hole: ['attack', ['Black hole', ''], ['It takes everything in, then gives it back']],
  giant: ['attack', ['Raise the giant', ''], ['Rubble stands up, nine metres tall, and fights for you']],
}
for (const k of KIT) [k.kind, k.short, k.long] = TELL[k.id]
export const byId = Object.fromEntries(KIT.map(k => [k.id, k])), POINTS = 10, SLOTS = 4
export const FIRST_SET = ['break', 'hold', 'press', 'fire', 'atomic']
/** Ready sets for one who does not want to choose yet. The first one is there from the start. */
export const SETS = [
  { id: 'attack', name: 'Attack', note: 'Simple and strong. Good for the first match.', set: FIRST_SET },
  { id: 'defence', name: 'Defence', note: 'Armour, a mirror and walls. Let them come to you.', set: ['armour', 'mirror', 'hands', 'matter', 'giant'] },
  { id: 'trick', name: 'Trickster', note: 'Never where they look. Swords do the harm.', set: ['swords', 'phantom', 'swap', 'warp', 'hole'] },
  { id: 'build', name: 'Builder', note: 'Make blocks, throw stones, press it all into a ball.', set: ['hold', 'matter', 'hands', 'crush', 'giant'] },
  { id: 'run', name: 'Runner', note: 'Fast. Jump, run on walls, cut and be gone.', set: ['cut', 'warp', 'gravity', 'break', 'decay'] },
]
export const costOf = set => set.reduce((s, id) => s + (byId[id]?.cost ?? 0), 0)
/** Four different powers within the points, then one great one. Anything else, also from the network, becomes the first set. */
export const valid = set => Array.isArray(set) && set.length === SLOTS + 1 && new Set(set).size === set.length && set.every((id, i) => Object.hasOwn(byId, id) && !!byId[id].ult === (i === SLOTS)) && costOf(set) <= POINTS
export const PUNCH = { reach: 3, wide: .55, harm: 14, cd: .55 }, DASH = { speed: 26, time: .2, cd: .5, mana: 11 }, /* Space: up it goes while the key is held, once more in the air; let go early for a small one */ LEAP = { up: 16.5, again: 13.5, small: 5 }, MANA = { full: 100, back: 16, calm: 34, after: 1.3, hit: .4, kill: 50 }, BACK = { far: 10, cd: 30, rate: 8 }, BUBBLE = { r: 5.5, time: 4, cd: 22 }

/** The mouse as the powers know it: 1 left, 2 right. The browser gives the right button the third bit (4); the middle one does the same as the right. */
export const mouse = b => b & 1 | (b & 6 ? 2 : 0)
/** The hands of one player: which uses are ready, and what the buttons mean to the power that is held. Every computer keeps one for each player. */
export class Hands {
  constructor(set) { this.set = (valid(set) ? set : FIRST_SET).map(id => byId[id]); this.reset() }
  reset() { this.ready = new Map(); this.on = null; this.casts = 0; this.tag = null; this.mana = MANA.full; this.spent = -9; this.dry = -9 }
  /** Other spells in the middle of a fight. Mana and rest stay as they were, and a new spell is ready after a moment, so that nothing is won by changing back and forth. */
  change(set, now) { const had = new Set(this.set.map(k => k.id)); this.set = (valid(set) ? set : FIRST_SET).map(id => byId[id]); if (this.on) this.ready.set(this.on.k.id + this.on.b, now + this.on.k.cd[this.on.b - 1]) /* what was cut short has to rest too */; this.on = null; for (const k of this.set) if (!had.has(k.id)) for (const b of [1, 2]) this.ready.set(k.id + b, Math.max(this.ready.get(k.id + b) ?? 0, now + 2)) }
  gain(n) { this.mana = Math.min(MANA.full, this.mana + n) }
  /** Take mana for a use. below: how far it may go under nothing, for a player whose own count is ahead of ours. */
  pay(n, now, below = 0) { if (this.mana + below < n) { this.dry = now; return false } if (n) { this.mana = Math.max(0, this.mana - n); this.spent = now } return true }
  /** It comes back all the time, and twice as fast to one who rests. */
  rest(dt, now) { this.gain(dt * (now - this.spent > MANA.after ? MANA.calm : MANA.back)) }
  left(k, b, now) { return Math.max(0, (this.ready.get(k.id + b) ?? 0) - now) }
  /** slot, clicked and held buttons → { tool, cl, L, Q, tag } for the power. slack: seconds forgiven to a player who is far away. ult(k): may it be used now, and if so it is spent. */
  use(slot, clicked, held, now, { slack = 0, ult = () => true, id = 0, dt = 0 } = {}) {
    this.rest(dt, now); const below = slack * 100
    const out = { tool: null, cl: 0, L: 0, Q: 0, tag: this.tag, began: null }; let a = this.on
    if (a) { const still = held & a.b && now - a.t < (a.k.hold ?? 9) && this.pay(a.k.drain[a.b - 1] * dt, now, below); out.tool = a.k.tool; if (still) out[a.as === 1 ? 'L' : 'Q'] = 1; else { this.on = null; this.ready.set(a.k.id + a.b, now + a.k.cd[a.b - 1]) } return out }
    const k = this.set[slot]; if (!k) return out; out.tool = k.tool; for (const b of [1, 2]) { const as = b === 1 ? k.L : k.R; if (!(clicked & b) || !as || this.left(k, b, now) > slack) continue; if (k.ult ? !ult(k) : !this.pay(k.mana[b - 1], now, below)) continue; this.on = a = { k, b, as, t: now }; this.tag = out.tag = { id, k: k.id, name: k.name, top: k.top[b - 1], n: ++this.casts }; out.cl = as; out[as === 1 ? 'L' : 'Q'] = 1; out.began = k; if (!(held & b)) { out.L = out.Q = 0; this.on = null; this.ready.set(k.id + b, now + k.cd[b - 1]) } break }
    return out
  }
}
