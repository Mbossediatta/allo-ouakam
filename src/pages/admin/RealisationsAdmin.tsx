import { useEffect, useState } from 'react'
import { useCanEdit } from '@/lib/permissions'
import { Link } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { AnimatePresence } from 'motion/react'
import { ExternalLink, Plus } from 'lucide-react'
import { adminApi } from '@/data/api'
import { useAdminRealisations, useQuartiers } from '@/data/queries'
import type { ProjectStatus, Realisation } from '@/data/types'
import { formatDate, formatFCFAShort } from '@/lib/format'
import { Button, EmptyState, ErrorState, SelectField, Skeleton, TextArea, TextField, cn } from '@/components/ui'
import type { Localized } from '@/data/types'
import { AdminTitle, ConfirmDelete, EditButton, MutationFeedback } from './shared'
import { SlidePanel } from './SlidePanel'

const CATEGORY_LABEL: Record<Realisation['category'], string> = {
  route: 'Voirie',
  ecole: 'École',
  sante: 'Santé',
  eclairage: 'Éclairage',
  assainissement: 'Assainissement',
  sport: 'Sport',
  marche: 'Marché',
}
const STATUS_LABEL: Record<ProjectStatus, string> = { planned: 'Prévu', ongoing: 'En cours', done: 'Terminé' }
const STATUS_STYLE: Record<ProjectStatus, string> = { planned: 'text-info', ongoing: 'text-warning', done: 'text-success' }

const schema = z.object({
  title: z.string().trim().min(5, 'Titre trop court.'),
  summary: z.string().trim().min(10, 'Décrivez le chantier en une phrase.').max(180, '180 caractères maximum.'),
  quartierId: z.string().min(1, 'Sélectionnez un quartier.'),
  category: z.enum(['route', 'ecole', 'sante', 'eclairage', 'assainissement', 'sport', 'marche']),
  status: z.enum(['planned', 'ongoing', 'done']),
  cost: z.string().regex(/^(\d[\d\s]*)?$/, 'Montant en FCFA, chiffres uniquement.'),
  date: z.string().min(1, 'Date requise.'),
})
type Values = z.infer<typeof schema>

/** Garde la traduction wolof si elle avait été saisie à part ; sinon elle suit le français. */
const keepWo = (old: Localized | undefined, fr: string): Localized => ({ fr, wo: old && old.wo !== old.fr ? old.wo : fr })

