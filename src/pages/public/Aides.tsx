import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { ArrowRight, CalendarClock, FileText, HandCoins, Search } from 'lucide-react'
import { ButtonLink, EmptyState, ErrorState, ListSkeleton, PageHeader } from '@/components/ui'
import { StaggerItem, StaggerList } from '@/components/motion'
import { PHOTOS } from '@/data/photos'
import { useAids } from '@/data/queries'
import { useLang } from '@/hooks/useLang'
import { formatDate, formatFCFA } from '@/lib/format'

/** Aides publiées par la mairie (Tabaski, rentrée…) et demande libre de financement. */
export default function Aides() {
  const { t } = useTranslation()
  const { lang, l } = useLang()
  const aids = useAids()

  return (
    <div className="container-page flex flex-col gap-10">
      <PageHeader title={t('aids.title')} intro={t('aids.intro')} back listen photo={PHOTOS.pirogues} />

      <section aria-labelledby="aids-open" className="flex flex-col gap-5">
        <h2 id="aids-open" className="section-title">
          {t('aids.open')}
        </h2>
        {aids.isPending ? (
          <ListSkeleton label={t('states.loading')} />
        ) : aids.isError ? (
          <ErrorState onRetry={() => void aids.refetch()} />
        ) : aids.data.length === 0 ? (
          <EmptyState title={t('aids.noneOpen')} text={t('aids.noneOpenText')} />
        ) : (
          <StaggerList className="grid gap-4 md:grid-cols-2 lg:gap-6">
            {aids.data.map((p) => (
              <StaggerItem key={p.id}>
                <article className="flex h-full flex-col gap-3 rounded-card bg-white p-6 ring-1 ring-line transition-shadow duration-300 hover:shadow-float">
                  <p className="w-fit rounded-full bg-primary-soft px-3 py-1 text-xs font-bold tracking-[0.06em] text-primary uppercase">
                    {t(`aids.kinds.${p.kind}`)}
                  </p>
                  <h3 className="font-display text-xl leading-7 font-bold">{l(p.title)}</h3>
                  <p className="whitespace-pre-line text-ink-soft">{l(p.description)}</p>
                  {p.amount != null && <p className="font-semibold">{t('aids.amount', { amount: formatFCFA(p.amount, lang) })}</p>}
                  {l(p.documents) && (
                    <div className="rounded-control bg-sand p-4">
                      <p className="flex items-center gap-2 text-sm font-bold">
                        <FileText className="size-4 text-primary" aria-hidden />
                        {t('aids.documents')}
                      </p>
                      <p className="mt-1 whitespace-pre-line text-sm">{l(p.documents)}</p>
                    </div>
                  )}
                  <div className="mt-auto flex flex-wrap items-center justify-between gap-4 border-t border-line pt-4">
                    <p className="flex items-center gap-2 text-sm font-medium">
                      <CalendarClock className="size-4 text-primary" aria-hidden />
                      {t('aids.deadline', { date: formatDate(p.deadline, lang, { day: 'numeric', month: 'long' }) })}
                    </p>
                    <ButtonLink to={`/services/aides/demande/${p.id}`} icon={<ArrowRight className="size-4" aria-hidden />} className="flex-row-reverse">
                      {t('aids.apply')}
                    </ButtonLink>
                  </div>
                </article>
              </StaggerItem>
            ))}
          </StaggerList>
        )}
      </section>

      <section aria-labelledby="aids-free" className="grid items-center gap-5 overflow-hidden rounded-2xl bg-night p-6 text-white lg:grid-cols-[auto_1fr_auto] lg:p-8">
        <span className="grid size-14 place-items-center rounded-full bg-primary" aria-hidden>
          <HandCoins className="size-7" />
        </span>
        <div>
          <h2 id="aids-free" className="font-display text-xl font-bold">
            {t('aids.free.title')}
          </h2>
          <p className="mt-2 max-w-2xl text-white/75">{t('aids.free.text')}</p>
        </div>
        <Link
          to="/services/aides/demande"
          className="inline-flex min-h-12 w-fit items-center gap-2 rounded-full bg-white px-6 font-bold text-night transition-colors hover:bg-primary hover:text-white"
        >
          {t('aids.free.cta')}
          <ArrowRight className="size-4" aria-hidden />
        </Link>
      </section>

      <p className="flex flex-wrap items-center gap-2 text-ink-soft">
        <Search className="size-4" aria-hidden />
        {t('aids.follow')}{' '}
        <Link to="/mon-espace" className="font-semibold text-primary underline underline-offset-4">
          {t('aids.followLink')}
        </Link>
      </p>
    </div>
  )
}
