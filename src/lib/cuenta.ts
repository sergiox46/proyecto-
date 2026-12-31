import { useEffect, useState } from 'react'
import type { Rol } from '../types/app'
import { guardar, leer } from './almacen'
import { reemplazar } from './ruta'

const ROLES: readonly Rol[] = ['jugador', 'anfitrion', 'admin']
const CUENTAS: Record<string, Rol> = { jugador: 'jugador', canchero: 'anfitrion', creador: 'admin' }

/** Solo en desarrollo o al compilar con VITE_DEMO=1. En la versión publicada todos entran como jugador. */
const PRUEBAS = import.meta.env.DEV || import.meta.env.VITE_DEMO === '1'

const pedida = (): Rol | undefined => CUENTAS[/^#\/demo\/(\w+)$/.exec(location.hash)?.[1] ?? '']

/**
 * Rol de la cuenta que inició sesión. La app no ofrece cambiarlo: lo asigna el creador en el servidor.
 * Mientras no haya cuentas, #/demo/canchero y #/demo/creador abren las de prueba.
 */
export function useCuenta(): Rol {
  const [rol, setRol] = useState<Rol>(() => (PRUEBAS ? (pedida() ?? leer('rol', ROLES, 'jugador')) : 'jugador'))
  useEffect(() => {
    if (!PRUEBAS) return
    const entrar = () => {
      const r = pedida()
      if (!r) return
      setRol(r)
      guardar('rol', r)
      reemplazar('perfil')
    }
    entrar()
    window.addEventListener('hashchange', entrar)
    return () => window.removeEventListener('hashchange', entrar)
  }, [])
  return rol
}
