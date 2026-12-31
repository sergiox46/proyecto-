import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useReducer, useRef, useState, type ReactNode } from 'react'
import { DEMO } from '../data/demo'
import { aFecha } from '../lib/agenda'
import { leer, guardar } from '../lib/almacen'
import { coloresDe } from '../lib/config'
import { useCuenta } from '../lib/cuenta'
import { useRed } from '../lib/red'
import type { Fecha, Perfil, Rol } from '../types/app'
import { reductor, type Cambio, type Datos } from './reductor'

export type PreferenciaLite = 'auto' | 'siempre' | 'nunca'

interface App extends Datos {
  rol: Rol
  perfil: Perfil
  preferenciaLite: PreferenciaLite
  cambiarLite: (p: PreferenciaLite) => void
  /** Modo lite en efecto: por preferencia, por señal lenta o por estar sin conexión. */
  lite: boolean
  enLinea: boolean
  ahora: Date
  hoy: Fecha
  /** Pone la hora al día sin esperar al siguiente ciclo. */
  refrescarHora: () => void
  hacer: (c: Cambio) => void
  /** Cancha que el canchero tiene abierta en su panel, si tiene varias. */
  canchaElegida?: string
  elegirCancha: (id: string) => void
  aviso: { id: number; texto: string } | null
  avisar: (texto: string) => void
}

const Contexto = createContext<App | null>(null)
const LITES: readonly PreferenciaLite[] = ['auto', 'siempre', 'nunca']

export function ProveedorApp({ children }: { children: ReactNode }) {
  const [datos, despachar] = useReducer(reductor, DEMO)
  const rol = useCuenta()
  const [preferenciaLite, setLite] = useState<PreferenciaLite>(() => leer('lite', LITES, 'auto'))
  const { enLinea, lenta } = useRed()
  const [ahora, setAhora] = useState(() => new Date())
  const refrescarHora = useCallback(() => setAhora(new Date()), [])
  const [canchaElegida, elegirCancha] = useState<string>()
  const [aviso, setAviso] = useState<App['aviso']>(null)
  const reloj = useRef<number>(undefined)
  const lite = preferenciaLite === 'siempre' || (preferenciaLite === 'auto' && (lenta || !enLinea))
  const perfil = datos.perfiles[rol]

  // Los horarios pasados y las pendientes vencidas se actualizan solos.
  useEffect(() => {
    const t = setInterval(refrescarHora, 30_000)
    // Al volver de segundo plano los temporizadores llegan tarde.
    document.addEventListener('visibilitychange', refrescarHora)
    return () => {
      clearInterval(t)
      document.removeEventListener('visibilitychange', refrescarHora)
    }
  }, [refrescarHora])

  // Cuando vence un apartado, el horario se libera en ese momento y no en el siguiente ciclo.
  useEffect(() => {
    const vencen = datos.reservas.flatMap((r) => (r.estado === 'hold_5m' && r.venceEn ? [+new Date(r.venceEn) - Date.now()] : [])).filter((ms) => ms > 0)
    if (!vencen.length) return
    const t = setTimeout(refrescarHora, Math.min(...vencen) + 50)
    return () => clearTimeout(t)
  }, [datos.reservas, refrescarHora])

  // Los colores vienen de la configuración; se ponen antes de pintar para que no parpadeen.
  const [acento, acento2] = coloresDe(datos.config, rol)
  useLayoutEffect(() => {
    const raiz = document.documentElement
    raiz.dataset.rol = rol
    raiz.style.setProperty('--acento', acento)
    raiz.style.setProperty('--acento2', acento2)
  }, [rol, acento, acento2])
  useEffect(() => {
    document.documentElement.toggleAttribute('data-lite', lite)
  }, [lite])
  useEffect(() => guardar('lite', preferenciaLite), [preferenciaLite])

  const avisar = useCallback((texto: string) => {
    clearTimeout(reloj.current)
    setAviso({ id: Date.now(), texto })
    reloj.current = window.setTimeout(() => setAviso(null), 3200)
  }, [])

  const hacer = useCallback(
    (c: Cambio) => despachar({ ...c, actor: { actorId: perfil.id, actorRol: perfil.rol }, ahora: new Date() }),
    [perfil],
  )

  const valor = useMemo<App>(
    () => ({
      ...datos, rol, perfil, preferenciaLite, cambiarLite: setLite, lite, enLinea,
      ahora, hoy: aFecha(ahora), refrescarHora, hacer, canchaElegida, elegirCancha, aviso, avisar,
    }),
    [datos, rol, perfil, preferenciaLite, lite, enLinea, ahora, refrescarHora, hacer, canchaElegida, aviso, avisar],
  )
  return <Contexto value={valor}>{children}</Contexto>
}

export function useApp(): App {
  const c = useContext(Contexto)
  if (!c) throw new Error('useApp debe usarse dentro de ProveedorApp')
  return c
}
