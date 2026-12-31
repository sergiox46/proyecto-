import type { CSSProperties } from 'react'
import { definicion, mostrar, rellenar, type ClaveConfig, type Config, type Plantilla } from '../lib/config'
import { dinero } from '../lib/formato'
import { useApp } from '../state/app'
import { Banner } from './Banner'
import { Boton, Pastilla } from './ui'

const EJEMPLO = { nombre: 'Los Compadres', cancha: 'El Campito', dias: 21, cuando: 'Sábado, 7 mar, 19:00', codigo: '4821' }

/** Cómo se verá el cambio en la app antes de publicarlo. */
export function MuestraConfig({ clave, propuesta: c }: { clave: ClaveConfig; propuesta: Config }) {
  const { perfil } = useApp()
  const d = definicion(clave)
  const v = c[clave]
  const contenido = () => {
    if (d.tipo === 'color') {
      const rol = clave.replace('marca.color_', '').replace('_2', '') as 'jugador' | 'canchero' | 'creador'
      const estilo = { '--acento': c[`marca.color_${rol}`], '--acento2': c[`marca.color_${rol}_2`] } as CSSProperties
      return (
        <div style={estilo} className="destacada flex items-center gap-3 rounded-2xl border p-3">
          <span className="grid min-h-11 place-items-center rounded-xl bg-acento px-4 text-sm font-semibold text-fondo">Botón</span>
          <span className="font-semibold text-acento">Principal</span>
          <span className="font-semibold text-acento2">Segundo</span>
        </div>
      )
    }
    if (d.tipo === 'plantillas') return <div className="space-y-2">{(v as Plantilla[]).map((p) => <Globo key={p.titulo} texto={rellenar(p.texto, EJEMPLO)} />)}</div>
    if (clave.startsWith('marca.banner')) return v ? <Banner texto={v as string} /> : <p className="text-sm text-tenue">Sin banner.</p>
    if (clave.startsWith('marca.saludo')) return <p className="titular text-xl">¡{clave === 'marca.saludo_emoji' ? c['marca.saludo_noche'] : (v as string)}, {perfil.nombre}! {c['marca.saludo_emoji']}</p>
    if (clave.startsWith('marca.boton')) return <Boton tabIndex={-1} className="pointer-events-none">{v as string}</Boton>
    if (clave.startsWith('marca.rapida') || clave.startsWith('marca.filtro') || clave.startsWith('flash.boton')) return <Pastilla tabIndex={-1} style={{ pointerEvents: 'none' }}>{v as string}</Pastilla>
    if (clave === 'flash.titulo') return <p className="titular text-lg">{v as string}</p>
    if (clave === 'reglas.lluvia_mensaje') return <Globo texto={rellenar(v as string, EJEMPLO)} />
    if (clave === 'precios.descuentos') return <p className="text-sm">Un turno de {dinero(45)} quedaría en {(v as number[]).map((n) => dinero(45 * (1 - n / 100))).join(', ')}.</p>
    if (clave === 'precios.anticipo_minimo') return <p className="text-sm">{v ? `En un turno de ${dinero(45)} se pagan al menos ${dinero((45 * (v as number)) / 100)} para confirmar.` : 'Cada cancha decide si pide anticipo.'}</p>
    if (clave === 'reglas.cupon_meta') return <p className="text-sm">Una cancha nueva empezará con el {mostrar(clave, v)}+1.</p>
    return null
  }
  const muestra = contenido()
  return muestra && <div role="group" aria-label={`Vista previa: ${d.etiqueta}`} className="space-y-2"><p className="text-xs text-tenue">Así se verá</p>{muestra}</div>
}

const Globo = ({ texto }: { texto: string }) => <p className="rounded-xl bg-relieve px-3.5 py-2.5 text-sm break-words">{texto}</p>
