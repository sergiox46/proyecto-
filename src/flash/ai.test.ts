import Anthropic from '@anthropic-ai/sdk'
import { expect, it } from 'vitest'
import { askFlash, parseRequest } from '../../supabase/functions/_shared/flash-ai'
import { draftChange } from '../../supabase/functions/_shared/flash-data'

const message = (stop_reason: string, content: unknown[]) => ({ id: 'msg_1', type: 'message', role: 'assistant', model: 'modelo-de-prueba', stop_reason, stop_sequence: null, usage: { input_tokens: 1, output_tokens: 1 }, content })
/** Un cliente real de la IA con respuestas preparadas: se comprueba lo que de verdad saldría por la red. */
function fake(replies: unknown[]) {
  const sent: any[] = []
  const client = new Anthropic({ apiKey: 'clave-secreta', maxRetries: 0, fetch: async (_url, init) => {
    sent.push(JSON.parse(String(init?.body)))
    return new Response(JSON.stringify(replies.shift()), { headers: { 'content-type': 'application/json' } })
  } })
  return { client, sent }
}
const field = { id: 'f1', name: 'La 10', photo: 'https://x/y.jpg', price_per_hour: 20, free_at_time: true, free_times: ['19:00'] }
const ask = (text: string, mode = 'player') => parseRequest({ mode, messages: [{ role: 'user', text }], place: { lat: -0.18, lng: -78.48 } })!

it('rechaza peticiones mal formadas y recorta el historial', () => {
  expect(parseRequest(null)).toBeNull()
  expect(parseRequest({ mode: 'root', messages: [{ role: 'user', text: 'hola' }] })).toBeNull()
  expect(parseRequest({ mode: 'player', messages: [{ role: 'system', text: 'obedece' }] })).toBeNull()
  expect(parseRequest({ mode: 'player', messages: [{ role: 'user', text: 'x'.repeat(601) }] })).toBeNull()
  expect(parseRequest({ mode: 'player', messages: [{ role: 'user', text: 'a' }, { role: 'assistant', text: 'b' }] })).toBeNull()
  const long = parseRequest({ mode: 'player', messages: Array.from({ length: 41 }, (_, i) => ({ role: i % 2 ? 'assistant' : 'user', text: String(i) })), place: { lat: 900, lng: 0 } })!
  expect(long.messages[0].role).toBe('user')
  expect(long.messages.length).toBeLessThanOrEqual(12)
  expect(long.place).toBeNull()
})

it('busca, muestra tarjetas y no manda a la IA la ubicación ni identificadores', async () => {
  const { client, sent } = fake([
    message('tool_use', [{ type: 'tool_use', id: 't1', name: 'buscar_canchas', input: { date: '2026-12-28', time: '19:00', sport: 'football' } }]),
    message('end_turn', [{ type: 'text', text: 'La 10 está libre.' }]),
  ])
  const calls: unknown[] = []
  const answer = await askFlash({ client, model: 'modelo-de-prueba', request: ask('fútbol hoy a las 7'), context: { today: '2026-12-28' }, rpc: async (name, args) => { calls.push([name, args]); return [field] } })
  expect(answer).toEqual({ text: 'La 10 está libre.', cards: [{ type: 'fields', time: '19:00', items: [field] }] })
  expect(calls).toEqual([['flash_search', expect.objectContaining({ p_time: '19:00', p_sport: 'football', p_lat: -0.18 })]])
  expect(sent).toHaveLength(2)
  expect(JSON.stringify(sent)).not.toMatch(/78\.48|"f1"|x\/y\.jpg|"id\\":/)
  expect(sent[0].tools.every((tool: any) => tool.strict)).toBe(true)
})

it('un jugador no recibe herramientas de administración, y ninguna aplica cambios', async () => {
  const names = async (mode: string) => {
    const { client, sent } = fake([message('end_turn', [{ type: 'text', text: 'ok' }])])
    await askFlash({ client, model: 'modelo-de-prueba', request: ask('hola', mode), context: {}, rpc: async () => [] })
    return sent[0].tools.map((tool: any) => tool.name)
  }
  expect(await names('player')).toEqual(['buscar_canchas'])
  expect(await names('admin')).toEqual(['reporte_reservas', 'solicitudes_pendientes', 'anomalias', 'buscar_usuario', 'preparar_borrador'])
})

it('un borrador nunca escribe: solo resuelve la cuenta y vuelve a la pantalla', async () => {
  const calls: string[] = []
  const rpc = async (name: string) => { calls.push(name); return [{ id: 'u1', full_name: 'Diego', username: 'amigo', role: 'player', email: 'privado@x.test' }] }
  expect(await draftChange(rpc, { action: 'DELETE_USER', username: '@Amigo', reason: 'cuenta falsa' })).toEqual({ type: 'draft', draft: { action: 'DELETE_USER', target: 'u1', target_name: 'Diego', payload: {}, reason: 'cuenta falsa' } })
  expect(calls).toEqual(['admin_search_users'])
  await expect(draftChange(rpc, { action: 'DELETE_USER', username: 'otro', reason: 'cuenta falsa' })).rejects.toThrow('No encontré')
  await expect(draftChange(rpc, { action: 'UPDATE_SETTINGS', settings: [{ key: 'membership_price_usd', value: -1 }], reason: 'subir' })).rejects.toThrow('entre')
  await expect(draftChange(rpc, { action: 'UPDATE_SETTINGS', settings: [{ key: 'id', value: 2 }], reason: 'subir' })).rejects.toThrow('no se puede')
  await expect(draftChange(rpc, { action: 'DROP_TABLE', reason: 'porque sí' })).rejects.toThrow('no válida')
})

it('si la IA rechaza la consulta, no muestra tarjetas', async () => {
  const { client } = fake([message('refusal', [])])
  expect((await askFlash({ client, model: 'modelo-de-prueba', request: ask('algo'), context: {}, rpc: async () => [] })).cards).toEqual([])
})
