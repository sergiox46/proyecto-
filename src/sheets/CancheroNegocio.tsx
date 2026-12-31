import { Minus, Plus, Send, Zap } from 'lucide-react'
import { useState } from 'react'
import { Cobrar, METODO } from '../components/Cobrar'
import { ElegirTurno } from '../components/ElegirTurno'
import { Hoja } from '../components/Hoja'
import { Boton, Campo, ENTRADA, Interruptor, Opciones, Pastilla, Seccion, Tarjeta, Vacio } from '../components/ui'
import { aFecha, precioHora, promoEn, reservaEn, sumarDias, totalTurno, yaEmpezo } from '../lib/agenda'
import { porRecuperar, type Cliente } from '../lib/clientes'
import { caja, conVentas, diaDe, porCobrar, turnosEntre } from '../lib/cobros'
import { anticipoPct as anticipoMinimo, anticiposPosibles, rellenar } from '../lib/config'
import { compartir } from '../lib/compartir'
import { cerrar } from '../lib/ruta'
import { diaRelativo, dinero, FORMATO, pares } from '../lib/formato'
import { useApp } from '../state/app'
import { abiertasDe } from '../state/reductor'
import { useMiCancha } from '../state/miCancha'
import type { Cancha, Fecha, Formato, Hora, MetodoCobro, Tarifa } from '../types/app'

export function Pagos() {
  const { hoy, compras } = useApp()
  const { cancha, reservas } = useMiCancha()
  const [rango, setRango] = useState<'hoy' | 'semana'>('hoy')
  const [abierto, setAbierto] = useState<string>()
  const desde = rango === 'hoy' ? hoy : sumarDias(hoy, -6)
  const turnos = turnosEntre(reservas, desde, hoy)
  const ventas = compras.filter((c) => c.canchaId === cancha?.id && c.pagadaEn && c.estado !== 'anulada' && aFecha(new Date(c.pagadaEn)) >= desde)
  const total = conVentas(caja(turnos), ventas)
  const deudas = porCobrar(reservas, hoy)
  const cobrados = turnos.filter(({ r, fecha }) => diaDe(r, fecha).cobro)
  return (
    <Hoja titulo="Pagos" alta>
      <Opciones etiqueta="Periodo" valor={rango} opciones={[['hoy', 'Turnos de hoy'], ['semana', 'Últimos 7 días']]} alCambiar={setRango} />
      <Tarjeta destacada className="space-y-3">
        <dl className="grid grid-cols-2 gap-3">
          <div><dt className="text-sm text-tenue">Cobrado</dt><dd className="titular text-3xl text-acento tabular-nums">{dinero(total.cobrado)}</dd></div>
          <div><dt className="text-sm text-tenue">Por cobrar</dt><dd className="titular text-3xl tabular-nums">{dinero(total.pendiente)}</dd></div>
        </dl>
        <dl className="grid grid-cols-3 gap-2 border-t border-linea pt-3">
          {(Object.keys(METODO) as MetodoCobro[]).map((m) => <div key={m}><dt className="text-xs text-tenue">{METODO[m]}</dt><dd className="font-semibold tabular-nums">{dinero(total.porMetodo[m])}</dd></div>)}
        </dl>
      </Tarjeta>

      <Seccion titulo="Por cobrar">
        {deudas.length === 0 && <Vacio>Nadie te debe.</Vacio>}
        {deudas.map(({ r, fecha }) => {
          const llave = `${r.id}_${fecha}`
          return (
            <Tarjeta key={llave} className="space-y-3 bg-fondo!">
              <div className="flex items-center gap-3">
                <div className="min-w-0 flex-1"><p className="font-semibold">{r.contacto.nombre}</p><p className="text-sm text-tenue tabular-nums">{diaRelativo(fecha, hoy)}, {r.inicio}</p></div>
                {abierto !== llave && <Boton onClick={() => setAbierto(llave)}>COBRAR</Boton>}
              </div>
              {abierto === llave && <Cobrar r={r} fecha={fecha} />}
            </Tarjeta>
          )
        })}
      </Seccion>

      {ventas.length > 0 && (
        <Seccion titulo="Membresías">
          <ul className="divide-y divide-linea">
            {ventas.map((v) => (
              <li key={v.id} className="flex items-center justify-between gap-3 py-2.5">
                <div className="min-w-0"><p className="truncate font-medium">{v.nombre ?? 'Venta en caja'}</p><p className="text-sm text-tenue">{METODO[v.metodo]}</p></div>
                <span className="font-semibold tabular-nums">{dinero(v.monto)}</span>
              </li>
            ))}
          </ul>
        </Seccion>
      )}

      {cobrados.length > 0 && (
        <Seccion titulo="Cobrados">
          <ul className="divide-y divide-linea">
            {cobrados.reverse().map(({ r, fecha }) => {
              const { cobro } = diaDe(r, fecha)
              return cobro && (
                <li key={`${r.id}_${fecha}`} className="flex items-center justify-between gap-3 py-2.5">
                  <div className="min-w-0"><p className="truncate font-medium">{r.contacto.nombre}</p><p className="text-sm text-tenue tabular-nums">{diaRelativo(fecha, hoy)} · {METODO[cobro.metodo]}</p></div>
                  <span className="font-semibold tabular-nums">{dinero(cobro.monto)}</span>
                </li>
              )
            })}
          </ul>
        </Seccion>
      )}
    </Hoja>
  )
}

