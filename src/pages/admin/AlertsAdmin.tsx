import { useRef, useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Info, Siren } from 'lucide-react'
import { adminApi } from '@/data/api'
import { useAdminAlerts } from '@/data/queries'
import type { PortalAlert } from '@/data/types'
import { formatDate } from '@/lib/format'
import { useCanEdit } from '@/lib/permissions'
import { Button, ErrorState, Skeleton, TextArea, TextField, cn } from '@/components/ui'
import { AdminTitle, ConfirmDelete, EditButton, MutationFeedback } from './shared'

const localToday = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

const schema = z.object({
  level: z.enum(['info', 'urgent']),
  fr: z.string().trim().min(5, 'Message trop court.').max(200, '200 caractères maximum.'),
  wo: z.string().trim().max(200, '200 caractères maximum.'),
  endsOn: z.string().min(1, 'Indiquez le dernier jour d’affichage.'),
})
type Values = z.infer<typeof schema>
const empty = (): Values => ({ level: 'info', fr: '', wo: '', endsOn: localToday() })

const LEVELS = [
  { value: 'info', label: 'Information', hint: 'Coupure d’eau, travaux, horaires…', icon: Info, tone: 'bg-sand text-ink ring-sand' },
  { value: 'urgent', label: 'Urgent', hint: 'Danger, inondation, consigne de sécurité.', icon: Siren, tone: 'bg-primary text-white ring-primary' },
] as const

export default function AlertsAdmin() {
  const alerts = useAdminAlerts()
  const qc = useQueryClient()
  const canEdit = useCanEdit('contents')
  const [editing, setEditing] = useState<PortalAlert | null>(null)
  const formRef = useRef<HTMLFormElement>(null)
  const { register, handleSubmit, reset, watch, formState: { errors } } = useForm<Values>({ resolver: zodResolver(schema), defaultValues: empty() })
  const refresh = () => {
    void qc.invalidateQueries({ queryKey: ['admin', 'alerts'] })
    void qc.invalidateQueries({ queryKey: ['alerts'] })
  }
  const save = useMutation({
    mutationFn: (v: Values) => {
      const input = { level: v.level, message: { fr: v.fr, wo: v.wo }, endsOn: v.endsOn }
      return editing ? adminApi.updateAlert(editing.id, input) : adminApi.addAlert(input)
    },
    onSuccess: () => {
      setEditing(null)
      reset(empty())
      refresh()
    },
  })
  const remove = useMutation({ mutationFn: adminApi.removeAlert, onSuccess: refresh })
  const startEdit = (a: PortalAlert) => {
    save.reset()
    setEditing(a)
    reset({ level: a.level, fr: a.message.fr, wo: a.message.wo, endsOn: a.endsOn })
    formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }
  const cancelEdit = () => {
    setEditing(null)
    reset(empty())
  }
  const level = watch('level')
  const frLen = watch('fr')?.length ?? 0
  const current = alerts.data?.filter((a) => a.active) ?? []
  const past = alerts.data?.filter((a) => !a.active) ?? []

  return (
    <div className="flex flex-col gap-4">
      <AdminTitle
        title="Alertes aux habitants"
        intro="Un bandeau en haut de toutes les pages du portail : coupure d’eau, route fermée, consigne en cas de fortes pluies. Il disparaît seul après le dernier jour choisi."
      />

      <div className={canEdit ? 'grid gap-4 lg:grid-cols-[1fr_1.1fr]' : 'grid gap-4'}>
        {canEdit && (
          <form
            ref={formRef}
            noValidate
            onSubmit={handleSubmit((v) => save.mutate(v))}
            className="flex flex-col gap-4 self-start rounded-2xl bg-white p-5 shadow-sm ring-1 ring-line lg:sticky lg:top-5"
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-base font-bold">{editing ? 'Modifier l’alerte' : 'Nouvelle alerte'}</h2>
              {editing && (
                <Button type="button" variant="ghost" className="min-h-8 px-3 text-sm" onClick={cancelEdit}>
                  Annuler
                </Button>
              )}
            </div>
            <MutationFeedback error={save.error} success={save.isSuccess ? 'Alerte enregistrée : elle est visible sur le portail.' : undefined} />
            <fieldset className="grid gap-2 sm:grid-cols-2">
              <legend className="mb-1.5 text-sm font-medium">Niveau</legend>
              {LEVELS.map((l) => (
                <label
                  key={l.value}
                  className={cn(
                    'flex cursor-pointer items-start gap-2.5 rounded-xl p-3 ring-1 transition-colors',
                    level === l.value ? 'bg-surface-alt ring-2 ring-ink' : 'ring-line hover:bg-surface-alt',
                  )}
                >
                  <input type="radio" value={l.value} className="sr-only" {...register('level')} />
                  <span className={cn('grid size-8 shrink-0 place-items-center rounded-lg', l.tone)}>
                    <l.icon className="size-4" aria-hidden />
                  </span>
                  <span className="text-sm">
                    <span className="block font-semibold">{l.label}</span>
                    <span className="text-xs text-ink-soft">{l.hint}</span>
                  </span>
                </label>
              ))}
            </fieldset>
            <TextArea
              label="Message"
              rows={2}
              placeholder="Ex. : Coupure d’eau à Ouakam Cité mardi de 8 h à 14 h."
              help={`${frLen} / 200 caractères`}
              error={errors.fr?.message}
              {...register('fr')}
            />
            <TextArea label="Message en wolof" optionalLabel="facultatif" rows={2} error={errors.wo?.message} {...register('wo')} />
            <TextField label="Afficher jusqu’au (inclus)" type="date" min={editing ? undefined : localToday()} error={errors.endsOn?.message} {...register('endsOn')} />
            <Button type="submit" loading={save.isPending} className="w-full">
              {editing ? 'Enregistrer les modifications' : 'Publier l’alerte'}
            </Button>
          </form>
        )}

        <section aria-labelledby="alerts-list" className="self-start rounded-2xl bg-white shadow-sm ring-1 ring-line">
          <h2 id="alerts-list" className="border-b border-line px-4 py-3 font-display text-base font-bold">
            En ligne
          </h2>
          {alerts.isError ? (
            <div className="p-4">
              <ErrorState onRetry={() => void alerts.refetch()} />
            </div>
          ) : alerts.isPending ? (
            <Skeleton className="m-4 h-32" />
          ) : (
            <>
              <div className="p-4 empty:hidden">
                <MutationFeedback error={remove.error} success={remove.isSuccess ? 'Alerte supprimée.' : undefined} />
              </div>
              {current.length === 0 && <p className="px-4 py-6 text-sm text-ink-soft">Aucune alerte affichée en ce moment.</p>}
              <AlertList items={current} canEdit={canEdit} editingId={editing?.id} onEdit={startEdit} remove={remove} onRemoved={(id) => editing?.id === id && cancelEdit()} />
              {past.length > 0 && (
                <>
                  <h3 className="border-t border-line bg-surface-alt px-4 py-2 text-xs font-semibold tracking-wide text-ink-soft uppercase">Terminées</h3>
                  <AlertList items={past} canEdit={canEdit} editingId={editing?.id} onEdit={startEdit} remove={remove} onRemoved={(id) => editing?.id === id && cancelEdit()} muted />
                </>
              )}
            </>
          )}
        </section>
      </div>
    </div>
  )
}

