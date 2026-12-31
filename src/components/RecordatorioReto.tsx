import { BellRing, Handshake } from 'lucide-react'
import { MI_EQUIPO } from '../data/demo'
import { diaRelativo, FORMATO, nombreCorto } from '../lib/formato'
import { ir } from '../lib/ruta'
import { useApp } from '../state/app'
import { useEnviar, type RetoEnChat } from '../state/chats'
import { Boton } from './ui'

/** Aviso de un reto sin responder. Sale en la lista de chats y dentro del hilo. */
export function RecordatorioReto({ c, reta, enHilo = false }: RetoEnChat & { enHilo?: boolean }) {
  const { canchas, hoy, hacer, avisar } = useApp()
  const enviar = useEnviar(c)
  const cancha = canchas.find((x) => x.id === reta.canchaId)
  const aceptar = () => {
    hacer({ tipo: 'aceptar_reta', id: reta.id, rival: MI_EQUIPO })
    enviar('¡Aceptamos el reto!')
    avisar('Reto aceptado')
  }
  const declinar = () => {
    hacer({ tipo: 'declinar_reto', conversacionId: c.id })
    enviar('Esta vez no podemos. ¡Para la próxima!')
  }
  return (
    <section aria-label="Reta pendiente por confirmar" className={`space-y-3 border-alerta/55 bg-alerta/10 ${enHilo ? 'border-b px-4 py-3' : 'rounded-2xl border p-4'}`}>
      <div className="flex items-start gap-3">
        <BellRing size={20} aria-hidden className="mt-0.5 shrink-0 text-alerta" />
        <div className="min-w-0">
          <p className="font-semibold text-alerta">Reta pendiente por confirmar</p>
          {!enHilo && <p className="font-semibold">{reta.equipoLocal}</p>}
          <p className="text-sm text-tenue tabular-nums">{diaRelativo(reta.fecha, hoy)}, {reta.hora} · {FORMATO[reta.formato]}{cancha && ` · ${nombreCorto(cancha.nombre)}`}</p>
        </div>
      </div>
      <div className="flex gap-2">
        <Boton icono={Handshake} className="flex-1 px-2! whitespace-nowrap" onClick={aceptar}>ACEPTAR RETO</Boton>
        {enHilo
          ? <Boton estilo="suave" onClick={declinar}>No podemos</Boton>
          : <Boton estilo="suave" onClick={() => ir(`chat/${c.id}`)}>Ver chat</Boton>}
      </div>
    </section>
  )
}