export function Ofertas() {
  const { promociones, config, ahora, hoy, hacer, avisar } = useApp()
  const descuentos = config['precios.descuentos']
  const { cancha, vigente, reservas } = useMiCancha()
  const [elegido, setDescuento] = useState(descuentos[0])
  const descuento = descuentos.includes(elegido) ? elegido : descuentos[0]
  const [fecha, setFecha] = useState<Fecha>(hoy)
  const [inicio, setInicio] = useState<Hora>()
  if (!cancha) return <Hoja titulo="Ofertas relámpago"><Vacio>Todavía no tienes una cancha.</Vacio></Hoja>
  const mias = promociones.filter((p) => p.canchaId === cancha.id && !yaEmpezo(p.fecha, p.inicio, ahora))
  const visible = vigente && cancha.activa
  const lanzar = () => {
    if (!inicio || yaEmpezo(fecha, inicio, new Date())) return avisar('Esa hora ya pasó. Elige otra.')
    hacer({ tipo: 'crear_promo', promo: { id: crypto.randomUUID(), canchaId: cancha.id, titulo: 'Oferta relámpago', descuentoPct: descuento, fecha, inicio, activa: true } })
    avisar(`Oferta de −${descuento}% lanzada`)
    setInicio(undefined)
  }
  const antes = inicio ? totalTurno(cancha, fecha, inicio) : 0
  return (
    <Hoja titulo="Ofertas relámpago">
      {!visible && <p className="text-sm text-peligro">Tu cancha está cerrada: los jugadores no ven las ofertas.</p>}
      <div role="group" aria-label="Descuento" className="grid grid-cols-3 gap-2.5">
        {descuentos.map((d) => <button key={d} type="button" aria-pressed={d === descuento} onClick={() => setDescuento(d)} className={`titular min-h-16 rounded-2xl border text-2xl ${d === descuento ? 'border-acento bg-acento/15 text-acento' : 'border-linea bg-fondo'}`}>−{d}%</button>)}
      </div>
      <ElegirTurno cancha={cancha} dias={3} fecha={fecha} hora={inicio} alCambiar={(f, h) => { setFecha(f); setInicio(h) }} />
      <div className="space-y-2">
        <Boton icono={Zap} disabled={!inicio} className="min-h-14 w-full text-base" onClick={lanzar}>{inicio ? 'LANZAR OFERTA' : 'Elige una hora'}</Boton>
        {inicio && <p className="text-center text-sm text-tenue tabular-nums">El turno baja de {dinero(antes)} a {dinero(antes * (1 - descuento / 100))}.{promoEn(promociones, cancha.id, fecha, inicio) && ' Reemplaza la oferta de esa hora.'}</p>}
      </div>
      <Seccion titulo="Tus ofertas">
        {mias.length === 0 && <Vacio>No tienes ofertas. Lánzala en un horario flojo.</Vacio>}
        {mias.map((p) => {
          const tomada = reservaEn(reservas, cancha.id, p.fecha, p.inicio, ahora)
          return (
            <Tarjeta key={p.id} className="flex items-center gap-3 bg-fondo!">
              <span className={`titular text-xl ${p.activa && !tomada ? 'text-acento' : 'text-tenue'}`}>−{p.descuentoPct}%</span>
              <div className="min-w-0 flex-1"><p className="font-medium tabular-nums">{diaRelativo(p.fecha, hoy)}, {p.inicio}</p><p className="text-sm text-tenue">{tomada ? 'Ya la tomaron' : p.activa ? 'Activa' : 'En pausa'}</p></div>
              {!tomada && <Boton estilo={p.activa ? 'suave' : 'solido'} onClick={() => hacer({ tipo: 'promo_activa', id: p.id, activa: !p.activa })}>{p.activa ? 'PAUSAR' : 'ACTIVAR'}</Boton>}
            </Tarjeta>
          )
        })}
      </Seccion>
    </Hoja>
  )
}

