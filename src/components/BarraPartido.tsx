import { ChevronDown } from 'lucide-react'
import { useState } from 'react'
import { textoManana } from '../lib/chat'
import { diaRelativo, nombreCorto } from '../lib/formato'
import { useApp } from '../state/app'
import { useEnviar } from '../state/chats'
import type { Conversacion, PartidoChat } from '../types/app'
import { SubirComprobante } from './SubirComprobante'
import { Carril, Pastilla } from './ui'

/** Barra fija de los hilos de equipo y reta: asistencia, código y respuestas de un toque. */
export function BarraPartido({ c, partido: p, porAceptar }: { c: Conversacion; partido: PartidoChat; porAceptar: boolean }) {
  const { perfil, canchas, reservas, config, hoy } = useApp()
  const enviar = useEnviar(c)
  const [abierta, setAbierta] = useState(false)
  const van = p.asistencia.length
  const yo = p.asistencia.find((a) => a.jugadorId === perfil.id)
  const cancha = canchas.find((x) => x.id === p.canchaId)
  const reserva = reservas.find((r) => r.id === p.reservaId && r.estado === 'confirmada')
  const codigo = porAceptar ? undefined : reserva?.codigo

  return (
    <section aria-label="Partido" className="shrink-0 space-y-2.5 border-b border-linea bg-tarjeta px-4 py-3">
      <div className="flex items-center justify-between gap-3">
        <button type="button" aria-expanded={abierta} onClick={() => setAbierta(!abierta)} className="min-h-11 min-w-0 flex-1 text-left">
          <span className="flex items-center gap-1 font-semibold tabular-nums">
            <span aria-live="polite"><span className="titular text-lg text-acento">{van}/{p.cupo}</span> confirmados</span>
            <ChevronDown size={16} aria-hidden className={`shrink-0 text-tenue transition-transform ${abierta ? 'rotate-180' : ''}`} />
          </span>
          <span className="block truncate text-sm text-tenue tabular-nums">{diaRelativo(p.fecha, hoy)}, {p.hora}{cancha && ` · ${nombreCorto(cancha.nombre)}`}</span>
        </button>
        <div className="shrink-0 text-right">
          <p className="text-xs text-tenue"><span aria-hidden>🔑</span> Check-in</p>
          {codigo
            ? <p aria-label={codigo.split('').join(' ')} className="titular text-xl leading-tight tracking-[0.12em]! tabular-nums">{codigo}</p>
            : <p className="text-sm">{porAceptar ? 'Al aceptar' : 'Sin código'}</p>}
        </div>
      </div>

      <div aria-hidden className="h-1.5 overflow-hidden rounded-full bg-linea">
        <div className="h-full origin-left rounded-full bg-acento transition-transform" style={{ transform: `scaleX(${Math.min(1, van / p.cupo)})` }} />
      </div>

      {abierta && (
        <p className="text-sm text-tenue">
          {van === 0 ? 'Todavía nadie confirma.' : p.asistencia.map((a) => (a.jugadorId === perfil.id ? 'Tú' : a.nombre) + (a.estado === 'tarde' ? ' (llega tarde)' : '')).join(', ')}
        </p>
      )}

      <Carril etiqueta="Respuestas rápidas">
        {yo
          ? <Pastilla activa onClick={() => enviar(config['marca.rapida_no_puedo'], { asistencia: null })}>{config['marca.rapida_no_puedo']}</Pastilla>
          : <Pastilla className="flex min-h-10 shrink-0 items-center gap-1.5 rounded-full bg-acento px-4 text-sm font-bold whitespace-nowrap text-fondo" onClick={() => enviar(config['marca.rapida_confirmo'], { asistencia: 'confirmado' })}>{config['marca.rapida_confirmo']}</Pastilla>}
        <Pastilla onClick={() => enviar(textoManana(p, hoy))}>{config['marca.rapida_manana']}</Pastilla>
        <Pastilla activa={yo?.estado === 'tarde'} disabled={yo?.estado === 'tarde'} onClick={() => enviar(config['marca.rapida_tarde'], { asistencia: 'tarde' })}>{config['marca.rapida_tarde']}</Pastilla>
        <Pastilla onClick={() => enviar(`${config['marca.rapida_falta']}. ¿Quién se suma?`)}>{config['marca.rapida_falta']}</Pastilla>
        <SubirComprobante c={c} />
      </Carril>
    </section>
  )
}
