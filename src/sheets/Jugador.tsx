import { MessageCircle } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Dias } from '../components/Dias'
import { Hoja } from '../components/Hoja'
import { Boton, Campo, ENTRADA, Opciones, Tarjeta, Vacio } from '../components/ui'
import { MI_EQUIPO } from '../data/demo'
import { proximosDias, sumarDias, yaEmpezo } from '../lib/agenda'
import { diaRelativo, FORMATO, NIVEL, POSICION } from '../lib/formato'
import { cerrar } from '../lib/ruta'
import { useApp } from '../state/app'
import type { Formato, NivelReta, Posicion, TipoFichaje } from '../types/app'

const pares = <K extends string>(o: Record<K, string>) => Object.entries(o) as [K, string][]

export function PublicarReta() {
  const { perfil, canchas, ahora, hoy, hacer, avisar } = useApp()
  const [equipo, setEquipo] = useState(MI_EQUIPO)
  const [formato, setFormato] = useState<Formato>('futbol7')
  const [nivel, setNivel] = useState<NivelReta>('libre')
  const [dia, setDia] = useState(sumarDias(hoy, 1))
  const [hora, setHora] = useState('20:30')
  const [canchaId, setCancha] = useState('')
  const pasada = Boolean(hora) && yaEmpezo(dia, hora, ahora)

  const publicar = (e: FormEvent) => {
    e.preventDefault()
    if (pasada) return
    hacer({ tipo: 'crear_reta', reta: { id: crypto.randomUUID(), equipoLocal: equipo.trim(), creadorId: perfil.id, formato, nivel, fecha: dia, hora, canchaId: canchaId || undefined, estado: 'busca_rival' } })
    avisar('Reta publicada')
    cerrar()
  }
  return (
    <Hoja titulo="Publicar reta">
      <form onSubmit={publicar} className="space-y-5">
        <Campo etiqueta="Tu equipo"><input required pattern=".*\S.*" value={equipo} onChange={(e) => setEquipo(e.target.value)} className={ENTRADA} /></Campo>
        <Opciones etiqueta="Formato" valor={formato} opciones={pares(FORMATO)} alCambiar={setFormato} />
        <Opciones etiqueta="Nivel" valor={nivel} opciones={pares(NIVEL)} alCambiar={setNivel} />
        <Dias dias={proximosDias(hoy, 7)} valor={dia} alCambiar={setDia} />
        <div className="grid grid-cols-2 gap-3">
          <Campo etiqueta="Hora"><input required type="time" value={hora} onChange={(e) => setHora(e.target.value)} className={ENTRADA} /></Campo>
          <Campo etiqueta="Cancha">
            <select value={canchaId} onChange={(e) => setCancha(e.target.value)} className={ENTRADA}>
              <option value="">Por definir</option>
              {canchas.filter((c) => c.activa).map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
            </select>
          </Campo>
        </div>
        <Boton type="submit" disabled={pasada} className="min-h-13 w-full text-base">{pasada ? 'Esa hora ya pasó' : 'Publicar reta'}</Boton>
        <p className="text-center text-sm text-tenue">Publicar la reta no reserva la cancha.</p>
      </form>
    </Hoja>
  )
}

const VISTAS: [TipoFichaje, string][] = [['equipo_busca_jugador', 'Equipos'], ['jugador_busca_equipo', 'Jugadores'], ['refuerzo', 'Refuerzos']]

export function Fichajes() {
  const { fichajes, perfil, hacer, avisar } = useApp()
  const [vista, setVista] = useState<TipoFichaje>('equipo_busca_jugador')
  const lista = fichajes.filter((f) => f.tipo === vista && f.estado !== 'cerrado')
  const publicado = fichajes.some((f) => f.tipo === 'jugador_busca_equipo' && f.autorId === perfil.id)
  return (
    <Hoja titulo="Fichajes">
      <Opciones etiqueta="Qué buscas" valor={vista} opciones={VISTAS} alCambiar={setVista} />
      <div className="space-y-3">
        {lista.length === 0 && <Vacio>Nada publicado por ahora.</Vacio>}
        {lista.map((f) => (
          <Tarjeta key={f.id} className="space-y-3 bg-fondo!">
            <div>
              <p className="font-semibold">{f.titulo}</p>
              <p className="text-sm text-acento">{f.tipo === 'jugador_busca_equipo' ? 'Juega de' : 'Busca'} {f.posicion ? POSICION[f.posicion].toLowerCase() : 'cualquier posición'}</p>
              <p className="text-sm text-tenue">{f.detalle} · {f.zona}</p>
            </div>
            {f.autorId === perfil.id ? (
              <p className="text-sm text-tenue">Es tu publicación</p>
            ) : (
              <Boton estilo="suave" icono={MessageCircle} disabled={f.estado !== 'abierto'} className="w-full" onClick={() => { hacer({ tipo: 'contactar_fichaje', id: f.id }); avisar(`Marcaste interés en ${f.titulo}`) }}>
                {f.estado === 'abierto' ? 'Me interesa' : 'Interés marcado'}
              </Boton>
            )}
          </Tarjeta>
        ))}
      </div>
      {perfil.rol === 'jugador' && !publicado && (
        <Boton className="w-full" onClick={() => {
          hacer({ tipo: 'crear_fichaje', fichaje: { id: crypto.randomUUID(), tipo: 'jugador_busca_equipo', autorId: perfil.id, titulo: perfil.nombre, posicion: perfil.posicion, zona: perfil.zona, detalle: `Nivel ${perfil.nivel}`, estado: 'abierto', creadoEn: new Date().toISOString() } })
          setVista('jugador_busca_equipo')
          avisar('Ya apareces como disponible')
        }}>Publicarme como disponible</Boton>
      )}
    </Hoja>
  )
}

export function PedirRefuerzo({ retaId }: { retaId?: string }) {
  const { retas, perfil, hoy, hacer, avisar } = useApp()
  const reta = retas.find((r) => r.id === retaId)
  const [posicion, setPosicion] = useState<Posicion>('portero')
  if (!reta) return <Hoja titulo="Pedir refuerzo"><Vacio>Esta reta ya no está disponible.</Vacio></Hoja>
  return (
    <Hoja titulo="Pedir refuerzo">
      <p className="text-tenue">Para {reta.equipoLocal}, {diaRelativo(reta.fecha, hoy).toLowerCase()} a las {reta.hora}.</p>
      <Campo etiqueta="Qué posición te falta">
        <select value={posicion} onChange={(e) => setPosicion(e.target.value as Posicion)} className={ENTRADA}>
          {pares(POSICION).map(([v, t]) => <option key={v} value={v}>{t}</option>)}
        </select>
      </Campo>
      <Boton className="min-h-13 w-full text-base" onClick={() => {
        hacer({ tipo: 'crear_fichaje', fichaje: { id: crypto.randomUUID(), tipo: 'refuerzo', autorId: perfil.id, titulo: MI_EQUIPO, posicion, zona: perfil.zona, detalle: `${diaRelativo(reta.fecha, hoy)}, ${reta.hora}`, retaId: reta.id, estado: 'abierto', creadoEn: new Date().toISOString() } })
        avisar('Refuerzo publicado en Fichajes')
        cerrar()
      }}>Publicar pedido</Boton>
    </Hoja>
  )
}
