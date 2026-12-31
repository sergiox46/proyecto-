import { Check, CloudRain, UserRoundX } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { BotonDosToques } from '../components/BotonDosToques'
import { Cobrar, METODO } from '../components/Cobrar'
import { Comprobante } from '../components/Comprobante'
import { ElegirTurno } from '../components/ElegirTurno'
import { Hoja } from '../components/Hoja'
import { Boton, Campo, Carril, ENTRADA, Interruptor, Opciones, Pastilla, Vacio } from '../components/ui'
import { codigoLibre, estadoActual, hayChoque, horaFin, totalTurno, yaEmpezo } from '../lib/agenda'
import { conocidos } from '../lib/clientes'
import { anticipoEn, checkIn, conCodigo, diaDe, esHoraDeLlegar, marcarNoLlego, movibles, saldo, type Turno } from '../lib/cobros'
import { diaRelativo, dinero } from '../lib/formato'
import { socioDe } from '../lib/socios'
import { cerrar, reemplazar } from '../lib/ruta'
import { useApp } from '../state/app'
import { useMiCancha } from '../state/miCancha'
import type { Fecha, Hora, Reserva } from '../types/app'

/** La clave es "reserva_fecha": un turno fijo tiene un detalle por semana. */
export function DetalleTurno({ clave = '' }: { clave?: string }) {
  const { config, socios, hoy, ahora, hacer, avisar } = useApp()
  const { reservas } = useMiCancha()
  const [id, dia] = clave.split('_')
  const r = reservas.find((x) => x.id === id)
  if (!r) return <Hoja titulo="Turno"><Vacio>Este turno ya no existe.</Vacio></Hoja>
  const fecha = dia ?? r.fecha
  const d = diaDe(r, fecha)
  const estado = estadoActual(r, ahora)
  const bloqueo = estado === 'bloqueada'
  const confirmada = estado === 'confirmada'
  const pagado = anticipoEn(r, fecha)
  const filas: [string, string][] = [
    ['Cuándo', `${diaRelativo(fecha, hoy)}, ${r.inicio} a ${horaFin(r.inicio, r.duracionMin)}`],
    ...(r.fijaSemanal ? [['Repite', 'Cada semana'] as [string, string]] : []),
    ...(bloqueo ? [['Motivo', r.nota ?? 'Sin motivo'] as [string, string]] : [
      ['Total', r.gratis ? 'Gratis, pagó con tokens' : dinero(r.total)],
      ...(r.socioId ? [['Membresía', 'Reservó sin anticipo']] : []),
      ...(pagado ? [['Anticipo', `${dinero(pagado)}, ${r.anticipo.metodo}`]] : []),
      ...(d.cobro ? [['Cobrado', `${dinero(d.cobro.monto)}, ${METODO[d.cobro.metodo].toLowerCase()}`]] : []),
      ['Código', r.codigo ?? ''], ['Teléfono', r.contacto.telefono || 'Sin teléfono'], ['Origen', r.origen === 'app' ? 'Reservó en la app' : 'De palabra'],
    ] as [string, string][]),
  ]
  const empezo = yaEmpezo(fecha, r.inicio, ahora)
  const puedeFaltar = marcarNoLlego(r, fecha, true, ahora) !== r
  const socio = r.jugadorId ? socioDe(socios, r.canchaId, r.jugadorId, ahora) : undefined
  const pierde = Boolean(socio?.revocaNoShow && new Date(socio.desde) <= new Date(`${fecha}T${r.inicio}:00`))
  const falto = () => {
    hacer({ tipo: 'no_llego', id: r.id, fecha, valor: true })
    avisar(pierde ? 'No llegó. Perdió su membresía.' : 'Marcado como no llegó')
  }
  const cancelar = (texto: string) => {
    avisar(texto)
    cerrar()
  }

  return (
    <Hoja titulo={bloqueo ? 'Horario cerrado' : r.contacto.nombre}>
      <dl className="divide-y divide-linea">
        {filas.map(([k, v]) => (
          <div key={k} className="flex justify-between gap-4 py-2.5"><dt className="text-tenue">{k}</dt><dd className="text-right font-medium tabular-nums">{v}</dd></div>
        ))}
      </dl>
      {r.anticipo.metodo === 'transferencia' && pagado > 0 && <Comprobante archivo={r.anticipo.comprobante} />}

      {(estado === 'hold_5m' || estado === 'pendiente_comprobante') && (
        <Boton className="min-h-13 w-full" onClick={() => { hacer({ tipo: 'estado_reserva', id: r.id, estado: 'confirmada' }); avisar('Reserva confirmada'); cerrar() }}>CONFIRMAR</Boton>
      )}

      {confirmada && (
        <>
          {d.llegoEn && <p className="flex items-center gap-2 font-medium text-acento"><Check size={18} aria-hidden /> Ya llegó</p>}
          {!d.llegoEn && !d.noLlego && esHoraDeLlegar(r, fecha, ahora) && <Boton icono={Check} className="min-h-13 w-full" onClick={() => { hacer({ tipo: 'check_in', id: r.id, fecha }); avisar('Llegada registrada') }}>YA LLEGÓ</Boton>}
          {saldo(r, fecha) > 0 && <Cobrar r={r} fecha={fecha} />}
          {d.cobro && <BotonDosToques texto="Deshacer cobro" seguro="Toca otra vez para deshacerlo" alConfirmar={() => { hacer({ tipo: 'deshacer_cobro', id: r.id, fecha }); avisar('Cobro deshecho') }} />}
          {d.noLlego && socios.some((s) => s.perdida?.reservaId === r.id && s.perdida.fecha === fecha) && <p className="text-sm text-tenue">Perdió su membresía por esta falta. Si fue un error, quítala y la recupera con sus tokens.</p>}
          {d.noLlego
            ? <Boton estilo="suave" className="w-full" onClick={() => hacer({ tipo: 'no_llego', id: r.id, fecha, valor: false })}>Quitar "No llegó"</Boton>
            : puedeFaltar && pierde ? <BotonDosToques texto="NO LLEGÓ" seguro="Toca otra vez: pierde su membresía y sus tokens" alConfirmar={falto} />
            : puedeFaltar && <Boton estilo="suave" icono={UserRoundX} className="w-full" onClick={falto}>NO LLEGÓ</Boton>}
          {config['reglas.lluvia_activa'] && movibles([r], fecha, 0).length > 0 && fecha >= hoy && <Boton estilo="suave" icono={CloudRain} className="w-full" onClick={() => reemplazar(`reservas/lluvia/${r.id}_${fecha}`)}>MOVER POR LLUVIA</Boton>}
        </>
      )}

      {(bloqueo || (!empezo && !d.cobro && !d.llegoEn && ['hold_5m', 'pendiente_comprobante', 'confirmada'].includes(estado))) && (
        <div className="space-y-2">
          {pagado > 0 && <p className="text-sm text-tenue">Ya pagó {dinero(pagado)} de anticipo. Acuerda la devolución con el cliente si cancelas.</p>}
          {r.fijaSemanal ? (
            <>
              <BotonDosToques texto="Liberar solo esta semana" seguro="Toca otra vez para liberarla" alConfirmar={() => { hacer({ tipo: 'liberar_dia', id: r.id, fecha }); cancelar('Horario libre esta semana') }} />
              <BotonDosToques texto="Terminar turno fijo" seguro="Toca otra vez: libera esta semana y las que siguen" alConfirmar={() => { hacer({ tipo: 'terminar_fijo', id: r.id, desde: fecha }); cancelar('Turno fijo terminado') }} />
            </>
          ) : (
            <BotonDosToques texto={bloqueo ? 'Abrir horario' : 'Cancelar reserva'} seguro={bloqueo ? 'Toca otra vez para abrirlo' : 'Toca otra vez para cancelar'} alConfirmar={() => { hacer({ tipo: 'estado_reserva', id: r.id, estado: 'cancelada' }); cancelar(bloqueo ? 'Horario abierto' : 'Reserva cancelada') }} />
          )}
        </div>
      )}
      {['vencida', 'cancelada', 'reprogramada_lluvia'].includes(estado) && (
        <Vacio>{estado === 'vencida' ? 'El apartado venció y el horario quedó libre.' : estado === 'cancelada' ? 'Esta reserva fue cancelada.' : 'Se movió a otra fecha por la lluvia.'}</Vacio>
      )}
    </Hoja>
  )
}

