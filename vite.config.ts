import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv, type Plugin } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

/** Los tokens de sesión viven en el navegador: limitar de dónde se carga código reduce el riesgo de XSS. */
function contentSecurityPolicy(supabaseUrl: string): Plugin {
  const api = supabaseUrl ? new URL(supabaseUrl) : null
  const connect = ["'self'", api?.origin, api && `${api.protocol === 'https:' ? 'wss' : 'ws'}://${api.host}`]
  const policy = [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self' 'unsafe-inline'",
    // El Supabase local sirve las imágenes por http.
    `img-src 'self' data: blob: https:${api?.protocol === 'http:' ? ` ${api.origin}` : ''}`,
    `connect-src ${connect.filter(Boolean).join(' ')}`,
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
  ].join('; ')
  return {
    name: 'csp',
    apply: 'build',
    transformIndexHtml: () => [
      { tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: policy }, injectTo: 'head-prepend' },
    ],
  }
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_')
  return {
    plugins: [
      react(),
      tailwindcss(),
      contentSecurityPolicy(env.VITE_SUPABASE_URL ?? ''),
      VitePWA({
        registerType: 'autoUpdate',
        includeAssets: ['icon.svg', 'apple-touch-icon.png', 'theme.js'],
        manifest: {
          name: 'CanchaYa',
          short_name: 'CanchaYa',
          description: 'Reserva canchas, arma tu equipo y juega.',
          lang: 'es',
          start_url: '/',
          display: 'standalone',
          orientation: 'portrait',
          background_color: '#0b1b16',
          theme_color: '#0b1b16',
          icons: [
            { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
            { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
            { src: '/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
          ],
        },
        // Solo se guarda la interfaz. Las respuestas de Supabase nunca van a la caché.
        workbox: { globPatterns: ['**/*.{js,css,html,svg,woff2}'], navigateFallback: '/index.html' },
      }),
    ],
    server: { port: 5173, strictPort: true },
  }
})
