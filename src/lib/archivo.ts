const LIMITE_MB = 5
export const TIPOS_COMPROBANTE = 'image/*,application/pdf'

/** Devuelve el motivo si el archivo no sirve como comprobante. */
export function problemaDe(f: File): string | null {
  if (!f.type.startsWith('image/') && f.type !== 'application/pdf') return 'Sube una foto o un PDF.'
  if (f.size > LIMITE_MB * 1024 * 1024) return `El archivo pesa más de ${LIMITE_MB} MB.`
  return null
}