export function ReservaDePalabra({ clave = '' }: { clave?: string }) {
  const { hoy, hacer, avisar } = useApp()
  const { cancha, reservas } = useMiCancha()
  const [dia, hora] = clave.split('_')
  const [tipo, setTipo] = useState<'reserva' | 'bloqueo'>('reserva')
  const [fecha, setFecha] = useState<Fecha>(/^\d{4}-\d{2}-\d{2}$/.test(dia) && dia >= hoy ? dia : hoy)
  const [inicio, setInicio] = useState<Hora | undefined>(cancha?.turnos.includes(hora) ? hora : undefined)
  const [nombre, setNombre] = useState('')
  const [telefono, setTelefono] = useState('')
  const [motivo, setMotivo] = useState('')
  const [fija, setFija] = useState(false)
  if (!cancha) return <Hoja titulo="Reserva de palabra"><Vacio>Todavía no tienes una cancha.</Vacio></Hoja>
  const bloqueo = tipo === 'bloqueo'
  const falta = !inicio ? 'Elige una hora' : !bloqueo && !nombre.trim() ? '¿A nombre de quién?' : null

  const guardar = (e: FormEvent) => {
    e.preventDefault()
    if (falta || !inicio) return
    const momento = new Date()
    if (yaEmpezo(fecha, inicio, momento)) return avisar('Esa hora ya pasó. Elige otra.')
    const reserva: Reserva = {
      id: crypto.randomUUID(), canchaId: cancha.id, fecha, inicio, duracionMin: cancha.duracionTurnoMin,
      contacto: bloqueo ? { nombre: 'Horario cerrado', telefono: '' } : { nombre: nombre.trim(), telefono: telefono.trim() },
      estado: bloqueo ? 'bloqueada' : 'confirmada', origen: 'de_palabra', total: bloqueo ? 0 : totalTurno(cancha, fecha, inicio),
      anticipo: { monto: 0 }, codigo: bloqueo ? undefined : codigoLibre(reservas, cancha.id, fecha, momento),
      fijaSemanal: fija, nota: bloqueo ? motivo.trim() || undefined : undefined, creadaEn: momento.toISOString(),
    }
    if (hayChoque(reservas, reserva, momento)) return avisar(fija ? 'Hay una reserva en ese horario otra semana. No puede ser fijo.' : 'Ese horario ya está ocupado.')
    hacer({ tipo: 'crear_reserva', reserva })
    avisar(bloqueo ? 'Horario cerrado' : `Guardada. Código ${reserva.codigo}`)
    cerrar()
  }

  return (
    <Hoja titulo={bloqueo ? 'Cerrar horario' : 'Reserva de palabra'}>
      <form onSubmit={guardar} className="space-y-5">
        <Opciones etiqueta="Tipo" valor={tipo} opciones={[['reserva', 'Reserva'], ['bloqueo', 'Cerrar horario']]} alCambiar={setTipo} />
        <ElegirTurno cancha={cancha} fecha={fecha} hora={inicio} alCambiar={(f, h) => { setFecha(f); setInicio(h) }} />
        {bloqueo ? (
          <Campo etiqueta="Motivo (opcional)"><input value={motivo} onChange={(e) => setMotivo(e.target.value)} placeholder="Lluvia, torneo, mantenimiento" className={ENTRADA} /></Campo>
        ) : (
          <>
            <Carril etiqueta="Clientes conocidos">
              {conocidos(reservas, hoy).map((c) => <Pastilla key={c.telefono || c.nombre} activa={nombre === c.nombre && telefono === c.telefono} onClick={() => { setNombre(c.nombre); setTelefono(c.telefono) }}>{c.nombre}</Pastilla>)}
            </Carril>
            <div className="grid grid-cols-2 gap-3">
              <Campo etiqueta="Nombre"><input value={nombre} onChange={(e) => setNombre(e.target.value)} maxLength={80} className={ENTRADA} /></Campo>
              <Campo etiqueta="Teléfono (opcional)"><input type="tel" value={telefono} onChange={(e) => setTelefono(e.target.value)} maxLength={25} className={ENTRADA} /></Campo>
            </div>
          </>
        )}
        <div className="flex items-center justify-between gap-3">
          <p>Repetir cada semana</p>
          <Interruptor activo={fija} alCambiar={setFija} etiqueta="Repetir cada semana" />
        </div>
        <Boton type="submit" disabled={Boolean(falta)} className="min-h-14 w-full text-base">{falta ?? (bloqueo ? 'CERRAR HORARIO' : `GUARDAR POR ${dinero(totalTurno(cancha, fecha, inicio ?? ''))}`)}</Boton>
      </form>
    </Hoja>
  )
}

