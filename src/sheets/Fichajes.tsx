import { Check, X } from 'lucide-react'
import { useState } from 'react'
import { BotonDosToques } from '../components/BotonDosToques'
import { CuandoYDonde, type Partido } from '../components/CuandoYDonde'
import { Hoja } from '../components/Hoja'
import { Boton, Carril, Opciones, Pastilla, Tarjeta, Vacio } from '../components/ui'
import { MI_EQUIPO } from '../data/demo'
import { sumarDias, yaEmpezo } from '../lib/agenda'
import { cuposLibres, puedeUnirse } from '../lib/equipos'
import { CATEGORIA, CONDICION, diaRelativo, nombreCorto, pares, POSICION } from '../lib/formato'
import { nivelDe } from '../lib/perfil'
import { reemplazar } from '../lib/ruta'
import { useApp } from '../state/app'
import type { CategoriaReta, Condicion, Disponible, PerfilJugador, Posicion, Refuerzo } from '../types/app'

type Vista = 'vacantes' | 'jugadores' | 'mios'
const EXPLICA: Record<Condicion, string> = { suplente: 'Entras si falta alguien.', agente_libre: 'Juegas con el equipo que te necesite.' }

export function Fichajes({ perfil, inicial }: { perfil: PerfilJugador; inicial?: string }) {
  const { fichajes, ahora } = useApp()
  const [vista, setVista] = useState<Vista>(inicial === 'mios' ? 'mios' : 'vacantes')
  const refuerzos = fichajes.filter((f): f is Refuerzo => f.tipo === 'refuerzo' && !yaEmpezo(f.fecha, f.hora, ahora))
  const mios = refuerzos.filter((f) => f.autorId === perfil.id && (f.estado === 'abierto' || cuposLibres(f) === 0))
  const porResponder = mios.reduce((n, f) => n + (f.estado === 'abierto' ? f.postulaciones.filter((p) => p.estado === 'pendiente').length : 0), 0)
  return (
    <Hoja titulo="Fichajes" alta>
      <Boton className="min-h-14 w-full text-base" onClick={() => reemplazar('reservas/refuerzo')}>👤 PEDIR REFUERZO</Boton>
      <Opciones etiqueta="Ver" valor={vista} opciones={[['vacantes', 'Vacantes'], ['jugadores', 'Jugadores'], ['mios', porResponder ? `Mi equipo (${porResponder})` : 'Mi equipo']]} alCambiar={setVista} />
      {vista === 'vacantes' && <Vacantes perfil={perfil} lista={refuerzos.filter((f) => f.autorId !== perfil.id)} />}
      {vista === 'jugadores' && <Jugadores perfil={perfil} lista={fichajes.filter((f): f is Disponible => f.tipo === 'disponible' && f.estado === 'abierto')} />}
      {vista === 'mios' && <MiEquipo lista={mios} />}
    </Hoja>
  )
}

function DatosRefuerzo({ f }: { f: Refuerzo }) {
  const { canchas, hoy } = useApp()
  const cancha = canchas.find((c) => c.id === f.canchaId)
  const libres = cuposLibres(f)
  return (
    <div>
      <div className="flex items-start justify-between gap-3">
        <h3 className="font-semibold">{f.titulo}</h3>
        <span className="shrink-0 rounded-md bg-relieve px-2 py-0.5 text-sm">{CATEGORIA[f.categoria]}</span>
      </div>
      <p className="text-sm text-acento">
        {libres === 0 ? 'Equipo completo' : `${libres === 1 ? 'Falta 1' : `Faltan ${libres}`} · ${f.posicion ? POSICION[f.posicion] : 'Cualquier posición'}`}
      </p>
      <p className="text-sm text-tenue tabular-nums">{diaRelativo(f.fecha, hoy)}, {f.hora}{cancha && ` · ${nombreCorto(cancha.nombre)}, a ${cancha.distanciaKm} km`}</p>
    </div>
  )
}

