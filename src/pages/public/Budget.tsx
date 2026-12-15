import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { CircleCheck } from 'lucide-react'
import { Button, ErrorState, PageHeader, PhoneVerify, SelectField, Skeleton } from '@/components/ui'
import { api } from '@/data/api'
import { PHOTOS } from '@/data/photos'
import { useBudget, useMyVotes, useQuartiers } from '@/data/queries'
import { useLang } from '@/hooks/useLang'
import { formatDate, formatNumber } from '@/lib/format'
import { usePrefs } from '@/lib/prefs'
import { PageAside } from '@/components/ui/PageAside'

export default function Budget() {
  const { t } = useTranslation()
  const { lang, l } = useLang()
  const { verifiedPhone } = usePrefs()
  const qc = useQueryClient()
  const { data: quartiers } = useQuartiers()
  const [quartier, setQuartier] = useState('')
  const q = quartier || quartiers?.[0]?.id || ''
  const budget = useBudget(q)
  const myVotes = useMyVotes(verifiedPhone)
  const [selected, setSelected] = useState('')
  const [voteError, setVoteError] = useState('')

  const votedHere = myVotes.data?.find((p) => p.quartierId === q)
  const vote = useMutation({
    mutationFn: (projectId: string) => api.vote(verifiedPhone, projectId),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['budget', q] })
      void qc.invalidateQueries({ queryKey: ['myVotes'] })
    },
    onError: (e) => setVoteError(e.message === 'already-voted' ? t('budget.alreadyVoted') : t('states.errorText')),
  })

  const total = budget.data?.projects.reduce((s, p) => s + p.votes, 0) ?? 0

  return (
    <div className="container-page flex flex-col gap-8">
      <PageHeader title={t('budget.title')} intro={t('budget.intro')} back listen photo={PHOTOS.terrain} />
      <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_19rem] lg:gap-14">
      <div className="flex min-w-0 max-w-3xl flex-col gap-8">

      <div className="md:w-72">
        <SelectField
          label={t('budget.myQuartier')}
          value={q}
          onChange={(e) => {
            setQuartier(e.target.value)
            setSelected('')
            setVoteError('')
          }}
        >
          {quartiers?.map((x) => (
            <option key={x.id} value={x.id}>
              {x.name}
            </option>
          ))}
        </SelectField>
      </div>

      {budget.isPending ? (
        <Skeleton className="h-80 rounded-card" />
      ) : budget.isError ? (
        <ErrorState onRetry={() => void budget.refetch()} />
      ) : (
        <>
          <dl className="grid grid-cols-2 border-y border-line">
            <div className="flex flex-col py-4">
              <dt className="text-sm text-ink-soft">{t('budget.projectsCount')}</dt>
              <dd className="font-display text-xl font-semibold text-primary tabular-nums">{budget.data.projects.length}</dd>
            </div>
            <div className="flex flex-col border-l border-line py-4 pl-4">
              <dt className="text-sm text-ink-soft">{t('budget.closes')}</dt>
              <dd className="font-display text-xl font-semibold">
                {budget.data.campaign.endsAt
                  ? formatDate(budget.data.campaign.endsAt, lang, { day: 'numeric', month: 'short' })
                  : t('budget.datePending')}
              </dd>
            </div>
          </dl>

          {budget.data.projects.length === 0 ? (
            <p role="status" className="rounded-card bg-sand p-5 text-sm text-ink-soft">{t('budget.noProjects')}</p>
          ) : (
          <>
          <fieldset className="flex flex-col gap-4">
            <legend className="mb-2 flex w-full items-baseline justify-between gap-2">
              <span className="section-title">{t('budget.projects')}</span>
              <span className="caption">{t('budget.live')}</span>
            </legend>
            {budget.data.projects.map((p) => {
              const pct = total ? Math.round((p.votes / total) * 100) : 0
              const mine = votedHere?.id === p.id
              const choosable = !!verifiedPhone && !votedHere
              return (
                <label
                  key={p.id}
                  className={`flex flex-col gap-4 rounded-card bg-white p-5 ring-1 transition-all duration-200 ${
                    selected === p.id || mine ? 'ring-2 ring-primary shadow-card' : 'ring-line hover:shadow-card'
                  } ${choosable ? 'cursor-pointer has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-info' : ''}`}
                >
                  <div className="flex items-start gap-3">
                    {choosable && (
                      <input
                        type="radio"
                        name="project"
                        value={p.id}
                        checked={selected === p.id}
                        onChange={() => setSelected(p.id)}
                        className="mt-1 size-6 shrink-0 accent-primary"
                      />
                    )}
                    <div className="flex flex-1 flex-col gap-1">
                      <span className="font-display text-lg font-bold">{l(p.title)}</span>
                      <span className="text-ink-soft">{l(p.description)}</span>
                    </div>
                    {mine && (
                      <span className="inline-flex items-center gap-1 text-sm font-semibold text-success">
                        <CircleCheck className="size-5" aria-hidden />
                        {t('budget.voted')}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-3">
                    <div className="h-2 flex-1 overflow-hidden rounded-full bg-sand-dark" aria-hidden>
                      <div className="h-full rounded-full bg-primary transition-[width] duration-500" style={{ width: `${pct}%` }} />
                    </div>
                    <span className="w-28 text-right text-sm text-ink-soft">
                      {t('budget.votes', { count: p.votes, n: formatNumber(p.votes, lang) })} · {pct} %
                    </span>
                  </div>
                </label>
              )
            })}
          </fieldset>

          {!verifiedPhone ? (
            <div className="flex flex-col gap-4 rounded-card bg-sand p-5 md:p-6">
              <p className="font-medium">{t('budget.verifyFirst')}</p>
              <PhoneVerify />
            </div>
          ) : votedHere ? (
            <p role="status" className="flex items-center gap-2 font-semibold text-success">
              <CircleCheck className="size-5" aria-hidden />
              {t('budget.thanks')}
            </p>
          ) : (
            <div className="flex flex-col gap-2">
              <p className="caption">{t('budget.oneVote')}</p>
              {voteError && (
                <p role="alert" className="text-sm font-medium text-primary">
                  {voteError}
                </p>
              )}
              <Button
                block
                disabled={!selected}
                loading={vote.isPending}
                onClick={() => vote.mutate(selected)}
              >
                {t('budget.vote')}
              </Button>
            </div>
          )}
          </>
          )}
        </>
      )}
      </div>
      <PageAside topic="budget" />
      </div>
    </div>
  )
}
