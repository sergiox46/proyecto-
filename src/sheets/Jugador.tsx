import { MessageCircle, Swords } from 'lucide-react'
import { useState } from 'react'
import { Dias } from '../components/Dias'
import { Hoja } from '../components/Hoja'
import { TarjetaReta } from '../components/TarjetaReta'
import { Boton, Carril, Opciones, Pastilla, Tarjeta, Vacio } from '../components/ui'
import { MI_EQUIPO } from '../data/demo'
import { proximosDias, sumarDias, yaEmpezo } from '../lib/agenda'
import { CATEGORIA, diaRelativo, FORMATO, nombreCorto, POSICION } from '../lib/formato'
import { cerrar, reemplazar } from '../lib/ruta'
import { useApp } from '../state/app'
import type { CategoriaReta, Formato, Posicion, TipoFichaje } from '../types/app'

const pares = <K extends string>(o: Record<K, string>) => Object.entries(o) as [K, string][]

export function Retas() {
  const { retas, ahora } = useApp()
  const [categoria, setCategoria] = useState<CategoriaReta | null>(null)
  const lista = retas.filter((r) => ['busca_rival', 'aceptada'].includes(r.estado) && !yaEmpezo(r.fecha, r.hora, ahora) && (!categoria || r.categoria === categoria))
  return (
    <Hoja titulo="Retas">
      <Boton icono={Swords} className="min-h-13 w-full text-base" onClick={() => reemplazar('reservas/reta')}>PUBLICAR RETA</Boton>
      <Carril etiqueta="Categoría">
        {pares(CATEGORIA).map(([v, t]) => <Pastilla key={v} activa={categoria === v} onClick={() => setCategoria(categoria === v ? null : v)}>{t}</Pastilla>)}
      </Carril>
      <div className="space-y-3">
        {lista.length === 0 && <Vacio>Nadie busca rival aquí. Publica tú la primera reta.</Vacio>}
        {lista.map((r) => <TarjetaReta key={r.id} reta={r} enHoja />)}
      </div>
    </Hoja>
  )
}

/** Todo con toques: el equipo es el tuyo y la hora sale de los turnos habituales. */
export function PublicarReta() {
  const { perfil, canchas, ahora, hoy, hacer, avisar } = useApp()
  const abiertas = canchas.filter((c) => c.activa)
  const horas = [...new Set(abiertas.flatMap((c) => c.turnos))].sort()
  const [formato, setFormato] = useState<Formato>('futbol7')
  const [categoria, setCategoria] = useState<CategoriaReta>('libre')
  const [dia, setDia] = useState(sumarDias(hoy, 1))
  const [hora, setHora] = useState('20:30')
  const [canchaId, setCancha] = useState<string>()
  const lista = horas.includes(hora) && !yaEmpezo(dia, hora, ahora)

  const publicar = () => {
    hacer({ tipo: 'crear_reta', reta: { id: crypto.randomUUID(), equipoLocal: MI_EQUIPO, creadorId: perfil.id, formato, categoria, fecha: dia, hora, canchaId, estado: 'busca_rival' } })
    avisar('Reta publicada')
    cerrar()
  }
  return (
    <Hoja titulo="Publicar reta">
      <p className="text-tenue">Juega <span className="font-semibold text-texto">{MI_EQUIPO}</span></p>
      <Opciones etiqueta="Formato" valor={formato} opciones={pares(FORMATO)} alCambiar={setFormato} />
      <Opciones etiqueta="Categoría" valor={categoria} opciones={pares(CATEGORIA)} alCambiar={setCategoria} />
      <Dias dias={proximosDias(hoy, 7)} valor={dia} alCambiar={setDia} />
      <Carril etiqueta="Hora">
        {horas.map((h) => <Pastilla key={h} activa={h === hora} disabled={yaEmpezo(dia, h, ahora)} onClick={() => setHora(h)}>{h}</Pastilla>)}
      </Carril>
      <Carril etiqueta="Cancha">
        <Pastilla activa={!canchaId} onClick={() => setCancha(undefined)}>Por definir</Pastilla>
        {abiertas.map((c) => <Pastilla key={c.id} activa={c.id === canchaId} onClick={() => setCancha(c.id)}>{nombreCorto(c.nombre)}</Pastilla>)}
      </Carril>
      <div className="space-y-2">
        <Boton disabled={!lista} className="min-h-13 w-full text-base" onClick={publicar}>{lista ? 'PUBLICAR RETA' : 'Elige una hora que no haya pasado'}</Boton>
        <p className="text-center text-sm text-tenue">Publicar la reta no reserva la cancha.</p>
      </div>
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
      <div role="group" aria-label="Qué posición te falta" className="grid grid-cols-2 gap-2">
        {pares(POSICION).map(([v, t]) => <Pastilla key={v} activa={v === posicion} className="flex min-h-12 items-center justify-center rounded-xl border border-linea aria-pressed:border-acento aria-pressed:bg-acento/15 aria-pressed:text-acento" onClick={() => setPosicion(v)}>{t}</Pastilla>)}
      </div>
      <Boton className="min-h-13 w-full text-base" onClick={() => {
        hacer({ tipo: 'crear_fichaje', fichaje: { id: crypto.randomUUID(), tipo: 'refuerzo', autorId: perfil.id, titulo: MI_EQUIPO, posicion, zona: perfil.zona, detalle: `${diaRelativo(reta.fecha, hoy)}, ${reta.hora}`, retaId: reta.id, estado: 'abierto', creadoEn: new Date().toISOString() } })
        avisar('Refuerzo publicado en Fichajes')
        cerrar()
      }}>Publicar pedido</Boton>
    </Hoja>
  )
}
