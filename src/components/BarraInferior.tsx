import { motion } from 'framer-motion'
import { ir, type Pestana } from '../lib/ruta'
import { esCapitan, nivelDe } from '../lib/perfil'
import { useApp } from '../state/app'
import { useChats } from '../state/chats'

const PESTANAS = [
  { id: 'reservas', texto: 'RESERVAS', emoji: '📅', extra: '⚽' },
  { id: 'chat', texto: 'CHAT', emoji: '💬', extra: '' },
  { id: 'perfil', texto: 'MI PERFIL', emoji: '👤', extra: '' },
] as const

export function BarraInferior({ actual }: { actual: Pestana }) {
  const { perfil, config } = useApp()
  const { sinLeer, pendientes } = useChats()
  const capitan = perfil.rol === 'jugador' && esCapitan(perfil)
  const rango = perfil.rol === 'jugador' && [`nivel ${nivelDe(perfil.xp, config['reglas.xp_nivel'])}`, capitan && 'capitán'].filter(Boolean).join(', ')
  return (
    <nav aria-label="Principal" className="shrink-0 border-t border-linea bg-tarjeta pb-[env(safe-area-inset-bottom)]">
      <ul className="flex gap-1 p-1.5">
        {PESTANAS.map(({ id, texto, emoji, extra }) => {
          const activa = id === actual
          const nuevos = id === 'chat' ? sinLeer : 0
          const espera = id === 'chat' && pendientes.length > 0
          const adorno = id === 'perfil' && capitan ? '🛡️' : extra
          const detalle = [nuevos && `${nuevos} sin leer`, espera && 'reta pendiente', id === 'perfil' && rango].filter(Boolean).join(', ')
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
                <span aria-hidden className="relative text-xl leading-none">
                  {emoji}
                  {adorno && <span className="absolute -right-2 -bottom-1 text-xs leading-none">{adorno}</span>}
                  {(nuevos > 0 || espera) && (
                    <span className={`absolute -top-1 -right-2 grid place-items-center rounded-full text-[11px] leading-none font-bold ${espera ? 'size-4 bg-alerta text-fondo ring-2 ring-tarjeta' : activa ? 'size-2.5 bg-fondo' : 'size-2.5 bg-acento'}`}>
                      {espera && '!'}
                    </span>
                  )}
                </span>
                <span className="relative text-xs font-semibold tabular-nums">{texto}{nuevos > 0 && ` (${nuevos})`}</span>
              </motion.button>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}
