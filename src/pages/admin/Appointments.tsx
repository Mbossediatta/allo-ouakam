import { useState } from 'react'
import { useCanEdit } from '@/lib/permissions'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { CalendarClock, Check, Phone, X } from 'lucide-react'
import { adminApi } from '@/data/api'
import { useAppointments } from '@/data/queries'
import type { AppointmentStatus } from '@/data/types'
import { formatDate, maskPhone } from '@/lib/format'
import { Button, cn, EmptyState, ErrorState, Skeleton } from '@/components/ui'
import { StaggerItem, StaggerList } from '@/components/motion'
import { AdminTitle, ago, ConfirmDelete, MutationFeedback } from './shared'

const LABEL: Record<AppointmentStatus, string> = { pending: 'À confirmer', confirmed: 'Confirmé', declined: 'Refusé' }
const STYLE: Record<AppointmentStatus, string> = {
  pending: 'bg-warning/10 text-warning',
  confirmed: 'bg-success/10 text-success',
  declined: 'bg-ink/5 text-ink-soft',
}

export default function Appointments() {
  const { data, isPending, isError, refetch } = useAppointments()
  const qc = useQueryClient()
  const [filter, setFilter] = useState<AppointmentStatus | 'all'>('pending')
  const canEdit = useCanEdit('appointments')
  const set = useMutation({
    mutationFn: ({ ref, status }: { ref: string; status: AppointmentStatus }) => adminApi.setAppointment(ref, status),
    onSuccess: () => void qc.invalidateQueries(),
  })
  const remove = useMutation({
    mutationFn: (ref: string) => adminApi.removeAppointment(ref),
    onSuccess: () => void qc.invalidateQueries(),
  })

  const list = (data ?? [])
    .filter((a) => filter === 'all' || a.status === filter)
    .sort((a, b) => a.slotId.localeCompare(b.slotId))

  return (
    <div className="flex flex-col gap-4">
      <AdminTitle title="Rendez-vous avec le maire" intro="Confirmez ou refusez chaque demande. L’habitant reçoit la réponse par SMS." />

      <div role="tablist" aria-label="Statut" className="no-scrollbar flex max-w-full gap-1 self-start overflow-x-auto rounded-full bg-white p-1 ring-1 ring-line">
        {(['pending', 'confirmed', 'declined', 'all'] as const).map((s) => (
          <button
            key={s}
            role="tab"
            aria-selected={filter === s}
            onClick={() => setFilter(s)}
            className={cn('min-h-8 shrink-0 whitespace-nowrap rounded-full px-3.5 text-sm font-medium transition-colors', filter === s ? 'bg-night text-white' : 'text-ink-soft hover:text-ink')}
          >
            {s === 'all' ? 'Tous' : LABEL[s]}
            <span className="ml-1.5 text-xs tabular-nums opacity-70">{(data ?? []).filter((a) => s === 'all' || a.status === s).length}</span>
          </button>
        ))}
      </div>

      <MutationFeedback
        error={set.error ?? remove.error}
        success={remove.isSuccess ? 'Demande supprimée, le créneau est de nouveau libre.' : set.isSuccess ? 'Statut du rendez-vous mis à jour.' : undefined}
      />

      {isError ? (
        <ErrorState onRetry={() => void refetch()} />
      ) : isPending ? (
        <Skeleton className="h-64 rounded-card" />
      ) : list.length === 0 ? (
        <EmptyState title="Aucune demande" text="Aucune demande de rendez-vous dans cette catégorie." />
      ) : (
        <StaggerList className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {list.map((a) => (
            <StaggerItem key={a.reference} className="min-w-0">
              <article className="flex h-full flex-col gap-3 rounded-2xl bg-white shadow-sm p-4 ring-1 ring-line">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="grid w-14 shrink-0 place-items-center rounded-lg bg-sand py-1.5 text-center leading-tight">
                      <span className="text-[0.6875rem] text-ink-soft capitalize">{formatDate(a.slotId, 'fr', { weekday: 'short' })}</span>
                      <span className="font-display text-lg font-bold">{formatDate(a.slotId, 'fr', { day: 'numeric' })}</span>
                      <span className="text-[0.6875rem] text-ink-soft">{formatDate(a.slotId, 'fr', { month: 'short' })}</span>
                    </span>
                    <div>
                      <p className="font-semibold">{a.name}</p>
                      <p className="flex flex-wrap items-center gap-x-1.5 text-sm text-ink-soft">
                        <CalendarClock className="size-3.5" aria-hidden />
                        {formatDate(a.slotId, 'fr', { hour: '2-digit', minute: '2-digit' })}
                        <span aria-hidden>·</span>
                        <Phone className="size-3.5" aria-hidden />
                        {maskPhone(a.phone)}
                      </p>
                    </div>
                  </div>
                  <span className={cn('rounded-full px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap', STYLE[a.status])}>{LABEL[a.status]}</span>
                </div>
                <p className="flex-1 text-sm">{a.subject}</p>
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3">
                  <span className="text-xs text-ink-soft">{a.reference} · demandé {ago(a.createdAt)}</span>
                  {canEdit && (
                    <div className="flex flex-wrap items-center gap-2">
                      <ConfirmDelete
                        label={`Supprimer la demande ${a.reference}`}
                        pending={remove.isPending && remove.variables === a.reference}
                        onConfirm={() => remove.mutate(a.reference)}
                      />
                      {a.status === 'pending' && (
                        <>
                      <Button
                        variant="ghost"
                        className="min-h-9 px-3 text-sm"
                        icon={<X className="size-4" aria-hidden />}
                        loading={set.isPending && set.variables?.ref === a.reference && set.variables.status === 'declined'}
                        disabled={set.isPending}
                        onClick={() => set.mutate({ ref: a.reference, status: 'declined' })}
                      >
                        Refuser
                      </Button>
                      <Button
                        className="min-h-9 px-4 text-sm"
                        icon={<Check className="size-4" aria-hidden />}
                        loading={set.isPending && set.variables?.ref === a.reference && set.variables.status === 'confirmed'}
                        disabled={set.isPending}
                        onClick={() => set.mutate({ ref: a.reference, status: 'confirmed' })}
                      >
                        Confirmer
                      </Button>
                        </>
                      )}
                    </div>
                  )}
                </div>
              </article>
            </StaggerItem>
          ))}
        </StaggerList>
      )}
    </div>
  )
}
