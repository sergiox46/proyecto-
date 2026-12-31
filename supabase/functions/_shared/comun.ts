/** Lo que comparten las funciones. La clave secreta solo existe aquí, en el servidor. */

const entorno = (nombre: string) => Deno.env.get(nombre) ?? ''

/** Las claves nuevas llegan en un JSON; las anteriores, sueltas. */
function clave(nueva: string, anterior: string): string {
  try {
    return JSON.parse(entorno(nueva)).default || entorno(anterior)
  } catch {
    return entorno(anterior)
  }
}

export const SERVIDOR = entorno('SUPABASE_URL')
export const SECRETA = clave('SUPABASE_SECRET_KEYS', 'SUPABASE_SERVICE_ROLE_KEY')
export const PUBLICA = clave('SUPABASE_PUBLISHABLE_KEYS', 'SUPABASE_ANON_KEY')
/** Direcciones exactas de la app, separadas por comas: https://cancha.example */
const ORIGENES = entorno('ORIGENES').split(',').map((o) => o.trim().replace(/\/+$/, '')).filter(Boolean)

/** Las claves nuevas van solo en apikey; las anteriores son un JWT y van también en Authorization. */
export const conClave = (c: string): Record<string, string> => ({ apikey: c, ...(c.startsWith('sb_') ? {} : { Authorization: `Bearer ${c}` }) })

/** Error que se le puede contar a quien usa la app. */
export class Aviso extends Error {
  constructor(readonly estado: number, readonly codigo: string, readonly extra: Record<string, unknown> = {}) {
    super(codigo)
  }
}

export async function llamar<T>(funcion: string, datos: Record<string, unknown>): Promise<T> {
  const r = await fetch(`${SERVIDOR}/rest/v1/rpc/${funcion}`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...conClave(SECRETA) }, body: JSON.stringify(datos) })
  if (!r.ok) throw new Error(`${funcion}: ${r.status} ${(await r.text()).slice(0, 200)}`)
  const texto = await r.text()
  return (texto ? JSON.parse(texto) : null) as T
}

export interface Intento { permitido: boolean; quedan: number; espera: number }

/** Atiende solo a la app: POST con JSON, desde una dirección de la lista. */
export function atender(accion: (datos: Record<string, unknown>, pedido: Request, origen: string) => Promise<unknown>) {
  return async (pedido: Request): Promise<Response> => {
    const origen = pedido.headers.get('Origin') ?? ''
    const permitido = ORIGENES.includes(origen)
    const cabeceras: Record<string, string> = {
      'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', Vary: 'Origin',
      ...(permitido ? { 'Access-Control-Allow-Origin': origen, 'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info, x-panel', 'Access-Control-Allow-Methods': 'POST' } : {}),
    }
    const responder = (estado: number, cuerpo: unknown) => new Response(JSON.stringify(cuerpo), { status: estado, headers: cabeceras })
    if (!permitido) return responder(403, { codigo: 'origen' })
    if (pedido.method === 'OPTIONS') return new Response(null, { status: 204, headers: cabeceras })
    if (pedido.method !== 'POST') return responder(405, { codigo: 'metodo' })
    try {
      const texto = await pedido.text()
      if (texto.length > 20_000) throw new Aviso(413, 'grande')
      let datos: unknown
      try {
        datos = JSON.parse(texto)
      } catch {
        throw new Aviso(400, 'datos')
      }
      if (!datos || typeof datos !== 'object' || Array.isArray(datos)) throw new Aviso(400, 'datos')
      return responder(200, await accion(datos as Record<string, unknown>, pedido, origen))
    } catch (e) {
      if (e instanceof Aviso) return responder(e.estado, { codigo: e.codigo, ...e.extra })
      // El detalle queda en los registros del servidor.
      console.error(e instanceof Error ? e.message : e)
      return responder(500, { codigo: 'error' })
    }
  }
}
