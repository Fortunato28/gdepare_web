import { defineConfig } from 'vite'
import preact from '@preact/preset-vite'

// Served from https://<user>.github.io/<repo>/ : relative base works for any path.
export default defineConfig({
  base: './',
  plugins: [preact()],
  build: { target: 'es2020', assetsInlineLimit: 0 },
  test: { environment: 'node', include: ['tests/unit/**/*.test.ts'] },
} as any)
