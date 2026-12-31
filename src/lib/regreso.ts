/** `VITE_APP_URL`: las direcciones oficiales de la app, separadas por comas. */
export const origenesDe = (lista: string | undefined): string[] =>
  (lista ?? '').split(',').flatMap((x) => {
    try {
      return x.trim() ? [new URL(x.trim()).origin] : []
    } catch {
      return []
    }
  })

/**
 * A dónde vuelve Google, Facebook o el enlace del correo. Nunca sale de la dirección ni de algo que
 * alguien pueda escribir: es la raíz de la app, y solo si está en la lista. Supabase revisa la suya
 * (Redirect URLs) por su lado.
 */
export function regresoSeguro(origen: string, base: string, permitidos: string[]): string {
  const url = new URL(base, origen)
  const local = url.hostname === 'localhost' || url.hostname === '127.0.0.1'
  const vale = url.origin === origen && (url.protocol === 'https:' || local) && (permitidos.length === 0 || permitidos.includes(origen))
  if (!vale) throw Object.assign(new Error('origen no permitido'), { code: 'origen' })
  return url.href
}

/** La página del proveedor se abre pasando por nuestro servidor de cuentas y por ningún otro. */
export function salidaSegura(destino: string, servidor: string): string {
  const url = new URL(destino)
  if (url.origin !== new URL(servidor).origin || url.pathname !== '/auth/v1/authorize') throw Object.assign(new Error('salida no permitida'), { code: 'origen' })
  return url.href
}