function AlertList({
  items,
  canEdit,
  editingId,
  onEdit,
  remove,
  onRemoved,
  muted,
}: {
  items: PortalAlert[]
  canEdit: boolean
  editingId?: string
  onEdit: (a: PortalAlert) => void
  remove: { isPending: boolean; mutate: (id: string) => void }
  onRemoved: (id: string) => void
  muted?: boolean
}) {
  return (
    <ul className="divide-y divide-line border-t border-line first:border-0">
      {items.map((a) => {
        const lvl = LEVELS.find((l) => l.value === a.level) ?? LEVELS[0]
        return (
          <li key={a.id} className={cn('flex gap-3 px-4 py-3', editingId === a.id && 'bg-primary-soft/50', muted && 'opacity-70')}>
            <span className={cn('mt-0.5 grid size-8 shrink-0 place-items-center rounded-lg', lvl.tone)} title={lvl.label}>
              <lvl.icon className="size-4" aria-hidden />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold text-ink-soft">
                <span className={a.level === 'urgent' ? 'text-primary' : undefined}>{lvl.label}</span> · {a.active ? 'jusqu’au' : 'terminée le'}{' '}
                {formatDate(a.endsOn, 'fr', { day: 'numeric', month: 'long' })}
              </p>
              <p className="text-sm">{a.message.fr}</p>
              {a.message.wo && <p className="text-sm text-ink-soft italic">{a.message.wo}</p>}
            </div>
            {canEdit && (
              <div className="flex shrink-0 items-center gap-0.5 self-center">
                <EditButton label="Modifier cette alerte" onClick={() => onEdit(a)} />
                <ConfirmDelete
                  label="Supprimer cette alerte"
                  pending={remove.isPending}
                  onConfirm={() => {
                    onRemoved(a.id)
                    remove.mutate(a.id)
                  }}
                />
              </div>
            )}
          </li>
        )
      })}
    </ul>
  )
}
