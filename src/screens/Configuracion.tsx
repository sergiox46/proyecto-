import { ArrowLeft, ArrowRight, ChevronRight, Flag, LogIn, Palette, RotateCcw, ShieldCheck, Sparkles, Tag, Users, type LucideIcon } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { EditorConfig } from '../components/EditorConfig'
import { MuestraConfig } from '../components/MuestraConfig'
import { Boton, Campo, ENTRADA, Pastilla, Tarjeta } from '../components/ui'
import { CLAVES, definicion, igual, limpiar, mostrar, problemaConfig, problemaConjunto, SECCIONES, type ClaveConfig, type Config, type SeccionConfig, type ValorConfig } from '../lib/config'
import { useApp } from '../state/app'

/** Cambios sin publicar. Viven en el panel, así que se pierden al cerrarse la sesión. */
export type Borrador = Partial<Record<ClaveConfig, ValorConfig>>

const ICONO: Record<SeccionConfig, LucideIcon> = { marca: Palette, canchas: Flag, promos: Tag, flash: Sparkles, acceso: LogIn, seguridad: ShieldCheck }

interface Props {
  borrador: Borrador
  setBorrador: (b: Borrador) => void
  verDirectorio: () => void
  verSolicitudes: () => void
}

export function Configuracion({ borrador, setBorrador, verDirectorio, verSolicitudes }: Props) {
  const { config, solicitudes } = useApp()
  const [seccion, setSeccion] = useState<SeccionConfig>()
  const [revisando, setRevisando] = useState(false)
  const arriba = useRef<HTMLDivElement>(null)
  useEffect(() => {
    arriba.current?.scrollIntoView({ block: 'nearest' })
  }, [seccion, revisando])

  const enVoto = (k: ClaveConfig) => solicitudes.some((s) => s.estado === 'abierta' && s.tipo === 'config' && s.clave === k)
  const cambios = CLAVES.filter((k) => k in borrador && !enVoto(k) && (problemaConfig(k, borrador[k]) || !igual(limpiar(k, borrador[k]!), config[k])))
  const conError = cambios.filter((k) => problemaConfig(k, borrador[k]))
  const problema = conError.length ? `Corrige: ${definicion(conError[0]).etiqueta}` : problemaConjunto({ ...config, ...borrador } as Config)
  const poner = (k: ClaveConfig, v?: ValorConfig) => {
    const { [k]: _, ...resto } = borrador
    setBorrador(v === undefined ? resto : { ...resto, [k]: v })
  }

  if (revisando && cambios.length > 0) {
    return <Revision claves={cambios} borrador={borrador} quitar={(k) => poner(k)} volver={() => setRevisando(false)} alPublicar={(hayVotos) => { setBorrador({}); setRevisando(false); if (hayVotos) verSolicitudes() }} />
  }
  return (
    <div className="space-y-5">
      <div ref={arriba} />
      {!seccion ? (
        <ul className="divide-y divide-linea rounded-2xl border border-linea bg-tarjeta">
          {(Object.keys(SECCIONES) as SeccionConfig[]).map((k) => {
            const Icono = ICONO[k]
            const n = cambios.filter((c) => definicion(c).seccion === k).length
            return (
              <li key={k}>
                <button type="button" onClick={() => setSeccion(k)} className="flex min-h-18 w-full items-center gap-4 px-4 py-3 text-left">
                  <Icono size={22} aria-hidden className="shrink-0 text-acento2" />
                  <span className="min-w-0 flex-1"><span className="block font-semibold">{SECCIONES[k].titulo}</span><span className="block text-sm text-tenue">{n ? `${n} sin publicar` : SECCIONES[k].pie}</span></span>
                  <ChevronRight size={18} aria-hidden className="text-tenue" />
                </button>
              </li>
            )
          })}
        </ul>
      ) : (
        <>
          <Volver texto={SECCIONES[seccion].titulo} onClick={() => setSeccion(undefined)} />
          {seccion === 'seguridad' && <Boton estilo="suave" icono={Users} className="w-full" onClick={verDirectorio}>VER ADMINS Y CANCHEROS</Boton>}
          <div className="divide-y divide-linea rounded-2xl border border-linea bg-tarjeta px-4">
            {CLAVES.filter((k) => definicion(k).seccion === seccion).map((k) => (
              <Fila key={k} clave={k} valor={borrador[k] ?? config[k]} editado={cambios.includes(k)} enVoto={enVoto(k)} poner={poner} />
            ))}
          </div>
        </>
      )}
      {cambios.length > 0 && (
        <div className="sticky bottom-0 z-10 -mx-4 border-t border-linea bg-fondo px-4 py-3">
          <Boton disabled={problema !== ''} className="min-h-14 w-full text-base" onClick={() => setRevisando(true)}>
            {problema || `REVISAR ${cambios.length} ${cambios.length === 1 ? 'CAMBIO' : 'CAMBIOS'}`}
          </Boton>
        </div>
      )}
    </div>
  )
}

