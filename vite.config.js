import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
import { viteStaticCopy } from 'vite-plugin-static-copy'
import { resolve } from 'path'
import { commitSha } from './brand-kit/scripts/commit-sha.mjs'

// https://vite.dev/config/
export default defineConfig({
  define: {
    __COMMIT_SHA__: JSON.stringify(commitSha()),
  },
  resolve: {
    alias: {
      canvg: resolve(__dirname, 'src/canvgStub.js'),
      '@brand/BrandBanner': resolve(__dirname, 'brand-kit/component/BrandBanner.jsx'),
      '@brand/SplashScreen': resolve(__dirname, 'brand-kit/component/SplashScreen.jsx'),
      '@brand/ChamferFrame': resolve(__dirname, 'brand-kit/component/ChamferFrame.jsx'),
      '@brand/UpdatePrompt': resolve(__dirname, 'brand-kit/component/UpdatePrompt.jsx'),
      '@brand/useUpdate': resolve(__dirname, 'brand-kit/component/useUpdate.js'),
      '@brand/Changelog': resolve(__dirname, 'brand-kit/component/Changelog.jsx'),
      '@brand/SettingsWindow': resolve(__dirname, 'brand-kit/component/SettingsWindow.jsx'),
      '@brand/Select': resolve(__dirname, 'brand-kit/component/Select.jsx'),
      '@brand/DatePicker': resolve(__dirname, 'brand-kit/component/DatePicker.jsx'),
      '@brand/AccentSwatches': resolve(__dirname, 'brand-kit/component/AccentSwatches.jsx'),
      '@brand/FontPicker': resolve(__dirname, 'brand-kit/component/FontPicker.jsx'),
      '@brand/SizeSlider': resolve(__dirname, 'brand-kit/component/SizeSlider.jsx'),
      '@brand/DrawnLoader': resolve(__dirname, 'brand-kit/component/DrawnLoader.jsx'),
      '@brand/motion': resolve(__dirname, 'brand-kit/component/motion.js'),
    },
  },
  plugins: [
    react(),
    viteStaticCopy({
      targets: [
        { src: 'brand-kit/static/css/brand.css',  dest: 'brand' },
        { src: 'brand-kit/static/css/motion.css', dest: 'brand' },
        { src: 'brand-kit/static/logo/logo-mark.svg',       dest: 'brand' },
        { src: 'brand-kit/static/logo/logo-mark-light.svg', dest: 'brand' },
        // Served as plain static files (not through Vite's module transform)
        // so maplibre-gl's module Worker can load them without Vite injecting
        // its HMR client import, which throws inside a Worker's global scope.
        // The worker chunk imports the shared chunk as a sibling file, so
        // both need to land at the same path.
        { src: 'node_modules/maplibre-gl/dist/maplibre-gl-worker.mjs', dest: '.' },
        { src: 'node_modules/maplibre-gl/dist/maplibre-gl-shared.mjs', dest: '.' },
      ],
    }),
    VitePWA({
      registerType: 'prompt',        // show update prompt instead of auto-updating
      includeAssets: [
        'favicon.svg',
        'brand/icons/elogbook/apple-touch-icon-180.png',
        'brand/icons/elogbook/icon-192.png',
        'brand/icons/elogbook/icon-512.png',
        'brand/icons/elogbook/icon-maskable-512.png',
      ],
      // Brand manifest lives at /brand/manifest.webmanifest — disable plugin generation
      manifest: false,
      workbox: {
        // Cache app shell + all static assets
        // airportCoords.json is bundled into JS by Vite — no separate cache entry needed
        globPatterns: ['**/*.{js,mjs,css,html,ico,png,jpg,svg,woff,woff2,ttf,webmanifest}'],
        // Main bundle is ~2.4MB — raise limit to accommodate
        maximumFileSizeToCacheInBytes: 3 * 1024 * 1024, // 3 MiB
        // The Year in Review story's photos (~10 MB) and country flags are not downloaded when the app installs. They are
        // fetched when first shown and then kept, so the story also works offline once it has been seen.
        // (Small flags are inlined into their own tiny .js file, larger ones stay .svg.)
        globIgnores: ['**/assets/sky-*.jpg', '**/assets/[A-Z][A-Z]-*.svg', '**/assets/[A-Z][A-Z]-*.js'],
        runtimeCaching: [{
          urlPattern: /\/assets\/(sky-[^/]*\.jpg|[A-Z]{2}-[^/]*\.(svg|js))$/,
          handler: 'CacheFirst',
          options: { cacheName: 'story-media', expiration: { maxEntries: 80 }, cacheableResponse: { statuses: [200] } },
        }, {
          // The offline map's fonts and icons. src/offlinePacks.js fills this cache when a map pack is installed; with no
          // expiry, so they stay as long as the pack does (Settings removes both together).
          urlPattern: /^https:\/\/tiles\.claudeborne\.my\/assets\//,
          handler: 'CacheFirst',
          options: { cacheName: 'elb-map-assets', cacheableResponse: { statuses: [200] }, matchOptions: { ignoreVary: true } },
        }, {
          // CARTO's flat-map tiles the user has looked at, kept so those places still show offline when no map pack is
          // installed. CARTO's terms allow caching for 30 days, so that is the limit; the cap is about 30 MB.
          // Network first: online the tile comes straight from CARTO (cache first left the map blank on an iPad), and the
          // cache is read only when the network fails or takes over 3 s.
          urlPattern: /^https:\/\/[a-d]\.basemaps\.cartocdn\.com\/(dark_all|light_all)\//,
          handler: 'NetworkFirst',
          options: { cacheName: 'elb-carto-tiles', networkTimeoutSeconds: 3, expiration: { maxEntries: 1500, maxAgeSeconds: 30 * 24 * 60 * 60 }, cacheableResponse: { statuses: [200] }, matchOptions: { ignoreVary: true } },
        }],
      },
    }),
  ],
  server: {
    fs: { allow: ['.'] },
  },
  build: {
    rollupOptions: {
      input: {
        main: resolve(__dirname, 'index.html'),
      },
      output: {
        manualChunks(id) {
          if (id.includes('airportCoords')) return 'airports';
        },
      },
    },
  },
})
