import { App } from './App'
import type { Cuenta } from './lib/sesion'
import { ProveedorApp } from './state/app'

/** Todo lo que está detrás del inicio de sesión. */
export default function Interior({ cuenta }: { cuenta: Cuenta }) {
  return (
    <ProveedorApp cuenta={cuenta}>
      <App />
    </ProveedorApp>
  )
}
