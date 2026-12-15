import { lazy, Suspense, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Construction, HeartPulse, School, Store } from 'lucide-react'
import { Chip, ErrorState, PageHeader, Skeleton } from '@/components/ui'
import { useFacilities, useQuartierStats, useQuartiers } from '@/data/queries'
import { PHOTOS } from '@/data/photos'
import type { Facility } from '@/data/types'
import { useLang } from '@/hooks/useLang'
import { formatNumber } from '@/lib/format'

const MapView = lazy(() => import('@/components/MapView'))

const KINDS: { kind: Facility['kind']; icon: typeof School; color: string }[] = [
  { kind: 'ecole', icon: School, color: '#1F5FAD' },
  { kind: 'sante', icon: HeartPulse, color: '#C8102E' },
  { kind: 'marche', icon: Store, color: '#1E7F4F' },
  { kind: 'chantier', icon: Construction, color: '#B26A00' },
]

export default function Chiffres() {
  const { t } = useTranslation()
  const { lang } = useLang()
  const [active, setActive] = useState<Facility['kind'][]>(KINDS.map((k) => k.kind))
  const facilities = useFacilities()
  const stats = useQuartierStats()
  const { data: quartiers } = useQuartiers()

  const toggle = (k: Facility['kind']) =>
    setActive((a) => (a.includes(k) ? a.filter((x) => x !== k) : [...a, k]))

  return (
    <div className="container-page flex flex-col gap-8">
      <PageHeader title={t('figures.title')} intro={t('figures.intro')} back photo={PHOTOS.citeAssemblee} />

      <div role="group" aria-label={t('figures.filter')} className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 md:mx-0 md:flex-wrap md:px-0">
        {KINDS.map(({ kind, icon: Icon, color }) => (
          <Chip key={kind} active={active.includes(kind)} onClick={() => toggle(kind)}>
            <Icon className="size-5" style={{ color }} aria-hidden />
            {t(`figures.kinds.${kind}`)}
          </Chip>
        ))}
      </div>

      {facilities.isError ? (
        <ErrorState onRetry={() => void facilities.refetch()} />
      ) : (
        <Suspense fallback={<Skeleton className="h-[420px] rounded-card" />}>
          {facilities.data ? (
            <MapView
              label={t('figures.title')}
              points={facilities.data
                .filter((f) => active.includes(f.kind))
                .map((f) => ({
                  id: f.id,
                  lat: f.lat,
                  lng: f.lng,
                  color: KINDS.find((k) => k.kind === f.kind)!.color,
                  label: f.name,
                  detail: t(`figures.kinds.${f.kind}`),
                }))}
            />
          ) : (
            <Skeleton className="h-[420px] rounded-card" />
          )}
        </Suspense>
      )}

      <section aria-labelledby="quartiers-title" className="flex flex-col gap-4">
        <h2 id="quartiers-title" className="section-title">
          {t('figures.byQuartier')}
        </h2>
        {/* Tableau sur ordinateur, cartes sur mobile */}
        <ul className="row-list md:hidden">
          {quartiers?.map((q) => {
            const st = stats.data?.[q.id]
            return (
              <li key={q.id} className="flex items-baseline justify-between gap-4 py-3">
                <span className="flex flex-col">
                  <span className="font-semibold">{q.name}</span>
                  {st ? (
                    <span className="caption">
                      {st.ecoles} {t('figures.cols.ecoles').toLowerCase()} · {st.sante} {t('figures.cols.santeShort')}
                    </span>
                  ) : (
                    <Skeleton className="mt-1 h-4 w-32" />
                  )}
                </span>
                <span className="text-right">
                  <span className="block font-display text-lg font-semibold tabular-nums text-primary">{st ? formatNumber(st.population, lang) : '…'}</span>
                  <span className="caption">{t('figures.cols.population').toLowerCase()}</span>
                </span>
              </li>
            )
          })}
        </ul>
        <div className="hidden overflow-x-auto rounded-card border border-line md:block">
          <table className="w-full text-left">
            <thead className="bg-surface-alt">
              <tr>
                <th scope="col" className="p-4 font-semibold">{t('real.quartier')}</th>
                <th scope="col" className="p-4 text-right font-semibold">{t('figures.cols.population')}</th>
                <th scope="col" className="p-4 text-right font-semibold">{t('figures.cols.ecoles')}</th>
                <th scope="col" className="p-4 text-right font-semibold">{t('figures.cols.sante')}</th>
              </tr>
            </thead>
            <tbody>
              {quartiers?.map((q) => {
                const s = stats.data?.[q.id]
                return (
                  <tr key={q.id} className="border-t border-line">
                    <th scope="row" className="p-4 font-medium">{q.name}</th>
                    <td className="p-4 text-right font-semibold tabular-nums text-primary">{s ? formatNumber(s.population, lang) : '…'}</td>
                    <td className="p-4 text-right">{s?.ecoles ?? '…'}</td>
                    <td className="p-4 text-right">{s?.sante ?? '…'}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
        <p className="caption">{t('figures.source')}</p>
      </section>
    </div>
  )
}
