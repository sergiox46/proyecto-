import type { ID } from '../types/app'

/**
 * El pase que activa una membresía: un QR firmado y un código corto de respaldo.
 * Aquí la llave nace en el teléfono y muere al recargar: sirve para probar. La firma que
 * vale la hace la base (supabase/membresias.sql), con una llave que nunca sale de ahí.
 */

const MARCA = 'CANCHA1'
// Sin 0, O, 1, I ni L, que se confunden al dictarlos.
const LETRAS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'
export const LARGO_CODIGO = 8

let llave: Promise<CryptoKey> | undefined
const laLlave = () => (llave ??= crypto.subtle.generateKey({ name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']))
const bytes = (id: ID) => new TextEncoder().encode(`${MARCA}.${id}`)

export async function firmarPase(compraId: ID): Promise<string> {
  const firma = new Uint8Array(await crypto.subtle.sign('HMAC', await laLlave(), bytes(compraId)))
  return `${MARCA}.${compraId}.${[...firma].map((b) => b.toString(16).padStart(2, '0')).join('')}`
}

/** El id de la compra si la firma es buena. */
export async function leerPase(texto: string): Promise<ID | undefined> {
  const m = new RegExp(`^${MARCA}\\.([\\w-]+)\\.([0-9a-f]{64})$`).exec(texto.trim())
  if (!m) return undefined
  const firma = new Uint8Array(m[2].match(/../g)!.map((h) => parseInt(h, 16)))
  return (await crypto.subtle.verify('HMAC', await laLlave(), firma, bytes(m[1]))) ? m[1] : undefined
}

export function codigoCorto(): string {
  // Se descartan los bytes sobrantes para que todas las letras salgan igual de seguido.
  const tope = 256 - (256 % LETRAS.length)
  let codigo = ''
  while (codigo.length < LARGO_CODIGO) for (const b of crypto.getRandomValues(new Uint8Array(16))) if (b < tope && codigo.length < LARGO_CODIGO) codigo += LETRAS[b % LETRAS.length]
  return codigo
}

export const limpiarCodigo = (t: string) => t.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, LARGO_CODIGO)
export const verCodigo = (c: string) => (c.length > 4 ? `${c.slice(0, 4)}-${c.slice(4)}` : c)
