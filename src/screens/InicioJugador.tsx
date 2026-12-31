import { Avatar } from '../components/Avatar'
import { AnimatePresence, motion } from 'framer-motion'
import { ChevronRight, Timer, X } from 'lucide-react'
import { useRef, useState } from 'react'
import { Banner } from '../components/Banner'
import { ArteCancha } from '../components/ArteCancha'
import { Reloj } from '../components/Contador'
import { AceptarReto, TarjetaReta } from '../components/TarjetaReta'
import { ConEmoji, separarEmojis } from '../components/Emoji'
import { Boton, Carril, Pastilla, Seccion, Tarjeta, Vacio } from '../components/ui'
import { estadoActual, horaFin, precioHora, proximaRepeticion, reservaEn, turnosLibres, ultimoTurno, yaEmpezo, yaTermino } from '../lib/agenda'
import { MI_EQUIPO } from '../data/demo'
import { cuposLibres, faseDe, ladoDe } from '../lib/equipos'
import { guardar, leer } from '../lib/almacen'
import { diaRelativo, dinero, FORMATO, nombreCorto, saludo } from '../lib/formato'
import { ir } from '../lib/ruta'
import { useApartar } from '../state/apartar'
import { useApp } from '../state/app'
import type { Promocion, Reserva } from '../types/app'

const FILTROS = ['cerca', 'dia', 'equipos'] as const
type Filtro = (typeof FILTROS)[number]

