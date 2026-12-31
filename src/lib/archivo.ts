const LIMITE_MB = 5
/** Los mismos que acepta el bucket de comprobantes en Supabase. */
const TIPOS = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf']
export const TIPOS_COMPROBANTE = TIPOS.join(',')
export const TIPOS_FOTO = TIPOS.slice(0, 3).join(',')

/** Qué es el archivo según sus primeros bytes. El nombre y el tipo los puede poner cualquiera. */
export function tipoReal(b: Uint8Array): string | undefined {
  const texto = String.fromCharCode(...b.subarray(0, 12))
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg'
  if (texto.startsWith('\x89PNG\r\n\x1a\n')) return 'image/png'
  if (texto.startsWith('RIFF') && texto.slice(8) === 'WEBP') return 'image/webp'
  if (texto.startsWith('%PDF-')) return 'application/pdf'
}

/** Devuelve el motivo si el archivo no sirve como comprobante. */
export async function problemaDe(f: File): Promise<string | null> {
  if (!TIPOS.includes(f.type)) return 'Sube una foto (JPG, PNG o WebP) o un PDF.'
  if (f.size > LIMITE_MB * 1024 * 1024) return `El archivo pesa más de ${LIMITE_MB} MB.`
  try {
    if (tipoReal(new Uint8Array(await f.slice(0, 12).arrayBuffer())) !== f.type) return 'Ese archivo no es una foto ni un PDF de verdad. Prueba con otro.'
  } catch {
    return 'No se pudo leer el archivo. Prueba con otro.'
  }
  return null
}
