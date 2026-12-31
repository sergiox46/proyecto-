import { Minus, Plus } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Hoja } from '../components/Hoja'
import { Boton, Campo, ENTRADA, Interruptor, Opciones, Tarjeta, Vacio } from '../components/ui'
import { codigoLibre, estadoActual, hayChoque, horaFin, totalTurno } from '../lib/agenda'
import { diaRelativo, dinero, FORMATO } from '../lib/formato'
import { cerrar } from '../lib/ruta'
import { useApp } from '../state/app'
import type { Cancha, Reserva, Tarifa } from '../types/app'

export function DetalleTurno({ id }: { id?: string }) {
  const { reservas, canchas, hoy, ahora, hacer, avisar } = useApp()
  const r = reservas.find((x) => x.id === id)
  if (!r) return <Hoja titulo="Turno"><Vacio>Este turno ya no existe.</Vacio></Hoja>
  const estado = estadoActual(r, ahora)
  const bloqueo = estado === 'bloqueada'
  const vigente = estado === 'hold_5m' || estado === 'pendiente_comprobante' || estado === 'confirmada' || bloqueo
  const filas = [
    ['Cancha', canchas.find((c) => c.id === r.canchaId)?.nombre],
    ['Cuándo', `${r.fijaSemanal ? 'Cada semana desde ' : ''}${r.fijaSemanal ? diaRelativo(r.fecha, hoy).toLowerCase() : diaRelativo(r.fecha, hoy)}, ${r.inicio} a ${horaFin(r.inicio, r.duracionMin)}`],
    ...(bloqueo ? [['Motivo', r.nota ?? 'Sin motivo']] : [['Total', dinero(r.total)], ['Anticipo', r.anticipo.monto === 0 ? 'No lleva' : `${dinero(r.anticipo.monto)}, ${r.anticipo.metodo ?? 'sin enviar'}`], ['Código', r.codigo ?? ''], ['Teléfono', r.contacto.telefono || 'Sin teléfono'], ['Origen', r.origen === 'app' ? 'Reservó en la app' : 'Carga manual']]),
  ]
  return (
    <Hoja titulo={bloqueo ? 'Horario cerrado' : r.contacto.nombre}>
      <dl className="divide-y divide-linea">
        {filas.map(([k, v]) => (
          <div key={k} className="flex justify-between gap-4 py-2.5"><dt className="text-tenue">{k}</dt><dd className="text-right font-medium tabular-nums">{v}</dd></div>
        ))}
        {r.anticipo.comprobante && (
          <div className="flex items-center justify-between gap-4 py-1">
            <dt className="text-tenue">Comprobante</dt>
            <dd className="min-w-0"><a href={r.anticipo.comprobante.url} target="_blank" rel="noreferrer" className="flex min-h-11 items-center font-medium text-acento underline underline-offset-4"><span className="truncate">{r.anticipo.comprobante.nombre}</span></a></dd>
          </div>
        )}
        {!bloqueo && vigente && (
          <div className="flex items-center justify-between py-1">
            <dt className="text-tenue">Pagada</dt>
            <dd><Interruptor activo={r.pago === 'pagada'} etiqueta="Pagada" alCambiar={(pagada) => hacer({ tipo: 'pago_reserva', id: r.id, pagada })} /></dd>
          </div>
        )}
      </dl>
      {vigente ? (
        <div className="flex gap-2">
          <Boton estilo="peligro" className="flex-1" onClick={() => { hacer({ tipo: 'estado_reserva', id: r.id, estado: 'cancelada' }); avisar(bloqueo ? 'Horario abierto' : 'Reserva cancelada'); cerrar() }}>
            {bloqueo ? 'Abrir horario' : r.fijaSemanal ? 'Cancelar todas las semanas' : 'Cancelar reserva'}
          </Boton>
          {(estado === 'hold_5m' || estado === 'pendiente_comprobante') && (
            <Boton className="flex-1" onClick={() => { hacer({ tipo: 'estado_reserva', id: r.id, estado: 'confirmada' }); avisar('Reserva confirmada'); cerrar() }}>Confirmar</Boton>
          )}
        </div>
      ) : <Vacio>{estado === 'vencida' ? 'El apartado venció y el horario quedó libre.' : 'Esta reserva fue cancelada.'}</Vacio>}
    </Hoja>
  )
}

