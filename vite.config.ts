import { defineConfig } from 'vite'
import preact from '@preact/preset-vite'
import { copyFileSync, mkdirSync } from 'node:fs'

/** Text recognition runs in a worker with WebAssembly; they are served by this app (public/tesseract), not a CDN. */
function tesseractFiles() {
  return {
    name: 'tesseract-files',
    buildStart() {
      mkdirSync('public/tesseract', { recursive: true })
      copyFileSync('node_modules/tesseract.js/dist/worker.min.js', 'public/tesseract/worker.min.js')
      for (const v of ['lstm', 'simd-lstm', 'relaxedsimd-lstm']) {
        copyFileSync(`node_modules/tesseract.js-core/tesseract-core-${v}.wasm.js`, `public/tesseract/tesseract-core-${v}.wasm.js`)
      }
    },
  }
}

// Served from https://<user>.github.io/<repo>/ : relative base works for any path.
export default defineConfig({
  base: './',
  plugins: [preact(), tesseractFiles()],
  build: { target: 'es2020', assetsInlineLimit: 0 },
  test: { environment: 'node', include: ['tests/unit/**/*.test.ts'] },
} as any)
