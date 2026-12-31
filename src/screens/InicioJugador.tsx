import { Avatar } from '../components/Avatar'
import { AnimatePresence, motion } from 'framer-motion'
import { ChevronRight, MapPin, Repeat, Sparkles, Swords, Timer, Users, X, Zap, type LucideIcon } from 'lucide-react'
import { useRef, useState } from 'react'
import { Banner } from '../components/Banner'
import { ArteCancha } from '../components/ArteCancha'
import { Reloj } from '../components/Contador'
import { AceptarReto, TarjetaReta } from '../components/TarjetaReta'
import { Boton, Pastilla, Seccion, Tarjeta, Vacio } from '../components/ui'
import { estadoActual, horaFin, precioHora, proximaRepeticion, reservaEn, turnosLibres, ultimoTurno, yaEmpezo, yaTermino } from '../lib/agenda'
import { MI_EQUIPO } from '../data/demo'
import { cuposLibres, faseDe, ladoDe } from '../lib/equipos'
import { guardar, leer } from '../lib/almacen'
import { diaRelativo, dinero, FORMATO, nombreCorto, saludo } from '../lib/formato'
import { ir } from '../lib/ruta'
import { useApartar } from '../state/apartar'
import { useApp } from '../state/app'
import type { Promocion, Reserva } from '../types/app'

