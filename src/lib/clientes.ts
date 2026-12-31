import type { Fecha, Reserva } from '../types/app'
import { sumarDias, yaTermino } from './agenda'
import { diaDe, turnosEntre } from './cobros'

export const DIAS_INACTIVO = 14
const HISTORIAL = 120

export interface Cliente {
  clave: string
  nombre: string
  telefono: string
  motivo: 'falto' | 'inactivo'
  fecha: Fecha
  dias: number
}

const claveDe = (r: Reserva) => r.contacto.telefono || r.contacto.nombre
const entre = (a: Fecha, b: Fecha) => Math.round((+new Date(`${b}T12:00:00`) - +new Date(`${a}T12:00:00`)) / 86_400_000)

/** Quienes faltaron a su último turno o llevan días sin jugar, y no tienen otro apartado. */
export function porRecuperar(reservas: Reserva[], hoy: Fecha, ahora: Date): Cliente[] {
  const conTurno = new Set(turnosEntre(reservas, hoy, sumarDias(hoy, 30)).filter(({ r, fecha }) => !yaTermino({ ...r, fecha }, ahora)).map(({ r }) => claveDe(r)))
  const ultimos = new Map<string, Cliente>()
  for (const { r, fecha } of turnosEntre(reservas, sumarDias(hoy, -HISTORIAL), hoy)) {
    if (!yaTermino({ ...r, fecha }, ahora) && !diaDe(r, fecha).noLlego) continue
    ultimos.set(claveDe(r), { clave: claveDe(r), ...r.contacto, motivo: diaDe(r, fecha).noLlego ? 'falto' : 'inactivo', fecha, dias: entre(fecha, hoy) })
  }
  return [...ultimos.values()]
    .filter((c) => !conTurno.has(c.clave) && (c.motivo === 'falto' || c.dias >= DIAS_INACTIVO))
    .sort((a, b) => (a.motivo === b.motivo ? a.dias - b.dias : a.motivo === 'falto' ? -1 : 1))
}

/** Clientes conocidos, del más reciente al más viejo, para cargar una reserva sin escribir. */
export function conocidos(reservas: Reserva[], hoy: Fecha): { nombre: string; telefono: string }[] {
  const vistos = new Map<string, { nombre: string; telefono: string }>()
  for (const { r } of turnosEntre(reservas, sumarDias(hoy, -HISTORIAL), hoy).reverse()) if (!vistos.has(claveDe(r))) vistos.set(claveDe(r), r.contacto)
  return [...vistos.values()].slice(0, 8)
}

export const PLANTILLAS: Record<Cliente['motivo'], [string, (c: Cliente, cancha: string) => string][]> = {
  falto: [
    ['Te esperamos', (c, cancha) => `Hola, ${c.nombre}. Los esperamos en ${cancha} y no llegaron. ¿Todo bien? Les aparto otro horario si quieren.`],
    ['Otra fecha', (c, cancha) => `Hola, ${c.nombre}. ¿Movemos el partido en ${cancha} para esta semana?`],
  ],
  inactivo: [
    ['Se te extraña', (c, cancha) => `Hola, ${c.nombre}. Hace ${c.dias} días que no juegan en ${cancha}. ¿Armamos partido esta semana?`],
    ['Horario libre', (c, cancha) => `Hola, ${c.nombre}. Hay horarios libres esta semana en ${cancha}. ¿Les aparto uno?`],
  ],
}
