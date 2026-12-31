import { motion } from 'framer-motion'
import { CalendarPlus, MessageCircle, UserRound } from 'lucide-react'
import { ir, type Pestana } from '../lib/ruta'
import { useChats } from '../state/chats'

const PESTANAS = [
  { id: 'reservas', texto: 'RESERVAS', icono: CalendarPlus },
  { id: 'chat', texto: 'CHAT', icono: MessageCircle },
  { id: 'perfil', texto: 'PERFIL', icono: UserRound },
] as const

export function BarraInferior({ actual }: { actual: Pestana }) {
  const { sinLeer, pendientes } = useChats()
  return (
    <nav aria-label="Principal" className="shrink-0 border-t border-linea bg-tarjeta pb-[env(safe-area-inset-bottom)]">
      <ul className="flex gap-1 p-1.5">
        {PESTANAS.map(({ id, texto, icono: Icono }) => {
          const activa = id === actual
          const nuevos = id === 'chat' ? sinLeer : 0
          const espera = id === 'chat' && pendientes.length > 0
          const detalle = [nuevos && `${nuevos} sin leer`, espera && 'reta pendiente'].filter(Boolean).join(', ')
          return (
            <li key={id} className="flex-1">
              <motion.button
                type="button"
                whileTap={{ scale: 0.95 }}
                onClick={() => ir(id)}
                aria-current={activa ? 'page' : undefined}
                aria-label={detalle ? `${texto}, ${detalle}` : undefined}
                className={`relative flex h-14 w-full flex-col items-center justify-center gap-1 rounded-xl transition-colors ${activa ? 'text-fondo' : 'text-tenue'}`}
              >
                {activa && (
                  <motion.span layoutId="pestana-activa" className="absolute inset-0 rounded-xl bg-acento" transition={{ type: 'spring', stiffness: 480, damping: 38 }} />
                )}
                <span className="relative">
                  <Icono size={22} strokeWidth={2} aria-hidden />
                  {(nuevos > 0 || espera) && (
                    <span className={`absolute -top-1.5 -right-2.5 grid h-4.5 min-w-4.5 place-items-center rounded-full px-1 text-[11px] font-bold tabular-nums ${espera ? 'bg-alerta text-fondo ring-2 ring-tarjeta' : activa ? 'bg-fondo text-acento' : 'bg-acento text-fondo'}`}>
                      {nuevos || '!'}
                    </span>
                  )}
                </span>
                <span className="relative text-xs font-semibold">{texto}</span>
              </motion.button>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}
