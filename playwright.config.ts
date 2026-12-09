import { defineConfig } from '@playwright/test'

// Ruling R3/R21: use the system Chrome (channel 'chrome'); never download browsers.
// Two projects: `dev` runs the UI specs against the Vite dev server; `built` runs the
// offline and single-file specs against fresh production builds (service workers do not
// run in dev mode), so the built server's command builds dist/ and dist-single/ first.
const DEV = 'http://localhost:5179'
const BUILT = 'http://localhost:4179'
const builtSpecs = /(offline|singlefile)\.spec\.ts/

export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 60_000,
  use: { channel: 'chrome', headless: true },
  projects: [
    { name: 'dev', testIgnore: builtSpecs, use: { baseURL: DEV } },
    { name: 'built', testMatch: builtSpecs, use: { baseURL: BUILT } },
  ],
  webServer: [
    {
      command: 'npx vite --port 5179 --strictPort',
      url: DEV,
      reuseExistingServer: false,
      timeout: 60_000,
    },
    {
      command: 'npx vite build && npx vite build --mode single && npx vite preview --port 4179 --strictPort',
      url: BUILT,
      reuseExistingServer: false,
      timeout: 180_000,
    },
  ],
})
