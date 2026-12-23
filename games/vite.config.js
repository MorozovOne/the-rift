import { defineConfig } from 'vite'
import { fileURLToPath } from 'node:url'
const here = fileURLToPath(new URL('.', import.meta.url)), root = fileURLToPath(new URL('..', import.meta.url))
export default defineConfig({
  root: here, base: './', publicDir: root + 'assets',
  server: { port: 5180, strictPort: true, host: '127.0.0.1', hmr: false, fs: { allow: [root] } },
  optimizeDeps: { include: ['three/webgpu', 'three/tsl', '@dimforge/rapier3d-compat'] },
  build: { target: 'esnext', outDir: root + 'games-dist', emptyOutDir: true, rollupOptions: { input: { index: here + 'index.html', 'the-rift': here + 'the-rift/index.html' } } },
})