function Vacantes({ perfil, lista }: { perfil: PerfilJugador; lista: Refuerzo[] }) {
  const { hacer, avisar } = useApp()
  const [condicion, setCondicion] = useState<Condicion>('suplente')
  const visibles = lista.filter((f) => f.estado === 'abierto' || f.postulaciones.some((p) => p.jugadorId === perfil.id))
  return (
    <>
      <div className="space-y-2">
        <p className="text-sm text-tenue">Me apunto como</p>
        <Opciones etiqueta="Me apunto como" valor={condicion} opciones={pares(CONDICION)} alCambiar={setCondicion} />
        <p className="text-sm text-tenue">{EXPLICA[condicion]}</p>
      </div>
      <div className="space-y-3">
        {visibles.length === 0 && <Vacio>Ningún equipo pide refuerzo ahora. Publícate en Jugadores para que te encuentren.</Vacio>}
        {visibles.map((f) => {
          const mia = f.postulaciones.find((p) => p.jugadorId === perfil.id)
          const permitido = puedeUnirse(f.categoria, perfil.categoria)
          return (
            <Tarjeta key={f.id} className="space-y-3 bg-fondo!">
              <DatosRefuerzo f={f} />
              {!mia && (
                <Boton disabled={!permitido} className="min-h-12 w-full" onClick={() => {
                  hacer({ tipo: 'adherirse', id: f.id, postulacion: { jugadorId: perfil.id, nombre: perfil.nombre, posicion: perfil.posicion, condicion, estado: 'pendiente' } })
                  avisar(`Listo. ${f.titulo} tiene que aceptarte.`)
                }}>{permitido ? 'ADHERIRME' : `Solo categoría ${CATEGORIA[f.categoria]}`}</Boton>
              )}
              {mia && (
                <>
                  <p className="text-sm font-medium">
                    {mia.estado === 'aceptada' ? <span className="text-acento">¡Estás dentro!</span> : mia.estado === 'rechazada' ? 'Esta vez eligieron a otro jugador' : 'Esperando al capitán'} <span className="font-normal text-tenue">· {CONDICION[mia.condicion]}</span>
                  </p>
                  {mia.estado !== 'rechazada' && <BotonDosToques texto="Ya no puedo ir" seguro="Toca otra vez para salir" alConfirmar={() => hacer({ tipo: 'retirar_postulacion', id: f.id, jugadorId: perfil.id })} />}
                </>
              )}
            </Tarjeta>
          )
        })}
      </div>
    </>
  )
}

function Jugadores({ perfil, lista }: { perfil: PerfilJugador; lista: Disponible[] }) {
  const { config, hacer, avisar } = useApp()
  const mio = lista.find((f) => f.autorId === perfil.id)
  const otros = lista.filter((f) => f.autorId !== perfil.id)
  const publicarme = (condicion: Condicion) => {
    hacer({ tipo: 'crear_fichaje', fichaje: { id: crypto.randomUUID(), tipo: 'disponible', autorId: perfil.id, titulo: perfil.nombre, categoria: perfil.categoria, posicion: perfil.posicion, condicion, nivel: nivelDe(perfil.xp, config['reglas.xp_nivel']), invitado: false, zona: perfil.zona, estado: 'abierto', creadoEn: new Date().toISOString() } })
    avisar('Los equipos ya te pueden encontrar')
  }
  return (
    <>
      {mio ? (
        <Tarjeta destacada className="space-y-3">
          <p className="font-semibold">Estás publicado como {CONDICION[mio.condicion].toLowerCase()}</p>
          <Boton estilo="suave" className="w-full" onClick={() => { hacer({ tipo: 'cerrar_fichaje', id: mio.id }); avisar('Ya no apareces en la lista') }}>Quitarme de la lista</Boton>
        </Tarjeta>
      ) : (
        <div className="space-y-2">
          <p className="text-sm text-tenue">Publicarme como</p>
          <div className="grid grid-cols-2 gap-2.5">
            {pares(CONDICION).map(([c, t]) => (
              <button key={c} type="button" onClick={() => publicarme(c)} className="min-h-20 rounded-2xl border border-linea bg-fondo p-3 text-left">
                <span className="block font-semibold text-acento">{t}</span>
                <span className="block text-xs text-tenue">{EXPLICA[c]}</span>
              </button>
            ))}
          </div>
        </div>
      )}
      <div className="space-y-3">
        {otros.length === 0 && <Vacio>No hay jugadores disponibles por ahora.</Vacio>}
        {otros.map((f) => (
          <Tarjeta key={f.id} className="flex items-center gap-3 bg-fondo!">
            <div className="min-w-0 flex-1">
              <h3 className="font-semibold">{f.titulo}</h3>
              <p className="text-sm text-acento">{POSICION[f.posicion]} · {CONDICION[f.condicion]}</p>
              <p className="text-sm text-tenue">Nivel {f.nivel}{f.zona && ` · ${f.zona}`}</p>
            </div>
            <Boton estilo="suave" disabled={f.invitado} onClick={() => { hacer({ tipo: 'invitar', id: f.id }); avisar(`Invitaste a ${f.titulo}`) }}>{f.invitado ? 'Invitado' : 'INVITAR'}</Boton>
          </Tarjeta>
        ))}
      </div>
    </>
  )
}

