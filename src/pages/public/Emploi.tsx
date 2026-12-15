import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Phone } from 'lucide-react'
import { ErrorState, ListSkeleton, PageHeader, Segmented } from '@/components/ui'
import { PHOTOS } from '@/data/photos'
import { useArtisans, useJobs, useQuartiers } from '@/data/queries'
import { useLang } from '@/hooks/useLang'
import { formatDate } from '@/lib/format'

export default function Emploi() {
  const { t } = useTranslation()
  const { lang, l } = useLang()
  const [tab, setTab] = useState<'offers' | 'directory'>('offers')
  const jobs = useJobs()
  const artisans = useArtisans()
  const { data: quartiers } = useQuartiers()
  const qName = (id: string) => quartiers?.find((q) => q.id === id)?.name ?? ''
  const contactHref = (c: string) => (c.includes('@') ? `mailto:${c}` : `tel:${c.replace(/\s/g, '')}`)

  return (
    <div className="container-page flex flex-col gap-8">
      <PageHeader title={t('jobs.title')} intro={t('jobs.intro')} back listen photo={PHOTOS.pecheurs} />
      <Segmented
        label={t('jobs.title')}
        value={tab}
        onChange={setTab}
        options={[
          { value: 'offers', label: t('jobs.offers') },
          { value: 'directory', label: t('jobs.directory') },
        ]}
      />

      {tab === 'offers' ? (
        jobs.isPending ? (
          <ListSkeleton label={t('states.loading')} />
        ) : jobs.isError ? (
          <ErrorState onRetry={() => void jobs.refetch()} />
        ) : (
          <ul className="grid gap-4 md:grid-cols-2 lg:gap-6">
            {jobs.data.map((j) => (
              <li key={j.id} className="flex flex-col gap-2 rounded-card bg-white p-6 ring-1 ring-line transition-shadow duration-300 hover:shadow-float">
                <p className="w-fit rounded-full bg-primary-soft px-3 py-1 text-xs font-bold tracking-[0.06em] text-primary uppercase">{t(`jobs.kinds.${j.kind}`)}</p>
                <h2 className="mt-2 font-display text-lg leading-6 font-bold">{j.title}</h2>
                <p className="text-[0.9375rem] text-ink-soft">
                  {j.organisation} · {qName(j.quartierId)}
                </p>
                <div className="mt-auto flex flex-wrap items-center justify-between gap-4 border-t border-line pt-4">
                  <p className="text-sm font-medium">{t('jobs.deadline', { date: formatDate(j.deadline, lang, { day: 'numeric', month: 'long' }) })}</p>
                  <a
                    href={contactHref(j.contact)}
                    className="inline-flex min-h-11 items-center gap-2 rounded-full bg-primary px-5 font-bold text-white transition-colors duration-150 hover:bg-primary-dark"
                  >
                    {j.kind === 'formation' ? t('jobs.register') : t('jobs.apply')}
                  </a>
                </div>
              </li>
            ))}
          </ul>
        )
      ) : artisans.isPending ? (
        <ListSkeleton label={t('states.loading')} />
      ) : artisans.isError ? (
        <ErrorState onRetry={() => void artisans.refetch()} />
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {artisans.data.map((a) => (
            <li key={a.id} className="flex items-center gap-4 rounded-card bg-white p-5 ring-1 ring-line">
              <span className="grid size-12 shrink-0 place-items-center rounded-full bg-sand font-display font-bold text-primary" aria-hidden>
                {a.name.split(' ').map((w) => w[0]).slice(0, 2).join('')}
              </span>
              <div className="flex min-w-0 flex-1 flex-col">
                <span className="font-display font-bold">{a.name}</span>
                <span className="text-[0.9375rem] text-ink-soft">
                  {l(a.trade)} · {qName(a.quartierId)}
                </span>
              </div>
              <a
                href={`tel:${a.phone}`}
                className="inline-flex min-h-11 shrink-0 items-center gap-2 rounded-full bg-sand px-4 font-semibold transition-colors duration-150 hover:bg-primary hover:text-white"
                aria-label={t('jobs.call', { name: a.name })}
              >
                <Phone className="size-4 text-primary" aria-hidden />
                {t('jobs.callShort')}
              </a>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
