import { Check, Clock3, Eye, TriangleAlert, X } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { FormularioReglas } from '../components/FormularioReglas'
import { Boton, Campo, Carril, ENTRADA, Pastilla, Seccion, Tarjeta, Vacio } from '../components/ui'
import { aFecha } from '../lib/agenda'
import { diaRelativo, horaDe, nombreCorto, pares, ROL } from '../lib/formato'
import { asuntoDe, MOTIVOS, propuestasPara, puedeCancelar, recuento, SOLICITUD, votantes } from '../lib/gobierno'
import { anticipoPct, igual } from '../lib/config'
import { diferencias, problemaReglas } from '../lib/socios'
import { leerSistema, metricas } from '../lib/metricas'
import { PRUEBAS } from '../lib/pruebas'
import { useApp } from '../state/app'
import type { Cancha, Personal, Rol, Solicitud, TipoCambioRol } from '../types/app'
import { Configuracion, type Borrador } from './Configuracion'

type Vista = 'tablero' | 'configuracion' | 'membresias' | 'directorio' | 'solicitudes' | 'bitacora'

export function PanelCreador({ salir }: { salir: ReactNode }) {
  const { solicitudes, perfil, personal } = useApp()
  const [vista, setVista] = useState<Vista>('tablero')
  const [borrador, setBorrador] = useState<Borrador>({})
  const miVoto = solicitudes.filter((s) => s.estado === 'abierta' && !s.votos[perfil.id] && votantes(s, personal).some((p) => p.id === perfil.id)).length
  const vistas: [Vista, string][] = [['tablero', 'Tablero'], ['configuracion', 'Configuración'], ['membresias', 'Membresías'], ['directorio', 'Directorio'], ['solicitudes', miVoto ? `Solicitudes (${miVoto})` : 'Solicitudes'], ['bitacora', 'Bitácora']]
  return (
    <div className="space-y-6">
      <header className="flex items-center justify-between gap-3">
        <h1 className="titular text-xl">Panel del creador</h1>
        {salir}
      </header>
      <Carril etiqueta="Sección">{vistas.map(([v, t]) => <Pastilla key={v} activa={v === vista} onClick={() => setVista(v)}>{t}</Pastilla>)}</Carril>
      {vista === 'tablero' && <Tablero />}
      {vista === 'configuracion' && <Configuracion borrador={borrador} setBorrador={setBorrador} verDirectorio={() => setVista('directorio')} verSolicitudes={() => setVista('solicitudes')} />}
      {vista === 'membresias' && <MembresiasPorCancha verSolicitudes={() => setVista('solicitudes')} />}
      {vista === 'directorio' && <Directorio alProponer={() => setVista('solicitudes')} />}
      {vista === 'solicitudes' && <Solicitudes />}
      {vista === 'bitacora' && <Bitacora />}
    </div>
  )
}

function Tablero() {
  const datos = useApp()
  const m = metricas(datos, datos.hoy, datos.ahora)
  const { resumen, alertas } = leerSistema(datos, datos.hoy, datos.ahora)
  const total = m.cumplidas + m.noShows
  return (
    <>
      <Tarjeta destacada className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-semibold text-acento2">Flash IA</h2>
          <span className="flex items-center gap-1.5 text-xs text-tenue"><Eye size={14} aria-hidden /> Solo lectura</span>
        </div>
        <p>{resumen}</p>
        {alertas.length > 0 && (
          <ul aria-label="Alertas" className="space-y-2 border-t border-linea pt-3 text-sm">
            {alertas.map((a) => (
              <li key={a.texto} className="flex gap-2.5">
                <TriangleAlert size={16} aria-hidden className={`mt-0.5 shrink-0 ${a.urgente ? 'text-alerta' : 'text-tenue'}`} />
                <span>{a.urgente && <span className="sr-only">Urgente: </span>}{a.texto}</span>
              </li>
            ))}
          </ul>
        )}
      </Tarjeta>

      <dl className="grid grid-cols-2 gap-2.5">
        <Cifra nombre="Clientes activos" valor={m.clientesActivos} pie="Jugaron o tienen turno" />
        <Cifra nombre="Membresías activas" valor={m.membresiasActivas} pie={`de ${m.membresias}`} />
        <Cifra nombre="Canchas abiertas" valor={m.canchasActivas} pie={`de ${m.canchas}`} />
        <Cifra nombre="Reservas con oferta" valor={m.promosUsadas} pie={`${m.promosActivas} ${m.promosActivas === 1 ? 'oferta activa' : 'ofertas activas'}`} />
      </dl>

      <Tarjeta className="space-y-3">
        <h2 className="font-semibold">Jugados y ausencias <span className="font-normal text-tenue">· {datos.config['flash.periodo_dias']} días</span></h2>
        {total === 0 ? <p className="text-sm text-tenue">Todavía no hay turnos terminados.</p> : (
          <>
            <div aria-hidden className="flex h-3 gap-0.5 overflow-hidden rounded-full">
              {m.cumplidas > 0 && <span className="bg-acento2" style={{ flexGrow: m.cumplidas }} />}
              {m.noShows > 0 && <span className="bg-peligro" style={{ flexGrow: m.noShows }} />}
            </div>
            <div className="flex justify-between gap-3 text-sm tabular-nums">
              <p className="flex items-center gap-2"><span aria-hidden className="size-2.5 rounded-full bg-acento2" />{m.cumplidas} jugados</p>
              <p className="flex items-center gap-2"><span aria-hidden className="size-2.5 rounded-full bg-peligro" />{m.noShows} {m.noShows === 1 ? 'ausencia' : 'ausencias'} ({m.pctNoShow}%)</p>
            </div>
          </>
        )}
      </Tarjeta>
    </>
  )
}

