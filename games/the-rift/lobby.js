// All that a player reads and presses in the online part: the first page, the room, the choice of spells, chat, voice, the numbers of a fight and the result.
// It decides nothing about the match itself: that is online.js, which lends what is needed here (C).
import * as line from './net.js'
import * as worlds from './worlds.js'
import { input, key } from '../shared/input.js'
import { options } from '../shared/options.js'
import { KIT, KINDS, SETS, POINTS, SLOTS, BACK, BUBBLE, byId, valid, costOf } from './kit.js'
import { WEAR, TONES, COLOURS } from './avatar.js'
const { X } = worlds, { watch, code, online: WEB } = line, MOST = line.MOST ?? 7
const $ = s => document.querySelector(s), clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), many = (n, one, more = one + 's') => `${n} ${n === 1 ? one : more}`
export const el = (tag, cls, text, color) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; if (color) e.style.color = color; return e }
const button = (cls, text, on) => { const b = el('button', cls, text); b.type = 'button'; if (on) b.onclick = on; return b }, stored = k => { try { return localStorage.getItem(k) } catch { return null } }, store = (k, v) => { try { localStorage.setItem(k, v) } catch { /* private window */ } }
const mouse = side => { const e = el('span', 'm ' + side); e.setAttribute('role', 'img'); e.setAttribute('aria-label', side === 'l' ? 'Left button' : 'Right button'); return e }
const quality = ms => ms < 80 ? 'good' : ms < 160 ? 'fine' : 'slow'

