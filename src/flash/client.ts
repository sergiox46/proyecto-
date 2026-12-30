import { AuthFailure } from '../auth/errors'
import { must } from '../lib/data'
import { savedPlace } from '../lib/place'
import { db } from '../lib/supabase'
import type { FlashCard, Rpc } from '../../supabase/functions/_shared/flash-data'
import { answerAdmin, answerPlayer, type Rules } from './basic'

export interface Turn {
  role: 'user' | 'assistant'
  text: string
  cards?: FlashCard[]
}
export interface Answer {
  text: string
  cards: FlashCard[]
}

const rpc: Rpc = (name, args) => must(db.rpc(name as 'flash_search', args as never))
let aiDownUntil = 0

/** Pregunta a la IA a través de la Edge Function. Si no está disponible, responde con reglas sobre los mismos datos. */
export async function ask(mode: 'player' | 'admin', turns: Turn[], ctx: { today: string; rules: Rules; played: number }): Promise<Answer & { basic: boolean }> {
  const place = mode === 'player' ? savedPlace() : null
  if (Date.now() > aiDownUntil) {
    const { data, error } = await db.functions.invoke<Answer>('flash', { body: { mode, place, messages: turns.map(({ role, text }) => ({ role, text })) } })
    if (data && !error) return { ...data, basic: false }
    const response = (error as { context?: unknown } | null)?.context
    // 403 y 429 son decisiones del servidor: no se esquivan con el modo básico.
    if (response instanceof Response && [400, 403, 429].includes(response.status)) {
      const body = (await response.json().catch(() => null)) as { error?: string } | null
      throw new AuthFailure(body?.error ?? 'Flash no pudo responder.', 'flash')
    }
    aiDownUntil = Date.now() + 5 * 60_000
  }
  const question = turns.at(-1)!.text
  const answer = mode === 'admin' ? await answerAdmin(rpc, question, ctx.today) : await answerPlayer(rpc, question, { ...ctx, place })
  return { ...answer, basic: true }
}
