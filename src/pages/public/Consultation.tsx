import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import {
  Briefcase,
  Circle,
  CircleCheck,
  Construction,
  Droplets,
  HeartPulse,
  Lightbulb,
  School,
  ShieldCheck,
  Trash2,
  Trophy,
  type LucideIcon,
} from 'lucide-react'
import { Button, PageHeader, SelectField, Skeleton, cn } from '@/components/ui'
import { api, store } from '@/data/api'
import { useConsultationResults, usePriorities, useQuartiers } from '@/data/queries'
import { useLang } from '@/hooks/useLang'
import { PageAside } from '@/components/ui/PageAside'

const MAX = 3
const ICONS: Record<string, LucideIcon> = { Trash2, Lightbulb, Construction, Droplets, HeartPulse, School, Briefcase, ShieldCheck, Trophy }

export default function Consultation() {
  const { t } = useTranslation()
  const { l } = useLang()
  const qc = useQueryClient()
  const { data: quartiers } = useQuartiers()
  const { data: priorities } = usePriorities()
  const [quartier, setQuartier] = useState('')
  const q = quartier || quartiers?.[0]?.id || ''
  const results = useConsultationResults(q)
  const [chosen, setChosen] = useState<string[]>([])
  const [sent, setSent] = useState<string[]>(() => store.get<string[]>('consulted', []))
  const already = sent.includes(q)

  const send = useMutation({
    mutationFn: () => api.sendPriorities(q, chosen),
    onSuccess: () => {
      const next = [...sent, q]
      store.set('consulted', next)
      setSent(next)
      setChosen([])
      void qc.invalidateQueries({ queryKey: ['consultation', q] })
    },
  })

  const toggle = (id: string) =>
    setChosen((c) => (c.includes(id) ? c.filter((x) => x !== id) : c.length < MAX ? [...c, id] : c))

  const ranked = results.data
    ? Object.entries(results.data.totals).sort((a, b) => b[1] - a[1])
    : []
  const max = ranked[0]?.[1] ?? 1

  return (
    <div className="container-page flex flex-col gap-8">
      <PageHeader title={t('consult.title')} intro={t('consult.intro')} back listen />
      <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_19rem] lg:gap-14">
      <div className="flex min-w-0 max-w-3xl flex-col gap-8">
      <div className="md:w-72">
        <SelectField label={t('budget.myQuartier')} value={q} onChange={(e) => setQuartier(e.target.value)}>
          {quartiers?.map((x) => (
            <option key={x.id} value={x.id}>
              {x.name}
            </option>
          ))}
        </SelectField>
      </div>

      {!already ? (
        <section className="flex flex-col gap-4">
          <p className="font-medium" aria-live="polite">
            {t('consult.chosen', { count: chosen.length, max: MAX })}
          </p>
          <ul className="grid grid-cols-2 gap-3 md:grid-cols-3">
            {priorities?.map((p) => {
              const Icon = ICONS[p.icon] ?? Circle
              const on = chosen.includes(p.id)
              const rank = chosen.indexOf(p.id) + 1
              const disabled = !on && chosen.length >= MAX
              return (
                <li key={p.id}>
                  <button
                    type="button"
                    aria-pressed={on}
                    disabled={disabled}
                    onClick={() => toggle(p.id)}
                    className={cn(
                      'relative flex h-full min-h-28 w-full flex-col items-start justify-between gap-3 rounded-card bg-white p-4 text-left ring-1 transition-all duration-200 active:scale-[0.98]',
                      on ? 'ring-2 ring-primary' : 'ring-line hover:shadow-card',
                      disabled && 'opacity-50',
                    )}
                  >
                    <span className="flex w-full items-start justify-between">
                      <span className="grid size-10 place-items-center rounded-xl bg-primary-soft text-primary">
                        <Icon className="size-5" strokeWidth={1.75} aria-hidden />
                      </span>
                      <span
                        className={cn(
                          'grid size-7 shrink-0 place-items-center rounded-full text-sm font-bold transition-all duration-200',
                          on ? 'scale-100 bg-primary text-white' : 'scale-90 ring-2 ring-line',
                        )}
                        aria-hidden
                      >
                        {on ? rank : ''}
                      </span>
                    </span>
                    <span className="font-display font-bold">{l(p.label)}</span>
                  </button>
                </li>
              )
            })}
          </ul>
          <Button block disabled={chosen.length === 0} loading={send.isPending} onClick={() => send.mutate()}>
            {t('consult.submit')}
          </Button>
        </section>
      ) : (
        <p role="status" className="flex items-center gap-2 font-semibold text-success">
          <CircleCheck className="size-5" aria-hidden />
          {t('consult.thanks')}
        </p>
      )}

      <section aria-labelledby="results-title" className="flex flex-col gap-4">
        <h2 id="results-title" className="section-title">
          {t('consult.results', { quartier: quartiers?.find((x) => x.id === q)?.name ?? '' })}
        </h2>
        {results.isPending ? (
          <Skeleton className="h-72 rounded-card" />
        ) : (
          <div>
            <ol className="row-list">
              {ranked.map(([id, n], i) => {
                const p = priorities?.find((x) => x.id === id)
                return (
                  <li key={id} className="grid grid-cols-[1.5rem_1fr_auto] items-center gap-x-4 gap-y-2 py-3 md:grid-cols-[1.5rem_12rem_1fr_3.5rem]">
                    <span className={cn('font-display font-semibold', i < 3 ? 'text-primary' : 'text-ink-soft')}>{i + 1}</span>
                    <span className="font-medium">{p ? l(p.label) : id}</span>
                    <div className="col-span-2 col-start-2 h-2 overflow-hidden rounded-[2px] bg-line md:col-span-1 md:col-start-auto" aria-hidden>
                      <div className={cn('h-full', i < 3 ? 'bg-primary' : 'bg-ink-soft/40')} style={{ width: `${(n / max) * 100}%` }} />
                    </div>
                    <span className="row-start-1 col-start-3 text-sm text-ink-soft tabular-nums md:row-start-auto md:col-start-auto md:text-right">{n}</span>
                  </li>
                )
              })}
            </ol>
          </div>
        )}
      </section>
      </div>
      <PageAside topic="consult" />
      </div>
    </div>
  )
}
