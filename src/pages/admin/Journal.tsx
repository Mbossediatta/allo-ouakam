import { History } from 'lucide-react'
import { useAudit } from '@/data/queries'
import { formatDate } from '@/lib/format'
import { EmptyState, ErrorState, Skeleton } from '@/components/ui'
import { AdminTitle } from './shared'

export default function Journal() {
  const { data, isPending, isError, refetch } = useAudit()
  const days = new Map<string, NonNullable<typeof data>>()
  for (const e of data ?? []) days.set(e.at.slice(0, 10), [...(days.get(e.at.slice(0, 10)) ?? []), e])

  return (
    <div className="flex flex-col gap-4">
      <AdminTitle title="Journal d’activité" intro="Chaque action faite dans l’espace mairie est enregistrée : qui, quoi, quand." />
      {isError ? (
        <ErrorState onRetry={() => void refetch()} />
      ) : isPending ? (
        <Skeleton className="h-64 rounded-card" />
      ) : data.length === 0 ? (
        <EmptyState
          icon={<History className="size-6" aria-hidden />}
          title="Aucune action pour l’instant"
          text="Les actions sur les signalements, rendez-vous, chantiers et contenus apparaîtront ici."
        />
      ) : (
        <div className="flex flex-col gap-5">
          {[...days].map(([day, entries]) => (
            <section key={day}>
              <h2 className="eyebrow mb-2 capitalize">{formatDate(day, 'fr', { weekday: 'long', day: 'numeric', month: 'long' })}</h2>
              <ol className="overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-line">
                {entries.map((e, i) => (
                  <li key={i} className="grid grid-cols-[3.5rem_1fr] gap-x-3 border-b border-line px-4 py-2.5 text-sm last:border-0 sm:grid-cols-[3.5rem_1fr_auto]">
                    <time dateTime={e.at} className="text-ink-soft tabular-nums">
                      {formatDate(e.at, 'fr', { hour: '2-digit', minute: '2-digit' })}
                    </time>
                    <p className="min-w-0">
                      <span className="font-medium">{e.action}</span>
                      <span className="text-ink-soft"> · {e.target}</span>
                    </p>
                    <p className="col-start-2 text-xs text-ink-soft sm:col-start-3 sm:text-sm">{e.who}</p>
                  </li>
                ))}
              </ol>
            </section>
          ))}
        </div>
      )}
    </div>
  )
}
