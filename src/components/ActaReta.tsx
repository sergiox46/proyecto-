import { Check, Clock3, Minus, Plus } from 'lucide-react'
import { useState } from 'react'
import { faseDe } from '../lib/equipos'
import { useApp } from '../state/app'
import type { Lado, Reta } from '../types/app'
import { Boton } from './ui'

const MAX_GOLES = 30
const otro = (l: Lado): Lado => (l === 'local' ? 'rival' : 'local')

/** Marcador con doble validación: un capitán lo envía y el otro lo confirma o lo corrige. */
export function ActaReta({ reta: r, lado }: { reta: Reta; lado: Lado }) {
  const { ahora, hacer, avisar } = useApp()
  const [corrigiendo, setCorrigiendo] = useState(false)
  const fase = faseDe(r, lado, ahora)
  const contrario = lado === 'local' ? (r.equipoRival ?? 'el rival') : r.equipoLocal

  if (fase === 'sin_marcador' || (fase === 'me_toca' && corrigiendo)) {
    return (
      <CargarMarcador
        reta={r}
        alEnviar={(golesLocal, golesRival) => {
          hacer({ tipo: 'proponer_marcador', id: r.id, lado, golesLocal, golesRival })
          setCorrigiendo(false)
          avisar(`Enviado. Falta que ${contrario} lo confirme.`)
        }}
      />
    )
  }
  if (!r.acta) return null
  const { golesLocal, golesRival, propuestoPor, corregida, validadaEn } = r.acta

  return (
    <div className="space-y-3">
      <div className="rounded-xl border border-linea bg-relieve/60 p-3">
        <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3">
          <p className="text-right text-sm leading-tight font-semibold">{r.equipoLocal}</p>
          <p aria-label={`${golesLocal} a ${golesRival}`} className="titular text-3xl tabular-nums">{golesLocal}–{golesRival}</p>
          <p className="text-sm leading-tight font-semibold">{r.equipoRival}</p>
        </div>
        <ul className="mt-3 grid grid-cols-2 gap-2 border-t border-linea pt-2.5 text-xs">
          {(['local', 'rival'] as const).map((l) => {
            const firmo = Boolean(validadaEn) || l === propuestoPor
            const Icono = firmo ? Check : Clock3
            return (
              <li key={l} className={`flex items-center justify-center gap-1.5 ${firmo ? 'text-acento' : 'text-tenue'}`}>
                <Icono size={14} strokeWidth={2.6} aria-hidden className="shrink-0" /> {firmo ? 'Validado' : 'Falta validar'}
                <span className="sr-only">por {l === 'local' ? r.equipoLocal : r.equipoRival}</span>
              </li>
            )
          })}
        </ul>
      </div>

      {fase === 'me_toca' && (
        <>
          <p className="text-sm text-tenue">{contrario} {corregida ? 'corrigió el marcador' : 'envió este marcador'}. ¿Es correcto?</p>
          <div className="flex gap-2">
            <Boton icono={Check} className="flex-1 px-2!" onClick={() => { hacer({ tipo: 'confirmar_marcador', id: r.id, lado }); avisar('Acta validada por los dos equipos') }}>CONFIRMAR</Boton>
            <Boton estilo="suave" className="flex-1 px-2!" onClick={() => setCorrigiendo(true)}>NO COINCIDE</Boton>
          </div>
        </>
      )}
      {fase === 'espera_rival' && (
        <div className="space-y-1">
          <p className="text-sm text-tenue">Falta que {contrario} lo confirme. Hasta entonces no es oficial.</p>
          <button type="button" className="min-h-11 text-sm text-tenue underline underline-offset-4" onClick={() => hacer({ tipo: 'confirmar_marcador', id: r.id, lado: otro(lado) })}>Demostración: confirmar como {contrario}</button>
        </div>
      )}
      {fase === 'validada' && (
        <p className="titular text-center">
          {golesLocal === golesRival ? 'Empate' : (golesLocal > golesRival) === (lado === 'local') ? '¡Ganaron!' : 'Esta vez no se dio'}
        </p>
      )}
    </div>
  )
}

function CargarMarcador({ reta: r, alEnviar }: { reta: Reta; alEnviar: (local: number, rival: number) => void }) {
  const [local, setLocal] = useState(r.acta?.golesLocal ?? 0)
  const [rival, setRival] = useState(r.acta?.golesRival ?? 0)
  const sinCambios = r.acta?.golesLocal === local && r.acta.golesRival === rival
  return (
    <div className="space-y-3">
      {([[r.equipoLocal, local, setLocal], [r.equipoRival ?? 'Rival', rival, setRival]] as const).map(([equipo, goles, cambiar], i) => (
        <div key={i} className="flex items-center gap-1.5">
          <span className="min-w-0 flex-1 text-sm leading-tight font-semibold">{equipo}</span>
          <button type="button" aria-label={`Un gol menos para ${equipo}`} disabled={goles === 0} onClick={() => cambiar(goles - 1)} className="grid size-12 place-items-center rounded-full border border-linea disabled:opacity-40"><Minus size={18} aria-hidden /></button>
          <output aria-label={`Goles de ${equipo}`} className="titular w-10 text-center text-2xl tabular-nums">{goles}</output>
          <button type="button" aria-label={`Un gol más para ${equipo}`} disabled={goles === MAX_GOLES} onClick={() => cambiar(goles + 1)} className="grid size-12 place-items-center rounded-full border border-acento text-acento disabled:opacity-40"><Plus size={18} aria-hidden /></button>
        </div>
      ))}
      <Boton disabled={sinCambios} className="w-full" onClick={() => alEnviar(local, rival)}>{sinCambios ? 'Cambia el marcador para corregirlo' : 'ENVIAR MARCADOR'}</Boton>
    </div>
  )
}
