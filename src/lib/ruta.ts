import { useSyncExternalStore } from 'react'

/** Navegación por hash (#/pestaña/vista/id): el botón atrás del teléfono cierra hojas y chats. */
export const PESTANAS = ['reservas', 'chat', 'perfil'] as const
export type Pestana = (typeof PESTANAS)[number]

export interface Ruta {
  pestana: Pestana
  vista?: string
  id?: string
}

const EVENTO = 'cancha:ruta'

function interpretar(hash: string): Ruta {
  const [p, vista, id] = hash.replace(/^#\/?/, '').split('/')
  return { pestana: PESTANAS.find((x) => x === p) ?? 'reservas', vista: vista || undefined, id: id || undefined }
}

/** Avisa de cada cambio de pantalla. */
export const alNavegar = (f: () => void) => {
  for (const e of ['popstate', 'hashchange', EVENTO]) window.addEventListener(e, f)
  return () => {
    for (const e of ['popstate', 'hashchange', EVENTO]) window.removeEventListener(e, f)
  }
}

export function useRuta(): Ruta {
  return interpretar(useSyncExternalStore(alNavegar, () => location.hash))
}

export function ir(ruta: string): void {
  if (location.hash === `#/${ruta}`) return
  history.pushState({ interna: true }, '', `#/${ruta}`)
  window.dispatchEvent(new Event(EVENTO))
}

/** Vuelve a la pestaña. Si se entró directo por enlace no hay historial propio, así que reemplaza. */
/** Cambia de hoja sin dejar la anterior en el historial: atrás vuelve a la pestaña. */
export function reemplazar(ruta: string): void {
  history.replaceState(history.state, '', `#/${ruta}`)
  window.dispatchEvent(new Event(EVENTO))
}

let volviendo = false
window.addEventListener('popstate', () => (volviendo = false))

export function cerrar(): void {
  // history.back() es asíncrono: sin esta marca, un doble toque retrocedería dos veces.
  if (volviendo || !interpretar(location.hash).vista) return
  if (history.state?.interna) {
    volviendo = true
    return history.back()
  }
  history.replaceState(null, '', `#/${interpretar(location.hash).pestana}`)
  window.dispatchEvent(new Event(EVENTO))
}
