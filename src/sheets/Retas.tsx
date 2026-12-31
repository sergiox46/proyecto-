import { Swords } from 'lucide-react'
import { useState } from 'react'
import { ActaReta } from '../components/ActaReta'
import { BotonDosToques } from '../components/BotonDosToques'
import { CuandoYDonde, type Partido } from '../components/CuandoYDonde'
import { Hoja } from '../components/Hoja'
import { AceptarReto, TarjetaReta } from '../components/TarjetaReta'
import { Boton, Carril, Opciones, Pastilla, Vacio } from '../components/ui'
import { MI_EQUIPO } from '../data/demo'
import { sumarDias, yaEmpezo } from '../lib/agenda'
import { faseDe, ladoDe, RADIOS, type FaseReta, type Radio } from '../lib/equipos'
import { CATEGORIA, FORMATO, pares } from '../lib/formato'
import { reemplazar } from '../lib/ruta'
import { useApp } from '../state/app'
import type { CategoriaReta, Formato } from '../types/app'

/** Primero lo que espera una acción tuya. */
const ORDEN: FaseReta[] = ['me_toca', 'sin_marcador', 'por_jugar', 'busca_rival', 'espera_rival', 'validada']

export function Retas({ inicial }: { inicial?: string }) {
  const { retas, ahora } = useApp()
  const [vista, setVista] = useState<'buscan' | 'mias'>(inicial === 'mias' ? 'mias' : 'buscan')
  const porAtender = retas.filter((r) => {
    const lado = ladoDe(r, MI_EQUIPO)
    return lado && ['me_toca', 'sin_marcador'].includes(faseDe(r, lado, ahora))
  }).length
  return (
    <Hoja titulo="Retas" alta>
      <Boton icono={Swords} className="min-h-14 w-full text-base" onClick={() => reemplazar('reservas/reta')}>PUBLICAR RETO</Boton>
      <Opciones etiqueta="Ver" valor={vista} opciones={[['buscan', 'Buscan rival'], ['mias', porAtender ? `Mis retas (${porAtender})` : 'Mis retas']]} alCambiar={setVista} />
      {vista === 'buscan' ? <BuscanRival /> : <MisRetas />}
    </Hoja>
  )
}

function BuscanRival() {
  const { retas, canchas, ahora } = useApp()
  const [radio, setRadio] = useState<Radio>(null)
  const [categoria, setCategoria] = useState<CategoriaReta | null>(null)
  const km = (id: string) => canchas.find((c) => c.id === id)?.distanciaKm ?? Infinity
  const lista = retas
    .filter((r) => r.estado === 'busca_rival' && !ladoDe(r, MI_EQUIPO) && !yaEmpezo(r.fecha, r.hora, ahora))
    .filter((r) => (radio === null || km(r.canchaId) <= radio) && (!categoria || r.categoria === categoria))
    .sort((a, b) => km(a.canchaId) - km(b.canchaId))
  return (
    <>
      <div className="space-y-2">
        <Carril etiqueta="Cercanía">
          {RADIOS.map(([v, t]) => <Pastilla key={t} activa={radio === v} onClick={() => setRadio(v)}>{t}</Pastilla>)}
        </Carril>
        <Carril etiqueta="Categoría">
          {pares(CATEGORIA).map(([v, t]) => <Pastilla key={v} activa={categoria === v} onClick={() => setCategoria(categoria === v ? null : v)}>{t}</Pastilla>)}
        </Carril>
      </div>
      <div className="space-y-3">
        {lista.length === 0 && <Vacio>Nadie busca rival con estos filtros. Prueba más lejos o publica tu reto.</Vacio>}
        {lista.map((r) => <TarjetaReta key={r.id} reta={r} enHoja><AceptarReto reta={r} /></TarjetaReta>)}
      </div>
    </>
  )
}

function MisRetas() {
  const { retas, ahora, hacer, avisar } = useApp()
  const mias = retas
    .flatMap((r) => {
      const lado = ladoDe(r, MI_EQUIPO)
      return lado ? [{ r, lado, fase: faseDe(r, lado, ahora) }] : []
    })
    .filter((x) => x.fase !== 'fuera')
    .sort((a, b) => ORDEN.indexOf(a.fase) - ORDEN.indexOf(b.fase))
  if (!mias.length) return <Vacio>Tu equipo no tiene retas. Acepta una o publica tu reto.</Vacio>
  return (
    <div className="space-y-3">
      {mias.map(({ r, lado, fase }) => (
        <TarjetaReta key={r.id} reta={r} enHoja>
          {fase === 'por_jugar' && lado === 'rival' && (
            <BotonDosToques texto="Retirarme" seguro="Toca otra vez para retirarte" alConfirmar={() => { hacer({ tipo: 'soltar_reta', id: r.id }); avisar('Ya no juegas esta reta') }} />
          )}
          {lado === 'local' && (fase === 'por_jugar' || fase === 'busca_rival') && (
            <BotonDosToques texto="Cancelar reto" seguro="Toca otra vez para cancelar" alConfirmar={() => { hacer({ tipo: 'cancelar_reta', id: r.id }); avisar('Reto cancelado') }} />
          )}
          <ActaReta reta={r} lado={lado} />
        </TarjetaReta>
      ))}
    </div>
  )
}

export function PublicarReto() {
  const { perfil, canchas, ahora, hoy, hacer, avisar } = useApp()
  const abiertas = canchas.filter((c) => c.activa).sort((a, b) => a.distanciaKm - b.distanciaKm)
  const [categoria, setCategoria] = useState<CategoriaReta>('libre')
  const [formato, setFormato] = useState<Formato>(abiertas[0]?.formato ?? 'futbol7')
  const [partido, setPartido] = useState<Partido>({ canchaId: abiertas[0]?.id ?? '', fecha: sumarDias(hoy, 1), hora: '20:30' })
  if (!abiertas.length) return <Hoja titulo="Publicar reto"><Vacio>No hay canchas abiertas en este momento.</Vacio></Hoja>
  const pasada = yaEmpezo(partido.fecha, partido.hora, ahora)

  const publicar = () => {
    hacer({ tipo: 'crear_reta', reta: { id: crypto.randomUUID(), equipoLocal: MI_EQUIPO, creadorId: perfil.id, formato, categoria, ...partido, estado: 'busca_rival' } })
    avisar('Reto publicado')
    reemplazar('reservas/retas/mias')
  }
  return (
    <Hoja titulo="Publicar reto">
      <Opciones etiqueta="Categoría" valor={categoria} opciones={pares(CATEGORIA)} alCambiar={setCategoria} />
      <Opciones etiqueta="Formato" valor={formato} opciones={pares(FORMATO)} alCambiar={setFormato} />
      <CuandoYDonde canchas={abiertas} valor={partido} alCambiar={setPartido} />
      <div className="space-y-2">
        <Boton disabled={pasada} className="min-h-14 w-full text-base" onClick={publicar}>{pasada ? 'Elige una hora que no haya pasado' : 'PUBLICAR RETO'}</Boton>
        <p className="text-center text-sm text-tenue">Juega {MI_EQUIPO}. Publicar no reserva la cancha.</p>
      </div>
    </Hoja>
  )
}
