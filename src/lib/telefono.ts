export interface Pais {
  id: string
  nombre: string
  prefijo: string
  /** Cuántas cifras lleva el número, sin el prefijo. */
  largo: readonly number[]
}

const pais = (id: string, nombre: string, prefijo: string, ...largo: number[]): Pais => ({ id, nombre, prefijo, largo })

export const PAISES: readonly Pais[] = [
  pais('AR', 'Argentina', '54', 10, 11), pais('BO', 'Bolivia', '591', 8), pais('BR', 'Brasil', '55', 10, 11), pais('CL', 'Chile', '56', 9),
  pais('CO', 'Colombia', '57', 10), pais('CR', 'Costa Rica', '506', 8), pais('EC', 'Ecuador', '593', 9), pais('SV', 'El Salvador', '503', 8),
  pais('ES', 'España', '34', 9), pais('US', 'Estados Unidos', '1', 10), pais('GT', 'Guatemala', '502', 8), pais('HN', 'Honduras', '504', 8),
  pais('MX', 'México', '52', 10), pais('NI', 'Nicaragua', '505', 8), pais('PA', 'Panamá', '507', 7, 8), pais('PY', 'Paraguay', '595', 9),
  pais('PE', 'Perú', '51', 9), pais('PR', 'Puerto Rico', '1', 10), pais('DO', 'República Dominicana', '1', 10), pais('UY', 'Uruguay', '598', 8), pais('VE', 'Venezuela', '58', 10),
]

const POR_ZONA: [RegExp, string][] = [
  [/Argentina|Buenos_Aires/, 'AR'], [/La_Paz$/, 'BO'], [/Sao_Paulo|Manaus|Fortaleza|Bahia|Recife/, 'BR'], [/Santiago$|Punta_Arenas/, 'CL'], [/Bogota/, 'CO'],
  [/Costa_Rica/, 'CR'], [/Guayaquil|Galapagos/, 'EC'], [/El_Salvador/, 'SV'], [/Madrid|Canary/, 'ES'], [/Guatemala/, 'GT'], [/Tegucigalpa/, 'HN'],
  [/Mexico_City|Monterrey|Tijuana|Cancun|Merida|Hermosillo|Chihuahua|Mazatlan/, 'MX'], [/Managua/, 'NI'], [/Panama/, 'PA'], [/Asuncion/, 'PY'], [/Lima/, 'PE'],
  [/Puerto_Rico/, 'PR'], [/Santo_Domingo/, 'DO'], [/Montevideo/, 'UY'], [/Caracas/, 'VE'], [/New_York|Chicago|Denver|Los_Angeles|Phoenix/, 'US'],
]

/** El país se deduce del reloj del teléfono; no pide ubicación. */
export function paisDe(zonaHoraria: string, idioma = ''): string {
  const region = /-([A-Z]{2})\b/.exec(idioma)?.[1]
  return POR_ZONA.find(([z]) => z.test(zonaHoraria))?.[1] ?? PAISES.find((p) => p.id === region)?.id ?? 'MX'
}

/** El número en formato internacional (+50377778888), o el motivo por el que no sirve. */
export function aInternacional(escrito: string, paisId: string): { numero: string } | { problema: string } {
  const p = PAISES.find((x) => x.id === paisId) ?? PAISES[0]
  const conPrefijo = /^\s*(\+|00)/.test(escrito)
  let cifras = escrito.replace(/\D/g, '')
  if (!cifras) return { problema: 'Escribe tu teléfono.' }
  if (conPrefijo) {
    cifras = cifras.replace(/^00/, '')
    return cifras.length >= 8 && cifras.length <= 15 ? { numero: `+${cifras}` } : { problema: 'Revisa el teléfono: faltan o sobran números.' }
  }
  // Muchos lo escriben como se marca dentro del país (0412…) o con el prefijo sin el signo más.
  cifras = cifras.replace(/^0+/, '')
  if (!p.largo.includes(cifras.length) && cifras.startsWith(p.prefijo) && p.largo.includes(cifras.length - p.prefijo.length)) cifras = cifras.slice(p.prefijo.length)
  if (!p.largo.includes(cifras.length)) return { problema: `En ${p.nombre} el teléfono lleva ${p.largo.join(' u ')} números.` }
  return { numero: `+${p.prefijo}${cifras}` }
}

/** Separa un número guardado para volver a mostrarlo en el formulario. */
export function separar(numero: string | undefined, preferido: string): { paisId: string; local: string } {
  if (!numero?.startsWith('+')) return { paisId: preferido, local: numero ?? '' }
  const cifras = numero.slice(1)
  const posibles = PAISES.filter((p) => cifras.startsWith(p.prefijo) && p.largo.includes(cifras.length - p.prefijo.length))
  const p = posibles.find((x) => x.id === preferido) ?? posibles[0]
  return p ? { paisId: p.id, local: cifras.slice(p.prefijo.length) } : { paisId: preferido, local: numero }
}
