import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      manifest: false, // we ship our own public/manifest.json
      includeAssets: ['favicon.png', 'icons/*.png', 'img/*.svg'],
      workbox: {
        navigateFallbackDenylist: [/^\/api/, /^\/uploads/],
        runtimeCaching: [
          { urlPattern: /\/api\/(products|store-config)/, handler: 'NetworkFirst', options: { cacheName: 'vh-api', networkTimeoutSeconds: 4, expiration: { maxEntries: 40, maxAgeSeconds: 86400 } } },
          { urlPattern: /\/uploads\//, handler: 'StaleWhileRevalidate', options: { cacheName: 'vh-uploads', expiration: { maxEntries: 80 } } },
        ],
      },
    }),
  ],
  server: {
    port: 5173,
    proxy: { '/api': 'http://localhost:5000', '/uploads': 'http://localhost:5000' },
  },
});
