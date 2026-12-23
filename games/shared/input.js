// Keyboard, mouse look and gamepad in one place. Tools can press keys with input.down.add('KeyW').
export const input = { down: new Set(), pressed: new Set(), mx: 0, my: 0, buttons: 0, clicked: 0, wheel: 0, locked: false, pad: null, sensitivity: 1, lockTarget: null }
addEventListener('keydown', e => { if (e.repeat) return; input.down.add(e.code); input.pressed.add(e.code); const free = !document.pointerLockElement, on = free && e.target.closest?.('button, input, select, a'); if (['Space', 'ArrowUp', 'ArrowDown'].includes(e.code) && !on || e.code === 'Tab' && !free) e.preventDefault() }) // with a free pointer the keys belong to the menu: Tab walks its buttons, Space presses them
addEventListener('click', e => { if (e.detail) e.target.closest?.('button')?.blur() }) // a button pressed by mouse gives the keys back to the game
addEventListener('keyup', e => input.down.delete(e.code)); addEventListener('blur', () => { input.down.clear(); input.buttons = 0 })
addEventListener('mousemove', e => { if (input.locked) { input.mx += e.movementX; input.my += e.movementY } })
addEventListener('mousedown', e => { if (!input.lockTarget || input.locked) { input.buttons |= 1 << e.button; input.clicked |= 1 << e.button } }); addEventListener('mouseup', e => { input.buttons &= ~(1 << e.button) })
addEventListener('wheel', e => { input.wheel += Math.sign(e.deltaY) }, { passive: true }); addEventListener('contextmenu', e => e.preventDefault())
document.addEventListener('pointerlockchange', () => { input.locked = document.pointerLockElement !== null; if (!input.locked) input.onunlock?.() })
export const lockMouse = el => { input.lockTarget = el; return el.requestPointerLock?.()?.catch?.(() => { }) }
export const key = (...c) => c.some(k => input.down.has(k)), hit = (...c) => c.some(k => input.pressed.has(k))
export const axis = (neg, pos) => (key(...pos) ? 1 : 0) - (key(...neg) ? 1 : 0)
/** Call first in a frame. */ export const pollPad = () => { const p = navigator.getGamepads?.().find(p => p); input.pad = p ? { lx: dz(p.axes[0]), ly: dz(p.axes[1]), rx: dz(p.axes[2]), ry: dz(p.axes[3]), lt: p.buttons[6]?.value ?? 0, rt: p.buttons[7]?.value ?? 0, b: p.buttons.map(b => b.pressed) } : null; return input.pad }
const dz = v => Number.isFinite(v) && Math.abs(v) >= .12 ? v : 0 // a pad may have two axes only
let menuPad = [], menuHeld = 0
/** A menu by gamepad alone: cross or left stick moves, A presses, left and right move a slider. Call every frame while a menu is open. */
export function padMenu(root = document) {
  const p = input.pad ?? pollPad(); if (!p) { menuPad = []; return } const was = menuPad; menuPad = [...p.b]; menuPad.y = Math.abs(p.ly) > .6 ? Math.sign(p.ly) : 0; menuPad.x = Math.abs(p.lx) > .6 ? Math.sign(p.lx) : 0
  const tap = i => p.b[i] && !was[i], list = [...root.querySelectorAll('button, input, a[href]')].filter(e => !e.disabled && e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden'); if (!list.length) return; const at = list.indexOf(document.activeElement)
  const dy = tap(13) || menuPad.y > 0 && !(was.y > 0) ? 1 : tap(12) || menuPad.y < 0 && !(was.y < 0) ? -1 : 0, dx = tap(15) || menuPad.x > 0 && !(was.x > 0) ? 1 : tap(14) || menuPad.x < 0 && !(was.x < 0) ? -1 : 0, el = list[at]
  if (dx && el?.type === 'range') { el[dx > 0 ? 'stepUp' : 'stepDown'](); el.dispatchEvent(new Event('input', { bubbles: true })); return }
  const d = dy || dx; if (d) list[at < 0 ? 0 : (at + d + list.length) % list.length].focus(); else if (tap(0)) (el ?? list[0]).click()
}
/** Call last in a frame. */ export const endInput = () => { input.pressed.clear(); input.mx = input.my = input.clicked = input.wheel = 0 }
