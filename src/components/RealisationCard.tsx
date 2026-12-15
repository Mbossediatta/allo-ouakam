import { Link } from 'react-router-dom'
import { MapPin } from 'lucide-react'
import { Photo, StatusBadge } from '@/components/ui'
import { useQuartiers } from '@/data/queries'
import type { Realisation } from '@/data/types'
import { useLang } from '@/hooks/useLang'
import { formatDate } from '@/lib/format'

/** Carte d'un chantier : vignette, statut, quartier, titre, résumé, coût et date. */
export function RealisationCard({ r }: { r: Realisation }) {
  const { lang, l } = useLang()
  const { data: quartiers } = useQuartiers()
  const quartier = quartiers?.find((q) => q.id === r.quartierId)?.name ?? ''

  return (
    <article
      className="group relative flex h-full flex-col overflow-hidden rounded-card bg-white ring-1 ring-line transition-all duration-300 hover:-translate-y-0.5 hover:shadow-card"
    >
      <div className="relative overflow-hidden">
        <div className="transition-transform duration-700 ease-out group-hover:scale-105">
          <Photo category={r.category} src={r.photo} alt="" className="h-36" />
        </div>
        <StatusBadge status={r.status} solid className="absolute top-3 left-3" />
      </div>
      <div className="flex flex-1 flex-col gap-1.5 p-4">
        <p className="flex items-center gap-1.5 text-sm text-ink-soft">
          <MapPin className="size-4 text-primary" aria-hidden />
          {quartier}
        </p>
        <h3 className="font-display text-base leading-6 font-bold">{l(r.title)}</h3>
        <p className="line-clamp-2 text-sm text-ink-soft">{l(r.summary)}</p>
        <div className="mt-auto flex items-center justify-between border-t border-line pt-3">
          <span className="text-sm font-medium">{(r.partners ?? []).slice(0, 1).join('')}</span>
          <span className="text-sm text-ink-soft capitalize">{formatDate(r.date, lang, { month: 'short', year: 'numeric' })}</span>
        </div>
      </div>
      <Link
        to={`/realisations/${r.id}`}
        aria-label={l(r.title)}
        className="absolute inset-0 z-10 rounded-card"
      />
    </article>
  )
}
