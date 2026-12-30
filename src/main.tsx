import '@fontsource/barlow/400.css'
import '@fontsource/barlow/500.css'
import '@fontsource/barlow/600.css'
import '@fontsource/barlow-condensed/600.css'
import '@fontsource/barlow-condensed/700.css'
import './index.css'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { registerSW } from 'virtual:pwa-register'
import { App } from './App'
import { Welcome } from './components/CanchaSplash'
import { loadBackend } from './auth/AuthProvider'

registerSW({ immediate: true })

const root = createRoot(document.getElementById('root')!)
root.render(<StrictMode><Welcome /></StrictMode>)
const backend = await loadBackend()

root.render(
  <StrictMode>
    <Welcome>
    {backend ? (
      <App backend={backend} />
    ) : (
      <main className="mx-auto max-w-md space-y-3 p-6 pt-16">
        <h1 className="text-4xl">Falta conectar Supabase</h1>
        <p className="text-muted">
          Define VITE_SUPABASE_URL y VITE_SUPABASE_PUBLISHABLE_KEY en tu servicio de despliegue y vuelve a compilar.
        </p>
      </main>
    )}
    </Welcome>
  </StrictMode>,
)