function Volver({ texto, onClick }: { texto: string; onClick: () => void }) {
  return (
    <div className="flex items-center gap-1">
      <button type="button" aria-label="Volver" onClick={onClick} className="-ml-3 grid size-11 shrink-0 place-items-center"><ArrowLeft size={21} aria-hidden /></button>
      <h2 className="titular text-lg">{texto}</h2>
    </div>
  )
}

function Fila({ clave: k, valor, editado, enVoto, poner }: { clave: ClaveConfig; valor: ValorConfig; editado: boolean; enVoto: boolean; poner: (k: ClaveConfig, v?: ValorConfig) => void }) {
  const { config, historialConfig } = useApp()
  const d = definicion(k)
  const problema = editado ? problemaConfig(k, valor) : ''
  const previo = historialConfig.find((h) => h.clave === k)?.antes
  const restaurable = previo !== undefined && !igual(previo, valor)
  return (
    <section aria-label={d.etiqueta} className="space-y-2.5 py-4">
      <div className="flex items-start justify-between gap-3">
        <h3 className="font-semibold">{d.etiqueta}</h3>
        {d.critica && <span className="shrink-0 text-xs text-alerta">Pide votos</span>}
      </div>
      {enVoto ? <p className="text-sm text-tenue">Ahora: {mostrar(k, config[k])}. Hay un cambio en votación.</p> : (
        <>
          <EditorConfig clave={k} valor={valor} alCambiar={(v) => poner(k, v)} />
          {problema ? <p role="alert" className="text-sm text-peligro">{problema}</p> : d.ayuda && <p className="text-sm text-tenue">{d.ayuda}</p>}
          {(editado || restaurable) && (
            <div className="flex flex-wrap gap-2">
              {editado && <Pastilla onClick={() => poner(k)}>Deshacer</Pastilla>}
              {restaurable && <Pastilla icono={RotateCcw} aria-label={`Restaurar valor anterior: ${d.etiqueta}`} onClick={() => poner(k, previo)}>Restaurar valor anterior</Pastilla>}
            </div>
          )}
        </>
      )}
    </section>
  )
}

function Revision({ claves, borrador, quitar, volver, alPublicar }: { claves: ClaveConfig[]; borrador: Borrador; quitar: (k: ClaveConfig) => void; volver: () => void; alPublicar: (hayVotos: boolean) => void }) {
  const { config, hacer, avisar } = useApp()
  const [motivo, setMotivo] = useState('')
  const nuevos = Object.fromEntries(claves.map((k) => [k, limpiar(k, borrador[k]!)])) as Borrador
  const propuesta = { ...config, ...nuevos } as Config
  const criticas = claves.filter((k) => definicion(k).critica)
  const directas = claves.length - criticas.length
  const publicar = () => {
    // Primero lo que se enciende: así nunca queda, ni por un momento, sin formas de entrar.
    for (const clave of [...claves].sort((x, y) => Number(nuevos[y] === true) - Number(nuevos[x] === true))) hacer({ tipo: 'config', id: crypto.randomUUID(), clave, valor: nuevos[clave]!, motivo: motivo.trim() || 'Ajuste de configuración' })
    avisar([directas && `${directas} ${directas === 1 ? 'cambio publicado' : 'cambios publicados'}`, criticas.length && `${criticas.length} a votación`].filter(Boolean).join(' y '))
    alPublicar(criticas.length > 0)
  }
  return (
    <div className="space-y-4">
      <Volver texto="Revisar antes de publicar" onClick={volver} />
      {claves.map((k) => {
        const d = definicion(k)
        return (
          <Tarjeta key={k} className="space-y-3">
            <div className="flex items-start justify-between gap-3">
              <h3 className="font-semibold">{d.etiqueta}</h3>
              <span className={`shrink-0 text-xs ${d.critica ? 'text-alerta' : 'text-acento2'}`}>{d.critica ? 'Pasa a votación' : 'Se publica ya'}</span>
            </div>
            <p className="flex flex-wrap items-center gap-x-2 text-sm break-words">
              <span className="text-tenue"><span className="sr-only">Antes: </span>{mostrar(k, config[k])}</span>
              <ArrowRight size={14} aria-hidden className="shrink-0 text-tenue" />
              <b><span className="sr-only">Después: </span>{mostrar(k, propuesta[k])}</b>
            </p>
            <MuestraConfig clave={k} propuesta={propuesta} />
            <Pastilla aria-label={`Quitar este cambio: ${d.etiqueta}`} onClick={() => quitar(k)}>Quitar este cambio</Pastilla>
          </Tarjeta>
        )
      })}
      {criticas.length > 0 && <Campo etiqueta="Motivo para los demás admins (opcional)"><input value={motivo} maxLength={300} onChange={(e) => setMotivo(e.target.value)} className={ENTRADA} /></Campo>}
      <Boton className="min-h-14 w-full text-base" onClick={publicar}>{criticas.length === 0 ? 'PUBLICAR' : directas === 0 ? 'MANDAR A VOTACIÓN' : 'PUBLICAR Y MANDAR A VOTACIÓN'}</Boton>
    </div>
  )
}
