import { motion } from 'framer-motion'
import { BadgeCheck, ChevronRight, CloudRain, KeyRound, Percent, PhoneCall, Plus, Repeat, SlidersHorizontal, UserRoundX, Wallet, type LucideIcon } from 'lucide-react'
import { useState } from 'react'
import { Banner } from '../components/Banner'
import { BotonDosToques } from '../components/BotonDosToques'
import { Comprobante } from '../components/Comprobante'
import { Dias } from '../components/Dias'
import { Boton, Carril, Pastilla, Seccion, Tarjeta, Vacio } from '../components/ui'
import { estadoActual, horaFin, proximosDias, reservaEn, yaEmpezo } from '../lib/agenda'
import { porRecuperar } from '../lib/clientes'
import { diaDe, porCobrar, saldo } from '../lib/cobros'
import { diaRelativo, dinero, nombreCorto } from '../lib/formato'
import { vigenteSocio } from '../lib/socios'
import { ir } from '../lib/ruta'
import { useApp } from '../state/app'
import { useMiCancha } from '../state/miCancha'
import type { Fecha, Reserva } from '../types/app'

export function PanelCanchero() {
  const { promociones, socios, compras, config, ahora, hoy, hacer, avisar, elegirCancha } = useApp()
  const { mias, cancha, membresia, vigente, reservas } = useMiCancha()
  const [dia, setDia] = useState(hoy)
  if (!cancha || !membresia) return <Vacio>Todavía no tienes una cancha. El creador la activa con tu membresía.</Vacio>

  const dias = proximosDias(hoy, 7)
  const elegido = dias.includes(dia) ? dia : hoy
  const pendientes = reservas.filter((r) => estadoActual(r, ahora) === 'pendiente_comprobante')
  const ocupados = (f: Fecha) => cancha.turnos.filter((t) => reservaEn(reservas, cancha.id, f, t, ahora)).length
  const deudas = porCobrar(reservas, hoy).length
  const ofertas = promociones.filter((p) => p.canchaId === cancha.id && p.activa && !yaEmpezo(p.fecha, p.inicio, ahora)).length
  const porValidar = compras.filter((c) => c.canchaId === cancha.id && c.estado === 'pendiente').length
  const activos = socios.filter((s) => s.canchaId === cancha.id && vigenteSocio(s, ahora)).length
  const perdidos = porRecuperar(reservas, hoy, ahora, config['flash.dias_inactividad']).length

  return (
    <div className="space-y-7">
      <header>
        <h1 className="titular text-xl">{cancha.nombre}</h1>
        <p className={`text-sm ${vigente && cancha.activa ? 'text-tenue' : 'text-peligro'}`}>
          {!vigente ? 'Membresía suspendida o vencida: no recibes reservas nuevas' : !cancha.activa ? 'Cancha cerrada: los jugadores no la ven' : `Membresía activa hasta el ${new Date(membresia.venceEn).toLocaleDateString('es', { day: 'numeric', month: 'long' })}`}
        </p>
      </header>

      <Banner texto={config['marca.banner_canchero']} />

      {(mias.length > 1 || (vigente && mias.length < config['reglas.tope_canchas'])) && (
        <Carril etiqueta="Mis canchas">
          {mias.map((c) => <Pastilla key={c.id} activa={c.id === cancha.id} onClick={() => elegirCancha(c.id)}>{nombreCorto(c.nombre)}</Pastilla>)}
          {vigente && mias.length < config['reglas.tope_canchas'] && <Pastilla icono={Plus} onClick={() => ir('reservas/cancha')}>Agregar cancha</Pastilla>}
        </Carril>
      )}

      <div className="space-y-2.5">
        <Boton icono={PhoneCall} className="min-h-16 w-full text-base" onClick={() => ir('reservas/nueva')}>RESERVA DE PALABRA</Boton>
        <div className="grid grid-cols-2 gap-2.5 [&>*:last-child:nth-child(odd)]:col-span-2">
          <Accion icono={KeyRound} texto="VALIDAR CÓDIGO" pie="Check-in al llegar" a="codigo" />
          <Accion icono={Wallet} texto="PAGOS" pie={deudas ? `${deudas} por cobrar` : 'Todo cobrado'} resalta={deudas > 0} a="pagos" />
          <Accion icono={Percent} texto="OFERTAS" pie={ofertas ? `${ofertas} ${ofertas === 1 ? 'activa' : 'activas'}` : 'Lanza una rápida'} a="ofertas" />
          {config['reglas.lluvia_activa'] && <Accion icono={CloudRain} texto="MOVER POR LLUVIA" pie="Cambia de fecha" a="lluvia" />}
          <Accion icono={UserRoundX} texto="CLIENTES" pie={perdidos ? `${perdidos} por recuperar` : 'Nadie por recuperar'} resalta={perdidos > 0} a="clientes" />
          <Accion icono={SlidersHorizontal} texto="PRECIOS" pie="Y anticipo" a="precios" />
          <Accion icono={BadgeCheck} texto="MEMBRESÍAS" pie={porValidar ? `${porValidar} ${porValidar === 1 ? 'pago' : 'pagos'} por validar` : !cancha.membresia.activa ? 'Apagadas' : `${activos} ${activos === 1 ? 'activa' : 'activas'}`} resalta={porValidar > 0} a="membresias" />
        </div>
      </div>

      <Seccion titulo="Por confirmar">
        {pendientes.length === 0 && <Vacio>No hay comprobantes por revisar.</Vacio>}
        {pendientes.map((r) => (
          <Tarjeta key={r.id} destacada className="space-y-3">
            <div>
              <p className="font-semibold">{r.contacto.nombre}</p>
              <p className="text-sm text-tenue tabular-nums">{diaRelativo(r.fecha, hoy)}, {r.inicio}</p>
              <p className="text-sm text-acento tabular-nums">{r.anticipo.metodo ? `Anticipo de ${dinero(r.anticipo.monto)} por ${r.anticipo.metodo}` : 'Sin anticipo'}</p>
            </div>
            {r.anticipo.metodo === 'transferencia' && <Comprobante archivo={r.anticipo.comprobante} />}
            <Boton className="min-h-12 w-full" onClick={() => { hacer({ tipo: 'estado_reserva', id: r.id, estado: 'confirmada' }); avisar('Reserva confirmada') }}>CONFIRMAR</Boton>
            <BotonDosToques texto="Rechazar" seguro="Toca otra vez para rechazar" alConfirmar={() => { hacer({ tipo: 'estado_reserva', id: r.id, estado: 'cancelada' }); avisar('Rechazada. El horario quedó libre.') }} />
          </Tarjeta>
        ))}
      </Seccion>

      <Seccion titulo="Agenda del día">
        <Dias dias={dias} valor={elegido} alCambiar={setDia} pie={(f) => `${ocupados(f)}/${cancha.turnos.length}`} />
        <motion.ol key={elegido} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.18 }} className="divide-y divide-linea overflow-hidden rounded-2xl border border-linea bg-tarjeta">
          {cancha.turnos.map((t) => {
            const r = reservaEn(reservas, cancha.id, elegido, t, ahora)
            const pasado = yaEmpezo(elegido, t, ahora)
            return (
              <li key={t}>
                <button
                  type="button"
                  disabled={!r && pasado}
                  onClick={() => ir(r ? `reservas/turno/${r.id}_${elegido}` : `reservas/nueva/${elegido}_${t}`)}
                  className="flex min-h-16 w-full items-center gap-4 px-4 py-2.5 text-left"
                >
                  <span className="w-12 shrink-0 tabular-nums">
                    <b className="block">{t}</b>
                    <span className="text-xs text-tenue">{horaFin(t, cancha.duracionTurnoMin)}</span>
                  </span>
                  {r ? <Ocupado r={r} fecha={elegido} /> : <span className="flex-1 text-tenue">{pasado ? 'Ya pasó' : 'Libre'}</span>}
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

function Accion({ icono: Icono, texto, pie, resalta, a }: { icono: LucideIcon; texto: string; pie: string; resalta?: boolean; a: string }) {
  return (
    <motion.button type="button" whileTap={{ scale: 0.96 }} onClick={() => ir(`reservas/${a}`)} className="flex min-h-24 flex-col justify-between gap-3 rounded-2xl border border-linea bg-tarjeta p-3.5 text-left">
      <Icono size={22} aria-hidden className="text-acento" />
      <span>
        <b className="block text-sm leading-tight">{texto}</b>
        <span className={`block text-xs ${resalta ? 'text-acento' : 'text-tenue'}`}>{pie}</span>
      </span>
    </motion.button>
  )
}

function Ocupado({ r, fecha }: { r: Reserva; fecha: Fecha }) {
  const d = diaDe(r, fecha)
  const debe = saldo(r, fecha)
  const detalle =
    r.estado === 'bloqueada' ? (r.nota ?? 'Horario cerrado')
    : r.estado === 'hold_5m' ? 'Apartado, está pagando'
    : r.estado === 'pendiente_comprobante' ? 'Por confirmar'
    : d.noLlego ? 'No llegó'
    : `${d.llegoEn ? 'Llegó · ' : ''}${r.gratis ? 'Partido gratis' : debe ? `Debe ${dinero(debe)}` : 'Pagada'}${r.socioId ? ' · Membresía' : ''}`
  return (
    <span className="min-w-0 flex-1">
      <span className="flex items-center gap-1.5 font-semibold">
        <span className="truncate">{r.estado === 'bloqueada' ? 'Cerrado' : r.contacto.nombre}</span>
        {r.fijaSemanal && <Repeat size={14} aria-label="Turno fijo semanal" className="shrink-0 text-tenue" />}
        {r.reprogramadaDe && <CloudRain size={14} aria-label="Movido por lluvia" className="shrink-0 text-tenue" />}
      </span>
      <span className={`block truncate text-sm ${r.estado === 'pendiente_comprobante' ? 'text-acento' : d.noLlego ? 'text-peligro' : 'text-tenue'}`}>{detalle}</span>
    </span>
  )
}
