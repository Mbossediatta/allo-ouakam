import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useCanEdit } from '@/lib/permissions'
import { Lock } from 'lucide-react'
import { adminApi } from '@/data/api'
import { useAdminSlots } from '@/data/queries'
import { formatDate } from '@/lib/format'
import { ErrorState, Skeleton, cn } from '@/components/ui'
import { AdminTitle, MutationFeedback } from './shared'

// Hachures « bloqué » : texture plutôt que couleur seule
const HATCH = 'bg-[repeating-linear-gradient(135deg,var(--color-line)_0_4px,white_4px_8px)]'

export default function Agenda() {
  const { data, isPending, isError, refetch } = useAdminSlots()
  const qc = useQueryClient()
  const canEdit = useCanEdit('agenda')
  const toggle = useMutation({ mutationFn: adminApi.toggleSlot, onSuccess: () => void qc.invalidateQueries() })

  const days = new Map<string, NonNullable<typeof data>>()
  for (const s of data ?? []) {
    const d = s.start.slice(0, 10)
    days.set(d, [...(days.get(d) ?? []), s])
  }

  return (
    <div className="flex flex-col gap-4">
      <AdminTitle
        title="Agenda du maire"
        intro="Cliquez sur un créneau pour le bloquer (absence, déplacement) ou le rouvrir. Les habitants ne voient que les créneaux libres."
      />
      <div className="flex flex-wrap gap-4 text-xs text-ink-soft">
        <Legend className="bg-white ring-1 ring-line">Libre</Legend>
        <Legend className="bg-night">Réservé</Legend>
        <Legend className={cn(HATCH, 'ring-1 ring-line')}>Bloqué par le cabinet</Legend>
        <Legend className="bg-surface-alt ring-1 ring-line">Indisponible</Legend>
      </div>
      <MutationFeedback error={toggle.error} success={toggle.isSuccess ? 'Créneau mis à jour.' : undefined} />
      {isError ? (
        <ErrorState onRetry={() => void refetch()} />
      ) : isPending ? (
        <Skeleton className="h-80 rounded-card" />
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {[...days].map(([day, slots]) => (
            <section key={day} className="rounded-2xl bg-white shadow-sm p-3 ring-1 ring-line">
              <h2 className="mb-2 text-sm font-semibold capitalize">{formatDate(day, 'fr', { weekday: 'long', day: 'numeric', month: 'short' })}</h2>
              <ul className="flex flex-col gap-1.5">
                {slots.map((s) => {
                  const time = formatDate(s.start, 'fr', { hour: '2-digit', minute: '2-digit' })
                  if (s.booked)
                    return (
                      <li key={s.id} className="flex h-9 items-center justify-between rounded-lg bg-night px-3 text-sm font-semibold text-white">
                        {time} <span className="text-xs font-normal text-white/70">Réservé</span>
                      </li>
                    )
                  const off = !s.available && !s.blocked
                  return (
                    <li key={s.id}>
                      <button
                        type="button"
                        disabled={off || toggle.isPending || !canEdit}
                        aria-busy={toggle.isPending || undefined}
                        onClick={() => toggle.mutate(s.id)}
                        aria-pressed={s.blocked}
                        aria-label={`${time} : ${s.blocked ? 'bloqué, cliquer pour rouvrir' : off ? 'indisponible' : 'libre, cliquer pour bloquer'}`}
                        className={cn(
                          'flex h-9 w-full items-center justify-between rounded-lg px-3 text-sm font-semibold transition-colors',
                          s.blocked
                            ? cn(HATCH, 'text-ink-soft ring-1 ring-line')
                            : off
                              ? 'cursor-not-allowed bg-surface-alt text-ink-soft/60 line-through'
                              : 'bg-white ring-1 ring-line hover:ring-primary',
                        )}
                      >
                        {time}
                        {s.blocked && <Lock className="size-3.5" aria-hidden />}
                      </button>
                    </li>
                  )
                })}
              </ul>
            </section>
          ))}
        </div>
      )}
    </div>
  )
}

function Legend({ className, children }: { className: string; children: React.ReactNode }) {
  return (
    <span className="inline-flex items-center gap-2">
      <span className={cn('size-3.5 rounded', className)} aria-hidden />
      {children}
    </span>
  )
}
