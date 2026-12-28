import 'leaflet/dist/leaflet.css'
import L from 'leaflet'
import { useEffect, useRef } from 'react'

export interface MapPoint {
  id: string
  name: string
  lat: number
  lng: number
}

/** Mapa de OpenStreetMap. Se importa con lazy(): Leaflet solo se descarga al abrirlo. */
export default function FieldMap({ points = [], me, onSelect, pick, onPick, className = 'h-80' }: {
  points?: MapPoint[]
  me?: { lat: number; lng: number } | null
  onSelect?: (id: string) => void
  /** Modo "marcar en el mapa": posición elegida. */
  pick?: { lat: number; lng: number } | null
  onPick?: (position: { lat: number; lng: number }) => void
  className?: string
}) {
  const box = useRef<HTMLDivElement>(null)
  const map = useRef<L.Map>(null)
  const layer = useRef<L.LayerGroup>(null)
  const callbacks = useRef({ onSelect, onPick })
  callbacks.current = { onSelect, onPick }

  useEffect(() => {
    const instance = L.map(box.current!, { zoomControl: false }).setView([-0.18, -78.47], 12)
    L.control.zoom({ position: 'bottomright' }).addTo(instance)
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
      referrerPolicy: 'strict-origin-when-cross-origin',
    }).addTo(instance)
    instance.on('click', (event) => callbacks.current.onPick?.({ lat: event.latlng.lat, lng: event.latlng.lng }))
    layer.current = L.layerGroup().addTo(instance)
    map.current = instance
    return () => void instance.stop().remove()
  }, [])

  const key = JSON.stringify([points.map((point) => point.id), me, pick])
  useEffect(() => {
    const group = layer.current!.clearLayers()
    const spots: L.LatLngExpression[] = []
    if (me) {
      L.circleMarker(me, { radius: 8, color: '#fff', weight: 3, fillColor: '#22d3ee', fillOpacity: 1 }).bindTooltip('Tú').addTo(group)
      spots.push(me)
    }
    for (const point of points) {
      const tag = document.createElement('span')
      tag.textContent = point.name // textContent: el nombre lo escribe un usuario
      L.circleMarker(point, { radius: 11, color: '#fff', weight: 3, fillColor: '#10b981', fillOpacity: 1 })
        .bindTooltip(tag)
        .on('click', () => callbacks.current.onSelect?.(point.id))
        .addTo(group)
      spots.push(point)
    }
    if (pick) {
      L.circleMarker(pick, { radius: 12, color: '#fff', weight: 3, fillColor: '#10b981', fillOpacity: 1 }).addTo(group)
      spots.push(pick)
    }
    if (spots.length === 1) map.current!.setView(spots[0], Math.max(15, map.current!.getZoom()), { animate: false })
    else if (spots.length) map.current!.fitBounds(L.latLngBounds(spots), { padding: [36, 36], maxZoom: 15, animate: false })
  }, [key])

  return <div ref={box} role="application" aria-label="Mapa" className={`w-full overflow-hidden rounded-2xl border border-line ${className}`} />
}
