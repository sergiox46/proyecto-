import { ArrowLeft, FileText, SendHorizontal, Store, Swords, Users } from 'lucide-react'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { BarraPartido } from '../components/BarraPartido'
import { RecordatorioReto } from '../components/RecordatorioReto'
import { SubirComprobante } from '../components/SubirComprobante'
import { Carril, ENTRADA, Vacio } from '../components/ui'
import { yaTermino } from '../lib/agenda'
import { retoPendiente, sinLeerDe } from '../lib/chat'
import { horaDe } from '../lib/formato'
import { cerrar, ir } from '../lib/ruta'
import { useApp } from '../state/app'
import { useChats, useEnviar } from '../state/chats'
import type { Conversacion, Mensaje, Rol } from '../types/app'

const ICONO = { canchero: Store, reta: Swords, equipo: Users }
const DURACION_PARTIDO_MIN = 90

/** El canchero ve el nombre del jugador; el jugador, el del complejo. */
const tituloDe = (c: Conversacion, rol: Rol) => (rol === 'anfitrion' && c.tipo === 'canchero' ? c.jugadorNombre : c.titulo)

function useEtiqueta() {
  const { retas, rol, ahora } = useApp()
  return (c: Conversacion): string => {
    if (c.tipo === 'equipo') return 'Equipo'
    if (c.tipo === 'canchero') return rol === 'anfitrion' ? 'Jugador' : 'Canchero'
    if (retoPendiente(c, retas, ahora)) return 'Reta pendiente'
    return retas.find((r) => r.id === c.retaId)?.estado === 'aceptada' ? 'Reta confirmada' : 'Reta'
  }
}

