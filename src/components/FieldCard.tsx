import { Heart, MapPin, Star } from 'lucide-react'
import { Link } from 'react-router-dom'
import { km, label, LINKS, linksOf, money, photosOf, SPORTS } from '../lib/domain'
import type { Fn } from '../lib/supabase'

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
          <a href={url} target="_blank" rel="noopener noreferrer nofollow" className="inline-block py-2 text-sm font-semibold underline decoration-bib decoration-2 underline-offset-4">
            {LINKS[kind]}
          </a>
        </li>
      ))}
    </ul>
  )
}

export function FieldCard({ field, showSocial, onFavorite }: { field: Discovered; showSocial: boolean; onFavorite: () => void }) {
  return (
    <article className="relative overflow-hidden rounded-2xl border border-line bg-surface">
      <Link to={`/cancha/${field.id}`} className="block">
        <FieldPhoto url={photosOf(field.photos_json)[0]} className="h-40 w-full" />
        <div className="space-y-1.5 p-4">
          {field.featured && (
            <p className="flex items-center gap-1.5 text-sm font-semibold text-ok">
              <Star aria-hidden className="size-4 fill-current" /> Destacada
            </p>
          )}
          <h3 className="text-2xl leading-none">{field.name}</h3>
          <p className="flex items-center gap-1.5 text-sm text-muted">
            <MapPin aria-hidden className="size-4 shrink-0" />
            {field.distance_km != null ? km(field.distance_km) : `${field.location}, ${field.city}`}
          </p>
          <p className="flex justify-between gap-3">
            <span className="text-muted">{label(SPORTS, field.sport)}</span>
            <strong className="tabular-nums">{money(field.price_per_hour)} por hora</strong>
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
        className="absolute top-3 right-3 grid size-11 place-items-center rounded-full bg-surface"
      >
        <Heart aria-hidden className={`size-5 ${field.is_favorite ? 'fill-bib text-bib' : ''}`} />
      </button>
    </article>
  )
}
