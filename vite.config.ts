import preact from '@preact/preset-vite'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'
import { viteSingleFile } from 'vite-plugin-singlefile'

// `vite build` → installable offline PWA in dist/.
// `vite build --mode single` → one self-contained dist-single/index.html (no service worker,
// fonts and scripts inlined) that works when opened straight from disk.
export default defineConfig(({ mode }) => {
  if (mode === 'single') {
    return {
      plugins: [preact(), viteSingleFile()],
      publicDir: false,
      build: { outDir: 'dist-single' },
    }
  }
  return {
    plugins: [
      preact(),
      VitePWA({
        registerType: 'autoUpdate',
        injectRegister: 'script',
        manifest: {
          name: 'Math check-in',
          short_name: 'Math check-in',
          description: 'A math check-in that works offline.',
          start_url: '.',
          scope: '.',
          display: 'standalone',
          background_color: '#ffffff',
          theme_color: '#7F77DD',
          icons: [
            { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
            { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
            { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
            { src: 'icon.svg', sizes: 'any', type: 'image/svg+xml' },
          ],
        },
        workbox: {
          // Precache everything the app needs, fonts included, so it runs with no network.
          // (The manifest and its icons are added to the precache by the plugin itself.)
          globPatterns: ['**/*.{html,js,css,woff2,woff}'],
          navigateFallback: 'index.html',
          cleanupOutdatedCaches: true,
        },
      }),
    ],
  }
})
