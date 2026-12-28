// Puerta de Flash. La clave de la IA vive aquí, como secreto del servidor: el navegador nunca la ve.
// Antes de gastar una consulta, flash_begin() valida en la base de datos la sesión, el rol y el límite de uso,
// y para el modo administrador exige que esa sesión tenga el panel desbloqueado (biometría + PIN).
import Anthropic from '@anthropic-ai/sdk'
import { askFlash, parseRequest } from '../_shared/flash-ai.ts'

const env = (name: string) => Deno.env.get(name) ?? ''
const cors = {
  'Access-Control-Allow-Origin': env('APP_URL'),
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
}
const reply = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'content-type': 'application/json' } })

class DbError extends Error {
  constructor(message: string, readonly code: string) {
    super(message)
  }
}

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response(null, { headers: cors })
  if (!env('ANTHROPIC_API_KEY') || !env('FLASH_MODEL') || !env('APP_URL')) return reply(503, { error: 'Flash no está configurado' })
  const input = parseRequest(await request.json().catch(() => null))
  if (!input) return reply(400, { error: 'Pregunta no válida' })

  // Siempre con el token de quien pregunta, nunca con service_role: Flash no ve más que esa persona.
  const rpc = async (name: string, args: Record<string, unknown>) => {
    const response = await fetch(`${env('SUPABASE_URL')}/rest/v1/rpc/${name}`, {
      method: 'POST',
      headers: { apikey: env('SUPABASE_ANON_KEY'), Authorization: request.headers.get('Authorization') ?? '', 'content-type': 'application/json' },
      body: JSON.stringify(args),
    })
    const body = await response.json().catch(() => null)
    if (!response.ok) throw new DbError(body?.message ?? 'Error de la base de datos', body?.code ?? String(response.status))
    return body
  }

  let context: unknown
  try {
    context = await rpc('flash_begin', { p_mode: input.mode })
  } catch (error) {
    const { code, message } = error as DbError
    if (code === 'CY003') return reply(429, { error: message })
    if (code === '42501' || code.startsWith('PGRST3') || code === '401') return reply(403, { error: input.mode === 'admin' ? 'Desbloquea el panel para usar Flash.' : 'Inicia sesión para usar Flash.' })
    console.error('flash_begin', code, message)
    return reply(503, { error: 'Flash no está disponible ahora mismo' })
  }

  try {
    const client = new Anthropic({ apiKey: env('ANTHROPIC_API_KEY'), timeout: 45_000, maxRetries: 1 })
    return reply(200, await askFlash({ client, model: env('FLASH_MODEL'), rpc, request: input, context }))
  } catch (error) {
    // Sin la pregunta ni la respuesta: los registros no guardan conversaciones.
    if (error instanceof Anthropic.AuthenticationError) console.error('flash: la clave de la IA no es válida')
    else if (error instanceof Anthropic.RateLimitError) console.error('flash: la cuenta de IA llegó a su límite')
    else if (error instanceof Anthropic.APIError) console.error('flash', error.status, error.type)
    else console.error('flash', (error as Error).message)
    return reply(503, { error: 'Flash no está disponible ahora mismo' })
  }
})
