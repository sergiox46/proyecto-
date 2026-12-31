import { CalendarCheck, ChevronRight, Flame, LayoutDashboard, Pencil, Shield, Trophy, type LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { Avatar } from '../components/Avatar'
import { ConEmoji } from '../components/Emoji'
import { Opciones, Seccion, Tarjeta } from '../components/ui'
import { ROL } from '../lib/formato'
import { esCapitan, marcas, nivelDe } from '../lib/perfil'
import { ir } from '../lib/ruta'
import { useApp, type PreferenciaLite } from '../state/app'
import type { Rol } from '../types/app'

const LITE: [PreferenciaLite, string][] = [['auto', 'Automático'], ['siempre', 'Siempre'], ['nunca', 'Nunca']]
const PANEL: Partial<Record<Rol, { texto: string; pie: string; icono: LucideIcon }>> = {
  anfitrion: { texto: 'IR A MI AGENDA', pie: 'Reservas, pagos y precios', icono: CalendarCheck },
  admin: { texto: 'ABRIR PANEL DEL CREADOR', pie: 'Métricas, configuración y equipo', icono: LayoutDashboard },
}

export function Perfil() {
  const { perfil: p, retas, config, preferenciaLite, cambiarLite, lite } = useApp()
  const { ganados, racha } = marcas(p, retas)
  const nivel = nivelDe(p.xp, config['reglas.xp_nivel'])
  const panel = PANEL[p.rol]
  const opcionales = [p.zona, p.edad && `${p.edad} años`].filter(Boolean).join(' · ')

  return (
    <div className="space-y-6">
      <header className="flex items-center gap-4">
        <Avatar nombre={p.nombre} url={p.avatarUrl} className="size-20 border-2 text-3xl" />
        <div className="min-w-0 flex-1">
          <h1 className="titular text-2xl leading-tight break-words">{p.nombre}</h1>
          <p className="font-semibold text-acento">{p.rol === 'jugador' ? <ConEmoji>{`Nivel ${nivel}${esCapitan(p) ? ' · Capitán 🛡️' : ''}`}</ConEmoji> : ROL[p.rol]}</p>
          {opcionales && <p className="text-sm text-tenue">{opcionales}</p>}
        </div>
        <button type="button" aria-label="Editar perfil" onClick={() => ir('perfil/editar')} className="grid size-11 shrink-0 place-items-center self-start rounded-full border border-linea text-tenue">
          <Pencil size={18} aria-hidden />
        </button>
      </header>

      {panel && (
        <button type="button" onClick={() => ir('reservas')} className="flex min-h-16 w-full items-center gap-3 rounded-2xl bg-acento px-4 text-left text-fondo">
          <panel.icono size={24} aria-hidden className="shrink-0" />
          <span className="min-w-0 flex-1"><b className="block">{panel.texto}</b><span className="block text-sm">{panel.pie}</span></span>
          <ChevronRight size={20} aria-hidden className="shrink-0" />
        </button>
      )}

      <dl className="grid grid-cols-3 divide-x divide-linea rounded-2xl border border-linea bg-tarjeta py-4 text-center">
        <Marca nombre="Nivel">{nivel}</Marca>
        <Marca nombre="Ganados">{ganados}</Marca>
        <Marca nombre="Racha activa"><Flame size={22} aria-hidden className={racha >= config['reglas.racha_meta'] ? 'text-acento' : 'text-tenue'} />{racha}</Marca>
      </dl>

      <Cupon hechos={p.cupon} meta={config['reglas.cupon_meta']} />

      <Seccion titulo="Mis equipos">
        <Lista icono={Shield} vacio="Todavía no estás en ningún equipo." filas={p.equipos.map((e) => ({ id: e.id, texto: e.nombre, dato: e.capitan ? 'Capitán' : 'Jugador' }))} />
      </Seccion>

      <Seccion titulo="Títulos de gloria">
        <Lista icono={Trophy} vacio="Tu primer título aparecerá aquí." filas={p.titulos.map((t) => ({ id: t.id, texto: t.nombre, dato: String(t.anio) }))} />
      </Seccion>

      <Seccion titulo="Modo lite" extra={<span className={`text-sm ${lite ? 'text-acento' : 'text-tenue'}`}>{lite ? 'Encendido' : 'Apagado'}</span>}>
        <Opciones etiqueta="Modo lite" valor={preferenciaLite} opciones={LITE} alCambiar={cambiarLite} />
        <p className="text-sm text-tenue">Quita ilustraciones y animaciones para gastar menos datos.</p>
      </Seccion>
    </div>
  )
}

function Marca({ nombre, children }: { nombre: string; children: ReactNode }) {
  return (
    <div className="flex flex-col-reverse px-1">
      <dt className="text-sm text-tenue">{nombre}</dt>
      <dd className="titular flex items-center justify-center gap-1 text-3xl tabular-nums">{children}</dd>
    </div>
  )
}

export function Cupon({ hechos: total, meta }: { hechos: number; meta: number }) {
  const hechos = Math.min(total, meta)
  const faltan = meta - hechos
  return (
    <Tarjeta destacada className="space-y-3">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="titular text-lg">Cupón {meta}+1</h2>
        <p className="titular text-acento tabular-nums">{hechos}/{meta}</p>
      </div>
      <div aria-hidden className="grid auto-cols-fr grid-flow-col gap-1.5">
        {Array.from({ length: meta }, (_, i) => <span key={i} className={`h-2.5 rounded-full ${i < hechos ? 'bg-acento' : 'bg-linea'}`} />)}
      </div>
      <p className="text-sm text-tenue">
        {faltan === 0 ? '¡Cupón completo! El próximo partido va gratis.' : `Te ${faltan === 1 ? 'falta 1 partido' : `faltan ${faltan} partidos`} para jugar uno gratis.`}
      </p>
    </Tarjeta>
  )
}

function Lista({ icono: Icono, filas, vacio }: { icono: LucideIcon; filas: { id: string; texto: string; dato: string }[]; vacio: string }) {
  if (!filas.length) return <p className="text-sm text-tenue">{vacio}</p>
  return (
    <ul className="divide-y divide-linea rounded-2xl border border-linea bg-tarjeta px-4">
      {filas.map((f) => (
        <li key={f.id} className="flex items-center gap-3 py-3">
          <Icono size={18} aria-hidden className="shrink-0 text-acento" />
          <span className="min-w-0 flex-1 font-medium break-words">{f.texto}</span>
          <span className="shrink-0 text-sm text-tenue tabular-nums">{f.dato}</span>
        </li>
      ))}
    </ul>
  )
}