function Cifra({ nombre, valor, pie }: { nombre: string; valor: number; pie: string }) {
  return (
    <div className="rounded-2xl border border-linea bg-tarjeta p-4">
      <dt className="text-sm text-tenue">{nombre}</dt>
      <dd><span className="titular block text-3xl text-acento2 tabular-nums">{valor}</span><span className="text-xs text-tenue tabular-nums">{pie}</span></dd>
    </div>
  )
}

/** Las condiciones de cada cancha. Como afectan a terceros, un admin las propone y se votan. */
function MembresiasPorCancha({ verSolicitudes }: { verSolicitudes: () => void }) {
  const { canchas } = useApp()
  const [id, setId] = useState(canchas[0]?.id)
  const cancha = canchas.find((c) => c.id === id)
  return (
    <>
      <Carril etiqueta="Cancha">{canchas.map((c) => <Pastilla key={c.id} activa={c.id === id} onClick={() => setId(c.id)}>{nombreCorto(c.nombre)}</Pastilla>)}</Carril>
      {cancha ? <ReglasPorVotar key={cancha.id} cancha={cancha} verSolicitudes={verSolicitudes} /> : <Vacio>No hay canchas.</Vacio>}
    </>
  )
}

function ReglasPorVotar({ cancha: c, verSolicitudes }: { cancha: Cancha; verSolicitudes: () => void }) {
  const { solicitudes, config, hacer, avisar } = useApp()
  const [reglas, setReglas] = useState(c.membresia)
  const [motivo, setMotivo] = useState('')
  if (solicitudes.some((s) => s.estado === 'abierta' && s.tipo === 'reglas_cancha' && s.canchaId === c.id)) {
    return <Tarjeta className="space-y-3"><p>Hay un cambio de esta cancha en votación.</p><Boton estilo="suave" className="w-full" onClick={verSolicitudes}>VER SOLICITUDES</Boton></Tarjeta>
  }
  const problema = problemaReglas(reglas)
  const sinCambios = igual(reglas, c.membresia)
  const proponer = () => {
    hacer({ tipo: 'reglas_membresia', id: crypto.randomUUID(), canchaId: c.id, reglas, motivo: motivo.trim() || 'Ajuste de membresía' })
    avisar('Solicitud creada')
    verSolicitudes()
  }
  return (
    <>
      <Tarjeta><FormularioReglas valor={reglas} anticipo={anticipoPct(config, c.anticipoPct)} alCambiar={setReglas} /></Tarjeta>
      {!sinCambios && !problema && (
        <>
          <p className="text-sm"><span className="text-tenue">Cambia </span>{diferencias(c.membresia, reglas)}</p>
          <Campo etiqueta="Motivo para los demás admins (opcional)"><input value={motivo} maxLength={300} onChange={(e) => setMotivo(e.target.value)} className={ENTRADA} /></Campo>
        </>
      )}
      <Boton disabled={sinCambios || Boolean(problema)} className="min-h-14 w-full text-base" onClick={proponer}>{problema || (sinCambios ? 'Sin cambios' : 'MANDAR A VOTACIÓN')}</Boton>
    </>
  )
}

