import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'
import { fileURLToPath, URL } from 'node:url'

export default defineConfig({
  // En développement, /api est relayé vers le serveur (dossier server/, port 8787).
  server: { proxy: { '/api': 'http://127.0.0.1:8787' } },
  // Aperçu de la version construite (PWA, hors connexion) : même relais vers l'API.
  preview: { proxy: { '/api': 'http://127.0.0.1:8787' } },
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg', 'apple-touch-icon-180x180.png', 'espace-mairie.webmanifest'],
      manifest: {
        name: 'Allô Ouakam — Plateforme citoyenne',
        short_name: 'Allô Ouakam',
        description: 'Suivez et participez à l’action de la mairie de Ouakam.',
        lang: 'fr',
        start_url: '/',
        display: 'standalone',
        background_color: '#FFFFFF',
        theme_color: '#C8102E',
        icons: [
          { src: 'pwa-64x64.png', sizes: '64x64', type: 'image/png' },
          { src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png' },
          { src: 'maskable-icon-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,webp,woff2}'],
        navigateFallback: '/index.html',
        // L'API ne doit jamais être servie par le cache hors ligne.
        navigateFallbackDenylist: [/^\/api\//],
        runtimeCaching: [
          {
            // Agent relais sur le terrain sans réseau : sa session, sa tournée, ses listes et les quartiers.
            // Réseau d'abord ; la copie ne sert que hors connexion, et elle est effacée à la déconnexion (staffAuth.ts).
            urlPattern: ({ url }) => url.pathname === '/api/auth/me' || url.pathname.startsWith('/api/relay/') || url.pathname === '/api/quartiers',
            handler: 'NetworkFirst',
            options: {
              cacheName: 'agent-api',
              networkTimeoutSeconds: 5,
              cacheableResponse: { statuses: [200] },
              expiration: { maxEntries: 20, maxAgeSeconds: 60 * 60 * 24 * 7 },
            },
          },
          {
            urlPattern: ({ url }) => url.hostname === 'commons.wikimedia.org' || url.hostname === 'upload.wikimedia.org',
            handler: 'CacheFirst',
            options: {
              cacheName: 'photos-ouakam',
              cacheableResponse: { statuses: [0, 200] },
              expiration: { maxEntries: 40, maxAgeSeconds: 60 * 60 * 24 * 60 },
            },
          },
          {
            urlPattern: ({ url }) => url.hostname.endsWith('tile.openstreetmap.org'),
            handler: 'CacheFirst',
            options: {
              cacheName: 'osm-tiles',
              expiration: { maxEntries: 300, maxAgeSeconds: 60 * 60 * 24 * 30 },
            },
          },
        ],
      },
    }),
  ],
})