export function ListaChats() {
  const { rol } = useApp()
  const { chats, pendientes } = useChats()
  const etiqueta = useEtiqueta()
  return (
    <div className="space-y-5">
      <h1 className="titular text-xl">Chat</h1>
      {pendientes.map((p) => <RecordatorioReto key={p.c.id} {...p} />)}
      {chats.length === 0 ? (
        <Vacio>{rol === 'admin' ? 'Los chats son entre jugadores y cancheros.' : 'Tus conversaciones con equipos y canchas aparecen aquí.'}</Vacio>
      ) : (
        <ul className="divide-y divide-linea rounded-2xl border border-linea bg-tarjeta">
          {chats.map((c) => {
            const Icono = ICONO[c.tipo]
            const ultimo = c.mensajes.at(-1)
            const nuevos = sinLeerDe(c, rol)
            const pendiente = pendientes.some((p) => p.c.id === c.id)
            return (
              <li key={c.id}>
                <button type="button" onClick={() => ir(`chat/${c.id}`)} className="flex min-h-20 w-full items-center gap-3 px-4 py-3 text-left">
                  <span className={`grid size-11 shrink-0 place-items-center rounded-full ${pendiente ? 'bg-alerta/15 text-alerta' : 'bg-relieve text-tenue'}`}><Icono size={19} aria-hidden /></span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold">{tituloDe(c, rol)}</span>
                    <span className={`block text-xs ${pendiente ? 'text-alerta' : 'text-acento'}`}>
                      {etiqueta(c)}{c.tipo !== 'canchero' && c.partido && <span className="text-tenue tabular-nums"> · {c.partido.asistencia.length}/{c.partido.cupo} confirmados</span>}
                    </span>
                    <span className={`block truncate text-sm ${nuevos ? 'text-texto' : 'text-tenue'}`}>{ultimo?.texto}</span>
                  </span>
                  <span className="flex shrink-0 flex-col items-end gap-1">
                    {nuevos > 0 && <span aria-label={`${nuevos} sin leer`} className="grid h-6 min-w-6 place-items-center rounded-full bg-acento px-1.5 text-xs font-bold text-fondo tabular-nums">{nuevos}</span>}
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}

export function HiloChat({ conversacion: c }: { conversacion: Conversacion }) {
  const { perfil, rol, retas, ahora, hacer } = useApp()
  const enviar = useEnviar(c)
  const etiqueta = useEtiqueta()
  const [texto, setTexto] = useState('')
  const lista = useRef<HTMLOListElement>(null)
  const nuevos = sinLeerDe(c, rol)
  const reta = retoPendiente(c, retas, ahora)
  const declinado = c.tipo === 'reta' && c.retoDeclinado
  const partido = c.tipo === 'canchero' || declinado ? undefined : c.partido
  const vigente = partido && !yaTermino({ fecha: partido.fecha, inicio: partido.hora, duracionMin: DURACION_PARTIDO_MIN }, ahora)

  useEffect(() => {
    if (nuevos > 0) hacer({ tipo: 'leer_chat', conversacionId: c.id })
  }, [c.id, nuevos, hacer])

  // Siempre a la vista el último mensaje, también cuando la barra de arriba cambia de alto.
  useEffect(() => {
    const el = lista.current
    if (!el) return
    const bajar = () => {
      el.scrollTop = el.scrollHeight
    }
    bajar()
    const vigia = new ResizeObserver(bajar)
    vigia.observe(el)
    return () => vigia.disconnect()
  }, [c.mensajes.length])

  const alEnviar = (e: FormEvent) => {
    e.preventDefault()
    const limpio = texto.trim()
    if (!limpio) return
    enviar(limpio)
    setTexto('')
  }

  return (
    <div className="flex h-full flex-col">
      <header className="flex shrink-0 items-center gap-1 border-b border-linea px-2 pt-[calc(0.375rem+env(safe-area-inset-top))] pb-1.5">
        <button type="button" onClick={cerrar} aria-label="Volver a los chats" className="grid size-11 shrink-0 place-items-center"><ArrowLeft size={21} aria-hidden /></button>
        <div className="min-w-0">
          <h1 className="titular truncate text-lg leading-tight">{tituloDe(c, rol)}</h1>
          <p className={`text-xs ${reta ? 'text-alerta' : 'text-tenue'}`}>{etiqueta(c)}</p>
        </div>
      </header>

      {reta && <RecordatorioReto c={c} reta={reta} enHilo />}
      {partido && vigente && <BarraPartido c={c} partido={partido} porAceptar={Boolean(reta)} />}
      {c.tipo === 'canchero' && rol === 'jugador' && (
        <div className="shrink-0 border-b border-linea bg-tarjeta px-4 py-2.5"><Carril etiqueta="Acciones"><SubirComprobante c={c} /></Carril></div>
      )}

      <ol ref={lista} onLoadCapture={(e) => { e.currentTarget.scrollTop = e.currentTarget.scrollHeight }} role="log" aria-label="Mensajes" className="min-h-0 flex-1 space-y-2.5 overflow-y-auto p-4">
        {c.mensajes.map((m, i) => (
          <Burbuja key={m.id} m={m} mio={m.autorId === perfil.id} conNombre={c.tipo !== 'canchero' && c.mensajes[i - 1]?.autorId !== m.autorId} />
        ))}
      </ol>

      <form onSubmit={alEnviar} className="flex shrink-0 gap-2 border-t border-linea p-3">
        <input aria-label="Mensaje" value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="Escribe un mensaje" autoComplete="off" className={ENTRADA} />
        <button type="submit" disabled={!texto.trim()} aria-label="Enviar" className="grid size-12 shrink-0 place-items-center rounded-xl bg-acento text-fondo disabled:bg-relieve disabled:text-tenue">
          <SendHorizontal size={20} aria-hidden />
        </button>
      </form>
    </div>
  )
}

function Burbuja({ m, mio, conNombre }: { m: Mensaje; mio: boolean; conNombre: boolean }) {
  return (
    <li className={`flex ${mio ? 'justify-end' : 'justify-start'}`}>
      <div className={`max-w-[80%] rounded-2xl px-3.5 py-2.5 ${mio ? 'bg-acento/18' : 'bg-tarjeta'}`}>
        {!mio && conNombre && m.autorNombre && <p className="text-xs font-semibold text-acento2">{m.autorNombre}</p>}
        <p className="break-words">{m.texto}</p>
        {m.adjunto && (
          <a href={m.adjunto.url} target="_blank" rel="noreferrer" className="mt-2 block text-sm">
            {m.adjunto.esImagen
              ? <img src={m.adjunto.url} alt={`Comprobante ${m.adjunto.nombre}`} className="max-h-44 rounded-lg object-cover" />
              : <span className="flex min-h-11 items-center gap-2 underline underline-offset-4"><FileText size={18} aria-hidden className="shrink-0" /><span className="truncate">{m.adjunto.nombre}</span></span>}
          </a>
        )}
        <time dateTime={m.enviadoEn} className="block text-right text-xs text-tenue tabular-nums">{horaDe(m.enviadoEn)}</time>
      </div>
    </li>
  )
}