const CARGO: Record<Personal['cargo'], string> = { creador: 'Creador', admin: 'Admin', canchero: 'Canchero', sin_cargo: 'Sin cargo' }

function Directorio({ alProponer }: { alProponer: () => void }) {
  const { personal } = useApp()
  const grupos: [string, Personal[]][] = [['Creador y admins', personal.filter((p) => p.cargo !== 'canchero')], ['Cancheros', personal.filter((p) => p.cargo === 'canchero')]]
  return grupos.map(([titulo, gente]) => (
    <Seccion key={titulo} titulo={titulo} extra={<span className="text-sm text-tenue tabular-nums">{gente.length}</span>}>
      {gente.map((p) => <Ficha key={p.id} p={p} alProponer={alProponer} />)}
    </Seccion>
  ))
}

function Ficha({ p, alProponer }: { p: Personal; alProponer: () => void }) {
  const { canchas, membresias, solicitudes, perfil, hacer, avisar } = useApp()
  const membresia = p.cargo === 'canchero' ? membresias.find((m) => m.cancheroId === p.id) : undefined
  const suspendida = membresia?.estado === 'suspendida'
  const [que, setQue] = useState<TipoCambioRol>()
  const posibles = propuestasPara(p, suspendida)
  const enVotacion = solicitudes.some((s) => s.estado === 'abierta' && 'objetivoId' in s && s.objetivoId === p.id)
  const proponer = (motivo: string) => {
    if (!que) return
    setQue(undefined)
    hacer({ tipo: 'proponer', id: crypto.randomUUID(), que, objetivoId: p.id, motivo })
    avisar('Solicitud creada')
    alProponer()
  }
  return (
    <Tarjeta className="space-y-3">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-semibold">{p.nombre}{p.id === perfil.id && <span className="font-normal text-tenue"> (tú)</span>}</p>
          <p className="text-sm text-tenue">{membresia ? `${canchas.filter((c) => membresia.canchaIds.includes(c.id)).map((c) => c.nombre).join(', ') || 'Sin cancha'} · vence ${new Date(membresia.venceEn).toLocaleDateString('es', { day: 'numeric', month: 'short' })}` : CARGO[p.cargo]}</p>
        </div>
        {membresia && <span className={`shrink-0 text-sm ${suspendida ? 'text-peligro' : 'text-acento2'}`}>{suspendida ? 'Suspendida' : 'Activa'}</span>}
      </div>
      {enVotacion ? <p className="text-sm text-acento">Hay una solicitud en votación</p> : que ? (
        <div className="space-y-2">
          <p className="text-sm text-tenue">{SOLICITUD[que]}: ¿por qué?</p>
          <div className="flex flex-wrap gap-2">{MOTIVOS[que].map((x) => <Pastilla key={x} onClick={() => proponer(x)}>{x}</Pastilla>)}<Pastilla icono={X} onClick={() => setQue(undefined)}>Dejarlo</Pastilla></div>
        </div>
      ) : posibles.length > 0 && <div role="group" aria-label={`Proponer para ${p.nombre}`} className="flex flex-wrap gap-2">{posibles.map((x) => <Pastilla key={x} onClick={() => setQue(x)}>{SOLICITUD[x]}</Pastilla>)}</div>}
    </Tarjeta>
  )
}

function Solicitudes() {
  const { solicitudes } = useApp()
  const abiertas = solicitudes.filter((s) => s.estado === 'abierta')
  const cerradas = solicitudes.filter((s) => s.estado !== 'abierta')
  return (
    <>
      <p className="text-sm text-tenue">Los cambios delicados se aplican solos cuando los aprueba la mayoría. La persona afectada no vota.</p>
      {abiertas.length === 0 && <Vacio>No hay nada por votar. Se crean desde Configuración o el Directorio.</Vacio>}
      {abiertas.map((s) => <TarjetaSolicitud key={s.id} s={s} />)}
      {cerradas.length > 0 && <Seccion titulo="Resueltas">{cerradas.map((s) => <TarjetaSolicitud key={s.id} s={s} />)}</Seccion>}
    </>
  )
}

const FIN = { aprobada: 'Aprobada', rechazada: 'Rechazada', cancelada: 'Retirada' }