export function screens(G, N, C) {
  const { A, me, S } = G, { voice, at0, others, tellAll, card, css, paint, CSS, clean, said } = C
  const tint = k => `rgb(${G.TOOL[k.tool].map(x => Math.round(Math.min(1, x) * 255))})`, sorted = () => [...N.players.values()].sort((a, b) => a.id - b.id), ping = id => { const ms = id === N.id ? null : N.line?.ping?.(id); return Number.isFinite(ms) ? Math.round(ms) : null }

  // ---- the screen of a match ----
  const at = {}, get = id => at[id] ??= $(id), last = {}, put = (id, t) => { if (last[id] !== t) { last[id] = t; get(id).textContent = t } }, wide = (id, k) => { const w = Math.round(k * 500) / 5 + '%'; if (last[id] !== w) { last[id] = w; get(id).style.width = w } }, flip = (id, cls, on) => { const q = id + cls; if (last[q] !== on) { last[q] = on; get(id).classList.toggle(cls, on) } }
  let helpAt = null, slow = 0
  function panel(dt) {
    const s = Math.ceil(N.left), T0 = performance.now(), mine = at0(N.id); put('#clock', N.stage === 'count' ? '' : `${s / 60 | 0}:${String(s % 60).padStart(2, '0')}`); put('#big', N.stage === 'count' ? String(Math.max(1, s)) : N.dead ? `Back in ${Math.ceil(N.dead)}` : ''); wide('#life b', N.hp / 100); wide('#life u', (mine?.shield ?? 0) * .6); flip('#life', 'low', N.hp < 35); put('#life span', String(Math.max(0, Math.ceil(N.hp)))); wide('#mana b', N.hands.mana / 100); flip('#mana', 'dry', N.t - N.hands.dry < .3); if (N.hands.dry > (N.dryAt ?? -9) + .35) { N.dryAt = N.hands.dry; A.empty?.() }
    const pain = Math.round(clamp(N.pain + (N.hp < 35 && !N.dead ? .25 : 0)) * 50) / 50; if (last.pain !== pain) { last.pain = pain; get('#pain').style.opacity = pain } flip('#aim', 'on', N.t - (N.hitAt ?? -9) < .16); put('#sum', N.t - (N.sumAt ?? -9) < 1.2 ? String(Math.round(N.sum)) : '')
    const beat = T0 - slow > 500; if (beat) { slow = T0; for (const e of get('#chat').children) e.classList.toggle('old', T0 - e.dataset.t > 16000) }
    const key = beat || !last.score ? JSON.stringify([...N.players.values()].map(p => [p.id, p.name, p.kills, p.deaths, p.colour, p.mic, ping(p.id)])) : last.score; if (last.score !== key) { last.score = key; get('#score').replaceChildren(...[...N.players.values()].sort((a, b) => b.kills - a.kills || a.deaths - b.deaths).map(p => { const e = el('div', p.id === N.id ? 'mine' : ''), ms = ping(p.id); e.dataset.who = p.id; e.append(el('i'), el('span', 'name', p.name), micOf(p), el('b', '', p.kills), el('small', ms == null ? '' : quality(ms), ms == null ? '' : `${ms} ms`)); e.style.setProperty('--c', css(p)); return e })) }
    N.feed = N.feed.filter(f => N.t - f.t < 6); const fk = N.feed.map(f => f.t).join(); if (last.feed !== fk) { last.feed = fk; get('#feed').replaceChildren(...N.feed.map(({ x }) => { const e = el('div'); if (typeof x === 'string') e.textContent = x; else for (const q of x) e.append(typeof q === 'string' ? el('span', '', ` ${q} `) : el('b', '', q.name, css(q))); return e })) }
    bar(); if (helpAt == null && (N.stage === 'count' || N.stage === 'fight')) { helpAt = N.t; const n = +(stored('rift-helped') ?? 0); if (n < 2) { store('rift-helped', n + 1); get('#help').hidden = false } else helpAt = -99 } if (N.stage === 'fight' && N.t - helpAt > 16) get('#help').hidden = true
  }
  /** The five spells under the keys 1 to 5, and in words what both buttons do with the one in the hand. */
  function bar() {
    const box = get('#tools'), L = N.hands.set; if (last.set !== L) { last.set = L; last.uses = null; box.replaceChildren(...L.map((k, i) => { const e = el('div', k.ult ? 'ult' : ''); e.style.setProperty('--c', tint(k)); e.append(el('u'), el('b', '', i + 1), k.name); return e }), ...[['R', 'Rewind'], ['F', 'Bubble']].map(([k, n]) => { const e = el('div', 'free'); e.append(el('u'), el('b', '', k), n); return e })); last.wide = [] }
    const fill = (i, k) => { const w = Math.round(k * 200) / 2; if (last.wide[i] !== w) { last.wide[i] = w; box.children[i].firstChild.style.width = w + '%' } }; fill(L.length, clamp(1 - (N.t - N.backAt) / BACK.cd)); fill(L.length + 1, clamp(1 - (N.t - N.bubbleAt) / BUBBLE.cd))
    L.forEach((k, i) => { const e = box.children[i], cd = Math.max(...[1, 2].map(b => (b === 1 ? k.L : k.R) && k.heavy[b - 1] ? N.hands.left(k, b, N.t) / k.cd[b - 1] : 0)), full = !!k.ult && N.ult >= .999, cls = (k.ult ? 'ult' : '') + (i === N.slot ? ' on' : '') + (!k.ult && N.hands.mana < k.mana[0] ? ' poor' : '') + (full ? ' full' : ''); if (e.className !== cls) e.className = cls; fill(i, k.ult ? 1 - N.ult : clamp(cd)) })
    const k = L[N.slot], uses = k && k.id + (k.ult ? Math.round(N.ult * 50) : ''); if (uses && last.uses !== uses) { last.uses = uses; const U = get('#uses'); U.style.setProperty('--c', tint(k)); U.replaceChildren(...(k.ult && N.ult < .999 ? [`Deal damage to charge it: ${Math.round(N.ult * 100)}%`] : [mouse('l'), k.short?.[0] ?? k.name, ...(k.R && k.short?.[1] ? [mouse('r'), k.short[1]] : [])])) }
  }
  N.hud = on => { for (const id of ['#clock', '#big', '#life', '#mana', '#chat', '#sayline', '#air', '#pain', '#score', '#feed', '#sum', '#uses']) get(id).hidden = !on; for (const id of ['#where2', '#time', '#tip', '#mode']) get(id).hidden = on; last.set = null; if (!on) { helpAt = null; get('#help').hidden = true } else open_(false) }
  function results() { okay.clear(); const L = [...N.players.values()].sort((a, b) => b.kills - a.kills || a.deaths - b.deaths), top = L[0], even = L[1] && L[1].kills === top.kills && L[1].deaths === top.deaths; $('#won').textContent = even ? 'A draw' : top.id === N.id ? 'You win' : `${top.name} wins`; $('#table').replaceChildren(...L.map(p => { const e = el('li'); e.append(el('b', '', p.name, css(p)), el('span', '', `${many(p.kills, 'kill')}, ${many(p.deaths, 'death')}`)); return e })); $('#again').hidden = !N.host; $('#next').textContent = N.host ? '' : `${at0(0)?.name ?? 'The host'} starts the next match. You can change your spells while you wait.`; G.screen('result') }

  // ---- words: everyone in the room reads them, in the room, under the loading screen, in the fight and after it ----
  const plain = s => String(s ?? '').replace(/[\p{Cc}\p{Cf}]/gu, ' ').trim().slice(0, 160), boxes = ['#say', '#say2', '#say3'].map($), typing = () => boxes.includes(document.activeElement), shownBox = () => !N.line ? null : !document.body.classList.contains('ready') || get('#dock').classList.contains('page') ? boxes[2] : G.mode === 'play' && G.net ? boxes[1] : boxes[0].getClientRects().length ? boxes[0] : null
  const often = (p, n) => { const t = performance.now(); p.said = (p.said ?? []).filter(x => t - x < 5000); if (p.said.length >= n) return true; p.said.push(t); return false }
  /** Muting a voice does not hide what is written. from the net a little more is let through than one may send, so that nothing sent is lost. */
  function talk(id, text) { const p = at0(id), s = plain(text); if (!p || !s || id !== N.id && often(p, 14)) return; N.words.push({ name: p.name, i: p.colour ?? 0, text: s, t: performance.now() }); words(); if (id !== N.id) A.tap() }
  const note = text => { N.words.push({ text, t: performance.now() }); words() }
  /** What was written before a player came: the host tells it once. */
  const past = () => ({ k: 'words', L: N.words.filter(w => w.name).slice(-20).map(w => [w.name, w.i, w.text]) })
  said.words = (from, o) => { if (from !== 0 || N.host || N.told || !Array.isArray(o.L)) return; N.told = true; const L = o.L.slice(0, 20).filter(w => Array.isArray(w) && plain(w[2])).map(w => ({ name: clean(w[0]), i: Number.isInteger(w[1]) && CSS[w[1]] ? w[1] : 0, text: plain(w[2]), t: performance.now() - 6000 })).filter(w => !N.words.some(q => q.name === w.name && q.text === w.text)); N.words.unshift(...L); words() }
  function words() {
    if (N.words.length > 60) N.words.splice(0, N.words.length - 60); const row = w => { const e = el('p', w.name ? '' : 'event'); if (w.name) e.append(el('b', '', w.name, CSS[w.i]), ' '); e.append(w.text); e.dataset.t = w.t; return e }
    for (const id of ['#talk', '#talk3']) { const box = get(id); box.replaceChildren(...(N.words.length ? N.words.slice(-40).map(row) : [el('p', 'event', 'Nothing yet. All in the room see what you write here.')])); box.scrollTop = 1e6 } get('#chat').replaceChildren(...N.words.slice(-7).map(row))
  }
  const send = box => { const s = plain(box.value); if (!s || !N.line) return; if (often(at0(N.id) ?? {}, 8)) { note('Too fast. Wait a moment, then send it again.'); return false } box.value = ''; tellAll({ k: 'chat', text: s }); talk(N.id, s) }
  for (const b of boxes) { b.onkeydown = e => { e.stopPropagation(); if (e.key === 'Enter') { if (send(b) !== false && b === boxes[1]) b.blur() } else if (e.key === 'Escape') b.blur() }; b.onkeyup = e => e.stopPropagation() }
  boxes[1].onfocus = () => get('#chat').classList.add('all'); boxes[1].onblur = () => get('#chat').classList.remove('all')
  addEventListener('keydown', e => { if (e.code !== 'Enter' || !N.line || typing() || document.activeElement?.closest?.('button, input, a')) return; const b = shownBox(); if (!b) return; e.preventDefault(); input.down.clear(); input.buttons = 0; b.focus() })
  /** The page changes while someone writes: the words go on in the box of the new page. */
  const carry = () => { const a = document.activeElement; if (!boxes.includes(a)) return; setTimeout(() => { const b = shownBox(); if (!b) return; if (b !== a && a.value) { b.value = a.value; a.value = '' } b.focus() }) }
  new MutationObserver(() => { if (N.line) carry() }).observe(document.body, { attributeFilter: ['class'] })

  // ---- the voice: one switch, the same everywhere ----
  let way = stored('rift-mic') === 'hold' ? 'hold' : 'open', deaf = false, why = '', told = 'off', state = '', busy = false, tick = 0
  addEventListener('pointerdown', () => { if (N.line) voice.wake() }); addEventListener('keydown', e => { if (N.line && !e.repeat) voice.wake() })
  /** The last press counts: who switches it off while the browser still asks does not find it on later. */
  let press = 0, wish = 'off'; const turn = async mode => { const n = ++press; wish = mode; why = ''; busy = mode !== 'off' && voice.mode === 'off'; mic(); const w = await voice.set(mode).catch(() => 'The microphone did not start.'); if (n !== press) { if (wish === 'off' && voice.mode !== 'off') voice.set('off'); return } busy = false; why = w || ''; mic() }, flick = () => turn(busy || voice.mode !== 'off' ? 'off' : way)
  /** No frame comes to a page that is left: the key is let go at once, or the microphone would stay open. */
  const letGo = () => voice.hold(false); addEventListener('blur', letGo); addEventListener('visibilitychange', () => { if (document.hidden) letGo() }); addEventListener('keyup', e => { if (e.code === 'KeyV') letGo() })
  for (const b of document.querySelectorAll('.voice')) { b.append(el('span', 'mic'), el('b'), el('i')); b.onclick = flick } for (const b of document.querySelectorAll('.deaf')) { b.append(el('b'), el('i')); b.onclick = () => { deaf = !deaf; mic() } }
  for (const [m, title] of [['open', 'Always on'], ['hold', 'Only while I hold V']]) { const b = button('seg', title, () => { way = m; store('rift-mic', m); turn(m) }); b.dataset.m = m; $('#ways').append(b) }
  /** V switches the microphone on and off at any moment, in the room and in the fight, dead or alive. Who chose to talk only while holding it: V turns it on, then it is the key to talk, and M turns it off. */
  addEventListener('keydown', e => { if (e.repeat || !N.line || typing() || /^(INPUT|TEXTAREA)$/.test(document.activeElement?.tagName)) return; if (e.code === 'KeyM' || e.code === 'KeyV' && !(voice.mode === 'hold' && !busy)) flick() })
  /** The state in words and in a colour, on every page at once. */
  function mic() {
    const on = voice.mode !== 'off', now = busy ? 'ask' : on ? voice.talks(N.id) && (voice.mode === 'open' || voice.held) ? 'talk' : 'on' : why ? 'bad' : 'off'
    if (told !== voice.mode) { told = voice.mode; const p = at0(N.id); if (p) p.mic = told; if (N.line) { tellAll({ k: 'mic', m: told }); seats() } } const sign = [now, voice.mode, way, deaf, why].join(); if (sign === state) return; state = sign
    const title = `Voice chat: ${now === 'ask' ? 'waiting for permission' : on ? 'on' : 'off'}`, say = { ask: 'The browser asks for your microphone. Press Allow.', on: voice.mode === 'hold' ? 'Hold V to talk, M turns it off.' : (G.net ? 'Those near you hear you best.' : 'All in the room can hear you.'), talk: 'You are talking.', bad: why, off: 'Nobody hears you. You still hear the others.' }[now]
    for (const b of document.querySelectorAll('.voice')) { b.dataset.s = now; b.setAttribute('role', 'switch'); b.setAttribute('aria-checked', on); b.children[1].textContent = title } for (const e of document.querySelectorAll('.micnote')) { e.dataset.s = now; e.textContent = say }
    for (const b of document.querySelectorAll('.deaf')) { b.setAttribute('role', 'switch'); b.setAttribute('aria-checked', !deaf); b.children[0].textContent = `Hear the others: ${deaf ? 'off' : 'on'}` } for (const b of $('#ways').children) b.setAttribute('aria-pressed', b.dataset.m === (on ? voice.mode : way))
    const air = get('#air'); air.dataset.s = now; air.replaceChildren(el('kbd', '', 'V'), el('span', 'mic'), el('b', '', title), el('small', '', now === 'off' ? 'Press V to talk' : say))
  }
  said.mic = (from, o) => { const p = at0(from); if (p && ['off', 'hold', 'open'].includes(o.m) && p.mic !== o.m) { p.mic = o.m; seats() } }
  const micOf = p => { const on = p.mic && p.mic !== 'off', e = el('span', 'mic' + (on ? '' : ' no')); e.setAttribute('role', 'img'); e.setAttribute('aria-label', e.title = on ? 'Microphone on' : 'Microphone off'); return e }
  const listen = dt => { if (!N.line) return; voice.volume = deaf ? 0 : options.riftVoice ?? 1; voice.hold(!typing() && document.activeElement?.tagName !== 'INPUT' && key('KeyV') > 0); voice.update(dt, G.net && N.stage !== 'end' ? id => { const q = at0(id), a = q?.me?.at; if (!a) return null; const d = a.map((x, i) => x - me.at[i]), l = Math.hypot(...d) || 1; return { d: l, side: (d[0] * Math.cos(me.yaw) - d[2] * Math.sin(me.yaw)) / l, wall: q.seen === false && l > 3 } } : null); if ((tick -= dt) > 0) return; tick = .1; mic(); for (const e of document.querySelectorAll('[data-who]')) e.classList.toggle('talks', voice.talks(+e.dataset.who)) }

  // ---- who I am: a name, a colour, clothes. The hero stands beside the menu and wears the choice at once ----
  const stand = new Map(), PLACES = [[2.75, 16.4], [4.55, 15.3], [2.55, 14.4], [6.1, 14.6], [4.35, 13.4], [6.7, 12.8], [2.9, 12.2]]; let turnTo = 0, pinged = 0; addEventListener('pointermove', e => { turnTo = e.clientX / innerWidth - .5 })
  N.stand = { eye: [X(0), 1.5, 20], to: [X(0), 1.12, 12] }
  const bare = () => { if (stand.size) { for (const a of stand.values()) a.dispose(); stand.clear() } }
  function idle(dt, mode) {
    C.haunt(dt); listen(dt); if (mode !== 'online' || G.net) { bare(); return } if ((pinged += dt) > 1) { pinged = 0; pings() } const kit = C.figures(); if (!kit) return
    const all = N.players.size && N.phase !== 'off' ? sorted() : [{ id: -1, name: N.name, look: N.look, colour: N.look[0] }], mine = all.find(p => p.id === N.id || p.id < 0), rest = all.filter(p => p !== mine); for (const [id, a] of stand) if (!all.some(p => p.id === id)) { a.dispose(); stand.delete(id) }
    let made = false; [mine, ...rest].slice(0, PLACES.length).forEach((p, i) => { if (!p) return; let a = stand.get(p.id); const L = [p.colour ?? 0, p.look?.[1] ?? 0, p.look?.[2] ?? 0]; if (!a) { if (made) return; made = true /* one in a frame */; stand.set(p.id, a = kit.make({ colour: L[0], name: p.name, wear: L[1], tone: L[2] })); a.L = [...L]; a.age = 0 } if (a.L[2] !== L[2]) a.setTone(L[2]); if (a.L[0] !== L[0]) a.setColour(L[0]); if (a.L[1] !== L[1]) a.setWear(L[1]); a.L = L; a.name = p.name; a.age += dt; const q = PLACES[i]; a.update(dt, { at: [X(0) + q[0], .85, q[1]], up: [0, 1, 0], v: [0, 0, 0], yaw: Math.PI + (i ? 0 : turnTo * 1.6), pitch: 0, fly: false, ground: true, cast: 0, charge: 0, punch: -1, dash: -1, hit: -1, dead: -1, born: a.age < 2 ? a.age : -1, hp: 1, shield: 0, seen: false }) })
  }
  N.idle = idle
  const save = () => { store('rift-look', JSON.stringify(N.look)); store('rift-name', N.name); const p = at0(N.id); if (p && N.line) { p.name = N.name; p.look = [...N.look]; p.set = N.set; paint(); lobby() } tellAll(card()); if (N.host) sign() }
  COLOURS.forEach((c, i) => { const b = button('dot', null, () => { N.look[0] = i; face(); save() }); b.title = c.name; b.setAttribute('aria-label', c.name); b.style.setProperty('--c', CSS[i]); $('#colour').append(b) })
  for (const [id, L, at] of [['#wear', WEAR, 1], ['#tone', TONES, 2]]) L.forEach((c, i) => $(id).append(button('seg', c.name, () => { N.look[at] = i; face(); save() })))
  function face() { ['#colour', '#wear', '#tone'].forEach((id, k) => [...$(id).children].forEach((b, i) => b.setAttribute('aria-pressed', (k ? N.look[k] : N.line ? at0(N.id)?.colour ?? N.look[0] : N.look[0]) === i))) } face()
  $('#nick').value = N.name; $('#nick').onchange = () => { N.name = clean($('#nick').value); $('#nick').value = N.name; save() }; $('#nick').onkeydown = e => { e.stopPropagation(); if (e.key === 'Enter') $('#nick').blur() }

  // ---- the spells: four within the points and one great one. A set that is not whole yet is not sent: the last whole one stays ----
  let pick = [...N.set], kind = 'all', hint = ''; const kitBox = $('#kit'), cards = new Map(), missing = () => pick.slice(0, SLOTS).filter(x => !x).length
  const needs = () => { const n = missing(); return n ? `Choose ${many(n, 'more spell', 'more spells')}` : pick[SLOTS] ? '' : 'Choose a great spell' }
  for (const box of document.querySelectorAll('.sets')) for (const s of SETS) { const b = button('seg', s.name, () => { pick = [...s.set]; hint = ''; choose() }); b.dataset.set = s.id; b.title = s.note; box.append(b) }
  for (const k of KIT) {
    const b = button('card', null, () => take(k)), top = el('span', 'top'), use = (side, i) => { const e = el('span', 'use'), rest = k.cd[i] > 2 ? `, rests ${Math.round(k.cd[i])} s` : ''; e.append(mouse(side), el('span', '', k.long[i])); if (!k.ult && k.mana[i]) e.append(el('small', '', `${k.mana[i]} mana${rest}`)); return e }; b.dataset.id = k.id; b.style.setProperty('--c', tint(k))
    top.append(el('em'), el('b', '', k.name)); if (!k.ult) top.append(el('span', 'kind', KINDS[k.kind]), el('span', 'cost', many(k.cost, 'point'))); b.append(top, use('l', 0)); if (k.R) b.append(use('r', 1)); cards.set(k.id, b); $(k.ult ? '#great' : '#cards').append(b)
  }
  for (const [id, title] of [['all', 'All'], ...Object.entries(KINDS)]) { const b = button('seg', title, () => { kind = id; choose() }); b.dataset.k = id; $('#kinds').append(b) }
  function take(k) {
    hint = ''; const i = pick.indexOf(k.id), left = POINTS - costOf(pick); if (k.ult) pick[SLOTS] = k.id; else if (i >= 0) pick[i] = null; else if (!missing()) hint = `All four places are taken. Take one out first, then choose ${k.name}.`; else if (k.cost > left) hint = `${k.name} costs ${many(k.cost, 'point')}, you have ${left} left. Take a dearer spell out first.`; else pick[pick.slice(0, SLOTS).findIndex(x => !x)] = k.id; choose()
  }
  const slot = (i, on, text) => { const k = byId[pick[i]], b = button('slot' + (k ? '' : ' empty'), null, on); b.append(el('em', '', i + 1), el('b', '', k?.name ?? (i === SLOTS ? 'Great spell' : 'Empty'))); if (k) b.style.setProperty('--c', tint(k)); if (text) b.append(el('span', '', k ? text(k) : 'Choose one')); return b }
  function choose() {
    const n = missing(), spent = costOf(pick), ok = valid(pick), same = SETS.find(s => s.set.every((x, i) => i === SLOTS ? x === pick[i] : pick.slice(0, SLOTS).includes(x)))
    for (const [id, b] of cards) { const i = pick.indexOf(id), k = byId[id]; b.setAttribute('aria-pressed', i >= 0); b.querySelector('em').textContent = i >= 0 ? i + 1 : ''; b.classList.toggle('dear', i < 0 && !k.ult && (!n || spent + k.cost > POINTS)); if (!k.ult) b.hidden = kind !== 'all' && k.kind !== kind } for (const b of $('#kinds').children) b.setAttribute('aria-pressed', b.dataset.k === kind)
    for (const b of document.querySelectorAll('[data-set]')) b.setAttribute('aria-pressed', b.dataset.set === same?.id); for (const e of document.querySelectorAll('.setnote')) e.textContent = same ? same.note : 'Your own set.'
    $('#pips').replaceChildren(...Array.from({ length: POINTS }, (_, i) => el('i', i < spent ? 'on' : ''))); $('#points').textContent = hint || (ok ? 'Your set is full. To change it, take a spell out below.' : `${POINTS - spent} of ${POINTS} points left. Stronger spells cost more.`); $('#points').classList.toggle('hot', !!hint)
    $('#slots').replaceChildren(...pick.map((id, i) => { const b = slot(i, () => { hint = ''; pick[i] = null; choose() }); b.disabled = !id; b.title = id ? 'Take it out' : ''; return b })); $('#mine').replaceChildren(...pick.map((_, i) => { const li = el('li'); li.append(slot(i, () => open_(true), k => k.short[0] + (k.R && k.short[1] ? `, ${k.short[1].toLowerCase()}` : ''))); return li }))
    $('#done').disabled = !ok; $('#done').textContent = ok ? 'Take these spells' : needs(); if (ok && N.phase !== 'match' && pick.join() !== N.set.join()) { N.set = [...pick]; store('rift-set', JSON.stringify(N.set)); tellAll(card()) } $('#brief').replaceChildren(...N.set.map((id, i) => { const k = byId[id], e = el('li'); e.style.setProperty('--c', tint(k)); e.append(el('em', '', i + 1), el('b', '', k.name)); return e })); lobby()
  }
  /** The page of all spells opens over the room. Closed half way, it leaves the last whole set. */
  function open_(on) { if (kitBox.hidden === !on) return; kitBox.hidden = !on; if (!on && !valid(pick)) { pick = [...N.set]; hint = ''; choose() } else lobby(); if (on) { $('#cards').scrollTop = 0; $('#kit .card').focus({ preventScroll: true }) } }
  /** In the middle of a fight the page opens over it, the fight goes on, and the new set is taken only as a whole. */
  const within = () => N.phase === 'match' && N.stage !== 'end' && !!G.net, change = () => { if (!within()) return; pick = [...N.set]; hint = ''; choose(); G.screen('online'); open_(true) }
  const close = take => { if (within()) { if (take && valid(pick) && pick.join() !== N.set.join()) { N.set = [...pick]; store('rift-set', JSON.stringify(N.set)); const p = at0(N.id); if (p) p.set = N.set; G.L0.clear(); N.hands.change(N.set, N.t); tellAll(card()) } pick = [...N.set]; hint = ''; choose(); open_(false); G.screen('play') } else open_(false) }
  $('#whole2').onclick = () => { G.screen('play'); N.whole() }; $('#swap2').onclick = change; addEventListener('keydown', e => { if (e.repeat || G.mode !== 'play' || typing() || /^(INPUT|TEXTAREA)$/.test(document.activeElement?.tagName)) return; if (e.code === 'KeyB') change(); if (e.code === 'KeyH' && within()) N.whole() })
  for (const b of document.querySelectorAll('.pick')) b.onclick = () => open_(true); $('#done').onclick = () => close(true); $('#undo').onclick = () => close(false); $('#change').onclick = () => { if (N.phase === 'match') C.end(); lobby(); G.screen('online'); open_(true) }
  addEventListener('keydown', e => { if (e.key === 'Escape' && G.mode === 'online' && !kitBox.hidden) { e.stopImmediatePropagation(); close(false) } }, true)

  // ---- the first page and the room ----
  let unwatch = null, open = null, quick = false, rules = null, known = ''; const okay = new Set() /* who said: I am ready */, join = r => { quick = false; C.open(r, false) }
  said.ok = (from, o) => { okay[o.on === true ? 'add' : 'delete'](from); lobby() }; said.rules = (from, o) => { if (from === 0 && [180, 300, 600].includes(o.long)) { rules = { long: o.long, open: o.open === true }; lobby() } }
  const law = () => { if (N.host) tellAll({ k: 'rules', long: N.long, open: $('#public').checked }) }
  function lobby(note) {
    const in_ = N.phase === 'lobby' || N.phase === 'joining', kit = !kitBox.hidden; $('#enter').hidden = in_ || kit; $('#lobby').hidden = !in_ || kit; get('#dock').classList.toggle('on', !!N.line); if (note != null) $('#note').textContent = note
    if (!in_ && N.phase === 'off') { okay.clear(); rules = null; known = ''; N.told = false; if (note && quick) { quick = false; return make(true) } }
    if (!in_ && N.phase === 'off' && G.mode === 'online') unwatch ??= watch(list); else if (unwatch) { unwatch(); unwatch = null; open = null } if (!in_) return
    const all = sorted(), ids = all.map(p => p.id).join(); if (N.phase === 'lobby' && known !== ids) { known = ids; quick = false; for (const id of okay) if (!at0(id)) okay.delete(id); law(); if (okay.has(N.id)) tellAll({ k: 'ok', on: true }) }
    $('#roomcode').textContent = $('#code2').textContent = N.line?.room ?? ''; $('#link').value = N.line ? new URL(`?room=${N.line.room}`, location.origin + location.pathname).href : ''; $('#far').hidden = !/^(127\.|localhost)/.test(location.hostname); seats(); face()
    const need = needs(), n = all.length, late = all.filter(p => p.id && !okay.has(p.id)).map(p => p.name), ready = okay.has(N.id), host = at0(0)?.name ?? 'The host', go = $('#go'), R = N.host ? { long: N.long, open: $('#public').checked } : rules
    $('#st-spells').textContent = `${SLOTS - missing()} of ${SLOTS}${pick[SLOTS] ? ' and the great one' : ', no great one'}`; $('#st-who').textContent = `${n} of ${MOST} here`; for (const [id, on] of [['#s-you', true], ['#s-spells', !need], ['#s-who', n > 1]]) $(id).classList.toggle('done', on)
    go.disabled = N.phase !== 'lobby'; go.setAttribute('aria-pressed', !N.host && ready); go.textContent = N.phase !== 'lobby' ? 'Connecting…' : need || (N.host ? n < 2 ? 'Try the spells alone' : 'Start the match' : ready ? 'Ready' : 'I am ready')
    $('#waiting').textContent = N.phase !== 'lobby' ? 'Looking for the room.' : need ? 'A full set is four spells and one great spell.' : N.host ? n < 2 ? 'A match needs one more player. Send the link, or practise: others can join while you play.' : late.length ? `Still choosing: ${late.join(', ')}. You can start without waiting.` : 'Everyone is ready.' : ready ? `${host} starts the match. Press again if you are not ready.` : `Tell ${host} that you have chosen. ${host} starts the match.`
    $('#hostbox').hidden = !N.host; $('#rules').hidden = N.host || !R; if (R) $('#rules').textContent = `${R.long / 60} minutes. ${R.open ? 'Anyone can join.' : 'Only by code or link.'}`
  }
  function seats() {
    const all = sorted(); $('#who').replaceChildren(...all.map(p => { const e = el('li'), i = p.id, me = i === N.id; e.dataset.who = i; e.style.setProperty('--c', css(p)); e.append(el('i'), el('b', '', p.name), el('span', 'tag', [i === 0 ? 'host' : '', me ? 'you' : ''].filter(Boolean).join(', ')), el('span', 'state' + (okay.has(i) ? ' yes' : ''), i === 0 ? '' : okay.has(i) ? 'ready' : 'choosing')); const q = el('span', 'ping'); q.dataset.ping = i; e.append(q, micOf(p)); if (!me) { const off = voice.muted.has(i), b = button('mute', off ? 'Muted' : 'Mute', () => { voice.mute(i); seats() }); b.setAttribute('aria-pressed', off); b.title = 'Only the voice. You still see what is written.'; e.append(b) } return e }), ...Array.from({ length: Math.max(0, MOST - all.length) }, () => el('li', 'empty', 'Free place'))); pings()
  }
  function pings() { for (const e of document.querySelectorAll('[data-ping]')) { const id = +e.dataset.ping, ms = ping(id), t = ms == null ? '' : `${quality(ms)}, ${ms} ms`; if (e.textContent !== t) { e.textContent = t; e.className = 'ping ' + (ms == null ? '' : quality(ms)); e.title = ms == null ? '' : `Connection ${N.line?.direct?.(id) ? 'straight between your computers' : 'through the server'}` } } }
  function list(L) { open = L; const box = $('#rooms'); if (!L) return box.replaceChildren(el('p', 'event', WEB ? 'No answer from the room server yet. Trying again…' : 'The room server is not running. Start it with: npm run rift')); if (!L.length) return box.replaceChildren(el('p', 'event', 'Nobody is waiting now. Press Play now: others will see your room here.')); box.replaceChildren(...L.map(r => { const b = button('room', null, () => join(r.code)), full = r.n >= r.of; b.disabled = full; b.append(el('b', '', `${r.name || 'Someone'}’s room`), el('span', '', `${r.n} of ${r.of}, ${full ? 'full' : r.stage === 'match' ? 'fighting now' : 'waiting'}`)); return b })) }
  const sign = () => N.line?.tell({ name: N.name, open: $('#public').checked, stage: N.phase === 'match' ? 'match' : 'lobby' }); N.sign = sign; $('#public').onchange = $('#public2').onchange = e => { shown(e.target.checked); sign(); law(); lobby() }
  const shown = on => { $('#public').checked = $('#public2').checked = on }, make = all => { if (all) shown(true); C.open(code(), true) }
  for (const m of [3, 5, 10]) { const b = button('seg', `${m} min`, () => { N.long = m * 60; for (const x of $('#long').children) x.setAttribute('aria-pressed', x === b); law(); lobby() }); b.setAttribute('aria-pressed', m === 5); $('#long').append(b) }
  const start = () => { if (!N.host) return; okay.clear(); tellAll({ k: 'start' }); C.begin(false) }, enter = () => { const c = $('#code').value.trim(), m = /room=([a-z0-9]+)/i.exec(c), r = (m ? m[1] : c).toUpperCase(); if (r) join(r); else { $('#note').textContent = 'Write the code of the room first, or paste the link.'; $('#code').focus() } }
  /** Into a room that waits, the fullest first; if there is none, a new one that all can see. */
  $('#quick').onclick = async () => { const b = $('#quick'); b.disabled = true; for (let i = 0; i < 15 && !open; i++) await new Promise(r => setTimeout(r, 100)); b.disabled = false; if (N.phase !== 'off') return; const r = (open ?? []).filter(r => r.stage !== 'match' && r.n < r.of).sort((a, b) => b.n - a.n)[0]; if (r) { quick = true; C.open(r.code, false) } else make(true) }
  $('#make').onclick = () => { quick = false; make(false) }; $('#join').onclick = enter; $('#code').onkeydown = e => { e.stopPropagation(); if (e.key === 'Enter') enter() }
  $('#copy').onclick = async () => { const b = $('#copy'); try { await navigator.clipboard.writeText($('#link').value); b.textContent = 'Copied. Now send it' } catch { $('#link').hidden = false; $('#link').select() } setTimeout(() => { b.textContent = 'Copy the link for friends' }, 2000) }
  $('#go').onclick = () => { if (needs()) return open_(true); if (N.host) return start(); const on = !okay.has(N.id); okay[on ? 'add' : 'delete'](N.id); tellAll({ k: 'ok', on }); lobby() }; $('#again').onclick = start
  const out = to => () => { C.leave(); const u = new URL(location.href); u.searchParams.delete('room'); history.replaceState(null, '', u); G.screen(to); lobby('') }; $('#out').onclick = out('online'); $('#out2').onclick = $('#quit2').onclick = out('menu'); $('#on2').onclick = () => G.screen('play')
  N.asked = new URLSearchParams(location.search).get('room'); N.opened = id => { carry(); get('#dock').classList.toggle('page', id === 'result' || id === 'pause2'); if (id === 'online') { lobby(); if (C.city) G.build(1) /* while names and spells are chosen */ } else { if (id !== 'play') open_(false); if (unwatch) { unwatch(); unwatch = null; open = null } } }
  /** A link leads straight into the room: name and clothes can be changed there. */
  N.byLink = () => { join(N.asked.toUpperCase()); G.screen('online') }
  mic(); choose(); return { lobby, sign, panel, results, start, note, talk, words, typing, past, bare }
}
