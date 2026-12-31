import { useEffect, useState } from 'react'
import type { Rol } from '../types/app'
import { guardar, leer } from './almacen'
import { PRUEBAS } from './pruebas'
import { reemplazar } from './ruta'

const ROLES: readonly Rol[] = ['jugador', 'anfitrion', 'admin']
const CUENTAS: Record<string, Rol> = { jugador: 'jugador', canchero: 'anfitrion', creador: 'admin' }

const pedida = (): Rol | undefined => CUENTAS[/^#\/demo\/(\w+)$/.exec(location.hash)?.[1] ?? '']

/**
 * Rol de la cuenta que inició sesión. La app no ofrece cambiarlo: lo asigna el creador en el servidor.
 * Con cuentas simuladas (`real` vacío), #/demo/canchero y #/demo/creador abren las de prueba.
 */
export function useCuenta(real?: Rol): Rol {
  const [rol, setRol] = useState<Rol>(() => (PRUEBAS && !real ? (pedida() ?? leer('rol', ROLES, 'jugador')) : 'jugador'))
  useEffect(() => {
    if (!PRUEBAS || real) return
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
  }, [real])
  return real ?? rol
}
