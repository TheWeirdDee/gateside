import react from '@astrojs/react';
import { AstroPWAIntegration as AstroPWA } from '@vite-pwa/astro';
import { defineConfig } from 'astro/config';

// The day of the build, in Lagos. A phone dated before it has the wrong date.
process.env.PUBLIC_BUILD_DATE ??= new Date(Date.now() + 3600000).toISOString().slice(0, 10);

export default defineConfig({
  output: 'static',
  trailingSlash: 'never',
  site: process.env.PUBLIC_LIVE_HOST || 'http://localhost:4321',
  build: { format: 'file' },
  devToolbar: { enabled: false },
  integrations: [
    react(),
    AstroPWA({
      registerType: 'autoUpdate',
      injectRegister: null,
      manifest: {
        name: 'Gateside',
        short_name: 'Gateside',
        description:
          'Enter your late or cancelled flight and see what Part 19 says you can ask for, with every clause quoted.',
        start_url: '/check',
        display: 'standalone',
        background_color: '#0b0b0d',
        theme_color: '#0b0b0d',
        icons: [
          { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{html,js,css,woff2,webp,svg,png,txt}'],
        globIgnores: ['landing/*.png', 'share.png'],
        navigateFallback: null,
        ignoreURLParametersMatching: [/.*/],
        cleanupOutdatedCaches: true,
      },
    }),
  ],
});
