import type { ReactNode } from 'react'
import { MI_EQUIPO } from '../data/demo'
import { CATEGORIA, diaRelativo, FORMATO, nombreCorto } from '../lib/formato'
import { ir, reemplazar } from '../lib/ruta'
import { useApp } from '../state/app'
import type { Reta } from '../types/app'
import { Boton, Tarjeta } from './ui'

export function TarjetaReta({ reta, enHoja = false, children }: { reta: Reta; enHoja?: boolean; children?: ReactNode }) {
  const { canchas, hoy } = useApp()
  const cancha = canchas.find((c) => c.id === reta.canchaId)
  return (
    <Tarjeta className={`space-y-3 ${enHoja ? 'bg-fondo!' : ''}`}>
      <div>
        <h3 className="font-semibold">
          {reta.equipoLocal} <span className="text-tenue">vs</span>{' '}
          <span className={reta.equipoRival ? '' : 'text-acento'}>{reta.equipoRival ?? 'busca rival'}</span>
        </h3>
        <p className="text-sm">{FORMATO[reta.formato]} · {CATEGORIA[reta.categoria]}</p>
        <p className="text-sm text-tenue tabular-nums"><span aria-hidden>📅</span> {diaRelativo(reta.fecha, hoy)}, {reta.hora} hrs{cancha && ` · ${nombreCorto(cancha.nombre)}, a ${cancha.distanciaKm} km`}</p>
      </div>
      {children}
    </Tarjeta>
  )
}

export function AceptarReto({ reta, enHoja = false }: { reta: Reta; enHoja?: boolean }) {
  const { hacer, avisar } = useApp()
  return (
    <div className="flex flex-wrap gap-2">
      <Boton className="min-h-12 flex-1 gap-1! px-1.5! text-[13px]! whitespace-nowrap" onClick={() => { hacer({ tipo: 'aceptar_reta', id: reta.id, rival: MI_EQUIPO }); avisar('Reto aceptado. Lo ves en Mis retas.') }}>🤝 ACEPTAR RETO</Boton>
      <Boton estilo="suave" className="min-h-12 flex-1 gap-1! px-1.5! text-[13px]! whitespace-nowrap" onClick={() => (enHoja ? reemplazar : ir)(`reservas/refuerzo/${reta.id}`)}>👤 PEDIR REFUERZO</Boton>
    </div>
  )
}
