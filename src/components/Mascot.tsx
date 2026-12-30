import { motion } from 'framer-motion'

/** Balón en llamas. Encendida = activa; rescued = estuvo a punto de apagarse. */
export function Mascot({ size = 72, streak, rescued }: { size?: number; streak: number; rescued?: boolean }) {
  // La llama crece con la racha hasta un tope.
  const heat = Math.min(1, 0.55 + streak * 0.05)
  return (
    <motion.svg
      aria-hidden
      viewBox="0 0 100 110"
      width={size}
      height={size * 1.1}
      initial={{ scale: 0.4, opacity: 0 }}
      animate={{ scale: 1, opacity: 1 }}
      transition={{ type: 'spring', stiffness: 260, damping: 16 }}
    >
      <motion.g
        style={{ transformOrigin: '50px 100px', transformBox: 'view-box' as never }}
        animate={{ scaleY: rescued ? [0.62, 0.7, 0.62] : [heat, heat * 1.08, heat * 0.97, heat], skewX: [0, 2.5, -2.5, 0] }}
        transition={{ duration: rescued ? 2.4 : 1.3, repeat: Infinity, ease: 'easeInOut' }}
      >
        <path d="M50 2 C60 22 88 36 88 68 C88 92 71 106 50 106 C29 106 12 92 12 68 C12 48 26 42 30 24 C38 32 42 36 44 42 C50 30 52 18 50 2 Z" fill={rescued ? '#9a8478' : '#f59e0b'} />
        <path d="M52 30 C58 46 76 52 76 74 C76 90 64 100 50 100 C36 100 24 90 24 74 C24 62 32 58 36 48 C41 54 43 57 45 61 C51 52 53 42 52 30 Z" fill={rescued ? '#c9b3a2' : '#fde047'} />
      </motion.g>
      <circle cx="50" cy="78" r="21" fill="#f2f5f3" stroke="#10231c" strokeWidth="2.5" />
      <path d="M50 60 l6 5 -2 7 h-8 l-2 -7z M33 72 l6 1 M67 72 l-6 1" fill="#10231c" stroke="#10231c" strokeWidth="1.5" />
      <motion.g
        style={{ transformOrigin: '50px 79px', transformBox: 'view-box' as never }}
        animate={{ scaleY: [1, 1, 0.1, 1] }}
        transition={{ duration: 3.6, times: [0, 0.92, 0.96, 1], repeat: Infinity }}
      >
        <circle cx="43" cy="80" r="3" fill="#10231c" />
        <circle cx="57" cy="80" r="3" fill="#10231c" />
      </motion.g>
      <path d={rescued ? 'M44 91 Q50 86 56 91' : 'M43 87 Q50 94 57 87'} fill="none" stroke="#10231c" strokeWidth="2.5" strokeLinecap="round" />
    </motion.svg>
  )
}
