import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      // El manifest vive en public/manifest.webmanifest; aquí solo se genera el service worker.
      manifest: false,
      registerType: 'autoUpdate',
      injectRegister: 'script-defer',
      workbox: {
        // Todo el esqueleto queda guardado en el teléfono: abre sin señal.
        globPatterns: ['**/*.{js,css,html,svg,webmanifest}', '**/archivo-latin-wdth-normal-*.woff2', 'icon-192.png'],
        navigateFallback: 'index.html',
      },
    }),
  ],
})