export function Clientes() {
  const { config, ahora, hoy } = useApp()
  const { cancha, reservas } = useMiCancha()
  const lista = porRecuperar(reservas, hoy, ahora, config['flash.dias_inactividad'])
  return (
    <Hoja titulo="Clientes por recuperar" alta>
      {lista.length === 0 && <Vacio>Todos tus clientes jugaron hace poco o ya tienen turno.</Vacio>}
      <div className="space-y-3">{lista.map((c) => <TarjetaCliente key={c.clave} c={c} cancha={cancha?.nombre ?? ''} />)}</div>
    </Hoja>
  )
}

function TarjetaCliente({ c, cancha }: { c: Cliente; cancha: string }) {
  const { avisos, config, hoy, hacer, avisar } = useApp()
  const plantillas = config[`flash.plantillas_${c.motivo}`]
  const [cual, setCual] = useState(0)
  const texto = rellenar((plantillas[cual] ?? plantillas[0]).texto, { nombre: c.nombre, cancha, dias: c.dias })
  const avisado = avisos[c.clave]
  const enviar = async () => {
    if (await compartir(texto, avisar)) hacer({ tipo: 'aviso_cliente', clave: c.clave, nombre: c.nombre })
  }
  return (
    <Tarjeta className="space-y-3 bg-fondo!">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0"><p className="font-semibold">{c.nombre}</p><p className="text-sm text-tenue">{c.telefono || 'Sin teléfono'}</p></div>
        <span className={`shrink-0 text-right text-sm ${c.motivo === 'falto' ? 'text-peligro' : 'text-acento'}`}>{c.motivo === 'falto' ? <>No llegó<span className="block text-tenue">{diaRelativo(c.fecha, hoy)}</span></> : `${c.dias} días sin jugar`}</span>
      </div>
      <div className="flex flex-wrap gap-2">{plantillas.map(({ titulo }, i) => <Pastilla key={titulo} activa={i === cual} onClick={() => setCual(i)}>{titulo}</Pastilla>)}</div>
      <p className="rounded-xl bg-relieve px-3.5 py-2.5 text-sm">{texto}</p>
      <Boton icono={Send} estilo={avisado ? 'suave' : 'solido'} className="w-full" onClick={enviar}>{avisado ? 'AVISO ENVIADO · REPETIR' : 'MANDAR AVISO'}</Boton>
    </Tarjeta>
  )
}

export function Precios() {
  const { cancha } = useMiCancha()
  return <Hoja titulo="Precios">{cancha ? <FormularioPrecios key={cancha.id} cancha={cancha} /> : <Vacio>Todavía no tienes una cancha.</Vacio>}</Hoja>
}

