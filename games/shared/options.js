// One settings panel for every game: volumes, mouse, whatever the game adds. Markup is plain, each game styles it (.opt, .opt label, .opt input, .opt output).
import { setLevel, setVolume, setMuted, audio } from './audio.js'
import { input } from './input.js'
const KEY = 'options', saved = (() => { try { return JSON.parse(localStorage.getItem(KEY)) ?? {} } catch { return {} } })()
export const options = { volume: .7, sfx: 1, ambience: 1, music: .8, voice: 1, mouse: 1, ...saved }
const APPLY = { volume: setVolume, sfx: v => setLevel('sfx', v), ambience: v => setLevel('ambience', v), music: v => setLevel('music', v), voice: v => setLevel('voice', v), mouse: v => { input.sensitivity = v } }
export function setOption(k, v) { options[k] = v; APPLY[k]?.(v); try { localStorage.setItem(KEY, JSON.stringify(options)) } catch { /* private window */ } }
for (const k in APPLY) APPLY[k](options[k])
/** rows: extra lines [key, label, min, max, step, format?, apply?]. Returns the element. */
export function optionsPanel({ mouse = true, voices = false, rows = [] } = {}) {
  const pct = v => Math.round(v * 100), all = [['volume', 'Master volume', 0, 1, .05, pct], ['sfx', 'Effects', 0, 1, .05, pct], ['ambience', 'Ambience', 0, 1, .05, pct], ['music', 'Music', 0, 1, .05, pct], ...(voices ? [['voice', 'Voices', 0, 1, .05, pct]] : []), ...(mouse ? [['mouse', 'Mouse sensitivity', .2, 3, .1, v => (+v).toFixed(1)]] : []), ...rows], box = document.createElement('div'); box.className = 'opt'
  for (const [k, label, min, max, step, format = v => v, apply] of all) { if (apply) { APPLY[k] = apply; options[k] ??= max; apply(options[k]) } const l = document.createElement('label'), s = document.createElement('span'), i = document.createElement('input'), o = document.createElement('output'); s.textContent = label; Object.assign(i, { type: 'range', min, max, step, value: options[k] }); const show = () => { o.textContent = format(i.value); i.style.setProperty('--v', (i.value - min) / (max - min)) }; i.oninput = () => { setOption(k, +i.value); show() }; show(); l.append(s, i, o); box.append(l) }
  const m = document.createElement('label'), c = document.createElement('input'), t = document.createElement('span'); t.textContent = 'Mute'; c.type = 'checkbox'; c.checked = audio.muted; c.onchange = () => setMuted(c.checked); m.append(t, c); m.className = 'mute'; box.append(m); return box }
