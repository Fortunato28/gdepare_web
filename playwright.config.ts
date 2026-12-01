import { defineConfig, devices } from '@playwright/test'

// Locally: Chromium with an iPhone-sized screen. On GitHub's macOS machines also WebKit (Safari's engine).
const browsers = (process.env.BROWSERS ?? 'chromium').split(',')
export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 60_000,
  // On GitHub, failures also show as annotations on the run.
  reporter: process.env.CI ? [['github'], ['list']] : 'list',
  use: { baseURL: 'http://localhost:4173/', trace: 'retain-on-failure' },
  webServer: { command: 'npx vite preview --port 4173 --strictPort', url: 'http://localhost:4173/', reuseExistingServer: true },
  projects: browsers.map((b) => ({
    name: b,
    use: { ...devices['iPhone 13'], browserName: b as 'chromium' | 'webkit', ...(b === 'chromium' ? { isMobile: false, hasTouch: true } : {}) },
  })),
})