export function NuevoTurno({ clave = '' }: { clave?: string }) {
  const { canchas, reservas, hoy, hacer, avisar } = useApp()
  const [canchaId, fecha, inicio] = clave.split('_')
  const cancha = canchas.find((c) => c.id === canchaId)
  const [tipo, setTipo] = useState<'reserva' | 'bloqueo'>('reserva')
  const [nombre, setNombre] = useState('')
  const [telefono, setTelefono] = useState('')
  const [motivo, setMotivo] = useState('')
  const [fija, setFija] = useState(false)

  if (!cancha || !/^\d{4}-\d{2}-\d{2}$/.test(fecha) || !cancha.turnos.includes(inicio)) {
    return <Hoja titulo="Nuevo turno"><Vacio>Ese horario no existe. Elígelo desde la agenda.</Vacio></Hoja>
  }
  const bloqueo = tipo === 'bloqueo'

  const guardar = (e: FormEvent) => {
    e.preventDefault()
    const momento = new Date()
    const reserva: Reserva = {
      id: crypto.randomUUID(), canchaId: cancha.id, fecha, inicio, duracionMin: cancha.duracionTurnoMin,
      contacto: bloqueo ? { nombre: 'Horario cerrado', telefono: '' } : { nombre: nombre.trim(), telefono: telefono.trim() },
      estado: bloqueo ? 'bloqueada' : 'confirmada', pago: 'sin_pagar', origen: 'manual', total: bloqueo ? 0 : totalTurno(cancha, fecha, inicio),
      anticipo: { monto: 0 }, codigo: bloqueo ? undefined : codigoLibre(reservas, cancha.id, fecha, momento),
      fijaSemanal: fija, nota: bloqueo ? motivo.trim() || undefined : undefined, creadaEn: momento.toISOString(),
    }
    if (hayChoque(reservas, reserva, momento)) {
      return avisar(fija ? 'Hay una reserva en ese horario otra semana. No puede ser fijo.' : 'Ese horario ya está ocupado.')
    }
    hacer({ tipo: 'crear_reserva', reserva })
    avisar(bloqueo ? 'Horario cerrado' : 'Turno guardado')
    cerrar()
  }

  return (
    <Hoja titulo={`${diaRelativo(fecha, hoy)}, ${inicio}`}>
      <form onSubmit={guardar} className="space-y-5">
        <Opciones etiqueta="Tipo" valor={tipo} opciones={[['reserva', 'Reserva'], ['bloqueo', 'Cerrar horario']]} alCambiar={setTipo} />
        {bloqueo ? (
          <Campo etiqueta="Motivo (opcional)"><input value={motivo} onChange={(e) => setMotivo(e.target.value)} placeholder="Lluvia, torneo, mantenimiento" className={ENTRADA} /></Campo>
        ) : (
          <div className="grid grid-cols-2 gap-3">
            <Campo etiqueta="Nombre"><input required pattern=".*\S.*" value={nombre} onChange={(e) => setNombre(e.target.value)} className={ENTRADA} /></Campo>
            <Campo etiqueta="Teléfono"><input type="tel" value={telefono} onChange={(e) => setTelefono(e.target.value)} className={ENTRADA} /></Campo>
          </div>
        )}
        <div className="flex items-center justify-between gap-3">
          <p>Repetir cada semana</p>
          <Interruptor activo={fija} alCambiar={setFija} etiqueta="Repetir cada semana" />
        </div>
        <Boton type="submit" className="min-h-13 w-full text-base">{bloqueo ? 'Cerrar horario' : `Guardar por ${dinero(totalTurno(cancha, fecha, inicio))}`}</Boton>
      </form>
    </Hoja>
  )
}

export function Precios() {
  const { canchas } = useApp()
  return (
    <Hoja titulo="Canchas y precios">
      <div className="space-y-3">{canchas.map((c) => <PreciosCancha key={c.id} cancha={c} />)}</div>
      <p className="text-sm text-tenue">Las reservas ya hechas conservan su precio.</p>
    </Hoja>
  )
}

function PreciosCancha({ cancha: c }: { cancha: Cancha }) {
  const { hacer } = useApp()
  const filas: [keyof Omit<Tarifa, 'nocheDesde'>, string][] = [['base', 'De día, por hora'], ['noche', `Desde las ${c.tarifa.nocheDesde}`], ['recargoFinDeSemana', 'Extra en fin de semana']]
  const mover = (k: (typeof filas)[number][0], paso: number) =>
    hacer({ tipo: 'tarifa', canchaId: c.id, tarifa: { ...c.tarifa, [k]: Math.max(0, c.tarifa[k] + paso) } })
  const boton = 'grid size-11 place-items-center rounded-full border border-linea disabled:opacity-40'
  return (
    <Tarjeta className="bg-fondo!">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0"><p className="font-semibold">{c.nombre}</p><p className="text-sm text-tenue">{FORMATO[c.formato]} · {c.activa ? 'Abierta' : 'Cerrada'}</p></div>
        <Interruptor activo={c.activa} etiqueta={`${c.nombre} abierta`} alCambiar={(activa) => hacer({ tipo: 'cancha_activa', canchaId: c.id, activa })} />
      </div>
      {filas.map(([k, texto]) => (
        <div key={k} className="mt-2 flex items-center gap-1">
          <span className="flex-1 text-sm text-tenue">{texto}</span>
          <button type="button" aria-label={`Bajar: ${texto}`} disabled={c.tarifa[k] === 0} onClick={() => mover(k, -1)} className={boton}><Minus size={16} aria-hidden /></button>
          <output className="w-12 text-center font-semibold tabular-nums">${c.tarifa[k]}</output>
          <button type="button" aria-label={`Subir: ${texto}`} onClick={() => mover(k, 1)} className={boton}><Plus size={16} aria-hidden /></button>
        </div>
      ))}
    </Tarjeta>
  )
}