export function InicioJugador() {
  const { perfil, canchas, reservas, retas, fichajes, promociones, config, ahora, hoy, avisar } = useApp()
  const { apartar, vigente } = useApartar()
  const ofertasRef = useRef<HTMLDivElement>(null)
  const [filtro, setFiltro] = useState<Filtro | null>(null)

  const abiertas = canchas.filter((c) => c.activa).sort((a, b) => a.distanciaKm - b.distanciaKm)
  const cercaKm = config['reglas.cerca_km']
  const cerca = (canchaId: string) => filtro !== 'cerca' || abiertas.some((c) => c.id === canchaId && c.distanciaKm <= cercaKm)
  const conLugar = abiertas.filter((c) => turnosLibres(c, reservas, hoy, ahora).length > 0).length
  const mias = reservas
    .filter((r) => r.jugadorId === perfil.id && ['pendiente_comprobante', 'confirmada'].includes(r.estado) && !yaTermino(r, ahora))
    .sort((a, b) => `${a.fecha}${a.inicio}`.localeCompare(`${b.fecha}${b.inicio}`))
  const ofertas = promociones
    .filter((p) => cerca(p.canchaId) && (filtro !== 'dia' || p.fecha === hoy) && p.activa && !yaEmpezo(p.fecha, p.inicio, ahora) && abiertas.some((c) => c.id === p.canchaId) && !reservaEn(reservas, p.canchaId, p.fecha, p.inicio, ahora))
    .sort((a, b) => `${a.fecha}${a.inicio}`.localeCompare(`${b.fecha}${b.inicio}`))
  const buscanRival = retas.filter((r) => r.estado === 'busca_rival' && r.creadorId !== perfil.id && !yaEmpezo(r.fecha, r.hora, ahora) && cerca(r.canchaId))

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
          <h1 className="titular text-xl">¡{saludo(ahora, config)}, {perfil.nombre}! <span aria-hidden className="font-normal">{config['marca.saludo_emoji']}</span></h1>
          <p className="text-sm text-tenue">
            {perfil.zona && `${perfil.zona} · `}{conLugar === 0 ? 'sin canchas libres hoy' : conLugar === 1 ? '1 cancha disponible hoy' : `${conLugar} canchas disponibles hoy`}{conLugar > 0 && <span aria-hidden> 🏟️</span>}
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

      {config['flash.activa'] && <FlashIA alVerOfertas={() => { setFiltro('dia'); ofertasRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }) }} />}

      <div ref={ofertasRef} className="scroll-mt-4">
        <Carril etiqueta="Filtros">
          {FILTROS.map((f) => <Pastilla key={f} activa={filtro === f} onClick={() => setFiltro(filtro === f ? null : f)}>{config[`marca.filtro_${f}`]}</Pastilla>)}
        </Carril>
      </div>

      {filtro === 'equipos' && <MisPartidos />}

      {filtro !== 'equipos' && <section aria-label="Ofertas relámpago" className="space-y-3">
        <h2 className="titular text-lg"><span aria-hidden>🔥</span> Ofertas{filtro === 'dia' && ' de hoy'}</h2>
        {ofertas.length === 0 && <Vacio>{filtro === 'dia' ? 'Hoy ya no quedan ofertas. Quita el filtro para ver las de otros días.' : filtro === 'cerca' ? `No hay ofertas a ${cercaKm} km o menos.` : 'No quedan ofertas por ahora. Las nuevas aparecen aquí.'}</Vacio>}
        {ofertas.length > 0 && (
          <ul className="sin-barra relative -mx-4 flex snap-x snap-mandatory scroll-px-4 gap-3 overflow-x-auto px-4">
            {ofertas.map((p) => (
              <li key={p.id} className={`shrink-0 snap-start ${ofertas.length > 1 ? 'w-[86%]' : 'w-full'}`}><Oferta promo={p} alTomar={() => apartar(p.canchaId, p.fecha, p.inicio)} /></li>
            ))}
          </ul>
        )}
      </section>}

      <div className="grid grid-cols-2 gap-2.5">
        <Accion principal texto={config['marca.boton_reservar']} pie="Elige día y hora" onClick={() => ir('reservas/reservar')} />
        <Accion
          texto={config['marca.boton_repetir']} disabled={!ultimo}
          pie={ultimo && fechaRepetir && canchaUltimo ? `${diaRelativo(fechaRepetir, hoy)}, ${ultimo.inicio} · ${nombreCorto(canchaUltimo.nombre)}` : 'Después de tu primer partido'}
          onClick={repetir}
        />
        <Accion texto={config['marca.boton_retas']} aviso={actas > 0} pie={actas ? `${actas} ${actas === 1 ? 'marcador' : 'marcadores'} por validar` : buscanRival.length ? `${buscanRival.length} ${buscanRival.length === 1 ? 'busca' : 'buscan'} rival` : 'Busca rival o lanza un desafío'} onClick={() => ir(actas ? 'reservas/retas/mias' : 'reservas/retas')} />
        <Accion texto={config['marca.boton_fichajes']} aviso={porResponder > 0} pie={porResponder ? `${porResponder} ${porResponder === 1 ? 'jugador quiere' : 'jugadores quieren'} entrar` : vacantes ? `${vacantes} ${vacantes === 1 ? 'vacante' : 'vacantes'}` : 'Agente libre o suplente'} onClick={() => ir(porResponder ? 'reservas/fichajes/mios' : 'reservas/fichajes')} />
      </div>

      {mias.length > 0 && <Seccion titulo="📅 Tus reservas">{mias.map((r) => <MiReserva key={r.id} reserva={r} />)}</Seccion>}

      {filtro !== 'equipos' && buscanRival[0] && <Seccion titulo="⚔️ Retas y desafíos" extra={<button type="button" onClick={() => ir('reservas/retas')} className="-my-2 min-h-11 text-sm font-semibold text-acento">Ver todas</button>}><TarjetaReta reta={buscanRival[0]}><AceptarReto reta={buscanRival[0]} /></TarjetaReta></Seccion>}

      <Seccion titulo="🏟️ Canchas cerca de ti">
        <ul className="divide-y divide-linea rounded-2xl border border-linea bg-tarjeta">
          {abiertas.filter((c) => cerca(c.id)).map((c) => {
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
              <div className="flex-1">
                <p className="text-sm font-bold text-acento"><span aria-hidden>⚡</span> FLASH IA</p>
                <h2 className="titular text-lg leading-tight"><ConEmoji>{config['flash.titulo']}</ConEmoji></h2>
              </div>
              <button type="button" onClick={() => { setVisible(false); guardar('flash-cerrada', hoy) }} aria-label="Ocultar Flash IA" className="-mt-3 -mr-3 grid size-11 place-items-center self-start text-tenue"><X size={18} aria-hidden /></button>
            </div>
            <div className="flex flex-wrap gap-1.5 [&>button]:px-2.5 [&>button]:text-[13px]">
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

function Accion({ texto: completo, pie, principal, aviso, disabled, onClick }: { texto: string; pie: string; principal?: boolean; aviso?: boolean; disabled?: boolean; onClick: () => void }) {
  const { inicio, centro, fin } = separarEmojis(completo)
  return (
    <motion.button
      type="button" disabled={disabled} whileTap={disabled ? undefined : { scale: 0.97 }} onClick={onClick}
      className={`pulso flex min-h-28 flex-col items-start justify-between gap-2 rounded-2xl border p-3.5 text-left disabled:opacity-55 ${principal ? 'border-acento bg-acento text-fondo' : 'border-linea bg-tarjeta'}`}
    >
      {(inicio || fin) && <span aria-hidden className="flex w-full items-start justify-between leading-none"><span className="text-2xl leading-none">{inicio}</span><span className="text-lg leading-none">{fin}</span></span>}
      <span>
        <span className="block text-sm leading-tight font-bold"><ConEmoji>{centro}</ConEmoji></span>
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
    <div className="destacada flex h-full flex-col gap-3 rounded-2xl border p-3.5">
      <p className="flex items-center justify-between gap-2 text-sm font-bold whitespace-nowrap max-[360px]:text-xs">
        <span className="text-acento"><span aria-hidden>⚡</span> OFERTA RELÁMPAGO</span>
        <span className="shrink-0 rounded-lg bg-acento px-1.5 py-0.5 text-fondo">−{promo.descuentoPct}% <span aria-hidden>⏳</span></span>
      </p>
      <div className="flex gap-3.5">
        {!lite && <div className="relative w-20 shrink-0 overflow-hidden rounded-xl"><ArteCancha className="absolute inset-0 size-full" /></div>}
        <div className="min-w-0 flex-1">
          <h3 className="truncate font-semibold">{nombreCorto(c.nombre)}</h3>
          <p className="text-sm text-tenue tabular-nums">{diaRelativo(promo.fecha, hoy)}, {promo.inicio} a {horaFin(promo.inicio, c.duracionTurnoMin)}</p>
          <p className="mt-1 whitespace-nowrap">
            <b className="text-lg text-acento tabular-nums">{dinero(antes * (1 - promo.descuentoPct / 100))}/h</b>{' '}
            <s className="text-sm text-tenue"><span className="sr-only">antes </span>{dinero(antes)}</s>
          </p>
        </div>
      </div>
      <Boton className="mt-auto w-full" onClick={alTomar}>{config['marca.boton_promo']}</Boton>
    </div>
  )
}

/** Lo que tiene por delante mi equipo. Las acciones están en Mis retas. */
function MisPartidos() {
  const { retas, ahora } = useApp()
  const lista = retas.filter((r) => {
    const lado = ladoDe(r, MI_EQUIPO)
    return lado && !['fuera', 'validada'].includes(faseDe(r, lado, ahora))
  })
  return (
    <Seccion titulo={`🏆 ${MI_EQUIPO}`}>
      {lista.length === 0 && <Vacio>Tu equipo no tiene retas por jugar.</Vacio>}
      {lista.map((r) => <TarjetaReta key={r.id} reta={r} />)}
      <Boton estilo="suave" className="w-full" onClick={() => ir('reservas/retas/mias')}>VER MIS RETAS</Boton>
    </Seccion>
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
        <span className={`block text-sm font-medium ${confirmada ? 'text-acento' : ''}`}>{confirmada ? <><span aria-hidden>🔑</span> Confirmada · código {r.codigo}</> : <><span aria-hidden>⏳</span> Esperando al canchero</>}</span>
      </span>
      <ChevronRight size={18} aria-hidden className="shrink-0 text-tenue" />
    </button>
  )
}