export function InicioJugador() {
  const { perfil, canchas, reservas, retas, fichajes, promociones, config, ahora, hoy, avisar } = useApp()
  const { apartar, vigente } = useApartar()
  const ofertasRef = useRef<HTMLElement>(null)

  const abiertas = canchas.filter((c) => c.activa).sort((a, b) => a.distanciaKm - b.distanciaKm)
  const conLugar = abiertas.filter((c) => turnosLibres(c, reservas, hoy, ahora).length > 0).length
  const mias = reservas
    .filter((r) => r.jugadorId === perfil.id && ['pendiente_comprobante', 'confirmada'].includes(r.estado) && !yaTermino(r, ahora))
    .sort((a, b) => `${a.fecha}${a.inicio}`.localeCompare(`${b.fecha}${b.inicio}`))
  const ofertas = promociones
    .filter((p) => p.activa && !yaEmpezo(p.fecha, p.inicio, ahora) && abiertas.some((c) => c.id === p.canchaId) && !reservaEn(reservas, p.canchaId, p.fecha, p.inicio, ahora))
    .sort((a, b) => `${a.fecha}${a.inicio}`.localeCompare(`${b.fecha}${b.inicio}`))
  const buscanRival = retas.filter((r) => r.estado === 'busca_rival' && r.creadorId !== perfil.id && !yaEmpezo(r.fecha, r.hora, ahora))

  const actas = retas.filter((r) => {
    const lado = ladoDe(r, MI_EQUIPO)
    return lado && ['me_toca', 'sin_marcador'].includes(faseDe(r, lado, ahora))
  }).length
  const refuerzos = fichajes.filter((f) => f.tipo === 'refuerzo' && f.estado === 'abierto' && cuposLibres(f) > 0 && !yaEmpezo(f.fecha, f.hora, ahora))
  const porResponder = refuerzos.reduce((n, f) => n + (f.tipo === 'refuerzo' && f.autorId === perfil.id ? f.postulaciones.filter((p) => p.estado === 'pendiente').length : 0), 0)
  const vacantes = refuerzos.filter((f) => f.autorId !== perfil.id).length

  const ultimo = ultimoTurno(reservas, perfil.id, ahora)
  const canchaUltimo = canchas.find((c) => c.id === ultimo?.canchaId)
  const fechaRepetir = ultimo && proximaRepeticion(ultimo, ahora)
  const repetir = () => {
    if (!ultimo || !fechaRepetir) return
    if (!vigente && reservaEn(reservas, ultimo.canchaId, fechaRepetir, ultimo.inicio, ahora)) {
      avisar('Tu turno de siempre ya está ocupado. Mira otros horarios.')
      return ir(`reservas/reservar/${ultimo.canchaId}`)
    }
    apartar(ultimo.canchaId, fechaRepetir, ultimo.inicio)
  }

  return (
    <div className="space-y-6">
      <header className="flex items-center gap-3">
        <Avatar nombre={perfil.nombre} url={perfil.avatarUrl} className="size-12 border text-lg" />
        <div className="min-w-0">
          <h1 className="titular text-xl">¡{saludo(ahora, config)}, {perfil.nombre}!</h1>
          <p className="flex items-center gap-1 text-sm text-tenue">
            <MapPin size={14} aria-hidden className="shrink-0 text-acento" />
            {perfil.zona && `${perfil.zona} · `}{conLugar === 0 ? 'sin canchas libres hoy' : conLugar === 1 ? '1 cancha disponible hoy' : `${conLugar} canchas disponibles hoy`}
          </p>
        </div>
      </header>

      {vigente?.venceEn && (
        <motion.button type="button" whileTap={{ scale: 0.98 }} onClick={() => ir(`reservas/apartado/${vigente.id}`)} className="destacada flex min-h-16 w-full items-center gap-3 rounded-2xl border px-4 py-3 text-left">
          <Timer size={22} aria-hidden className="shrink-0 text-acento" />
          <span className="min-w-0 flex-1">
            <span className="block font-semibold">Termina tu reserva</span>
            <span className="block truncate text-sm text-tenue tabular-nums">{nombreCorto(canchas.find((c) => c.id === vigente.canchaId)?.nombre ?? '')} · {diaRelativo(vigente.fecha, hoy)}, {vigente.inicio}</span>
          </span>
          <Reloj venceEn={vigente.venceEn} className="titular text-2xl" />
        </motion.button>
      )}

      <Banner texto={config['marca.banner_jugador']} />

      {config['flash.activa'] && <FlashIA alVerOfertas={() => ofertasRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })} />}

      <section ref={ofertasRef} aria-label="Ofertas relámpago" className="scroll-mt-4 space-y-3">
        <h2 className="titular text-lg">Ofertas relámpago</h2>
        {ofertas.length === 0 && <Vacio>No quedan ofertas por ahora. Las nuevas aparecen aquí.</Vacio>}
        {ofertas.length > 0 && (
          <ul className="sin-barra relative -mx-4 flex snap-x snap-mandatory scroll-px-4 gap-3 overflow-x-auto px-4">
            {ofertas.map((p) => (
              <li key={p.id} className={`shrink-0 snap-start ${ofertas.length > 1 ? 'w-[86%]' : 'w-full'}`}><Oferta promo={p} alTomar={() => apartar(p.canchaId, p.fecha, p.inicio)} /></li>
            ))}
          </ul>
        )}
      </section>

      <div className="grid grid-cols-2 gap-2.5">
        <Accion principal icono={Zap} texto={config['marca.boton_reservar']} pie="Elige día y hora" onClick={() => ir('reservas/reservar')} />
        <Accion
          icono={Repeat} texto={config['marca.boton_repetir']} disabled={!ultimo}
          pie={ultimo && fechaRepetir && canchaUltimo ? `${diaRelativo(fechaRepetir, hoy)}, ${ultimo.inicio} · ${nombreCorto(canchaUltimo.nombre)}` : 'Después de tu primer partido'}
          onClick={repetir}
        />
        <Accion icono={Swords} texto={config['marca.boton_retas']} aviso={actas > 0} pie={actas ? `${actas} ${actas === 1 ? 'marcador' : 'marcadores'} por validar` : buscanRival.length ? `${buscanRival.length} ${buscanRival.length === 1 ? 'busca' : 'buscan'} rival` : 'Publica la primera'} onClick={() => ir(actas ? 'reservas/retas/mias' : 'reservas/retas')} />
        <Accion icono={Users} texto={config['marca.boton_fichajes']} aviso={porResponder > 0} pie={porResponder ? `${porResponder} ${porResponder === 1 ? 'jugador quiere' : 'jugadores quieren'} entrar` : vacantes ? `${vacantes} ${vacantes === 1 ? 'vacante' : 'vacantes'}` : 'Equipos y jugadores'} onClick={() => ir(porResponder ? 'reservas/fichajes/mios' : 'reservas/fichajes')} />
      </div>

      {mias.length > 0 && <Seccion titulo="Tus reservas">{mias.map((r) => <MiReserva key={r.id} reserva={r} />)}</Seccion>}

      {buscanRival[0] && <Seccion titulo="Buscan rival"><TarjetaReta reta={buscanRival[0]}><AceptarReto reta={buscanRival[0]} /></TarjetaReta></Seccion>}

      <Seccion titulo="Canchas cerca de ti">
        <ul className="divide-y divide-linea rounded-2xl border border-linea bg-tarjeta">
          {abiertas.map((c) => {
            const libres = turnosLibres(c, reservas, hoy, ahora).length
            return (
              <li key={c.id}>
                <button type="button" onClick={() => ir(`reservas/reservar/${c.id}`)} className="flex min-h-16 w-full items-center gap-3 px-4 py-3 text-left">
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold">{c.nombre}</span>
                    <span className="block text-sm text-tenue">{FORMATO[c.formato]} · a {c.distanciaKm} km · {libres ? `${libres} ${libres === 1 ? 'turno' : 'turnos'} hoy` : 'llena hoy'}</span>
                  </span>
                  <span className="text-right text-sm whitespace-nowrap text-tenue">desde <b className="block text-base text-texto tabular-nums">{dinero(Math.min(...c.turnos.map((t) => precioHora(c, hoy, t))))}/h</b></span>
                </button>
              </li>
            )
          })}
        </ul>
      </Seccion>
    </div>
  )
}