export default function RealisationsAdmin() {
  const { data, isPending, isError, refetch } = useAdminRealisations()
  const quartiers = useQuartiers()
  const qc = useQueryClient()
  const [panel, setPanel] = useState<'new' | Realisation | null>(null)
  const refresh = () => void qc.invalidateQueries()
  const setStatus = useMutation({ mutationFn: (v: { id: string; status: ProjectStatus }) => adminApi.setRealisationStatus(v.id, v.status), onSuccess: refresh })
  const remove = useMutation({ mutationFn: adminApi.removeRealisation, onSuccess: refresh })
  const canEdit = useCanEdit('contents')
  const total = data?.reduce((s, r) => s + (r.cost ?? 0), 0) ?? 0

  return (
    <div className="flex flex-col gap-4">
      <AdminTitle
        title="Chantiers et réalisations"
        intro={data ? `${data.length} chantiers publiés · ${formatFCFAShort(total, 'fr')} engagés (montants internes, non publiés).` : undefined}
      >
        {canEdit && (
          <Button onClick={() => setPanel('new')} icon={<Plus className="size-4" aria-hidden />} className="min-h-10 px-4 text-sm">
            Nouveau chantier
          </Button>
        )}
      </AdminTitle>
      <MutationFeedback error={setStatus.error ?? remove.error} />

      {isError ? (
        <ErrorState onRetry={() => void refetch()} />
      ) : isPending ? (
        <Skeleton className="h-80 rounded-card" />
      ) : data.length === 0 ? (
        <EmptyState title="Aucun chantier publié" text="Ajoutez un premier chantier avec le bouton « Nouveau chantier »." />
      ) : (
        <ul className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {data.map((r) => (
            <li key={r.id} className="flex min-w-0 flex-col gap-3 rounded-2xl bg-white shadow-sm p-4 ring-1 ring-line">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-semibold tracking-wide text-ink-soft uppercase">
                    {CATEGORY_LABEL[r.category]} · {quartiers.data?.find((q) => q.id === r.quartierId)?.name}
                  </p>
                  <p className="mt-0.5 font-semibold">{r.title.fr}</p>
                  <p className="line-clamp-2 text-sm text-ink-soft">{r.summary.fr}</p>
                </div>
                <Link
                  to={`/realisations/${r.id}`}
                  target="_blank"
                  className="grid size-8 shrink-0 place-items-center rounded-full text-ink-soft hover:bg-surface-alt hover:text-ink"
                  aria-label={`Voir « ${r.title.fr} » sur le portail`}
                >
                  <ExternalLink className="size-4" aria-hidden />
                </Link>
              </div>
              <div className="mt-auto flex flex-wrap items-center gap-3 border-t border-line pt-3 text-sm">
                {r.cost ? (
                  <span className="font-semibold text-primary tabular-nums">{formatFCFAShort(r.cost, 'fr')}</span>
                ) : (
                  <span className="text-ink-soft italic">Montant non renseigné</span>
                )}
                <span className="text-ink-soft">{formatDate(r.date, 'fr', { month: 'short', year: 'numeric' })}</span>
                <label className="ml-auto">
                  <span className="sr-only">Statut de « {r.title.fr} »</span>
                  <select
                    value={r.status}
                    disabled={setStatus.isPending || !canEdit}
                    onChange={(e) => setStatus.mutate({ id: r.id, status: e.target.value as ProjectStatus })}
                    aria-busy={setStatus.isPending || undefined}
                    className={cn('h-9 rounded-full border border-line bg-white px-3 text-sm font-semibold', STATUS_STYLE[r.status])}
                  >
                    {(Object.keys(STATUS_LABEL) as ProjectStatus[]).map((s) => (
                      <option key={s} value={s}>
                        {STATUS_LABEL[s]}
                      </option>
                    ))}
                  </select>
                </label>
                {canEdit && (
                  <div className="flex items-center gap-0.5">
                    <EditButton label={`Modifier « ${r.title.fr} »`} onClick={() => setPanel(r)} />
                    <ConfirmDelete label={`Retirer « ${r.title.fr} »`} pending={remove.isPending} onConfirm={() => remove.mutate(r.id)} />
                  </div>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}

      <AnimatePresence>
        {panel && (
          <RealisationForm key={panel === 'new' ? 'new' : panel.id} item={panel === 'new' ? undefined : panel} onClose={() => setPanel(null)} onDone={refresh} />
        )}
      </AnimatePresence>
    </div>
  )
}

function RealisationForm({ item, onClose, onDone }: { item?: Realisation; onClose: () => void; onDone: () => void }) {
  const quartiers = useQuartiers()
  const {
    register,
    handleSubmit,
    getValues,
    setValue,
    formState: { errors },
  } = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: item
      ? {
          title: item.title.fr,
          summary: item.summary.fr,
          quartierId: item.quartierId,
          category: item.category,
          status: item.status,
          cost: item.cost ? String(item.cost) : '',
          date: item.date.slice(0, 10),
        }
      : { quartierId: quartiers.data?.[0]?.id ?? '', category: 'route', status: 'planned', date: new Date().toISOString().slice(0, 10) },
  })
  useEffect(() => {
    if (!getValues('quartierId') && quartiers.data?.[0]) setValue('quartierId', quartiers.data[0].id)
  }, [getValues, quartiers.data, setValue])
  const add = useMutation({
    mutationFn: (v: Values) => {
      const input = {
        ...v,
        cost: v.cost.trim() ? Number(v.cost.replace(/\s/g, '')) : undefined,
        title: keepWo(item?.title, v.title),
        summary: keepWo(item?.summary, v.summary),
        // Photos et vidéo déjà en ligne : conservées telles quelles.
        photo: item?.photo,
        photoBefore: item?.photoBefore,
      }
      return item ? adminApi.updateRealisation(item.id, input) : adminApi.addRealisation(input)
    },
    onSuccess: () => {
      onDone()
      onClose()
    },
  })
  return (
    <SlidePanel
      title={item ? 'Modifier le chantier' : 'Nouveau chantier'}
      onClose={onClose}
      footer={
        <Button form="new-real" type="submit" loading={add.isPending} className="w-full">
          {item ? 'Enregistrer les modifications' : 'Publier le chantier'}
        </Button>
      }
    >
      <form id="new-real" noValidate onSubmit={handleSubmit((v) => add.mutate(v))} className="flex flex-col gap-4">
        <MutationFeedback error={add.error} />
        <TextField label="Intitulé" placeholder="Ex. : Réfection du marché de Ouakam" error={errors.title?.message} {...register('title')} />
        <TextArea label="Résumé" rows={2} error={errors.summary?.message} {...register('summary')} />
        <div className="grid grid-cols-2 gap-3">
          <SelectField label="Quartier" {...register('quartierId')}>
            {quartiers.data?.map((q) => (
              <option key={q.id} value={q.id}>
                {q.name}
              </option>
            ))}
          </SelectField>
          <SelectField label="Domaine" {...register('category')}>
            {Object.entries(CATEGORY_LABEL).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </SelectField>
          <SelectField label="Statut" {...register('status')}>
            {Object.entries(STATUS_LABEL).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </SelectField>
          <TextField label="Date" type="date" error={errors.date?.message} {...register('date')} />
        </div>
        <TextField
          label="Coût (FCFA)"
          optionalLabel="facultatif"
          help="Usage interne : le montant n’est jamais affiché sur le portail."
          inputMode="numeric"
          placeholder="Ex. : 45 000 000"
          error={errors.cost?.message}
          {...register('cost')}
        />
        <p className="text-xs text-ink-soft">Les photos avant / après seront ajoutées par le service communication.</p>
      </form>
    </SlidePanel>
  )
}
