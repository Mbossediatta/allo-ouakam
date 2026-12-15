import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { ChevronRight, CloudUpload, HandHelping, Languages, LogOut, ShieldCheck } from 'lucide-react'
import { Card, EmptyState, PageHeader, PhoneVerify, Skeleton, cn } from '@/components/ui'
import { useMyReports, useMyVotes } from '@/data/queries'
import { useLang } from '@/hooks/useLang'
import { formatDate, maskPhone } from '@/lib/format'
import { offlineQueue } from '@/lib/offlineQueue'
import { usePrefs } from '@/lib/prefs'

export default function MonEspace() {
  const { t, i18n } = useTranslation()
  const { lang, l } = useLang()
  const { verifiedPhone, setVerifiedPhone, relayMode, setRelayMode } = usePrefs()
  const reports = useMyReports(verifiedPhone)
  const votes = useMyVotes(verifiedPhone)
  const pending = offlineQueue.list().length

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

          <section aria-labelledby="my-requests" className="flex flex-col gap-3">
            <h2 id="my-requests" className="section-title">
              {t('me.requests')}
            </h2>
            {reports.isPending ? (
              <Skeleton className="h-24 rounded-card" />
            ) : reports.data?.length ? (
              <ul className="row-list">
                {reports.data.map((r) => {
                  const last = [...r.steps].reverse().find((s) => s.date)!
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

          <section aria-labelledby="my-votes" className="flex flex-col gap-3">
            <h2 id="my-votes" className="section-title">
              {t('me.votes')}
            </h2>
            {votes.data?.length ? (
              <ul className="row-list">
                {votes.data.map((p) => (
                  <li key={p.id} className="py-4 font-medium">
                    {l(p.title)}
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
          <label className="flex cursor-pointer items-center gap-3 p-4">
            <HandHelping className="size-6 shrink-0 text-primary" aria-hidden />
            <span className="flex flex-1 flex-col">
              <span className="font-medium">{t('me.relay')}</span>
              <span className="caption">{t('me.relayHelp')}</span>
            </span>
            <input
              type="checkbox"
              role="switch"
              checked={relayMode}
              onChange={(e) => setRelayMode(e.target.checked)}
              className="size-6 accent-primary"
            />
          </label>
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
