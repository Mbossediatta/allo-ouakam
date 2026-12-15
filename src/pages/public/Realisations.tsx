import { lazy, Suspense, useMemo } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { Check, List, MapPin, Map as MapIcon } from 'lucide-react'
import { RealisationCard } from '@/components/RealisationCard'
import { StaggerItem, StaggerList } from '@/components/motion'
import { PHOTOS } from '@/data/photos'
import { Button, EmptyState, ErrorState, PageHeader, PillSelect, Segmented, Skeleton } from '@/components/ui'
import { useQuartiers, useRealisations } from '@/data/queries'
import type { ProjectStatus } from '@/data/types'
import { useLang } from '@/hooks/useLang'

const MapView = lazy(() => import('@/components/MapView'))
const STATUS_COLOR: Record<ProjectStatus, string> = { done: '#1E7F4F', ongoing: '#B26A00', planned: '#1F5FAD' }
const STATUSES: ProjectStatus[] = ['done', 'ongoing', 'planned']

export default function Realisations() {
  const { t } = useTranslation()
  const { l } = useLang()
  const [params, setParams] = useSearchParams()
  const status = (params.get('statut') ?? '') as ProjectStatus | ''
  const quartier = params.get('quartier') ?? ''
  const view = params.get('vue') === 'carte' ? 'map' : 'list'
  const { data, isPending, isError, refetch } = useRealisations()
  const { data: quartiers } = useQuartiers()

  const set = (key: string, value: string) => {
    const next = new URLSearchParams(params)
    if (value) next.set(key, value)
    else next.delete(key)
    setParams(next, { replace: true })
  }

  const filtered = useMemo(
    () => data?.filter((r) => (!status || r.status === status) && (!quartier || r.quartierId === quartier)) ?? [],
    [data, status, quartier],
  )

  return (
    <div className="container-page flex flex-col gap-8">
      <PageHeader title={t('real.title')} intro={t('real.intro')} kicker={t('home.works.kicker')} listen photo={PHOTOS.citeAssemblee} />

      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div className="flex gap-2">
          <PillSelect label={t('real.filterQuartier')} icon={<MapPin className="size-5" />} value={quartier} onChange={(v) => set('quartier', v)}>
            <option value="">{t('real.allQuartiers')}</option>
            {quartiers?.map((q) => (
              <option key={q.id} value={q.id}>
                {q.name}
              </option>
            ))}
          </PillSelect>
          <PillSelect label={t('real.filterStatus')} icon={<Check className="size-5" />} value={status} onChange={(v) => set('statut', v)}>
            <option value="">{t('real.allStatuses')}</option>
            {STATUSES.map((st) => (
              <option key={st} value={st}>
                {t(`status.${st}`)}
              </option>
            ))}
          </PillSelect>
        </div>
        <Segmented
          label={t('real.view')}
          value={view}
          onChange={(v) => set('vue', v === 'map' ? 'carte' : '')}
          options={[
            { value: 'list', label: t('real.list'), icon: <List className="size-5" aria-hidden /> },
            { value: 'map', label: t('real.map'), icon: <MapIcon className="size-5" aria-hidden /> },
          ]}
        />
      </div>

      {isPending ? (
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3" role="status" aria-label={t('states.loading')}>
          {Array.from({ length: 6 }, (_, i) => (
            <div key={i} className="overflow-hidden rounded-card ring-1 ring-line">
              <Skeleton className="h-48 rounded-none" />
              <div className="flex flex-col gap-2 p-5">
                <Skeleton className="h-4 w-24" />
                <Skeleton className="h-5 w-4/5" />
                <Skeleton className="h-4 w-full" />
              </div>
            </div>
          ))}
        </div>
      ) : isError ? (
        <ErrorState onRetry={() => void refetch()} />
      ) : filtered.length === 0 ? (
        <EmptyState
          title={t('real.empty')}
          action={
            <Button variant="secondary" onClick={() => setParams({}, { replace: true })}>
              {t('real.resetFilters')}
            </Button>
          }
        />
      ) : (
        <>
          <p className="caption" aria-live="polite">
            {t('real.count', { count: filtered.length })}
          </p>
          {view === 'list' ? (
            <StaggerList key={status + quartier} className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {filtered.map((r) => (
                <StaggerItem key={r.id}>
                  <RealisationCard r={r} />
                </StaggerItem>
              ))}
            </StaggerList>
          ) : (
            <Suspense fallback={<Skeleton className="h-[420px] rounded-card" />}>
              <MapView
                label={t('real.map')}
                points={filtered.flatMap((r) =>
                  r.lat !== undefined && r.lng !== undefined
                    ? [{
                        id: r.id,
                        lat: r.lat,
                        lng: r.lng,
                        color: STATUS_COLOR[r.status],
                        label: l(r.title),
                        detail: t(`status.${r.status}`),
                        href: `/realisations/${r.id}`,
                        linkLabel: t('real.open'),
                      }]
                    : [],
                )}
              />
            </Suspense>
          )}
        </>
      )}
    </div>
  )
}
