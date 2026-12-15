import { CircleMarker, MapContainer, Popup, TileLayer } from 'react-leaflet'
import 'leaflet/dist/leaflet.css'
import { OUAKAM_CENTER } from '@/data/mock'

export interface MapPoint {
  id: string
  lat: number
  lng: number
  color: string
  label: string
  href?: string
  linkLabel?: string
  detail?: string
}

/** Carte Leaflet + OpenStreetMap, chargée à la demande (import dynamique). */
export default function MapView({
  points,
  center = OUAKAM_CENTER,
  zoom = 15,
  label,
  className = 'h-[420px]',
}: {
  points: MapPoint[]
  center?: [number, number]
  zoom?: number
  label: string
  className?: string
}) {
  return (
    <div role="region" aria-label={label} className={className}>
      <MapContainer center={center} zoom={zoom} scrollWheelZoom={false} className="size-full">
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        {points.map((p) => (
          <CircleMarker
            key={p.id}
            center={[p.lat, p.lng]}
            radius={10}
            pathOptions={{ color: '#fff', weight: 2, fillColor: p.color, fillOpacity: 1 }}
          >
            <Popup>
              <strong>{p.label}</strong>
              {p.detail && <div>{p.detail}</div>}
              {p.href && (
                <div>
                  <a href={p.href}>{p.linkLabel ?? "→"}</a>
                </div>
              )}
            </Popup>
          </CircleMarker>
        ))}
      </MapContainer>
    </div>
  )
}