function TarjetaSolicitud({ s }: { s: Solicitud }) {
  const { personal, perfil, canchas, config, hacer, avisar } = useApp()
  const { si, faltan } = recuento(s, personal, config['seguridad.quorum'])
  const [titulo, detalle] = asuntoDe(s, personal, canchas)
  const lista = votantes(s, personal)
  const abierta = s.estado === 'abierta'
  const puedo = abierta && !s.votos[perfil.id] && lista.some((p) => p.id === perfil.id)
  const otro = abierta && PRUEBAS ? lista.find((p) => p.id !== perfil.id && !s.votos[p.id]) : undefined
  const votar = (voto: 'si' | 'no', demoId?: string) => {
    hacer({ tipo: 'votar', id: s.id, voto, demoId })
    avisar('Voto registrado')
  }
  return (
    <Tarjeta className="space-y-3">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-semibold">{titulo}</p>
          <p className="text-sm text-tenue">{detalle} · {s.motivo}</p>
        </div>
        <span className={`shrink-0 text-sm font-medium tabular-nums ${s.estado === 'rechazada' || s.estado === 'cancelada' ? 'text-peligro' : 'text-acento2'}`}>{s.estado === 'abierta' ? `${si} de ${faltan} votos` : FIN[s.estado]}</span>
      </div>
      <ul className="flex flex-wrap gap-x-4 gap-y-1.5 text-sm">
        {lista.map((p) => {
          const v = s.votos[p.id]
          const Icono = v === 'si' ? Check : v === 'no' ? X : Clock3
          return <li key={p.id} className={`flex items-center gap-1.5 ${v === 'si' ? 'text-acento2' : v === 'no' ? 'text-peligro' : 'text-tenue'}`}><Icono size={14} aria-hidden /> {p.id === perfil.id ? 'Tú' : p.nombre}<span className="sr-only">: {v === 'si' ? 'a favor' : v === 'no' ? 'en contra' : 'sin votar'}</span></li>
        })}
      </ul>
      {puedo && (
        <div className="flex gap-2">
          <Boton icono={Check} className="flex-1" onClick={() => votar('si')}>APROBAR</Boton>
          <Boton icono={X} estilo="suave" className="flex-1" onClick={() => votar('no')}>RECHAZAR</Boton>
        </div>
      )}
      {puedeCancelar(s, perfil.id, personal) && <button type="button" className="block min-h-11 text-left text-sm text-tenue underline underline-offset-4" onClick={() => { hacer({ tipo: 'cancelar_solicitud', id: s.id }); avisar('Solicitud retirada') }}>Retirar solicitud</button>}
      {otro && <button type="button" className="min-h-11 text-left text-sm text-tenue underline underline-offset-4" onClick={() => votar('si', otro.id)}>Demostración: {otro.nombre} vota a favor</button>}
    </Tarjeta>
  )
}

function Bitacora() {
  const { auditoria, hoy } = useApp()
  const [rol, setRol] = useState<Rol>()
  const lista = auditoria.filter((e) => !rol || e.actorRol === rol)
  return (
    <>
      <p className="text-sm text-tenue">Solo se agregan registros. Nadie puede editarlos ni borrarlos.</p>
      <Carril etiqueta="Quién">{pares(ROL).map(([r, t]) => <Pastilla key={r} activa={r === rol} onClick={() => setRol(r === rol ? undefined : r)}>{t}</Pastilla>)}</Carril>
      {lista.length === 0 && <Vacio>Sin registros de este rol.</Vacio>}
      {lista.length > 0 && (
        <ol aria-label="Bitácora" className="divide-y divide-linea rounded-2xl border border-linea bg-tarjeta">
          {lista.map((e) => {
            const dia = aFecha(new Date(e.ocurridoEn))
            return (
              <li key={e.id} className="flex gap-4 px-4 py-3">
                <time dateTime={e.ocurridoEn} className="w-11 shrink-0 text-sm text-acento2 tabular-nums">{horaDe(e.ocurridoEn)}</time>
                <div className="min-w-0">
                  <p className={`text-sm ${e.accion === 'acceso_fallido' ? 'text-alerta' : ''}`}>{e.resumen}</p>
                  <p className="text-sm text-tenue">{ROL[e.actorRol]}{dia !== hoy && ` · ${diaRelativo(dia, hoy)}`}</p>
                </div>
              </li>
            )
          })}
        </ol>
      )}
    </>
  )
}