export function ValidarCodigo() {
  const { ahora, hoy, hacer, avisar, refrescarHora } = useApp()
  const { reservas } = useMiCancha()
  const [codigo, setCodigo] = useState('')
  const [llego, setLlego] = useState<{ id: string; fecha: Fecha } | null>(null)
  const r = reservas.find((x) => x.id === llego?.id)

  const validar = (e: FormEvent) => {
    e.preventDefault()
    const momento = new Date()
    refrescarHora()
    const t = conCodigo(reservas, codigo, momento)
    if (!t) {
      setCodigo('')
      return avisar('Ese código no es de ningún turno de esta hora.')
    }
    hacer({ tipo: 'check_in', id: t.r.id, fecha: t.fecha })
    setLlego({ id: t.r.id, fecha: t.fecha })
  }

  if (r && llego) {
    const debe = saldo(r, llego.fecha)
    return (
      <Hoja titulo="Código válido">
        <div className="destacada space-y-1 rounded-2xl border p-4 text-center">
          <Check size={36} aria-hidden className="mx-auto text-acento" />
          <p className="titular text-2xl">{r.contacto.nombre}</p>
          <p className="text-tenue tabular-nums">{r.inicio} a {horaFin(r.inicio, r.duracionMin)} · {debe ? `Debe ${dinero(debe)}` : 'Todo pagado'}</p>
        </div>
        {debe > 0 && <Cobrar r={r} fecha={llego.fecha} />}
        <Boton estilo="suave" className="w-full" onClick={() => { setLlego(null); setCodigo('') }}>Validar otro código</Boton>
      </Hoja>
    )
  }
  const cerca = movibles(reservas, hoy, 0).filter(({ r: x, fecha }) => checkIn(x, fecha, ahora) !== x)
  return (
    <Hoja titulo="Validar código">
      <form onSubmit={validar} className="space-y-5">
        <Campo etiqueta="Código de 4 dígitos del jugador">
          <input autoFocus value={codigo} onChange={(e) => setCodigo(e.target.value.replace(/\D/g, '').slice(0, 4))} inputMode="numeric" autoComplete="off" placeholder="0000" className="titular h-20 w-full rounded-2xl border border-linea bg-fondo text-center text-4xl! tracking-[0.3em]! tabular-nums placeholder:text-linea focus:border-acento focus:outline-none" />
        </Campo>
        <Boton type="submit" disabled={codigo.length < 4} className="min-h-14 w-full text-base">VALIDAR</Boton>
        <p className="text-sm text-tenue">{cerca.length ? `Ahora esperas a ${cerca.map(({ r: x }) => x.contacto.nombre).join(', ')}.` : 'El código sirve desde una hora antes del turno hasta que termina.'}</p>
      </form>
    </Hoja>
  )
}


