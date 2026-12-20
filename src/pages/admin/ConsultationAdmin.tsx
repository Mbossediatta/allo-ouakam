import { useLang } from '@/hooks/useLang'
import { useAdminConsultation, usePriorities, useQuartiers } from '@/data/queries'
import { formatNumber } from '@/lib/format'
import { ErrorState, Skeleton } from '@/components/ui'
import { AdminTitle, HBars } from './shared'

export default function ConsultationAdmin() {
  const { l } = useLang()
  const results = useAdminConsultation()
  const priorities = usePriorities()
  const quartiers = useQuartiers()
  if (results.isError || quartiers.isError) return <ErrorState onRetry={() => { void results.refetch(); void quartiers.refetch() }} />
  if (results.isPending || priorities.isPending || quartiers.isPending) return <Skeleton className="h-96 rounded-card" />

  const label = (id: string) => {
    const p = priorities.data?.find((x) => x.id === id)
    return p ? l(p.label) : id
  }
  const all: Record<string, number> = {}
  for (const r of results.data) for (const [k, v] of Object.entries(r.totals)) all[k] = (all[k] ?? 0) + v
  const overall = Object.entries(all)
    .map(([k, v]) => ({ key: k, label: label(k), value: v }))
    .sort((a, b) => b.value - a.value)
  const total = overall.reduce((s, r) => s + r.value, 0)

  return (
    <div className="flex flex-col gap-4">
      <AdminTitle
        title="Consultation par quartier"
        intro={`${formatNumber(total, 'fr')} choix exprimés. Chaque habitant choisit jusqu’à trois priorités. Réponses anonymes.`}
      />
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1fr_1.4fr]">
        <section aria-labelledby="c-all" className="min-w-0 self-start rounded-2xl bg-white shadow-sm p-4 ring-1 ring-line lg:sticky lg:top-5">
          <h2 id="c-all" className="font-display text-base font-bold">Toute la commune</h2>
          <p className="mb-4 text-xs text-ink-soft">Nombre de fois où chaque priorité a été choisie</p>
          <HBars rows={overall} unit="choix" label="Priorités pour toute la commune" />
        </section>
        <div className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2">
          {quartiers.data.map((q) => {
            const totals = results.data.find((x) => x.quartierId === q.id)?.totals ?? {}
            const top = Object.entries(totals)
              .sort((a, b) => b[1] - a[1])
              .slice(0, 3)
            const sum = Object.values(totals).reduce((s, v) => s + v, 0)
            return (
              <section key={q.id} className="rounded-2xl bg-white shadow-sm p-4 ring-1 ring-line">
                <h2 className="flex items-baseline justify-between gap-2 font-display text-sm font-bold">
                  {q.name}
                  <span className="font-sans text-xs font-normal text-ink-soft">{formatNumber(sum, 'fr')} choix</span>
                </h2>
                <ol className="mt-3 flex flex-col gap-2">
                  {top.map(([id, v], i) => (
                    <li key={id} className="flex items-center gap-3 text-sm">
                      <span className="grid size-6 shrink-0 place-items-center rounded-full bg-night text-xs font-bold text-white">{i + 1}</span>
                      <span className="flex-1">{label(id)}</span>
                      <span className="text-ink-soft tabular-nums">{sum ? Math.round((v / sum) * 100) : 0} %</span>
                    </li>
                  ))}
                </ol>
              </section>
            )
          })}
        </div>
      </div>
    </div>
  )
}