function FormularioPrecios({ cancha: c }: { cancha: Cancha }) {
  const app = useApp()
  const { config, hoy, hacer, avisar } = app
  const { vigente } = useMiCancha()
  const minimo = config['precios.hora_minima']
  const opciones = anticiposPosibles(config)
  const lleno = abiertasDe(app, c.id) >= config['reglas.tope_canchas']
  const [tarifa, setTarifa] = useState(c.tarifa)
  const [elegido, setAnticipo] = useState(c.anticipoPct)
  const anticipoPct = anticipoMinimo(config, elegido)
  const [datosTransferencia, setDatos] = useState(c.datosTransferencia)
  const nuevo = { tarifa, anticipoPct, datosTransferencia: datosTransferencia.trim() }
  const igual = JSON.stringify(nuevo) === JSON.stringify({ tarifa: c.tarifa, anticipoPct: c.anticipoPct, datosTransferencia: c.datosTransferencia })
  const barata = Math.min(tarifa.base, tarifa.noche) < minimo
  const falta = barata ? `El mínimo es $${minimo} por hora` : anticipoPct > 0 && !nuevo.datosTransferencia ? 'Faltan los datos de transferencia' : ''
  const filas: [keyof Omit<Tarifa, 'nocheDesde'>, string][] = [['base', 'De día, por hora'], ['noche', 'De noche, por hora'], ['recargoFinDeSemana', 'Extra en fin de semana']]
  const mover = (k: (typeof filas)[number][0], paso: number) => setTarifa({ ...tarifa, [k]: Math.max(0, tarifa[k] + paso) })
  const boton = 'grid size-12 place-items-center rounded-full border border-linea disabled:opacity-40'
  // Un día entre semana cualquiera, para mostrar cuánto queda el turno sin recargo.
  const habil = [0, 6].includes(new Date(`${hoy}T12:00:00`).getDay()) ? sumarDias(hoy, 2) : hoy
  const turno = (h: Hora) => dinero(precioHora({ ...c, tarifa }, habil, h) * (c.duracionTurnoMin / 60))
  return (
    <>
      <div className="flex items-center justify-between gap-3">
        <div><p className="font-semibold">{c.activa ? 'Cancha abierta' : 'Cancha cerrada'}</p><p className="text-sm text-tenue">{!vigente ? 'Renueva tu membresía para abrirla' : c.activa ? 'Los jugadores pueden reservar' : 'Los jugadores no la ven'}</p></div>
        <Interruptor activo={c.activa} etiqueta="Cancha abierta" alCambiar={(activa) => (activa && !vigente ? avisar('Tu membresía no está activa') : activa && lleno ? avisar('Tu membresía no permite más canchas abiertas. Cierra otra primero.') : hacer({ tipo: 'cancha_activa', canchaId: c.id, activa }))} />
      </div>
      <div className="space-y-2">
        {filas.map(([k, texto]) => (
          <div key={k} className="flex items-center gap-1">
            <span className="flex-1">{texto}</span>
            <button type="button" aria-label={`Bajar: ${texto}`} disabled={tarifa[k] <= (k === 'recargoFinDeSemana' ? 0 : minimo)} onClick={() => mover(k, -1)} className={boton}><Minus size={18} aria-hidden /></button>
            <output aria-label={texto} className="titular w-14 text-center text-xl tabular-nums">${tarifa[k]}</output>
            <button type="button" aria-label={`Subir: ${texto}`} onClick={() => mover(k, 1)} className={boton}><Plus size={18} aria-hidden /></button>
          </div>
        ))}
      </div>
      <div className="space-y-2">
        <p className="text-sm text-tenue">La noche empieza a las</p>
        <Opciones etiqueta="La noche empieza a las" valor={tarifa.nocheDesde} opciones={['17:30', '18:00', '19:00', '20:30'].map((h) => [h, h] as const)} alCambiar={(nocheDesde) => setTarifa({ ...tarifa, nocheDesde })} />
        <p className="text-sm text-tenue tabular-nums">Turno de {c.duracionTurnoMin} min: {turno('00:00')} de día, {turno('23:59')} de noche.</p>
      </div>
      <div className="space-y-2">
        <p className="text-sm text-tenue">Anticipo para reservar en la app</p>
        <Opciones etiqueta="Anticipo" valor={String(anticipoPct)} opciones={opciones.map((n) => [String(n), n ? `${n}%` : 'Sin'] as const)} alCambiar={(v) => setAnticipo(Number(v))} />
      </div>
      {anticipoPct > 0 && <Campo etiqueta="Datos para la transferencia"><input value={datosTransferencia} onChange={(e) => setDatos(e.target.value)} maxLength={120} className={ENTRADA} /></Campo>}
      <div className="space-y-2">
        <Boton disabled={igual || Boolean(falta)} className="min-h-14 w-full text-base" onClick={() => { hacer({ tipo: 'precios', canchaId: c.id, precios: nuevo }); avisar('Precios guardados') }}>{falta || (igual ? 'Sin cambios' : 'GUARDAR PRECIOS')}</Boton>
        <p className="text-center text-sm text-tenue">Las reservas ya hechas conservan su precio.</p>
      </div>
    </>
  )
}

export function AgregarCancha() {
  const { config, hacer, avisar, elegirCancha } = useApp()
  const { mias, vigente } = useMiCancha()
  const [nombre, setNombre] = useState('')
  const [formato, setFormato] = useState<Formato>(mias[0]?.formato ?? 'futbol7')
  if (!mias.length || !vigente || mias.length >= config['reglas.tope_canchas']) return <Hoja titulo="Agregar cancha"><Vacio>Tu membresía no permite más canchas.</Vacio></Hoja>
  const agregar = () => {
    const id = crypto.randomUUID()
    hacer({ tipo: 'crear_cancha', id, nombre, formato })
    elegirCancha(id)
    avisar('Cancha agregada. Ábrela desde Precios.')
    cerrar()
  }
  return (
    <Hoja titulo="Agregar cancha">
      <Campo etiqueta="Nombre"><input value={nombre} onChange={(e) => setNombre(e.target.value)} maxLength={80} className={ENTRADA} /></Campo>
      <Opciones etiqueta="Formato" valor={formato} opciones={pares(FORMATO)} alCambiar={setFormato} />
      <Boton disabled={!nombre.trim()} className="min-h-14 w-full text-base" onClick={agregar}>AGREGAR CANCHA</Boton>
      <p className="text-center text-sm text-tenue">Copia los precios y horarios de {mias[0].nombre}. Empieza cerrada para que la revises.</p>
    </Hoja>
  )
}