function MiEquipo({ lista }: { lista: Refuerzo[] }) {
  const { hacer, avisar } = useApp()
  if (!lista.length) return <Vacio>{MI_EQUIPO} no busca a nadie. Toca PEDIR REFUERZO si les falta gente.</Vacio>
  return (
    <div className="space-y-3">
      {lista.map((f) => {
        const visibles = f.postulaciones.filter((p) => p.estado === 'aceptada' || (p.estado === 'pendiente' && f.estado === 'abierto'))
        return (
          <Tarjeta key={f.id} className="space-y-3 bg-fondo!">
            <DatosRefuerzo f={f} />
            {visibles.length === 0 && <p className="text-sm text-tenue">Todavía nadie se apuntó.</p>}
            <ul className="divide-y divide-linea">
              {visibles.map((p) => (
                <li key={p.jugadorId} className="flex items-center gap-2 py-2.5">
                  <div className="min-w-0 flex-1">
                    <p className="leading-tight font-semibold">{p.nombre}</p>
                    <p className="text-sm text-tenue">{POSICION[p.posicion]} · {CONDICION[p.condicion]}</p>
                  </div>
                  {p.estado === 'aceptada' ? (
                    <span className="flex items-center gap-1.5 text-sm font-medium text-acento"><Check size={16} aria-hidden /> En el equipo</span>
                  ) : (
                    <>
                      <button type="button" aria-label={`Rechazar a ${p.nombre}`} onClick={() => hacer({ tipo: 'responder_postulacion', id: f.id, jugadorId: p.jugadorId, aceptar: false })} className="grid size-11 place-items-center rounded-xl border border-linea text-tenue"><X size={18} aria-hidden /></button>
                      <Boton onClick={() => { hacer({ tipo: 'responder_postulacion', id: f.id, jugadorId: p.jugadorId, aceptar: true }); avisar(`${p.nombre} juega con ustedes`) }}>ACEPTAR</Boton>
                    </>
                  )}
                </li>
              ))}
            </ul>
            {f.estado === 'abierto' && <BotonDosToques texto="Quitar vacante" seguro="Toca otra vez para quitarla" alConfirmar={() => { hacer({ tipo: 'cerrar_fichaje', id: f.id }); avisar('Vacante retirada') }} />}
          </Tarjeta>
        )
      })}
    </div>
  )
}

export function PedirRefuerzo({ perfil, retaId }: { perfil: PerfilJugador; retaId?: string }) {
  const { retas, canchas, reservas, ahora, hoy, hacer, avisar } = useApp()
  const abiertas = canchas.filter((c) => c.activa).sort((a, b) => a.distanciaKm - b.distanciaKm)
  // Desde un reto, el pedido es para ese partido.
  const reta = retas.find((r) => r.id === retaId && abiertas.some((c) => c.id === r.canchaId))
  // Si ya tienes un turno, el pedido arranca con esa cancha y hora.
  const turno = reservas
    .filter((r) => r.jugadorId === perfil.id && ['pendiente_comprobante', 'confirmada'].includes(r.estado) && !yaEmpezo(r.fecha, r.inicio, ahora) && r.fecha <= sumarDias(hoy, 6))
    .sort((a, b) => `${a.fecha}${a.inicio}`.localeCompare(`${b.fecha}${b.inicio}`))[0]
  const [cupos, setCupos] = useState<'1' | '2'>('1')
  const [posicion, setPosicion] = useState<Posicion | null>(null)
  const [categoria, setCategoria] = useState<CategoriaReta>(reta?.categoria ?? 'libre')
  const [partido, setPartido] = useState<Partido>(
    reta ? { canchaId: reta.canchaId, fecha: reta.fecha, hora: reta.hora } : turno ? { canchaId: turno.canchaId, fecha: turno.fecha, hora: turno.inicio } : { canchaId: abiertas[0]?.id ?? '', fecha: sumarDias(hoy, 1), hora: '20:30' },
  )
  if (!abiertas.length) return <Hoja titulo="Pedir refuerzo"><Vacio>No hay canchas abiertas en este momento.</Vacio></Hoja>
  const pasada = yaEmpezo(partido.fecha, partido.hora, ahora)

  const publicar = () => {
    hacer({ tipo: 'crear_fichaje', fichaje: {
      id: crypto.randomUUID(), tipo: 'refuerzo', autorId: perfil.id, titulo: MI_EQUIPO, categoria, zona: perfil.zona, cupos: cupos === '1' ? 1 : 2,
      posicion: posicion ?? undefined, ...partido, postulaciones: [], estado: 'abierto', creadoEn: new Date().toISOString(),
    } })
    avisar('Vacante publicada')
    reemplazar('reservas/fichajes/mios')
  }
  return (
    <Hoja titulo="Pedir refuerzo">
      <Opciones etiqueta="Cuántos faltan" valor={cupos} opciones={[['1', 'Falta 1'], ['2', 'Faltan 2']]} alCambiar={setCupos} />
      <Carril etiqueta="Posición">
        <Pastilla activa={posicion === null} onClick={() => setPosicion(null)}>Cualquiera</Pastilla>
        {pares(POSICION).map(([v, t]) => <Pastilla key={v} activa={posicion === v} onClick={() => setPosicion(v)}>{t}</Pastilla>)}
      </Carril>
      <Opciones etiqueta="Categoría" valor={categoria} opciones={pares(CATEGORIA)} alCambiar={setCategoria} />
      <CuandoYDonde canchas={abiertas} valor={partido} alCambiar={setPartido} />
      {(reta || turno) && <p className="text-sm text-tenue">Empezamos con los datos {reta ? `del reto contra ${reta.equipoLocal}` : 'de tu próxima reserva'}.</p>}
      <Boton disabled={pasada} className="min-h-14 w-full text-base" onClick={publicar}>{pasada ? 'Elige una hora que no haya pasado' : '👤 PEDIR REFUERZO'}</Boton>
    </Hoja>
  )
}
