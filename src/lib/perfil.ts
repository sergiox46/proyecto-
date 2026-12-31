import type { DatosEditables, Perfil, Reta } from '../types/app'
import { ladoDe } from './equipos'

/** Capitán de al menos un equipo. */
export const esCapitan = (p: Perfil) => p.equipos.some((e) => e.capitan)

/** Con `porNivel` = 100, los primeros 100 XP son el nivel 1. */
export const nivelDe = (xp: number, porNivel: number) => 1 + Math.floor(xp / porNivel)

export const EDAD = { min: 5, max: 100 }
const MAX_NOMBRE = 80

/** Suma a la cuenta las retas con acta validada por los dos equipos. */
export function marcas(p: Perfil, retas: Reta[]): { ganados: number; racha: number } {
  let { partidosGanados: ganados, racha } = p
  const validadas = retas.filter((r) => r.estado === 'jugada' && r.acta).sort((a, b) => `${a.fecha}${a.hora}`.localeCompare(`${b.fecha}${b.hora}`))
  for (const r of validadas) {
    const lado = p.equipos.map((e) => ladoDe(r, e.nombre)).find(Boolean)
    if (!lado || !r.acta) continue
    const diferencia = (r.acta.golesLocal - r.acta.golesRival) * (lado === 'local' ? 1 : -1)
    if (diferencia > 0) ganados++
    if (p.rachaDesde && (r.acta.validadaEn ?? '') <= p.rachaDesde) continue
    racha = diferencia > 0 ? racha + 1 : 0
  }
  return { ganados, racha }
}

/** Convierte lo escrito en el formulario, o devuelve el motivo si algo no sirve. */
export function leerFormulario(f: { nombre: string; zona: string; edad: string; avatarUrl?: string }): DatosEditables | string {
  const nombre = f.nombre.trim()
  if (!nombre) return 'Escribe tu nombre.'
  if (nombre.length > MAX_NOMBRE) return 'Ese nombre es muy largo.'
  const edad = f.edad.trim() ? Number(f.edad) : undefined
  if (edad !== undefined && !(Number.isInteger(edad) && edad >= EDAD.min && edad <= EDAD.max)) return `La edad va de ${EDAD.min} a ${EDAD.max} años.`
  return { nombre, zona: f.zona.trim() || undefined, edad, avatarUrl: f.avatarUrl }
}
