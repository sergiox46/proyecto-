import { useSyncExternalStore } from 'react'
import { alNavegar, reemplazar } from '../lib/ruta'
import { limpiarTodo } from '../lib/texto'
import { esDeRed, faltan, leerVuelta, mensajeDe, METODOS, sinVuelta, type Cuenta, type DatosCuenta, type Metodo, type Puerto } from '../lib/sesion'

export type Sesion =
  | { fase: 'cargando' }
  /** La versión publicada no tiene servidor de cuentas: no se abre a nadie. */
  | { fase: 'cerrada' }
  | { fase: 'fuera'; aviso?: string }
  /** Hay sesión, pero no se pudo leer el perfil. */
  | { fase: 'detenida'; motivo: 'senal' | 'perfil' }
  | { fase: 'datos'; cuenta: Cuenta }
  | { fase: 'dentro'; cuenta: Cuenta }

/** Dónde guarda la pantalla de acceso el código que está esperando. */
export const PENDIENTE = 'cancha:codigo'

let estado: Sesion = { fase: 'cargando' }
let metodos: Metodo[] = [...METODOS]
let puerto: Puerto | null = null
const oyentes = new Set<() => void>()

function poner(s: Sesion) {
  const entra = s.fase === 'dentro' && (estado.fase === 'fuera' || estado.fase === 'datos')
  estado = s
  // Al entrar ya no hace falta el código pedido.
  if (s.fase === 'dentro' || s.fase === 'datos') recordar(PENDIENTE, null)
  // Al entrar se empieza en Reservas; si ya había sesión se respeta el enlace con el que se abrió.
  if (entra && !location.hash.startsWith('#/demo/')) reemplazar('reservas')
  oyentes.forEach((f) => f())
}
const suscribir = (f: () => void) => {
  oyentes.add(f)
  return () => void oyentes.delete(f)
}

export const useSesion = () => useSyncExternalStore(suscribir, () => estado)
export const useMetodos = () => useSyncExternalStore(suscribir, () => metodos)
export const metodosActivos = () => metodos
export const esSimulada = () => Boolean(puerto?.simulado)
export function elPuerto(): Puerto {
  if (!puerto) throw new Error('El acceso todavía no está listo')
  return puerto
}

// ── Lo que queda en el teléfono ─────────────────────────────────────────────

const recordar = (clave: string, valor: string | null) => {
  try {
    if (valor === null) localStorage.removeItem(clave)
    else localStorage.setItem(clave, valor)
  } catch {
    /* sin almacenamiento */
  }
}
const recordado = (clave: string) => {
  try {
    return localStorage.getItem(clave)
  } catch {
    return null
  }
}
const PERFIL = 'cancha:perfil'
const METODOS_VISTOS = 'cancha:metodos'

/** El último perfil visto, para abrir sin señal. */
function perfilGuardado(id?: string): Cuenta | null {
  try {
    const c = JSON.parse(recordado(PERFIL) ?? 'null') as Cuenta | null
    return c && typeof c.id === 'string' && (!id || c.id === id) && recordado('cancha:sesion') ? c : null
  } catch {
    return null
  }
}

export function fijarMetodos(nuevos: Metodo[]) {
  if (nuevos.length === 0) return
  recordar(METODOS_VISTOS, nuevos.join(','))
  if (nuevos.join() === metodos.join()) return
  metodos = nuevos
  oyentes.forEach((f) => f())
}

// ── Arranque ────────────────────────────────────────────────────────────────

const lento = () => Object.assign(new Error('timed out'), { name: 'TimeoutError' })
const conLimite = <T,>(p: Promise<T>, ms: number) => Promise.race([p, new Promise<never>((_, no) => setTimeout(() => no(lento()), ms))])

const { VITE_SUPABASE_URL: URL_SERVIDOR, VITE_SUPABASE_PUBLISHABLE_KEY: CLAVE_PUBLICA } = import.meta.env

async function abrirPuerto(): Promise<Puerto | null> {
  if (URL_SERVIDOR && CLAVE_PUBLICA) return (await import('../lib/puertoSupabase')).abrirSupabase(URL_SERVIDOR.replace(/\/+$/, ''), CLAVE_PUBLICA)
  // Escrito aquí y no con PRUEBAS para que el empaquetador quite las cuentas simuladas de la versión publicada.
  if (import.meta.env.DEV || import.meta.env.VITE_DEMO === '1') return (await import('../lib/puertoDemo')).abrirDemo()
  return null
}

const CERRADA = 'Tu sesión se cerró. Entra otra vez.'
let listo = false
let saliendo = false
/** Cambia con cada sesión: una respuesta que llega tarde no abre una cuenta que ya se cerró. */
let turno = 0
let abriendo: { id: string; fin: Promise<void> } | null = null

function alCambiarSesion(id: string | null) {
  if (!listo) return
  if (id) return void abrirCuenta(id)
  turno++
  abriendo = null
  recordar(PERFIL, null)
  if (estado.fase !== 'fuera') poner({ fase: 'fuera', aviso: saliendo ? undefined : CERRADA })
  saliendo = false
}

/** Carga el perfil y decide si faltan datos. */
function abrirCuenta(id: string): Promise<void> {
  if (abriendo?.id === id) return abriendo.fin
  if ((estado.fase === 'dentro' || estado.fase === 'datos') && estado.cuenta.id === id) return Promise.resolve()
  const mio = ++turno
  const fin = leerCuenta(id, mio).finally(() => {
    if (mio === turno) abriendo = null
  })
  abriendo = { id, fin }
  return fin
}

