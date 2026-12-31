import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

/** Lo que empieza con VITE_ queda a la vista en la app: si ahí hay una clave secreta, no se construye. */
function esSecreta(valor: string): boolean {
  if (/sb_secret_|v1,whsec_|-----BEGIN/.test(valor)) return true
  const cuerpo = /^eyJ[\w-]+\.([\w-]+)\.[\w-]+$/.exec(valor.trim())?.[1]
  if (!cuerpo) return false
  try {
    return JSON.parse(Buffer.from(cuerpo, 'base64url').toString()).role !== 'anon'
  } catch {
    return true
  }
}

function seguridad(): Plugin {
  let servidor = ''
  return {
    name: 'seguridad',
    configResolved({ env }) {
      const mala = Object.keys(env).find((k) => k.startsWith('VITE_') && esSecreta(String(env[k])))
      if (mala) throw new Error(`${mala} tiene una clave secreta y quedaría publicada en la app. Usa la clave pública (sb_publishable_… o anon) y cambia la secreta en Supabase.`)
      if (env.VITE_SUPABASE_URL) servidor = new URL(env.VITE_SUPABASE_URL).origin
    },
    transformIndexHtml: {
      order: 'post',
      handler(html, { server }) {
        if (server) return
        // Además de las cabeceras del hosting: aquí se permite solo el servidor exacto de esta app.
        const politica = `default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https:; media-src 'self' blob:; connect-src 'self' ${servidor && `${servidor} ${servidor.replace(/^http/, 'ws')}`}; object-src 'none'; frame-src 'none'; base-uri 'none'; form-action 'self'`
        return html.replace('<meta charset="UTF-8" />', `$&\n    <meta http-equiv="Content-Security-Policy" content="${politica}" />`)
      },
    },
  }
}

export default defineConfig({
  plugins: [
    seguridad(),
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
