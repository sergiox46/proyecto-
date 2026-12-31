import type { Condicion, Fecha, Formato, CategoriaReta, Posicion, Rol } from '../types/app'
import { sumarDias } from './agenda'
import type { Config } from './config'

export const FORMATO: Record<Formato, string> = { futbol5: 'Fútbol 5', futbol7: 'Fútbol 7', futbol11: 'Fútbol 11' }
export const CATEGORIA: Record<CategoriaReta, string> = { infantil: 'Infantil', juvenil: 'Juvenil', libre: 'Libre' }
export const POSICION: Record<Posicion, string> = { portero: 'Portero', defensa: 'Defensa', medio: 'Mediocampista', delantero: 'Delantero' }
export const CONDICION: Record<Condicion, string> = { suplente: 'Suplente', agente_libre: 'Agente libre' }
export const ROL: Record<Rol, string> = { jugador: 'Jugador', anfitrion: 'Canchero', admin: 'Creador' }

/** Las opciones de un selector, en orden. */
export const pares = <K extends string>(o: Record<K, string>) => Object.entries(o) as [K, string][]

/** Nombre corto para botones. */
export const nombreCorto = (n: string) => n.replace('Cancha Sintética ', '')

export const dinero = (n: number) => `$${n.toFixed(2)}`

const local = (f: Fecha) => new Date(`${f}T12:00:00`)
const sinPunto = (s: string) => s.replace('.', '')

export const diaCorto = (f: Fecha) => sinPunto(local(f).toLocaleDateString('es', { weekday: 'short' }))
export const diaNumero = (f: Fecha) => local(f).getDate()

export function diaRelativo(f: Fecha, hoy: Fecha): string {
  if (f === hoy) return 'Hoy'
  if (f === sumarDias(hoy, 1)) return 'Mañana'
  const t = sinPunto(local(f).toLocaleDateString('es', { weekday: 'long', day: 'numeric', month: 'short' }))
  return t[0].toUpperCase() + t.slice(1)
}

export const horaDe = (iso: string) => new Date(iso).toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit', hour12: false })

export function saludo(ahora: Date, c: Config): string {
  const h = ahora.getHours()
  return h >= 5 && h < 12 ? c['marca.saludo_manana'] : h >= 12 && h < 19 ? c['marca.saludo_tarde'] : c['marca.saludo_noche']
}
