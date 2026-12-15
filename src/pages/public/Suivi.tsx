import { MAIRIE_WHATSAPP, waLink } from '@/lib/whatsapp'
import { useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { Check, MessageCircle, Search } from 'lucide-react'
import { Button, EmptyState, ErrorState, PageHeader, Photo, Skeleton, TextField, cn } from '@/components/ui'
import { useReport } from '@/data/queries'
import type { Report } from '@/data/types'
import { useLang } from '@/hooks/useLang'
import { formatDate } from '@/lib/format'

export default function Suivi() {
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const { t } = useTranslation()
  const [input, setInput] = useState(id)
  const [formError, setFormError] = useState('')
  const report = useReport(id)

  return (
    <div className="container-page flex flex-col gap-8 [&>*:not(.page-hero)]:max-w-2xl">
      <PageHeader title={t('track.title')} back />

      {id &&
        (report.isPending ? (
          <div className="flex flex-col gap-3" role="status" aria-label={t('states.loading')}>
            <Skeleton className="h-40 rounded-card" />
            <Skeleton className="h-48 rounded-card" />
          </div>
        ) : report.isError ? (
          report.error.message === 'not-found' ? (
            <EmptyState title={t('track.notFound')} />
          ) : (
            <ErrorState onRetry={() => void report.refetch()} />
          )
        ) : (
          <ReportTimeline report={report.data} />
        ))}

      <form
        className="flex flex-col gap-3 md:flex-row md:items-start"
        onSubmit={(e) => {
          e.preventDefault()
          const v = input.trim().toUpperCase().replace(/^#/, '')
          if (!v) return setFormError(t('errors.required'))
          setFormError('')
          navigate(`/suivi/${v}`, { replace: !!id })
        }}
        noValidate
      >
        <div className="flex-1">
          <TextField
            label={t('track.label')}
            placeholder="OUK-2026-1457"
            autoCapitalize="characters"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            help={t('track.demo')}
            error={formError}
          />
        </div>
        <Button type="submit" variant={id ? 'secondary' : 'primary'} block icon={<Search className="size-5" aria-hidden />} className="md:mt-8">
          {t('track.search')}
        </Button>
      </form>
    </div>
  )
}

function ReportTimeline({ report }: { report: Report }) {
  const { t } = useTranslation()
  const { lang } = useLang()
  const current = [...report.steps].reverse().find((s) => s.date)!
  const resolved = current.step === 'resolved'
  // Écrire à la mairie, numéro de suivi compris : l'agent qui répond retrouve la demande.
  const whatsapp = waLink(MAIRIE_WHATSAPP, t('track.notifyText', { id: report.trackingId }))
  const when = (iso: string) =>
    `${formatDate(iso, lang, { day: '2-digit', month: '2-digit', year: 'numeric' })} ${t('track.at')} ${formatDate(iso, lang, { hour: '2-digit', minute: '2-digit' })}`

  return (
    <div className="flex flex-col gap-5">
      <section className="flex flex-col gap-2 border-l-4 border-success pl-4">
        <p className="caption">
          {t('track.label')} <span className="font-mono font-semibold text-ink">{report.trackingId}</span>
        </p>
        <p className="font-display text-xl font-semibold text-success">{t(`steps.${current.step}`)}</p>
        <p>{t(`track.statusText.${current.step}`)}</p>
      </section>

      <ol className="flex flex-col px-1">
        {report.steps.map((s, i) => {
          const done = !!s.date
          const next = report.steps[i + 1]
          return (
            <li key={s.step} className="relative flex gap-4 pb-5 last:pb-0">
              {next && (
                <span className={cn('absolute top-8 left-[13px] h-[calc(100%-2rem)] w-0.5', next.date ? 'bg-success' : 'bg-line')} aria-hidden />
              )}
              <span
                className={cn(
                  'grid size-7 shrink-0 place-items-center rounded-full',
                  done ? 'bg-success text-white' : 'border-2 border-line bg-surface-alt',
                )}
                aria-hidden
              >
                {done ? <Check className="size-4" strokeWidth={3} /> : <span className="size-2 rounded-full bg-ink-soft/50" />}
              </span>
              <div>
                <p className="text-lg font-semibold">{t(`steps.${s.step}`)}</p>
                <p className="text-ink-soft">{s.date ? when(s.date) : `${t('track.waiting')}…`}</p>
              </div>
            </li>
          )
        })}
      </ol>

      {resolved && (
        <section className="flex flex-col gap-2 border-t border-line pt-4">
          <h2 className="font-display text-lg font-semibold">{t('track.resolutionPhotos')}</h2>
          <Photo category={report.type === 'eclairage' ? 'eclairage' : 'route'} alt={t('track.finalPhoto')} className="rounded-card" />
        </section>
      )}

      <a
        href={whatsapp}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-control border-2 border-success bg-surface px-5 text-center font-semibold text-success transition-colors duration-150 hover:bg-success/5"
      >
        <MessageCircle className="size-5 shrink-0" aria-hidden />
        {t('track.notify')}
      </a>
    </div>
  )
}