/** Atajos opcionales. Si se cierra, no vuelve hasta el día siguiente. */
function FlashIA({ alVerOfertas }: { alVerOfertas: () => void }) {
  const { config, hoy } = useApp()
  const [visible, setVisible] = useState(() => leer('flash-cerrada', ['', hoy], '') !== hoy)
  return (
    <AnimatePresence initial={false}>
      {visible && (
        <motion.div exit={{ opacity: 0, height: 0, marginTop: 0, marginBottom: 0 }} transition={{ duration: 0.22 }} className="overflow-hidden">
          <Tarjeta destacada className="space-y-3">
            <div className="flex items-center gap-3">
              <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-acento/12 text-acento"><Sparkles size={20} aria-hidden /></span>
              <div className="flex-1">
                <p className="text-sm text-acento">Flash IA</p>
                <h2 className="titular text-lg leading-tight">{config['flash.titulo']}</h2>
              </div>
              <button type="button" onClick={() => { setVisible(false); guardar('flash-cerrada', hoy) }} aria-label="Ocultar Flash IA" className="-mt-3 -mr-3 grid size-11 place-items-center self-start text-tenue"><X size={18} aria-hidden /></button>
            </div>
            <div className="flex flex-wrap gap-2">
              <Pastilla onClick={() => ir('reservas/reservar')}>{config['flash.boton_reservar']}</Pastilla>
              <Pastilla onClick={() => ir('reservas/retas')}>{config['flash.boton_reta']}</Pastilla>
              <Pastilla onClick={alVerOfertas}>{config['flash.boton_ofertas']}</Pastilla>
            </div>
          </Tarjeta>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

function Accion({ icono: Icono, texto, pie, principal, aviso, disabled, onClick }: { icono: LucideIcon; texto: string; pie: string; principal?: boolean; aviso?: boolean; disabled?: boolean; onClick: () => void }) {
  return (
    <motion.button
      type="button" disabled={disabled} whileTap={disabled ? undefined : { scale: 0.96 }} onClick={onClick}
      className={`flex min-h-28 flex-col items-start justify-between gap-2 rounded-2xl border p-3.5 text-left disabled:opacity-55 ${principal ? 'border-acento bg-acento text-fondo' : 'border-linea bg-tarjeta'}`}
    >
      <Icono size={24} aria-hidden className={principal ? '' : 'text-acento'} />
      <span>
        <span className="block text-sm leading-tight font-bold">{texto}</span>
        <span className={`mt-0.5 block text-xs ${principal ? '' : aviso ? 'text-acento' : 'text-tenue'}`}>{pie}</span>
      </span>
    </motion.button>
  )
}

function Oferta({ promo, alTomar }: { promo: Promocion; alTomar: () => void }) {
  const { canchas, config, hoy, lite } = useApp()
  const c = canchas.find((x) => x.id === promo.canchaId)
  if (!c) return null
  const antes = precioHora(c, promo.fecha, promo.inicio)
  return (
    <div className="destacada flex h-full gap-3.5 rounded-2xl border p-3.5">
      <div className={`relative shrink-0 overflow-hidden rounded-xl ${lite ? 'grid w-16 place-items-center bg-acento/12' : 'w-22'}`}>
        {!lite && <ArteCancha className="absolute inset-0 size-full" />}
        <span className={lite ? 'titular text-lg text-acento' : 'titular absolute top-1.5 left-1.5 rounded-lg bg-acento px-1.5 py-0.5 text-sm text-fondo'}>−{promo.descuentoPct}%</span>
      </div>
      <div className="flex min-w-0 flex-1 flex-col">
        <h3 className="truncate font-semibold">{nombreCorto(c.nombre)}</h3>
        <p className="text-sm text-tenue tabular-nums">{diaRelativo(promo.fecha, hoy)}, {promo.inicio} a {horaFin(promo.inicio, c.duracionTurnoMin)}</p>
        <p className="mt-1 mb-2.5 whitespace-nowrap">
          <b className="text-lg text-acento tabular-nums">{dinero(antes * (1 - promo.descuentoPct / 100))}/h</b>{' '}
          <s className="text-sm text-tenue"><span className="sr-only">antes </span>{dinero(antes)}</s>
        </p>
        <Boton icono={Zap} className="mt-auto w-full px-2! whitespace-nowrap" onClick={alTomar}>{config['marca.boton_promo']}</Boton>
      </div>
    </div>
  )
}

function MiReserva({ reserva: r }: { reserva: Reserva }) {
  const { canchas, hoy, ahora } = useApp()
  const confirmada = estadoActual(r, ahora) === 'confirmada'
  return (
    <button type="button" onClick={() => ir(`reservas/apartado/${r.id}`)} className="flex min-h-18 w-full items-center gap-3 rounded-2xl border border-linea bg-tarjeta px-4 py-3 text-left">
      <span className="min-w-0 flex-1">
        <span className="block truncate font-semibold">{canchas.find((c) => c.id === r.canchaId)?.nombre}</span>
        <span className="block text-sm text-tenue tabular-nums">{diaRelativo(r.fecha, hoy)}, {r.inicio}</span>
        <span className={`block text-sm font-medium ${confirmada ? 'text-acento' : ''}`}>{confirmada ? `Confirmada · código ${r.codigo}` : 'Esperando al canchero'}</span>
      </span>
      <ChevronRight size={18} aria-hidden className="shrink-0 text-tenue" />
    </button>
  )
}
