// node test/avatar.mjs [scenes] : the other players in every state on one sheet, plus what an update costs
import { chromium } from 'playwright-core'
import sharp from 'sharp'
import { mkdirSync } from 'node:fs'
const dir = process.env.OUT ?? '/private/tmp/claude-501/s/854664641243/scratchpad/avatar', bad = new Set(), W = 960, H = 540; mkdirSync(dir, { recursive: true })
setTimeout(() => { console.log('FAILED too long', [...bad].join('\n').slice(0, 1500)); process.exit(2) }, 58000).unref()
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-unsafe-webgpu', '--use-angle=metal', '--mute-audio'] }), p = await b.newPage({ viewport: { width: W, height: H } })
p.on('pageerror', e => bad.add(e.stack)); p.on('console', m => m.type() === 'error' && bad.add(m.text())); await p.goto('http://127.0.0.1:5180/the-rift/test/avatar.html?manual&dpr=1'); await p.waitForFunction(() => window.__game?.ready, null, { timeout: 40000 })
// scene, frames before the picture, camera
const SHOTS = [['stand', 40], ['back', 40], ['walk', 80], ['run', 75], ['run', 82, [5, 1.4, 2]], ['strafe', 80], ['jump', 90], ['hover', 60], ['fly', 90, [5.5, 2.2, 3.5, .8]], ['flyside', 90, [0, 1.8, 7.5, 1]], ['cast', 60], ['cast', 60, [1.2, 1.7, 2.6]], ['punch', 90], ['punch', 90, [1.6, 1.55, 1.5]], ['hit', 90], ['dash', 90, [6, 2, 3]], ['die', 90], ['born', 90], ['ceiling', 60, [0, 2.2, 7, 1]], ['far', 60], ['hidden', 30]], only = process.argv[2]?.split(','), cells = []
for (const [i, [name, n, cam]] of SHOTS.entries()) { if (only && !only.includes(name)) continue; await p.evaluate(async ([v, n, c]) => { await __game.goto(v, ...(c ? [c] : [])); await __game.step(n) }, [name, n, cam]); const f = await p.screenshot({ type: 'jpeg', quality: 90 }); if (only) await sharp(f).toFile(`${dir}/${name}-${i}.jpg`); cells.push(f) }
const cost = await p.evaluate(async () => { const a = __game.avatar; await __game.goto('run'); a.all[3].visible = false; a.cost(); await __game.step(120); const run = a.cost(); await __game.goto('fly'); a.all[3].visible = false; a.cost(); await __game.step(120); return { run, fly: a.cost(), plates: a.all.map(x => x.label.textContent) } }); await b.close()
const w = 640, h = 360, cols = 4; await sharp({ create: { width: w * cols, height: h * Math.ceil(cells.length / cols), channels: 3, background: '#000' } }).composite(await Promise.all(cells.map(async (f, i) => ({ input: await sharp(f).resize(w, h).toBuffer(), left: i % cols * w, top: (i / cols | 0) * h })))).jpeg({ quality: 88 }).toFile(dir + '/sheet.jpg')
console.log('update of 3, ms [median, p95]', JSON.stringify(cost)); console.log(bad.size ? 'FAILED ' + [...bad].join('\n').slice(0, 2500) : 'ok'); process.exit(bad.size ? 1 : 0)
