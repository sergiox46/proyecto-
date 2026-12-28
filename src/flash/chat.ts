import type { Turn } from './client'

export interface Chat {
  turns: Turn[]
  /** La última respuesta salió del modo básico, sin IA. */
  basic: boolean
}
export const emptyChat: Chat = { turns: [], basic: false }
