import { motion } from 'framer-motion'
import { Heart, Star } from 'lucide-react'
import { Link } from 'react-router-dom'
import { label, LINKS, linksOf, money, photosOf, SPORTS } from '../lib/domain'
import type { Fn } from '../lib/supabase'
import { spring } from './ui'

export type Discovered = Fn<'discover_fields'>[number]

export function FieldPhoto({ url, className = '' }: { url?: string; className?: string }) {
  return url ? (
    <img src={url} alt="" loading="lazy" decoding="async" className={`object-cover ${className}`} />
  ) : (
    <div aria-hidden className={`turf-stripes ${className}`} />
  )
}

export function SocialLinks({ links }: { links: Discovered['social_links_json'] }) {
  const items = linksOf(links)
  if (!items.length) return null
  return (
    <ul className="flex flex-wrap gap-x-4">
      {items.map(([kind, url]) => (
        <li key={kind}>
          <a href={url} target="_blank" rel="noopener noreferrer nofollow" className="inline-block py-2 text-sm font-semibold underline decoration-go decoration-2 underline-offset-4">
            {LINKS[kind]}
          </a>
        </li>
      ))}
    </ul>
  )
}

export function FieldCard({ field, showSocial, onFavorite }: { field: Discovered; showSocial: boolean; onFavorite: () => void }) {
  const [distance, unit] = field.distance_km == null ? [] : field.distance_km < 1 ? [Math.max(50, Math.round(field.distance_km * 20) * 50), 'm'] : [field.distance_km.toFixed(field.distance_km < 10 ? 1 : 0), 'km']
  return (
    <motion.article whileTap={{ scale: 0.985 }} transition={spring} className="relative overflow-hidden rounded-2xl border border-line bg-surface">
      <Link to={`/cancha/${field.id}`} className="block">
        <FieldPhoto url={photosOf(field.photos_json)[0]} className="h-36 w-full" />
        <div className="p-4">
          {field.featured && (
            <p className="mb-1.5 flex items-center gap-1.5 text-sm font-semibold text-amber-ink">
              <Star aria-hidden className="size-4 fill-current" /> Destacada
            </p>
          )}
          <h3 className="text-2xl leading-none">{field.name}</h3>
          <p className="mt-1.5 text-sm text-muted">{label(SPORTS, field.sport)}, {field.location}, {field.city}</p>
          <p className="mt-4 flex items-end justify-between gap-3">
            <span>
              <strong className="score text-4xl">{money(field.price_per_hour)}</strong> <span className="text-sm text-muted">por hora</span>
            </span>
            {distance !== undefined && (
              <span>
                <span className="sr-only">A </span>
                <strong className="score text-4xl">{distance}</strong> <span className="text-sm text-muted">{unit}</span>
                <span className="sr-only"> de ti</span>
              </span>
            )}
          </p>
        </div>
      </Link>
      {showSocial && linksOf(field.social_links_json).length > 0 && (
        <div className="border-t border-line px-4 py-1">
          <SocialLinks links={field.social_links_json} />
        </div>
      )}
      <button
        type="button"
        aria-label={field.is_favorite ? `Quitar ${field.name} de favoritos` : `Guardar ${field.name} en favoritos`}
        aria-pressed={field.is_favorite}
        onClick={onFavorite}
        className="absolute top-3 right-3 grid size-11 place-items-center rounded-full bg-surface/85 backdrop-blur"
      >
        <motion.span key={String(field.is_favorite)} initial={{ scale: 0.6 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 500, damping: 14 }}>
          <Heart aria-hidden className={`size-5 ${field.is_favorite ? 'fill-go text-go' : ''}`} />
        </motion.span>
      </button>
    </motion.article>
  )
}
