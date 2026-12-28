import { must, useData } from '../lib/data'
import { db } from '../lib/supabase'

/** Publicidad. El servidor decide si se muestra (interruptor global, membresía del anfitrión). */
export function Banners({ placement, fieldId }: { placement: 'feed' | 'field'; fieldId?: string }) {
  const banners = useData(`banners:${placement}:${fieldId}`, () => must(db.rpc('visible_banners', { p_placement: placement, p_field: fieldId })))
  if (!banners.data?.length) return null
  return (
    <aside aria-label="Publicidad" className="-mx-5 flex snap-x gap-3 overflow-x-auto px-5 pb-1">
      {banners.data.map((banner) => (
        <a key={banner.id} href={banner.redirect_url} target="_blank" rel="noopener noreferrer sponsored" className="relative w-72 shrink-0 snap-start overflow-hidden rounded-2xl border border-line">
          <img src={banner.image_url} alt={banner.title || 'Anuncio'} loading="lazy" className="h-28 w-full object-cover" />
          <span className="absolute top-2 left-2 rounded-md bg-surface px-1.5 text-xs text-ink">Publicidad</span>
        </a>
      ))}
    </aside>
  )
}
