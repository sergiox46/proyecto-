import { Handshake } from 'lucide-react'
import type { ReactNode } from 'react'
import { MI_EQUIPO } from '../data/demo'
import { CATEGORIA, diaRelativo, FORMATO, nombreCorto } from '../lib/formato'
import { useApp } from '../state/app'
import type { Reta } from '../types/app'
import { Boton, Tarjeta } from './ui'

export function TarjetaReta({ reta, enHoja = false, children }: { reta: Reta; enHoja?: boolean; children?: ReactNode }) {
  const { canchas, hoy } = useApp()
  const cancha = canchas.find((c) => c.id === reta.canchaId)
  return (
    <Tarjeta className={`space-y-3 ${enHoja ? 'bg-fondo!' : ''}`}>
      <div>
        <div className="flex items-start justify-between gap-3">
          <h3 className="font-semibold">
            {reta.equipoLocal} <span className="text-tenue">vs</span>{' '}
            <span className={reta.equipoRival ? '' : 'text-acento'}>{reta.equipoRival ?? 'busca rival'}</span>
          </h3>
          <span className="shrink-0 rounded-md bg-relieve px-2 py-0.5 text-sm">{CATEGORIA[reta.categoria]}</span>
        </div>
        <p className="text-sm text-tenue tabular-nums">{diaRelativo(reta.fecha, hoy)}, {reta.hora} · {FORMATO[reta.formato]}</p>
        {cancha && <p className="text-sm text-tenue tabular-nums">{nombreCorto(cancha.nombre)} · a {cancha.distanciaKm} km</p>}
      </div>
      {children}
    </Tarjeta>
  )
}

export function AceptarReto({ reta }: { reta: Reta }) {
  const { hacer, avisar } = useApp()
  return (
    <Boton icono={Handshake} className="min-h-12 w-full" onClick={() => { hacer({ tipo: 'aceptar_reta', id: reta.id, rival: MI_EQUIPO }); avisar('Reto aceptado. Lo ves en Mis retas.') }}>ACEPTAR RETO</Boton>
  )
}
