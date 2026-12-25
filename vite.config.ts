import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';

function normalizeBasePath(rawBase?: string): string {
  if (!rawBase || rawBase === '/') return '/';
  const withLeading = rawBase.startsWith('/') ? rawBase : `/${rawBase}`;
  return withLeading.endsWith('/') ? withLeading : `${withLeading}/`;
}

export default defineConfig(({ command }) => {
  const base = command === 'serve' ? '/' : normalizeBasePath(process.env.VITE_BASE_PATH ?? '/');

  return {
    base,
    plugins: [
      react(),
      tailwindcss(),
      VitePWA({
        registerType: 'prompt',
        includeAssets: [
          'icons/icon.svg',
          'icons/icon-192.png',
          'icons/icon-512.png',
          'icons/icon-maskable-512.png',
          'icons/apple-touch-icon.png',
          'data/snapshot.sample.json',
        ],
        manifest: {
          name: 'JB Trip Helper',
          short_name: 'JB Helper',
          description:
            'Offline-first Johor Bahru day-trip planner for Singapore residents: leave-by times, KTM Shuttle Tebrau, MDAC/VEP checklist, places, and MYR/SGD money tools.',
          theme_color: '#0f766e',
          background_color: '#f7f8f6',
          display: 'standalone',
          orientation: 'portrait-primary',
          lang: 'en-SG',
          start_url: base,
          scope: base,
          icons: [
            {
              src: 'icons/icon-192.png',
              sizes: '192x192',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: 'icons/icon-512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: 'icons/icon-maskable-512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable',
            },
          ],
        },
        workbox: {
          globPatterns: ['**/*.{js,css,html,ico,png,svg,woff2}'],
          // Do not precache live-refreshed snapshot.json so NetworkFirst can fetch updates,
          // while precaching snapshot.sample.json as a guaranteed offline fallback.
          globIgnores: ['**/data/snapshot.json'],
          navigateFallback: `${base}index.html`,
          navigateFallbackDenylist: [/\/data\/.+\.json$/],
          runtimeCaching: [
            {
              urlPattern: ({ url }) => /\/data\/snapshot\.json$/.test(url.pathname),
              handler: 'NetworkFirst',
              options: {
                cacheName: 'jb-snapshot-cache',
                networkTimeoutSeconds: 4,
                expiration: {
                  maxEntries: 4,
                  maxAgeSeconds: 60 * 60 * 24 * 7,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
          ],
        },
        devOptions: {
          enabled: false,
        },
      }),
    ],
    test: {
      environment: 'node',
      include: ['tests/unit/**/*.test.ts'],
      globals: true,
    },
  };
});
