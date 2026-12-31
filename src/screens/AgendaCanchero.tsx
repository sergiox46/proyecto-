import { motion } from 'framer-motion'
import { ChevronRight, Plus, Repeat, SlidersHorizontal } from 'lucide-react'
import { useState } from 'react'
import { Dias } from '../components/Dias'
import { Boton, Carril, Pastilla, Seccion, Tarjeta, Vacio } from '../components/ui'
import { estadoActual, horaFin, proximosDias, reservaEn, saldo, yaEmpezo } from '../lib/agenda'
import { diaRelativo, dinero, nombreCorto } from '../lib/formato'
import { ir } from '../lib/ruta'
import { useApp } from '../state/app'
import type { Reserva } from '../types/app'

export function AgendaCanchero() {
  const { perfil, canchas, reservas, ahora, hoy, hacer, avisar } = useApp()
  const [dia, setDia] = useState(hoy)
  const [canchaId, setCanchaId] = useState(canchas[0].id)
  const cancha = canchas.find((c) => c.id === canchaId) ?? canchas[0]
  const dias = proximosDias(hoy, 7)
  const elegido = dias.includes(dia) ? dia : hoy
  const pendientes = reservas.filter((r) => estadoActual(r, ahora) === 'pendiente_comprobante')
  const ocupados = (f: string) => cancha.turnos.filter((t) => reservaEn(reservas, cancha.id, f, t, ahora)).length

  return (
    <div className="space-y-7">
      <header className="flex items-center justify-between gap-3">
        <div>
          <h1 className="titular text-xl">{perfil.rol === 'anfitrion' ? perfil.complejo : 'Agenda'}</h1>
          <p className="text-sm text-tenue">{pendientes.length ? `${pendientes.length} por confirmar` : 'Todo confirmado'}</p>
        </div>
        <Boton estilo="suave" icono={SlidersHorizontal} onClick={() => ir('reservas/canchas')}>Precios</Boton>
      </header>

      <Seccion titulo="Por confirmar">
        {pendientes.length === 0 && <Vacio>No hay solicitudes. Cuando alguien reserve, la confirmas aquí.</Vacio>}
        {pendientes.map((r) => (
          <Tarjeta key={r.id} destacada className="space-y-3">
            <div>
              <p className="font-semibold">{r.contacto.nombre}</p>
              <p className="text-sm text-tenue tabular-nums">
                {canchas.find((c) => c.id === r.canchaId)?.nombre} · {diaRelativo(r.fecha, hoy)}, {r.inicio}
              </p>
              <p className="text-sm text-acento tabular-nums">{r.anticipo.metodo ? `Anticipo de ${dinero(r.anticipo.monto)} por ${r.anticipo.metodo}` : 'Sin anticipo'}</p>
            </div>
            <div className="flex gap-2">
              <Boton className="flex-1" onClick={() => { hacer({ tipo: 'estado_reserva', id: r.id, estado: 'confirmada' }); avisar('Reserva confirmada') }}>Confirmar</Boton>
              <Boton estilo="suave" onClick={() => ir(`reservas/turno/${r.id}`)}>Ver detalle</Boton>
            </div>
          </Tarjeta>
        ))}
      </Seccion>

      <Seccion titulo="Agenda de la semana">
        <Carril etiqueta="Cancha">
          {canchas.map((c) => (
            <Pastilla key={c.id} activa={c.id === cancha.id} onClick={() => setCanchaId(c.id)}>{nombreCorto(c.nombre)}</Pastilla>
          ))}
        </Carril>
        <Dias dias={dias} valor={elegido} alCambiar={setDia} pie={(f) => `${ocupados(f)}/${cancha.turnos.length}`} />
        {!cancha.activa && <p className="text-sm text-acento">Esta cancha está cerrada: los jugadores no la ven.</p>}
        <motion.ol key={`${cancha.id}-${elegido}`} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.18 }} className="divide-y divide-linea overflow-hidden rounded-2xl border border-linea bg-tarjeta">
          {cancha.turnos.map((t) => {
            const r = reservaEn(reservas, cancha.id, elegido, t, ahora)
            const pasado = yaEmpezo(elegido, t, ahora)
            return (
              <li key={t}>
                <button
                  type="button"
                  disabled={!r && pasado}
                  onClick={() => ir(r ? `reservas/turno/${r.id}` : `reservas/nueva/${cancha.id}_${elegido}_${t}`)}
                  className="flex min-h-16 w-full items-center gap-4 px-4 py-2.5 text-left"
                >
                  <span className="w-12 shrink-0 tabular-nums">
                    <b className="block">{t}</b>
                    <span className="text-xs text-tenue">{horaFin(t, cancha.duracionTurnoMin)}</span>
                  </span>
                  {r ? <Ocupado r={r} /> : <span className="flex-1 text-tenue">{pasado ? 'Ya pasó' : 'Libre'}</span>}
                  {r ? <ChevronRight size={18} aria-hidden className="text-tenue" /> : !pasado && <Plus size={18} aria-hidden className="text-acento" />}
                </button>
              </li>
            )
          })}
        </motion.ol>
      </Seccion>
    </div>
  )
}

function Ocupado({ r }: { r: Reserva }) {
  const detalle =
    r.estado === 'bloqueada' ? (r.nota ?? 'Horario cerrado')
    : r.estado === 'hold_5m' ? 'Apartado, está pagando'
    : r.estado === 'pendiente_comprobante' ? 'Por confirmar'
    : r.pago === 'pagada' ? 'Pagada' : `Debe ${dinero(saldo(r))}`
  return (
    <span className="min-w-0 flex-1">
      <span className="flex items-center gap-1.5 font-semibold">
        <span className="truncate">{r.estado === 'bloqueada' ? 'Cerrado' : r.contacto.nombre}</span>
        {r.fijaSemanal && <Repeat size={14} aria-label="Turno fijo semanal" className="shrink-0 text-tenue" />}
      </span>
      <span className={`block truncate text-sm ${r.estado === 'pendiente_comprobante' ? 'text-acento' : 'text-tenue'}`}>{detalle}</span>
    </span>
  )
}
