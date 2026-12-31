import { chatsDe, ordenar, retoPendiente, sinLeerDe } from '../lib/chat'
import type { Asistencia, Conversacion, Mensaje, Reta } from '../types/app'
import { useApp } from './app'

export function useChats() {
  const { conversaciones, retas, rol, ahora } = useApp()
  const chats = ordenar(chatsDe(conversaciones, rol), retas, ahora)
  return {
    chats,
    sinLeer: chats.reduce((n, c) => n + sinLeerDe(c, rol), 0),
    pendientes: chats.flatMap((c) => {
      const reta = retoPendiente(c, retas, ahora)
      return reta ? [{ c, reta }] : []
    }),
  }
}

export function useEnviar(c: Conversacion) {
  const { perfil, hacer } = useApp()
  return (texto: string, extra: { adjunto?: Mensaje['adjunto']; asistencia?: Asistencia['estado'] | null } = {}) => {
    const { adjunto, asistencia } = extra
    hacer({
      tipo: 'mensaje', conversacionId: c.id,
      mensaje: { id: crypto.randomUUID(), autorId: perfil.id, autorNombre: perfil.nombre, texto, adjunto, enviadoEn: new Date().toISOString() },
      asistencia: asistencia && { jugadorId: perfil.id, nombre: perfil.nombre, estado: asistencia },
    })
  }
}

export type RetoEnChat = { c: Conversacion; reta: Reta }
