import { useState } from 'react'
import { guardar, leer } from '../lib/almacen'
import { paisDe, PAISES, separar } from '../lib/telefono'
import { ENTRADA } from './ui'

export interface Telefono {
  paisId: string
  local: string
}

const IDS = PAISES.map((p) => p.id)

/** Empieza con el último país elegido o el del reloj del teléfono. */
export function usarTelefono(numero?: string) {
  return useState<Telefono>(() => separar(numero, leer('pais', IDS, paisDe(Intl.DateTimeFormat().resolvedOptions().timeZone, navigator.language))))
}

export function CampoTelefono({ valor, alCambiar, etiqueta = 'Teléfono', autoFocus }: { valor: Telefono; alCambiar: (t: Telefono) => void; etiqueta?: string; autoFocus?: boolean }) {
  const pais = PAISES.find((p) => p.id === valor.paisId) ?? PAISES[0]
  return (
    <fieldset className="space-y-1.5">
      <legend className="mb-1.5 text-sm text-tenue">{etiqueta}</legend>
      <div className="flex gap-2">
        {/* El selector nativo queda encima, invisible: se ve corto y la lista muestra el nombre completo. */}
        <span className="relative flex h-12 w-24 shrink-0 items-center justify-center rounded-xl border border-linea bg-fondo tabular-nums focus-within:border-acento">
          <span aria-hidden>{pais.id} +{pais.prefijo}</span>
          <select
            aria-label="País del teléfono"
            value={pais.id}
            onChange={(e) => {
              guardar('pais', e.target.value)
              alCambiar({ ...valor, paisId: e.target.value })
            }}
            className="absolute inset-0 size-full cursor-pointer appearance-none bg-fondo opacity-0"
          >
            {PAISES.map((p) => <option key={p.id} value={p.id}>{p.nombre} (+{p.prefijo})</option>)}
          </select>
        </span>
        <input
          type="tel"
          inputMode="tel"
          autoComplete="tel-national"
          aria-label={etiqueta}
          autoFocus={autoFocus}
          value={valor.local}
          maxLength={24}
          onChange={(e) => alCambiar({ ...valor, local: e.target.value })}
          placeholder={`${pais.largo[0]} números`}
          className={`${ENTRADA} min-w-0 tabular-nums`}
        />
      </div>
    </fieldset>
  )
}