export function MoverPorLluvia({ clave }: { clave?: string }) {
  const { config, ahora, hoy, hacer, avisar } = useApp()
  const { cancha, reservas } = useMiCancha()
  const [elegido, setElegido] = useState(clave)
  const [fecha, setFecha] = useState<Fecha>(hoy)
  const [inicio, setInicio] = useState<Hora>()
  const lista = movibles(reservas, hoy, 6)
  const llave = (t: Turno) => `${t.r.id}_${t.fecha}`
  const turno = lista.find((t) => llave(t) === elegido)
  if (!config['reglas.lluvia_activa']) return <Hoja titulo="Mover por lluvia"><Vacio>Los cambios por lluvia están pausados.</Vacio></Hoja>
  if (!cancha || !lista.length) return <Hoja titulo="Mover por lluvia"><Vacio>No hay turnos confirmados esta semana.</Vacio></Hoja>

  const mover = () => {
    if (!turno || !inicio) return
    if (yaEmpezo(fecha, inicio, new Date())) return avisar('Esa hora ya pasó. Elige otra.')
    hacer({ tipo: 'mover_lluvia', id: turno.r.id, fecha: turno.fecha, destino: { id: crypto.randomUUID(), fecha, inicio } })
    avisar(turno.r.jugadorId ? 'Turno movido. Avisamos al jugador por el chat.' : `Turno movido. Avisa a ${turno.r.contacto.nombre} por teléfono.`)
    cerrar()
  }
  return (
    <Hoja titulo="Mover por lluvia">
      <div className="space-y-2">
        <p className="text-sm text-tenue">¿Cuál se mueve?</p>
        <Carril etiqueta="Turno">
          {lista.map((t) => <Pastilla key={llave(t)} activa={llave(t) === elegido} onClick={() => setElegido(llave(t))}>{t.r.contacto.nombre} · {diaRelativo(t.fecha, hoy)}, {t.r.inicio}</Pastilla>)}
        </Carril>
      </div>
      {turno && (
        <>
          <div className="space-y-3"><p className="text-sm text-tenue">¿Para cuándo?</p><ElegirTurno cancha={cancha} dias={config['reglas.lluvia_dias'] + 1} fecha={fecha} hora={inicio} alCambiar={(f, h) => { setFecha(f); setInicio(h) }} /></div>
          <Boton icono={CloudRain} disabled={!inicio || yaEmpezo(fecha, inicio, ahora)} className="min-h-14 w-full text-base" onClick={mover}>{inicio ? `MOVER A ${diaRelativo(fecha, hoy).toUpperCase()}, ${inicio}` : 'Elige una hora'}</Boton>
          <p className="text-center text-sm text-tenue">Conserva el precio y lo ya pagado. {turno.r.fijaSemanal ? 'Las demás semanas siguen igual.' : 'Cambia el código de check-in.'}</p>
        </>
      )}
    </Hoja>
  )
}
