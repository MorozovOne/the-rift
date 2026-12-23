// node games/the-rift/server.mjs [--wifi] : the rooms of The Rift. Knows nothing about the game: it only passes messages between up to seven players of a room.
// Without --wifi it listens to this Mac alone. With --wifi it also gives the built game (games-dist) to the home network over https: browsers draw with WebGPU only on a safe page.
import { createServer as http } from 'node:http'; import { createServer as https } from 'node:https'
import { execFileSync } from 'node:child_process'; import { existsSync, readFileSync, createReadStream, mkdirSync, statSync, realpathSync } from 'node:fs'
import { networkInterfaces, homedir } from 'node:os'; import { fileURLToPath } from 'node:url'; import { join, normalize, extname, sep } from 'node:path'
import { rooms } from './rooms.mjs'; export { rooms }
const root = fileURLToPath(new URL('../../', import.meta.url)), wifi = process.argv.includes('--wifi'), PORT = +(process.env.PORT ?? (wifi ? 5189 : 5188))
const TYPE = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.wasm': 'application/wasm', '.jpg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2', '.glb': 'model/gltf-binary', '.ktx2': 'image/ktx2', '.mp3': 'audio/mpeg', '.m4a': 'audio/mp4', '.ogg': 'audio/ogg', '.wav': 'audio/wav', '.svg': 'image/svg+xml' }
/** Only the built Rift and the open assets it uses. Private models, notes and the rest of the project are never given out. */
export function files(dist, assets) {
  const inside = (base, p) => { try { const b = realpathSync(base), f = realpathSync(normalize(join(base, p))); return f.startsWith(b + sep) && statSync(f).isFile() ? f : null } catch { return null } }
  return (req, res) => {
    let p; try { p = decodeURIComponent(new URL(req.url, 'http://x').pathname) } catch { p = '' } if (p === '/' || p === '/the-rift/') p = '/the-rift/index.html'
    const closed = !p || /(^|\/)\.|\/private(\/|$)|\.(md|txt|mjs|map)$/i.test(p), f = closed ? null : p.startsWith('/the-rift/') && p.endsWith('.html') ? (p === '/the-rift/index.html' ? inside(dist, p) : null) : /^\/assets\/[^/]+$/.test(p) ? inside(dist, p) : inside(assets, p)
    if (!f || req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(404); return res.end() } const size = statSync(f).size, m = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range ?? ''), a = m ? +m[1] : 0, b = m && m[2] ? Math.min(+m[2], size - 1) : size - 1; if (a > b) { res.writeHead(416); return res.end() }
    res.writeHead(m ? 206 : 200, { 'content-type': TYPE[extname(f)] ?? 'application/octet-stream', 'content-length': b - a + 1, 'accept-ranges': 'bytes', ...(m ? { 'content-range': `bytes ${a}-${b}/${size}` } : {}), 'x-content-type-options': 'nosniff', 'cache-control': p.endsWith('.html') ? 'no-cache' : 'max-age=3600' }); if (req.method === 'HEAD') return res.end(); createReadStream(f, { start: a, end: b }).pipe(res)
  }
}
const home = () => Object.values(networkInterfaces()).flat().find(n => n.family === 'IPv4' && !n.internal && /^(192\.168|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(n.address))?.address
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const log = (...a) => console.log(new Date().toTimeString().slice(0, 8), ...a)
  if (!wifi) { const s = http((q, r) => { r.writeHead(200); r.end('The Rift: rooms') }); rooms(s, { log, allow: o => !o || /^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(o) }); s.on('error', e => { console.log(e.code === 'EADDRINUSE' ? 'rooms: already running' : e.message); process.exit(e.code === 'EADDRINUSE' ? 0 : 1) }); s.listen(PORT, '127.0.0.1', () => console.log(`rooms: ws://127.0.0.1:${PORT}`)) }
  else {
    const ip = process.env.HOST ?? home() /* HOST=127.0.0.1: try it on this Mac only */; if (!ip) { console.error('No home network found.'); process.exit(1) } if (!existsSync(join(root, 'games-dist/the-rift/index.html'))) { console.error('Build first: npm run games:build'); process.exit(1) }
    // the key stays outside the project, so that it can never be given out or published with it
    const dir = join(homedir(), '.config/rift'), key = join(dir, ip + '.key'), crt = join(dir, ip + '.crt'); if (!existsSync(crt)) { mkdirSync(dir, { recursive: true, mode: 0o700 }); execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '365', '-keyout', key, '-out', crt, '-subj', '/CN=the-rift.local', '-addext', `subjectAltName=IP:${ip},IP:127.0.0.1`], { stdio: 'ignore' }) }
    const s = https({ key: readFileSync(key), cert: readFileSync(crt) }, files(join(root, 'games-dist'), join(root, 'assets'))); rooms(s, { log, allow: o => { try { return ['127.0.0.1', ip].includes(new URL(o).hostname) } catch { return !o } } }); s.listen(PORT, ip, () => console.log(`Open on any computer at home: https://${ip}:${PORT}/ (the browser will warn once about the home-made certificate)`))
  }
}
