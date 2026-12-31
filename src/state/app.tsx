import { createContext, useCallback, useContext, useEffect, useMemo, useReducer, useRef, useState, type ReactNode } from 'react'
import { DEMO, PERFILES } from '../data/demo'
import { aFecha } from '../lib/agenda'
import { leer, guardar } from '../lib/almacen'
import { useRed } from '../lib/red'
import type { Fecha, Perfil, Rol } from '../types/app'
import { reductor, type Cambio, type Datos } from './reductor'

export type PreferenciaLite = 'auto' | 'siempre' | 'nunca'

interface App extends Datos {
  rol: Rol
  perfil: Perfil
  cambiarRol: (r: Rol) => void
  preferenciaLite: PreferenciaLite
  cambiarLite: (p: PreferenciaLite) => void
  /** Modo lite en efecto: por preferencia, por señal lenta o por estar sin conexión. */
  lite: boolean
  enLinea: boolean
  ahora: Date
  hoy: Fecha
  hacer: (c: Cambio) => void
  aviso: { id: number; texto: string } | null
  avisar: (texto: string) => void
}

const Contexto = createContext<App | null>(null)
const ROLES: readonly Rol[] = ['jugador', 'anfitrion', 'admin']
const LITES: readonly PreferenciaLite[] = ['auto', 'siempre', 'nunca']

export function ProveedorApp({ children }: { children: ReactNode }) {
  const [datos, despachar] = useReducer(reductor, DEMO)
  const [rol, setRol] = useState<Rol>(() => leer('rol', ROLES, 'jugador'))
  const [preferenciaLite, setLite] = useState<PreferenciaLite>(() => leer('lite', LITES, 'auto'))
  const { enLinea, lenta } = useRed()
  const [ahora, setAhora] = useState(() => new Date())
  const [aviso, setAviso] = useState<App['aviso']>(null)
  const reloj = useRef<number>(undefined)
  const lite = preferenciaLite === 'siempre' || (preferenciaLite === 'auto' && (lenta || !enLinea))
  const perfil = PERFILES[rol]

  // Los horarios pasados y las pendientes vencidas se actualizan solos.
  useEffect(() => {
    const t = setInterval(() => setAhora(new Date()), 30_000)
    return () => clearInterval(t)
  }, [])

  useEffect(() => {
    document.documentElement.dataset.rol = rol
    guardar('rol', rol)
  }, [rol])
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
      ...datos, rol, perfil, cambiarRol: setRol, preferenciaLite, cambiarLite: setLite, lite, enLinea,
      ahora, hoy: aFecha(ahora), hacer, aviso, avisar,
    }),
    [datos, rol, perfil, preferenciaLite, lite, enLinea, ahora, hacer, aviso, avisar],
  )
  return <Contexto value={valor}>{children}</Contexto>
}

export function useApp(): App {
  const c = useContext(Contexto)
  if (!c) throw new Error('useApp debe usarse dentro de ProveedorApp')
  return c
}
