import { ArrowLeft, CalendarCheck, SendHorizontal, Swords, Users } from 'lucide-react'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { ENTRADA, Vacio } from '../components/ui'
import { horaDe } from '../lib/formato'
import { cerrar, ir } from '../lib/ruta'
import { useApp } from '../state/app'
import type { Conversacion } from '../types/app'

const ICONO = { reserva: CalendarCheck, reta: Swords, equipo: Users }

export function ListaChats() {
  const { conversaciones } = useApp()
  return (
    <div className="space-y-5">
      <h1 className="titular text-xl">Chat</h1>
      {conversaciones.length === 0 && <Vacio>Tus conversaciones con equipos y canchas aparecen aquí.</Vacio>}
      <ul className="divide-y divide-linea rounded-2xl border border-linea bg-tarjeta">
        {conversaciones.map((c) => {
          const Icono = ICONO[c.tipo]
          const ultimo = c.mensajes.at(-1)
          return (
            <li key={c.id}>
              <button type="button" onClick={() => ir(`chat/${c.id}`)} className="flex min-h-18 w-full items-center gap-3 px-4 py-3 text-left">
                <span className="grid size-11 shrink-0 place-items-center rounded-full bg-relieve text-tenue"><Icono size={19} aria-hidden /></span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">{c.titulo}</span>
                  <span className={`block truncate text-sm ${c.sinLeer ? 'text-texto' : 'text-tenue'}`}>{ultimo?.texto}</span>
                </span>
                {c.sinLeer > 0 && (
                  <span aria-label={`${c.sinLeer} sin leer`} className="grid h-6 min-w-6 place-items-center rounded-full bg-acento px-1.5 text-xs font-bold text-fondo tabular-nums">{c.sinLeer}</span>
                )}
              </button>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

export function HiloChat({ conversacion: c }: { conversacion: Conversacion }) {
  const { perfil, hacer } = useApp()
  const [texto, setTexto] = useState('')
  const fin = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (c.sinLeer > 0) hacer({ tipo: 'leer_chat', conversacionId: c.id })
  }, [c.id, c.sinLeer, hacer])
  useEffect(() => {
    // Con llaves: en Chrome reciente scrollIntoView devuelve una promesa y React la tomaría como limpieza.
    fin.current?.scrollIntoView({ block: 'end' })
  }, [c.mensajes.length])

  const enviar = (e: FormEvent) => {
    e.preventDefault()
    const limpio = texto.trim()
    if (!limpio) return
    hacer({ tipo: 'mensaje', conversacionId: c.id, mensaje: { id: crypto.randomUUID(), autorId: perfil.id, texto: limpio, enviadoEn: new Date().toISOString() } })
    setTexto('')
  }

  return (
    <div className="flex h-full flex-col">
      <header className="flex shrink-0 items-center gap-1 border-b border-linea px-2 pt-[calc(0.5rem+env(safe-area-inset-top))] pb-2">
        <button type="button" onClick={cerrar} aria-label="Volver a los chats" className="grid size-11 place-items-center"><ArrowLeft size={21} aria-hidden /></button>
        <h1 className="titular truncate text-lg">{c.titulo}</h1>
      </header>
      <ol className="flex-1 space-y-2.5 overflow-y-auto p-4">
        {c.mensajes.map((m) => {
          const mio = m.autorId === perfil.id
          return (
            <li key={m.id} className={`flex ${mio ? 'justify-end' : 'justify-start'}`}>
              <div className={`max-w-[80%] rounded-2xl px-3.5 py-2.5 ${mio ? 'bg-acento/18' : 'bg-tarjeta'}`}>
                <p className="break-words">{m.texto}</p>
                <time dateTime={m.enviadoEn} className="block text-right text-xs text-tenue tabular-nums">{horaDe(m.enviadoEn)}</time>
              </div>
            </li>
          )
        })}
        <div ref={fin} />
      </ol>
      <form onSubmit={enviar} className="flex shrink-0 gap-2 border-t border-linea p-3">
        <input aria-label="Mensaje" value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="Escribe un mensaje" autoComplete="off" className={ENTRADA} />
        <button type="submit" disabled={!texto.trim()} aria-label="Enviar" className="grid size-12 shrink-0 place-items-center rounded-xl bg-acento text-fondo disabled:bg-relieve disabled:text-tenue">
          <SendHorizontal size={20} aria-hidden />
        </button>
      </form>
    </div>
  )
}
