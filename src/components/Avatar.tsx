import { motion } from 'framer-motion'
import { useId } from 'react'
import { getLevelTheme, themeOf, type Tier } from '../lib/levels'

const METAL: Record<Tier, [string, string]> = {
  bronze: ['#d99a6c', '#8a4f28'],
  silver: ['#e9eef0', '#8b999f'],
  gold: ['#ffe08a', '#c98a12'],
  legend: ['#a7f3d0', '#06b6d4'],
}
// Cada rango suma plumas: 2, 3, 4 y 5 por ala.
const FEATHERS: Record<Tier, number> = { bronze: 2, silver: 3, gold: 4, legend: 5 }

function Wing({ tier, flip, fill }: { tier: Tier; flip?: boolean; fill: string }) {
  return (
    <g transform={flip ? 'translate(200 0) scale(-1 1)' : undefined}>
      <motion.g
        style={{ transformOrigin: '62px 70px', transformBox: 'view-box' as never }}
        animate={tier === 'bronze' ? undefined : { rotate: [0, 5, 0] }}
        transition={{ duration: 3.2, repeat: Infinity, ease: 'easeInOut' }}
      >
        {Array.from({ length: FEATHERS[tier] }, (_, index) => (
          <path
            key={index}
            d="M64 74 C44 70 24 56 10 30 C34 38 56 46 68 62 Z"
            fill={fill}
            stroke="#00000030"
            transform={`rotate(${28 - index * 17} 64 70) scale(${1 - Math.abs(index - 1.5) * 0.06})`}
          />
        ))}
      </motion.g>
    </g>
  )
}

const initials = (name?: string | null) => (name ?? '?').split(/\s+/).slice(0, 2).map((word) => word[0]?.toUpperCase()).join('')

export function Avatar({ name, url, size = 44 }: { name?: string | null; url?: string | null; size?: number }) {
  return url ? (
    <img src={url} alt="" width={size} height={size} loading="lazy" referrerPolicy="no-referrer" className="shrink-0 rounded-full object-cover" style={{ width: size, height: size }} />
  ) : (
    <span aria-hidden className="grid shrink-0 place-items-center rounded-full bg-turf font-display font-semibold text-chalk" style={{ width: size, height: size, fontSize: size * 0.4 }}>
      {initials(name)}
    </span>
  )
}

/** Avatar con alas: el nivel decide cuántas plumas y `color`, el brillo elegido. */
export function WingedAvatar({ name, url, level, color }: { name?: string | null; url?: string | null; level: number; color: string }) {
  const tier = getLevelTheme(level).key
  const metal = METAL[themeOf(color).key]
  const id = useId()
  return (
    <div className="relative mx-auto h-36 w-60">
      <svg aria-hidden viewBox="0 0 200 120" className="absolute inset-0 size-full overflow-visible">
        <defs>
          <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor={metal[0]} />
            <stop offset="1" stopColor={metal[1]} />
          </linearGradient>
        </defs>
        <Wing tier={tier} fill={`url(#${id})`} />
        <Wing tier={tier} flip fill={`url(#${id})`} />
        <circle cx="100" cy="60" r="41" fill={`url(#${id})`} />
        {tier === 'legend' && <path d="M80 22 L84 6 L93 15 L100 2 L107 15 L116 6 L120 22 Z" fill={`url(#${id})`} stroke="#00000030" />}
      </svg>
      <div className="absolute inset-0 grid place-items-center">
        <Avatar name={name} url={url} size={88} />
      </div>
    </div>
  )
}
