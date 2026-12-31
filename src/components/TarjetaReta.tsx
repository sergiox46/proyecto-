import { Handshake, Undo2, UserPlus } from 'lucide-react'
import { MI_EQUIPO } from '../data/demo'
import { CATEGORIA, diaRelativo, FORMATO } from '../lib/formato'
import { ir, reemplazar } from '../lib/ruta'
import { useApp } from '../state/app'
import type { Reta } from '../types/app'
import { Boton, Tarjeta } from './ui'

export function TarjetaReta({ reta, enHoja = false }: { reta: Reta; enHoja?: boolean }) {
  const { canchas, hoy, perfil, hacer, avisar } = useApp()
  const cancha = canchas.find((c) => c.id === reta.canchaId)
  const aceptada = reta.estado === 'aceptada'
  const propia = reta.creadorId === perfil.id
  return (
    <Tarjeta className={`space-y-3 ${enHoja ? 'bg-fondo!' : ''}`}>
      <div>
        <h3 className="font-semibold">
          {reta.equipoLocal} <span className="text-tenue">vs</span>{' '}
          <span className={aceptada ? '' : 'text-acento'}>{reta.equipoRival ?? 'busca rival'}</span>
        </h3>
        <p className="text-sm text-tenue">{FORMATO[reta.formato]} · {CATEGORIA[reta.categoria]}</p>
        <p className="text-sm text-tenue tabular-nums">{diaRelativo(reta.fecha, hoy)}, {reta.hora} · {cancha?.nombre ?? 'Cancha por definir'}</p>
      </div>
      <div className="flex gap-2">
        {!propia && !aceptada && (
          <Boton icono={Handshake} className="flex-1 px-2!" onClick={() => { hacer({ tipo: 'aceptar_reta', id: reta.id, rival: MI_EQUIPO }); avisar('Reto aceptado') }}>Aceptar reto</Boton>
        )}
        {!propia && aceptada && (
          <Boton estilo="suave" icono={Undo2} className="flex-1 px-2!" onClick={() => { hacer({ tipo: 'soltar_reta', id: reta.id }); avisar('Ya no juegas esta reta') }}>Retirarme</Boton>
        )}
        <Boton estilo="suave" icono={UserPlus} className="flex-1 px-2!" onClick={() => (enHoja ? reemplazar : ir)(`reservas/refuerzo/${reta.id}`)}>Pedir refuerzo</Boton>
      </div>
    </Tarjeta>
  )
}
