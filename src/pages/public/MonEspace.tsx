import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { ChevronRight, CloudUpload, Languages, LogOut, MapPin, ShieldCheck } from 'lucide-react'
import { Card, EmptyState, PageHeader, PhoneVerify, Skeleton, cn } from '@/components/ui'
import { useMyAidRequests, useMyReports, useMyVotes, useQuartiers } from '@/data/queries'
import type { AidStatus, Report } from '@/data/types'
import { useLang } from '@/hooks/useLang'
import { formatDate, maskPhone } from '@/lib/format'
import { offlineQueue } from '@/lib/offlineQueue'
import { usePrefs } from '@/lib/prefs'
import { InstallInvite } from '@/components/InstallInvite'

const AID_STYLE: Record<AidStatus, string> = {
  received: 'bg-warning/10 text-warning',
  review: 'bg-info/10 text-info',
  accepted: 'bg-success/10 text-success',
  refused: 'bg-ink/5 text-ink-soft',
  delivered: 'bg-success text-white',
}

export default function MonEspace() {
  const { t, i18n } = useTranslation()
  const { lang, l } = useLang()
  const { verifiedPhone, setVerifiedPhone } = usePrefs()
  const reports = useMyReports(verifiedPhone)
  const votes = useMyVotes(verifiedPhone)
  const aids = useMyAidRequests(verifiedPhone)
  const { data: quartiers } = useQuartiers()
  const pending = offlineQueue.list().length
  // Les demandes viennent de la base de la mairie : leur état est toujours à jour.
  const myReports = reports.data ?? []
  const lastStep = (r: Report) => [...r.steps].reverse().find((s) => s.date)?.step ?? 'received'
  const resolved = myReports.filter((r) => lastStep(r) === 'resolved').length

  return (
    <div className="container-page flex flex-col gap-8 [&>*:not(.page-hero)]:max-w-3xl">
      <PageHeader title={t('me.title')} intro={verifiedPhone ? undefined : t('me.intro')} />

      {pending > 0 && (
        <p role="status" className="flex items-center gap-2 rounded-card bg-info/10 p-4 font-medium text-info">
          <CloudUpload className="size-5 shrink-0" aria-hidden />
          {t('me.pending', { count: pending })}
        </p>
      )}

      {!verifiedPhone ? (
        <div className="rounded-card bg-surface-alt p-4 md:p-6">
          <PhoneVerify />
        </div>
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="flex items-center gap-2 font-medium">
              <ShieldCheck className="size-5 text-success" aria-hidden />
              {maskPhone(verifiedPhone)}
            </p>
            <button
              type="button"
              onClick={() => setVerifiedPhone('')}
              className="inline-flex min-h-12 items-center gap-2 rounded-control px-3 text-ink-soft underline underline-offset-4"
            >
              <LogOut className="size-4" aria-hidden />
              {t('me.logout')}
            </button>
          </div>

          {/* Résumé en un coup d'œil */}
          <dl className="grid grid-cols-3 gap-3">
            {[
              [t('me.statRequests'), myReports.length],
              [t('me.statResolved'), resolved],
              [t('me.statVotes'), votes.data?.length ?? 0],
            ].map(([label, value]) => (
              <div key={label} className="flex flex-col-reverse gap-1 rounded-card bg-white p-4 ring-1 ring-line">
                <dt className="text-sm text-ink-soft">{label}</dt>
                <dd className="font-display text-2xl leading-none font-extrabold tabular-nums">{value}</dd>
              </div>
            ))}
          </dl>

          <section aria-labelledby="my-requests" className="flex flex-col gap-3">
            <div className="flex flex-col gap-1">
              <h2 id="my-requests" className="section-title">
                {t('me.requests')}
              </h2>
              <p className="caption">{t('me.thisPhone')}</p>
            </div>
            {reports.isPending ? (
              <Skeleton className="h-24 rounded-card" />
            ) : myReports.length ? (
              <ul className="row-list">
                {myReports.map((r) => {
                  const last = { step: lastStep(r) }
                  return (
                    <li key={r.trackingId}>
                      <Link
                        to={`/suivi/${r.trackingId}`}
                        className="row-link"
                      >
                        <span className="flex flex-1 flex-col">
                          <span className="font-semibold">{t(`report.types.${r.type}`)}</span>
                          <span className="caption">
                            {r.trackingId} · {formatDate(r.createdAt, lang)}
                          </span>
                        </span>
                        <span
                          className={cn(
                            'rounded-[4px] px-2 py-0.5 text-[0.8125rem] font-semibold',
                            last.step === 'resolved' ? 'bg-success/10 text-success' : 'bg-warning/10 text-warning',
                          )}
                        >
                          {t(`steps.${last.step}`)}
                        </span>
                        <ChevronRight className="size-5 text-ink-soft" aria-hidden />
                      </Link>
                    </li>
                  )
                })}
              </ul>
            ) : (
              <EmptyState
                title={t('me.noRequests')}
                action={
                  <Link to="/signaler" className="font-semibold text-primary underline underline-offset-4">
                    {t('nav.report')}
                  </Link>
                }
              />
            )}
          </section>

          <section aria-labelledby="my-aids" className="flex flex-col gap-3">
            <h2 id="my-aids" className="section-title">
              {t('aids.mine')}
            </h2>
            {aids.isPending ? (
              <Skeleton className="h-24 rounded-card" />
            ) : aids.data?.length ? (
              <ul className="flex flex-col gap-3">
                {aids.data.map((a) => (
                  <li key={a.reference} className="flex flex-col gap-2 rounded-card bg-white p-4 ring-1 ring-line">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <span className="flex min-w-0 flex-col">
                        <span className="font-semibold">{a.programTitle ? l(a.programTitle) : a.projectTitle}</span>
                        <span className="caption">
                          {a.reference} · {formatDate(a.createdAt, lang)}
                        </span>
                      </span>
                      <span className={cn('rounded-[4px] px-2 py-0.5 text-[0.8125rem] font-semibold', AID_STYLE[a.status])}>{t(`aids.status.${a.status}`)}</span>
                    </div>
                    {a.answer && (
                      <p className="rounded-control bg-sand p-3 text-[0.9375rem]">
                        <span className="font-semibold">{t('aids.answer')} : </span>
                        {a.answer}
                      </p>
                    )}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-ink-soft">
                {t('aids.noneMine')}{' '}
                <Link to="/services/aides" className="font-semibold text-primary underline underline-offset-4">
                  {t('aids.title')}
                </Link>
              </p>
            )}
          </section>

          <section aria-labelledby="my-votes" className="flex flex-col gap-3">
            <h2 id="my-votes" className="section-title">
              {t('me.votes')}
            </h2>
            {votes.data?.length ? (
              <ul className="row-list">
                {votes.data.map((p) => (
                  <li key={p.id} className="flex flex-col gap-0.5 py-4">
                    <span className="font-medium">{l(p.title)}</span>
                    <span className="caption flex items-center gap-1">
                      <MapPin className="size-3.5 text-primary" aria-hidden />
                      {quartiers?.find((q) => q.id === p.quartierId)?.name}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-ink-soft">
                {t('me.noVotes')}{' '}
                <Link to="/services/budget" className="font-semibold text-primary underline underline-offset-4">
                  {t('budget.title')}
                </Link>
              </p>
            )}
          </section>
        </>
      )}

      <section aria-labelledby="settings" className="flex flex-col gap-3">
        <h2 id="settings" className="section-title">
          {t('me.settings')}
        </h2>
        <Card className="divide-y divide-line">
          <div className="flex items-center gap-3 p-4">
            <Languages className="size-6 text-primary" aria-hidden />
            <span className="flex-1 font-medium">{t('common.language')}</span>
            <select
              value={lang}
              onChange={(e) => void i18n.changeLanguage(e.target.value)}
              className="h-12 rounded-control border border-line bg-surface px-3"
              aria-label={t('common.language')}
            >
              <option value="fr">Français</option>
              <option value="wo">Wolof</option>
            </select>
          </div>
          {/* Le mode agent relais est réservé aux agents : il s'active depuis l'espace mairie. */}
          <InstallInvite variant="row" />
          <Link to="/confidentialite" className="flex min-h-14 items-center gap-3 p-4 hover:bg-surface-alt">
            <ShieldCheck className="size-6 text-primary" aria-hidden />
            <span className="flex-1 font-medium">{t('pages.privacy.title')}</span>
            <ChevronRight className="size-5 text-ink-soft" aria-hidden />
          </Link>
        </Card>
      </section>
    </div>
  )
}
