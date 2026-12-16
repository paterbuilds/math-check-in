import { defineConfig } from '@playwright/test'

// Ruling R3/R21: use the system Chrome (channel 'chrome'); never download browsers.
// Two projects: `dev` runs the UI specs against the Vite dev server; `built` runs the
// offline and single-file specs against fresh production builds (service workers do not
// run in dev mode), so the built server's command builds dist/ and dist-single/ first.
// Ruling F8: data.spec.ts runs in both (it makes its items in Node); geometry.spec.ts imports /src in the page, so dev only.
const DEV = 'http://localhost:5179'
const BUILT = 'http://localhost:4179'
const builtOnly = /(offline|singlefile)\.spec\.ts/
const builtSpecs = /(offline|singlefile|data)\.spec\.ts/

export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 60_000,
  use: { channel: 'chrome', headless: true },
  projects: [
    { name: 'dev', testIgnore: builtOnly, use: { baseURL: DEV } },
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
