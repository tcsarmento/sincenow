import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import {
  APP_NAME,
  APP_SHORT_NAME,
  APP_DESCRIPTION,
  THEME_COLOR,
  BACKGROUND_COLOR,
} from './app.config.ts';

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      // As chamadas da API nunca podem cair no index.html do app offline.
      // A fonte entra no cache para o app abrir idêntico offline.
      workbox: { navigateFallbackDenylist: [/^\/api\//], globPatterns: ['**/*.{js,css,html,woff2,png,svg,webmanifest}'] },
      includeAssets: ['icon.svg', 'apple-touch-icon.png'],
      manifest: {
        name: APP_NAME,
        short_name: APP_SHORT_NAME,
        description: APP_DESCRIPTION,
        lang: 'pt-BR',
        start_url: '/',
        display: 'standalone',
        theme_color: THEME_COLOR,
        background_color: BACKGROUND_COLOR,
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
    }),
  ],
  // Em desenvolvimento a API fica na mesma origem do app (como em produção): sem CORS e com cookies.
  server: { proxy: { '/api': process.env.API_PROXY ?? 'http://localhost:8080' } },
  preview: { proxy: { '/api': process.env.API_PROXY ?? 'http://localhost:8080' } },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
});
