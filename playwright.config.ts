import { defineConfig } from '@playwright/test'

// Ruling R3/R21: use the system Chrome (channel 'chrome'); never download browsers.
export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 60_000,
  use: { baseURL: 'http://localhost:5179', channel: 'chrome', headless: true },
  webServer: {
    command: 'npx vite --port 5179 --strictPort',
    url: 'http://localhost:5179',
    reuseExistingServer: false,
    timeout: 60_000,
  },
})