async function leerCuenta(id: string, mio: number) {
  const guardado = perfilGuardado(id)
  try {
    const cuenta = await conLimite(elPuerto().perfil(id), guardado ? 5000 : 20_000)
    if (mio !== turno) return
    if (!cuenta) return poner({ fase: 'detenida', motivo: 'perfil' })
    recordar(PERFIL, JSON.stringify(cuenta))
    poner({ fase: faltan(cuenta).length ? 'datos' : 'dentro', cuenta })
  } catch (e) {
    if (mio !== turno) return
    if (esDeRed(e) || !navigator.onLine) return poner(guardado ? { fase: faltan(guardado).length ? 'datos' : 'dentro', cuenta: guardado } : { fase: 'detenida', motivo: 'senal' })
    // El servidor ya no reconoce la sesión.
    if ((e as { code?: string }).code?.startsWith('PGRST30')) {
      await elPuerto().salir().catch(() => {})
      recordar(PERFIL, null)
      return poner({ fase: 'fuera', aviso: CERRADA })
    }
    console.warn('No se pudo leer el perfil:', (e as { code?: string }).code)
    poner({ fase: 'detenida', motivo: 'perfil' })
  }
}

async function arrancar() {
  if (!puerto) {
    try {
      puerto = await abrirPuerto()
    } catch {
      return poner({ fase: 'detenida', motivo: 'senal' })
    }
    if (!puerto) return poner({ fase: 'cerrada' })
    puerto.alCambiar(alCambiarSesion)
  }
  const p = puerto
  // Con una lista ya vista no se espera a la red; si cambió, se corrige sola.
  const vistos = METODOS.filter((m) => recordado(METODOS_VISTOS)?.split(',').includes(m))
  if (vistos.length) metodos = vistos
  const frescos = conLimite(p.metodos(), 2500).then(fijarMetodos, () => {})

  let aviso: string | undefined
  const vuelta = leerVuelta(new URL(location.href))
  if (vuelta) {
    try {
      if (vuelta.error) throw vuelta.error
      await p.canjear(vuelta.codigo!)
    } catch (e) {
      aviso = mensajeDe(e, navigator.onLine)
    }
    history.replaceState(history.state, '', sinVuelta(new URL(location.href)))
  }
  try {
    const id = await conLimite(p.sesion(), 6000)
    if (id) {
      await abrirCuenta(id)
    } else {
      if (!vistos.length) await frescos
      recordar(PERFIL, null)
      poner({ fase: 'fuera', aviso })
    }
  } catch (e) {
    // Sin señal no se puede renovar la sesión, pero sigue guardada: se abre con el último perfil visto.
    const guardado = perfilGuardado()
    if (guardado && (esDeRed(e) || !navigator.onLine)) poner({ fase: faltan(guardado).length ? 'datos' : 'dentro', cuenta: guardado })
    else if (recordado('cancha:sesion') && esDeRed(e)) poner({ fase: 'detenida', motivo: 'senal' })
    else poner({ fase: 'fuera', aviso: aviso ?? mensajeDe(e, navigator.onLine) })
  }
  listo = true
}

let arranque: Promise<void> | undefined
export const iniciar = () => (arranque ??= arrancar())
export function reintentar() {
  poner({ fase: 'cargando' })
  arranque = arrancar()
}

/** Al volver la señal se confirma el perfil con el servidor: pudo cambiar el rol o cerrarse la cuenta. */
window.addEventListener('online', () => {
  if (!puerto || puerto.simulado || estado.fase !== 'dentro') return
  const { id } = estado.cuenta
  const mio = ++turno
  puerto.sesion().then((actual) => (actual === id ? leerCuenta(id, mio) : actual === null ? alCambiarSesion(null) : undefined), () => {})
})

/** En cada cambio de pantalla y al volver a la app se comprueba que la sesión siga abierta. */
let revisadaEn = Date.now()
function revisarSesion() {
  if (!puerto || !listo || estado.fase !== 'dentro' || document.hidden) return
  const { id } = estado.cuenta
  const deNuevo = !puerto.simulado && navigator.onLine && Date.now() - revisadaEn > 5 * 60_000
  if (deNuevo) revisadaEn = Date.now()
  puerto.sesion().then(
    (actual) => {
      if (estado.fase !== 'dentro' || estado.cuenta.id !== id) return
      if (actual !== id) return actual === null ? alCambiarSesion(null) : void abrirCuenta(actual)
      // Cada pocos minutos se vuelve a leer el perfil: pudo cambiar el rol o cerrarse la cuenta.
      if (deNuevo) void leerCuenta(id, ++turno)
    },
    // Sin señal se sigue con lo guardado; el servidor rechaza cualquier pedido con una sesión vencida.
    () => {},
  )
}
alNavegar(revisarSesion)
document.addEventListener('visibilitychange', revisarSesion)

// ── Acciones ────────────────────────────────────────────────────────────────

export async function guardarDatos(datos: DatosCuenta): Promise<void> {
  const d = limpiarTodo(datos)
  if (estado.fase !== 'datos' && estado.fase !== 'dentro') return
  const { cuenta } = estado
  await elPuerto().guardarPerfil(cuenta.id, d)
  if ((estado.fase !== 'datos' && estado.fase !== 'dentro') || estado.cuenta.id !== cuenta.id) return
  const nueva = { ...cuenta, ...d }
  recordar(PERFIL, JSON.stringify(nueva))
  poner({ fase: 'dentro', cuenta: nueva })
}

export async function salir(): Promise<void> {
  saliendo = true
  try {
    await conLimite(elPuerto().salir(), 3000)
  } catch {
    /* sin señal: se borra aquí y el servidor la cierra al vencer */
  }
  recordar('cancha:sesion', null)
  alCambiarSesion(null)
}
