import { AnimatePresence, motion } from 'framer-motion'
import {
  Flame, Handshake, MapPin, Sparkles, Swords, Trophy, Undo2, UserPlus, Users, X, Zap, type LucideIcon,
} from 'lucide-react'
import { useState } from 'react'
import { ArteCancha } from '../components/ArteCancha'
import { Boton, Carril, Pastilla, Seccion, Tarjeta, Vacio } from '../components/ui'
import { MI_EQUIPO } from '../data/demo'
import { estadoActual, horaFin, precioHora, reservaEn, turnosLibres, yaEmpezo } from '../lib/agenda'
import { diaRelativo, dinero, FORMATO, NIVEL, saludo } from '../lib/formato'
import { ir } from '../lib/ruta'
import { useApp } from '../state/app'
import type { Promocion, Reserva, Reta } from '../types/app'

type Filtro = 'cerca' | 'ofertas' | 'equipos' | 'retas'
const FILTROS: [Filtro, string, LucideIcon][] = [
  ['cerca', 'Cerca de mí', MapPin],
  ['ofertas', 'Ofertas', Flame],
  ['equipos', 'Mis equipos', Trophy],
  ['retas', 'Retas', Swords],
]

export function InicioJugador() {
  const { perfil, canchas, reservas, retas, promociones, ahora, hoy } = useApp()
  const [filtro, setFiltro] = useState<Filtro | null>(null)
  const [flash, setFlash] = useState(true)

  const abiertas = canchas.filter((c) => c.activa).sort((a, b) => a.distanciaKm - b.distanciaKm)
  const conLugar = abiertas.filter((c) => turnosLibres(c, reservas, hoy, ahora).length > 0).length
  const mias = reservas.filter((r) => r.jugadorId === perfil.id && r.estado !== 'cancelada')
  const ofertas = promociones.filter(
    (p) => p.activa && !yaEmpezo(p.fecha, p.inicio, ahora) && abiertas.some((c) => c.id === p.canchaId) && !reservaEn(reservas, p.canchaId, p.fecha, p.inicio, ahora),
  )
  const vigentes = retas.filter((r) => !yaEmpezo(r.fecha, r.hora, ahora) && r.estado !== 'cancelada')
  const delEquipo = vigentes.filter((r) => [r.equipoLocal, r.equipoRival].includes(MI_EQUIPO))
  const ver = (...f: Filtro[]) => !filtro || f.includes(filtro)

  return (
    <div className="space-y-7">
      <header className="flex items-center gap-3">
        <span aria-hidden className="grid size-12 shrink-0 place-items-center rounded-full border border-acento/50 bg-relieve text-lg font-bold text-acento">
          {perfil.nombre[0]}
        </span>
        <div className="min-w-0">
          <h1 className="titular text-xl">¡{saludo(ahora)}, {perfil.nombre}!</h1>
          <p className="flex items-center gap-1 text-sm text-tenue">
            <MapPin size={14} aria-hidden className="text-acento" />
            {perfil.zona} · {conLugar === 0 ? 'sin canchas libres hoy' : conLugar === 1 ? '1 cancha disponible hoy' : `${conLugar} canchas disponibles hoy`}
          </p>
        </div>
      </header>

      <AnimatePresence initial={false}>
        {flash && (
          <motion.div exit={{ opacity: 0, height: 0, marginTop: 0 }} transition={{ duration: 0.22 }} className="overflow-hidden">
            <Tarjeta destacada className="space-y-3">
              <div className="flex items-center gap-3">
                <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-acento/12 text-acento">
                  <Sparkles size={20} aria-hidden />
                </span>
                <div className="flex-1">
                  <p className="text-sm text-acento">Flash IA</p>
                  <h2 className="titular text-lg leading-tight">¿Qué armamos hoy?</h2>
                </div>
                <button type="button" onClick={() => setFlash(false)} aria-label="Ocultar Flash IA" className="-mt-3 -mr-3 grid size-11 place-items-center self-start text-tenue">
                  <X size={18} aria-hidden />
                </button>
              </div>
              <div className="flex flex-wrap gap-2">
                <Pastilla onClick={() => ir('reservas/reservar')}>Reservar ya</Pastilla>
                <Pastilla onClick={() => setFiltro('retas')}>Buscar reta</Pastilla>
                <Pastilla onClick={() => setFiltro('ofertas')}>Ofertas</Pastilla>
              </div>
            </Tarjeta>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="grid grid-cols-3 gap-2.5">
        <Directa icono={Zap} texto="Reservar cancha" principal onClick={() => ir('reservas/reservar')} />
        <Directa icono={Flame} texto="Publicar reta" onClick={() => ir('reservas/reta')} />
        <Directa icono={Users} texto="Fichar o buscar equipo" onClick={() => ir('reservas/fichajes')} />
      </div>

      {!filtro && mias.length > 0 && (
        <Seccion titulo="Tus reservas">
          {mias.map((r) => <MiReserva key={r.id} reserva={r} />)}
        </Seccion>
      )}

      <Seccion titulo="Radar de canchas y retas">
        <Carril etiqueta="Filtrar">
          {FILTROS.map(([id, texto, icono]) => (
            <Pastilla key={id} icono={icono} activa={filtro === id} onClick={() => setFiltro(filtro === id ? null : id)}>{texto}</Pastilla>
          ))}
        </Carril>

        {ver('ofertas') && ofertas.map((p) => <Oferta key={p.id} promo={p} />)}
        {filtro === 'ofertas' && ofertas.length === 0 && <Vacio>No hay ofertas por ahora. Las nuevas aparecen aquí.</Vacio>}

        {ver('retas') && vigentes.map((r) => <TarjetaReta key={r.id} reta={r} />)}
        {filtro === 'retas' && vigentes.length === 0 && <Vacio>Nadie busca rival todavía. Publica tú la primera reta.</Vacio>}

        {filtro === 'equipos' && (
          <>
            <Tarjeta>
              <p className="font-semibold">{MI_EQUIPO}</p>
              <p className="text-sm text-tenue">Eres el capitán</p>
            </Tarjeta>
            {delEquipo.length ? delEquipo.map((r) => <TarjetaReta key={r.id} reta={r} />) : <Vacio>Tu equipo no tiene retas. Acepta una o publica la tuya.</Vacio>}
          </>
        )}

        {ver('cerca') && (
          <ul className="divide-y divide-linea rounded-2xl border border-linea bg-tarjeta">
            {abiertas.map((c) => {
              const libres = turnosLibres(c, reservas, hoy, ahora).length
              const desde = Math.min(...c.turnos.map((t) => precioHora(c, hoy, t)))
              return (
                <li key={c.id}>
                  <button type="button" onClick={() => ir(`reservas/reservar/${c.id}`)} className="flex min-h-16 w-full items-center gap-3 px-4 py-3 text-left">
                    <span className="min-w-0 flex-1">
                      <span className="block font-semibold">{c.nombre}</span>
                      <span className="block text-sm text-tenue">{FORMATO[c.formato]} · a {c.distanciaKm} km · {libres ? `${libres} ${libres === 1 ? 'turno' : 'turnos'} hoy` : 'llena hoy'}</span>
                    </span>
                    <span className="text-right text-sm whitespace-nowrap text-tenue">desde <b className="block text-base text-texto tabular-nums">{dinero(desde)}/h</b></span>
                  </button>
                </li>
              )
            })}
          </ul>
        )}
      </Seccion>
    </div>
  )
}

function Directa({ icono: Icono, texto, principal, onClick }: { icono: LucideIcon; texto: string; principal?: boolean; onClick: () => void }) {
  return (
    <motion.button
      type="button"
      whileTap={{ scale: 0.95 }}
      onClick={onClick}
      className={`flex min-h-24 flex-col items-center justify-center gap-2 rounded-2xl border px-2 py-3 text-center text-sm leading-tight font-semibold ${principal ? 'destacada' : 'border-linea bg-tarjeta'}`}
    >
      <Icono size={22} aria-hidden className={principal ? 'text-acento' : 'text-tenue'} />
      {texto}
    </motion.button>
  )
}

function Oferta({ promo }: { promo: Promocion }) {
  const { canchas, hoy, lite } = useApp()
  const c = canchas.find((x) => x.id === promo.canchaId)
  if (!c) return null
  const antes = precioHora(c, promo.fecha, promo.inicio)
  return (
    <Tarjeta destacada>
      <p className="mb-3 text-sm font-semibold text-acento">{promo.titulo} −{promo.descuentoPct}%</p>
      <div className="flex gap-3.5">
        {!lite && <ArteCancha className="w-24 shrink-0 self-stretch rounded-xl" />}
        <div className="min-w-0 flex-1">
          <h3 className="leading-snug font-semibold">{c.nombre}</h3>
          <p className="mt-1">
            <b className="text-lg text-acento tabular-nums">{dinero(antes * (1 - promo.descuentoPct / 100))}/h</b>{' '}
            <span className="text-sm text-tenue">antes {dinero(antes)}</span>
          </p>
          <p className="mb-3 text-sm text-tenue tabular-nums">{diaRelativo(promo.fecha, hoy)}, {promo.inicio} a {horaFin(promo.inicio, c.duracionTurnoMin)}</p>
          <Boton icono={Zap} className="w-full" onClick={() => ir(`reservas/promo/${promo.id}`)}>Tomar promo</Boton>
        </div>
      </div>
    </Tarjeta>
  )
}

function TarjetaReta({ reta }: { reta: Reta }) {
  const { canchas, hoy, perfil, hacer, avisar } = useApp()
  const cancha = canchas.find((c) => c.id === reta.canchaId)
  const aceptada = reta.estado === 'aceptada'
  const propia = reta.creadorId === perfil.id
  return (
    <Tarjeta className="space-y-3">
      <div>
        <h3 className="font-semibold">
          {reta.equipoLocal} <span className="text-tenue">vs</span>{' '}
          <span className={aceptada ? '' : 'text-acento'}>{reta.equipoRival ?? 'busca rival'}</span>
        </h3>
        <p className="text-sm text-tenue">{FORMATO[reta.formato]} · {NIVEL[reta.nivel]}</p>
        <p className="text-sm text-tenue tabular-nums">{diaRelativo(reta.fecha, hoy)}, {reta.hora} · {cancha?.nombre ?? 'Cancha por definir'}</p>
      </div>
      <div className="flex gap-2">
        {!propia && !aceptada && (
          <Boton icono={Handshake} className="flex-1" onClick={() => { hacer({ tipo: 'aceptar_reta', id: reta.id, rival: MI_EQUIPO }); avisar('Reto aceptado') }}>
            Aceptar reto
          </Boton>
        )}
        {!propia && aceptada && (
          <Boton estilo="suave" icono={Undo2} className="flex-1" onClick={() => { hacer({ tipo: 'soltar_reta', id: reta.id }); avisar('Ya no juegas esta reta') }}>
            Retirarme
          </Boton>
        )}
        <Boton estilo="suave" icono={UserPlus} className="flex-1" onClick={() => ir(`reservas/refuerzo/${reta.id}`)}>Pedir refuerzo</Boton>
      </div>
    </Tarjeta>
  )
}

const ESTADO_MIA = { pendiente: 'Esperando al canchero', confirmada: 'Confirmada', vencida: 'Venció sin confirmar', cancelada: 'Cancelada', bloqueada: 'Cerrada' }

function MiReserva({ reserva: r }: { reserva: Reserva }) {
  const { canchas, hoy, ahora, hacer, avisar } = useApp()
  const estado = estadoActual(r, ahora)
  return (
    <Tarjeta className="flex items-center gap-3">
      <div className="min-w-0 flex-1">
        <p className="font-semibold">{canchas.find((c) => c.id === r.canchaId)?.nombre}</p>
        <p className="text-sm text-tenue tabular-nums">{diaRelativo(r.fecha, hoy)}, {r.inicio} · {dinero(r.total)}</p>
        <p className={`text-sm font-medium ${estado === 'confirmada' ? 'text-acento' : 'text-texto'}`}>{ESTADO_MIA[estado]}</p>
      </div>
      {estado !== 'vencida' && (
        <Boton estilo="peligro" onClick={() => { hacer({ tipo: 'estado_reserva', id: r.id, estado: 'cancelada' }); avisar('Reserva cancelada') }}>Cancelar</Boton>
      )}
    </Tarjeta>
  )
}
