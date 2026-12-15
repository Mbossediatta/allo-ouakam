import { CalendarClock, CircleCheck, HandHelping, MapPinOff, Timer, Users } from 'lucide-react'
import { useRelayStats } from '@/data/queries'
import { formatDate } from '@/lib/format'
import { cn, ErrorState, Skeleton } from '@/components/ui'

const days = (d: number | null) => (d == null ? '—' : d < 1 ? 'moins d’un jour' : `${d.toFixed(1).replace('.', ',')} j`)
const CARD = 'rounded-2xl bg-white ring-1 ring-line/80 shadow-sm'

/** Pour le maire : ce que font les agents relais, et les quartiers où personne n'est passé. */
export default function RelayStats() {
  const stats = useRelayStats()
  if (stats.isError) return <ErrorState onRetry={() => void stats.refetch()} />
  if (stats.isPending) return <Skeleton className="h-64 rounded-2xl" />
  const { totals, quartiers, agents, forgottenAfterDays } = stats.data
  const forgotten = quartiers.filter((q) => q.roundDays === 0)

  const tiles = [
    { label: 'Habitants aidés', hint: 'Numéros différents, signalements et rendez-vous', value: String(totals.residents), icon: Users },
    { label: 'Problèmes réglés', hint: `Sur ${totals.reports} signalements faits par les agents`, value: String(totals.resolved), icon: CircleCheck },
    { label: 'Délai de résolution', hint: 'En moyenne, du signalement à la résolution', value: days(totals.avgDays), icon: Timer },
    { label: 'Rendez-vous pris', hint: 'Pour des habitants, par les agents', value: String(totals.appointments), icon: CalendarClock },
  ]

  return (
    <section aria-labelledby="relay-stats" className="flex flex-col gap-3">
      <div>
        <h2 id="relay-stats" className="flex items-center gap-2 font-display text-lg font-bold">
          <HandHelping className="size-5 text-primary" aria-hidden />
          Agents relais sur le terrain
        </h2>
        <p className="mt-1 text-xs text-ink-soft">Les démarches faites par les agents pour les habitants qui n’ont pas de smartphone ou ne peuvent pas se déplacer.</p>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {tiles.map(({ icon: Icon, ...t }) => (
          <div key={t.label} className={cn(CARD, 'flex flex-col gap-2 p-4')}>
            <span className="flex items-center gap-2 text-sm font-semibold text-ink">
              <Icon className="size-4 text-primary" aria-hidden />
              {t.label}
            </span>
            <span className="font-display text-2xl leading-none font-bold tabular-nums">{t.value}</span>
            <span className="text-xs leading-4 text-ink-soft">{t.hint}</span>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <div className={cn(CARD, 'min-w-0 overflow-hidden')}>
          <div className="border-b border-line/80 p-4 sm:px-5">
            <h3 className="font-display text-base font-bold">Par quartier</h3>
            {forgotten.length > 0 ? (
              <p className="mt-1 flex items-start gap-1.5 text-xs font-medium text-warning">
                <MapPinOff className="mt-px size-3.5 shrink-0" aria-hidden />
                {forgotten.length === quartiers.length
                  ? `Aucune tournée depuis ${forgottenAfterDays} jours.`
                  : `Sans passage depuis ${forgottenAfterDays} jours : ${forgotten.map((q) => q.name).join(', ')}.`}
              </p>
            ) : (
              <p className="mt-1 text-xs text-ink-soft">Tous les quartiers ont reçu une tournée ces {forgottenAfterDays} derniers jours.</p>
            )}
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[36rem] text-left text-sm">
              <thead className="bg-surface-alt/60 text-xs text-ink-soft">
                <tr>
                  <th scope="col" className="px-4 py-2 font-semibold sm:px-5">Quartier</th>
                  <th scope="col" className="px-3 py-2 text-right font-semibold">Jours de tournée ({forgottenAfterDays} j)</th>
                  <th scope="col" className="px-3 py-2 font-semibold">Dernier passage</th>
                  <th scope="col" className="px-3 py-2 text-right font-semibold">Signalements</th>
                  <th scope="col" className="px-3 py-2 text-right font-semibold">Réglés</th>
                  <th scope="col" className="px-4 py-2 text-right font-semibold sm:px-5">Délai moyen</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line/80">
                {quartiers.map((q) => (
                  <tr key={q.quartierId}>
                    <th scope="row" className="px-4 py-2.5 font-semibold sm:px-5">
                      <span className="flex items-center gap-2">
                        {q.name}
                        {q.roundDays === 0 && <span className="rounded-full bg-warning/10 px-2 py-0.5 text-[0.6875rem] font-semibold text-warning">Oublié</span>}
                      </span>
                    </th>
                    <td className="px-3 py-2.5 text-right tabular-nums">{q.roundDays}</td>
                    <td className="px-3 py-2.5 text-ink-soft">{q.lastRound ? formatDate(q.lastRound, 'fr', { day: 'numeric', month: 'short' }) : 'Jamais'}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums">{q.reports}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums">{q.resolved}</td>
                    <td className="px-4 py-2.5 text-right text-ink-soft tabular-nums sm:px-5">{days(q.avgDays)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className={cn(CARD, 'min-w-0 self-start')}>
          <div className="border-b border-line/80 p-4 sm:px-5">
            <h3 className="font-display text-base font-bold">Les agents</h3>
            <p className="mt-1 text-xs text-ink-soft">Où chacun est aujourd’hui, et ce qu’il a fait.</p>
          </div>
          {agents.length === 0 ? (
            <p className="p-4 text-sm text-ink-soft sm:px-5">Aucun agent relais pour l’instant. Créez un compte avec le rôle « Agent relais » dans Agents et accès.</p>
          ) : (
            <ul className="divide-y divide-line/80" role="list">
              {agents.map((a) => (
                <li key={a.id} className="px-4 py-3 sm:px-5">
                  <p className="flex items-center gap-2 font-semibold">
                    {a.name}
                    {!a.active && <span className="text-xs font-normal text-ink-soft">(désactivé)</span>}
                  </p>
                  <p className="text-xs text-ink-soft">
                    {a.todayQuartierId
                      ? `Aujourd’hui : ${quartiers.find((q) => q.quartierId === a.todayQuartierId)?.name ?? a.todayQuartierId}`
                      : 'Pas de tournée déclarée aujourd’hui'}
                  </p>
                  <p className="mt-1 text-xs text-ink tabular-nums">
                    {a.reports} signalement{a.reports > 1 ? 's' : ''} · {a.resolved} réglé{a.resolved > 1 ? 's' : ''} · {a.appointments} rendez-vous
                  </p>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </section>
  )
}
