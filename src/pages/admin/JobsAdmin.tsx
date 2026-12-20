import { useEffect, useState } from 'react'
import { useCanEdit } from '@/lib/permissions'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { AnimatePresence } from 'motion/react'
import { Plus, Trash2 } from 'lucide-react'
import { adminApi } from '@/data/api'
import { useAdminJobs, useQuartiers } from '@/data/queries'
import type { JobOffer } from '@/data/types'
import { formatDate } from '@/lib/format'
import { Button, EmptyState, ErrorState, SelectField, Skeleton, TextField, cn } from '@/components/ui'
import { AdminTitle, MutationFeedback } from './shared'
import { SlidePanel } from './SlidePanel'

const KIND: Record<JobOffer['kind'], string> = { emploi: 'Emploi', stage: 'Stage', formation: 'Formation' }
const KIND_STYLE: Record<JobOffer['kind'], string> = {
  emploi: 'bg-night text-white',
  stage: 'bg-sand text-ink',
  formation: 'bg-primary-soft text-primary-dark',
}

const schema = z.object({
  title: z.string().trim().min(5, 'Intitulé trop court.'),
  organisation: z.string().trim().min(2, 'Indiquez l’employeur.'),
  kind: z.enum(['emploi', 'stage', 'formation']),
  quartierId: z.string().min(1, 'Sélectionnez un quartier.'),
  deadline: z.string().min(1, 'Date limite requise.'),
  contact: z.string().trim().min(5, 'Téléphone ou e-mail.'),
})
type Values = z.infer<typeof schema>

export default function JobsAdmin() {
  const { data, isPending, isError, refetch } = useAdminJobs()
  const quartiers = useQuartiers()
  const qc = useQueryClient()
  const [adding, setAdding] = useState(false)
  const refresh = () => void qc.invalidateQueries()
  const remove = useMutation({ mutationFn: adminApi.removeJob, onSuccess: refresh })
  const canEdit = useCanEdit('contents')
  const today = new Date().toISOString().slice(0, 10)

  return (
    <div className="flex flex-col gap-4">
      <AdminTitle title="Emploi et formations" intro="Offres d’emploi, stages et formations affichés aux habitants.">
        {canEdit && (
          <Button onClick={() => setAdding(true)} icon={<Plus className="size-4" aria-hidden />} className="min-h-10 px-4 text-sm">
            Nouvelle offre
          </Button>
        )}
      </AdminTitle>
      <MutationFeedback error={remove.error} success={remove.isSuccess ? 'Offre retirée.' : undefined} />

      {isError ? (
        <ErrorState onRetry={() => void refetch()} />
      ) : isPending ? (
        <Skeleton className="h-64 rounded-card" />
      ) : data.length === 0 ? (
        <EmptyState title="Aucune offre en ligne" text="Publiez une première offre avec le bouton « Nouvelle offre »." />
      ) : (
        <ul className="divide-y divide-line overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-line">
          {data.map((j) => {
            const expired = j.deadline < today
            return (
              <li key={j.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
                <span className={cn('rounded-full px-2.5 py-0.5 text-xs font-semibold', KIND_STYLE[j.kind])}>{KIND[j.kind]}</span>
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">{j.title}</p>
                  <p className="text-sm text-ink-soft">
                    {j.organisation} · {quartiers.data?.find((q) => q.id === j.quartierId)?.name} · {j.contact}
                  </p>
                </div>
                <span className={cn('text-sm whitespace-nowrap', expired ? 'font-semibold text-primary' : 'text-ink-soft')}>
                  {expired ? 'Expirée le ' : 'Jusqu’au '}
                  {formatDate(j.deadline, 'fr', { day: 'numeric', month: 'short' })}
                </span>
                {canEdit && (
                <button
                  type="button"
                  disabled={remove.isPending}
                  onClick={() => remove.mutate(j.id)}
                  aria-busy={remove.isPending || undefined}
                  className="grid size-9 place-items-center rounded-full text-ink-soft hover:bg-primary-soft hover:text-primary disabled:opacity-50"
                  aria-label={`Retirer « ${j.title} »`}
                >
                  <Trash2 className="size-4" aria-hidden />
                </button>
                )}
              </li>
            )
          })}
        </ul>
      )}

      <AnimatePresence>{adding && <NewJob onClose={() => setAdding(false)} onDone={refresh} />}</AnimatePresence>
    </div>
  )
}

function NewJob({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const quartiers = useQuartiers()
  const {
    register,
    handleSubmit,
    getValues,
    setValue,
    formState: { errors },
  } = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { kind: 'emploi', quartierId: quartiers.data?.[0]?.id ?? '', organisation: 'Mairie de Ouakam' },
  })
  useEffect(() => {
    if (!getValues('quartierId') && quartiers.data?.[0]) setValue('quartierId', quartiers.data[0].id)
  }, [getValues, quartiers.data, setValue])
  const add = useMutation({
    mutationFn: adminApi.addJob,
    onSuccess: () => {
      onDone()
      onClose()
    },
  })
  return (
    <SlidePanel
      title="Nouvelle offre"
      onClose={onClose}
      footer={
        <Button form="new-job" type="submit" loading={add.isPending} className="w-full">
          Publier l’offre
        </Button>
      }
    >
      <form id="new-job" noValidate onSubmit={handleSubmit((v) => add.mutate(v))} className="flex flex-col gap-4">
        <MutationFeedback error={add.error} />
        <TextField label="Intitulé" placeholder="Ex. : Animateur·rice de centre aéré" error={errors.title?.message} {...register('title')} />
        <TextField label="Employeur ou organisme" error={errors.organisation?.message} {...register('organisation')} />
        <div className="grid grid-cols-2 gap-3">
          <SelectField label="Type" {...register('kind')}>
            {Object.entries(KIND).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </SelectField>
          <SelectField label="Quartier" {...register('quartierId')}>
            {quartiers.data?.map((q) => (
              <option key={q.id} value={q.id}>
                {q.name}
              </option>
            ))}
          </SelectField>
        </div>
        <TextField label="Date limite" type="date" error={errors.deadline?.message} {...register('deadline')} />
        <TextField label="Contact pour postuler" placeholder="Téléphone ou e-mail" error={errors.contact?.message} {...register('contact')} />
      </form>
    </SlidePanel>
  )
}
