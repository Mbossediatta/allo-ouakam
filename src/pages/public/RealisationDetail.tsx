import { lazy, Suspense } from 'react'
import { useParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { Share2 } from 'lucide-react'
import { BeforeAfter, ButtonLink, EmptyState, ErrorState, PageHeader, Photo, Skeleton, StatusBadge } from '@/components/ui'
import { useQuartiers, useRealisation } from '@/data/queries'
import { useLang } from '@/hooks/useLang'
import { formatDate } from '@/lib/format'
import { fileUrl, shareUrl } from '@/data/http'

const MapView = lazy(() => import('@/components/MapView'))

export default function RealisationDetail() {
  const { id = '' } = useParams()
  const { t } = useTranslation()
  const { lang, l } = useLang()
  const { data: r, isPending, isError, error, refetch } = useRealisation(id)
  const { data: quartiers } = useQuartiers()

  if (isPending)
    return (
      <div className="container-page flex flex-col gap-4 py-6" role="status" aria-label={t('states.loading')}>
        <Skeleton className="h-9 w-3/4" />
        <Skeleton className="aspect-video w-full rounded-card" />
        <Skeleton className="h-32 w-full rounded-card" />
      </div>
    )
  if (isError)
    return error.message === 'not-found' ? (
      <div className="container-page">
        <EmptyState
          title={t('states.notFound')}
          action={<ButtonLink to="/realisations">{t('real.backToList')}</ButtonLink>}
        />
      </div>
    ) : (
      <ErrorState onRetry={() => void refetch()} />
    )

  const quartier = quartiers?.find((q) => q.id === r.quartierId)?.name ?? ''
  const shareText = `${l(r.title)} — ${t('common.mairie')}\n${shareUrl('realisations', r.id)}`

  return (
    <article className="container-page flex flex-col gap-8">
      <PageHeader title={l(r.title)} back listen titleOnMobile>
        <StatusBadge status={r.status} className="w-fit" />
      </PageHeader>

      <div className="grid gap-8 lg:grid-cols-[3fr_2fr]">
        <div className="flex flex-col gap-6">
          {/* Avant / après seulement avec deux vraies photos : jamais une illustration présentée comme « avant ». */}
          {r.video ? (
            <figure className="flex flex-col gap-1.5">
              {/* preload="none" : rien n'est téléchargé tant que l'habitant n'appuie pas sur lecture (forfaits mobiles). */}
              <video
                controls
                playsInline
                preload="none"
                poster={fileUrl(r.photo)}
                src={fileUrl(r.video)}
                aria-label={l(r.title)}
                className="aspect-video w-full rounded-card bg-black object-contain"
              />
              {r.videoCredit && <figcaption className="text-xs text-ink-soft">{r.videoCredit}</figcaption>}
            </figure>
          ) : r.photo && r.photoBefore ? (
            <BeforeAfter category={r.category} title={l(r.title)} before={r.photoBefore} after={r.photo} />
          ) : (
            <Photo category={r.category} src={r.photo} alt={l(r.title)} className="rounded-card" />
          )}
          <p className="text-lg">{l(r.summary)}</p>
        </div>

        <div className="flex flex-col gap-4">
          {/* Panneau de chantier : les informations officielles, en tableau. */}
          <section aria-label={t('real.sheet')} className="border-t-4 border-primary">
            <dl className="row-list border-t-0">
              {[
                [t('real.quartier'), quartier],
                [r.status === 'done' ? t('real.dateDone') : t('real.dateExpected'), formatDate(r.date, lang, { dateStyle: 'long' })],
                [t('real.partners'), r.partners.join(', ')],
              ].map(([label, value]) => (
                <div key={label} className="grid grid-cols-[8rem_1fr] gap-4 py-3">
                  <dt className="text-ink-soft">{label}</dt>
                  <dd className="font-medium">{value}</dd>
                </div>
              ))}
            </dl>
          </section>
          {r.lat !== undefined && r.lng !== undefined && (
            <Suspense fallback={<Skeleton className="h-56 rounded-card" />}>
              <MapView
                label={t('real.onMap')}
                center={[r.lat, r.lng]}
                zoom={16}
                className="h-56"
                points={[{ id: r.id, lat: r.lat, lng: r.lng, color: '#C8102E', label: l(r.title) }]}
              />
            </Suspense>
          )}
          <a
            href={`https://wa.me/?text=${encodeURIComponent(shareText)}`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-control border-2 border-success px-5 font-semibold text-success transition-colors duration-150 hover:bg-success/5"
          >
            <Share2 className="size-5" aria-hidden />
            {t('real.share')}
          </a>
        </div>
      </div>
    </article>
  )
}
