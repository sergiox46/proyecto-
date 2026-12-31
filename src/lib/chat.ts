import type { Asistencia, Conversacion, Fecha, Mensaje, PartidoChat, Reta, Rol } from '../types/app'
import { sumarDias, yaEmpezo } from './agenda'

/** Equipo y reta son de jugadores; el canchero solo ve los hilos con él. */
export function chatsDe(conversaciones: Conversacion[], rol: Rol): Conversacion[] {
  if (rol === 'admin') return []
  return conversaciones.filter((c) => rol === 'jugador' || c.tipo === 'canchero')
}

export function sinLeerDe(c: Conversacion, rol: Rol): number {
  return rol === 'admin' ? 0 : c.sinLeer[rol]
}

/** El reto que espera respuesta de mi equipo en este hilo, si lo hay. */
export function retoPendiente(c: Conversacion, retas: Reta[], ahora: Date): Reta | undefined {
  if (c.tipo !== 'reta' || c.retoDeclinado) return undefined
  return retas.find((r) => r.id === c.retaId && r.estado === 'busca_rival' && !yaEmpezo(r.fecha, r.hora, ahora))
}

/** "Mañana a esta hora" con la hora del partido, para que el mensaje se entienda solo. */
export function textoManana(p: PartidoChat, hoy: Fecha): string {
  return p.fecha === sumarDias(hoy, 1) ? `Nos vemos mañana a las ${p.hora}` : `¿Y si jugamos mañana a las ${p.hora}?`
}

export function agregarMensaje(c: Conversacion, m: Mensaje, rol: Rol, asistencia?: Asistencia | null): Conversacion {
  // En el hilo con el canchero, lo que escribe uno queda sin leer para el otro.
  const sinLeer =
    c.tipo !== 'canchero' ? c.sinLeer
    : rol === 'anfitrion' ? { ...c.sinLeer, jugador: c.sinLeer.jugador + 1 }
    : { ...c.sinLeer, anfitrion: c.sinLeer.anfitrion + 1 }
  const base = { ...c, sinLeer, mensajes: [...c.mensajes, m] }
  if (asistencia === undefined || base.tipo === 'canchero' || !base.partido) return base
  const otros = base.partido.asistencia.filter((x) => x.jugadorId !== m.autorId)
  return { ...base, partido: { ...base.partido, asistencia: asistencia ? [...otros, asistencia] : otros } } as Conversacion
}

const ultimo = (c: Conversacion) => c.mensajes.at(-1)?.enviadoEn ?? ''

/** Primero lo que espera respuesta y después lo más reciente. */
export function ordenar(lista: Conversacion[], retas: Reta[], ahora: Date): Conversacion[] {
  return [...lista].sort(
    (a, b) => Number(Boolean(retoPendiente(b, retas, ahora))) - Number(Boolean(retoPendiente(a, retas, ahora))) || ultimo(b).localeCompare(ultimo(a)),
  )
}
