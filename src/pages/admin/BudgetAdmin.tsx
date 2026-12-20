import { useState } from 'react'
import { useCanEdit } from '@/lib/permissions'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { AnimatePresence } from 'motion/react'
import { Pencil, Plus, Trash2 } from 'lucide-react'
import { adminApi } from '@/data/api'
import { useAdminBudget, useQuartiers } from '@/data/queries'
import type { BudgetCampaign, BudgetProject } from '@/data/types'
import { formatDate, formatFCFAShort, formatNumber } from '@/lib/format'
import { Button, ErrorState, Skeleton, TextArea, TextField } from '@/components/ui'
import { AdminTitle, MutationFeedback } from './shared'
import { SlidePanel } from './SlidePanel'
import { useLang } from '@/hooks/useLang'

const moneyField = z
  .string()
  .trim()
  .regex(/^\d[\d\s]*$/, 'Montant en FCFA, chiffres uniquement.')
  .refine((value) => Number(value.replace(/\s/g, '')) > 0, 'Le montant doit être supérieur à zéro.')

const campaignSchema = z.object({
  envelope: moneyField,
  endsAt: z.string().min(1, 'Date de clôture requise.'),
})
type CampaignValues = z.infer<typeof campaignSchema>

const projectSchema = z.object({
  titleFr: z.string().trim().min(5, '5 caractères minimum.').max(100, '100 caractères maximum.'),
  titleWo: z.string().trim().min(5, '5 caractères minimum.').max(100, '100 caractères maximum.'),
  descriptionFr: z.string().trim().min(10, '10 caractères minimum.').max(300, '300 caractères maximum.'),
  descriptionWo: z.string().trim().min(10, '10 caractères minimum.').max(300, '300 caractères maximum.'),
  cost: moneyField,
})
type ProjectValues = z.infer<typeof projectSchema>
type ProjectFields = Pick<BudgetProject, 'title' | 'description' | 'cost'>

export default function BudgetAdmin() {
  const { l } = useLang()
  const canEdit = useCanEdit('participation')
  const { data, isPending, isError, refetch } = useAdminBudget()
  const quartiers = useQuartiers()
  const queryClient = useQueryClient()
  const [campaignToEdit, setCampaignToEdit] = useState<BudgetCampaign | null>(null)
  const [projectToEdit, setProjectToEdit] = useState<{ quartierId: string; project?: BudgetProject } | null>(null)
  const [success, setSuccess] = useState('')

  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: ['admin', 'budget'] })
    void queryClient.invalidateQueries({ queryKey: ['budget'] })
  }
  const finish = (message: string) => {
    setSuccess(message)
    refresh()
    setCampaignToEdit(null)
    setProjectToEdit(null)
  }

  const saveCampaign = useMutation({
    mutationFn: adminApi.setBudgetCampaign,
    onMutate: () => setSuccess(''),
    onSuccess: () => finish('Les paramètres de la campagne ont été enregistrés.'),
  })
  const saveProject = useMutation({
    mutationFn: (input: { id?: string; quartierId: string; fields: ProjectFields }) =>
      input.id
        ? adminApi.updateBudgetProject(input.id, input.fields)
        : adminApi.addBudgetProject({ quartierId: input.quartierId, ...input.fields }),
    onMutate: () => setSuccess(''),
    onSuccess: (_result, input) =>
      finish(input.id ? 'Le projet a été modifié.' : 'Le projet a été ajouté au portail.'),
  })
  const removeProject = useMutation({
    mutationFn: adminApi.removeBudgetProject,
    onMutate: () => setSuccess(''),
    onSuccess: () => {
      setSuccess('Le projet a été retiré.')
      refresh()
    },
  })

  if (isError || quartiers.isError) {
    return <ErrorState onRetry={() => { void refetch(); void quartiers.refetch() }} />
  }

  const total = data?.projects.reduce((sum, project) => sum + project.votes, 0) ?? 0
  const endsAt = data?.campaigns[0]?.endsAt

  return (
    <div className="flex flex-col gap-4">
      <AdminTitle
        title="Budget participatif"
        intro={endsAt ? `Vote ouvert jusqu’au ${formatDate(endsAt, 'fr', { dateStyle: 'long' })} · ${formatNumber(total, 'fr')} votes au total` : undefined}
      />
      <MutationFeedback error={removeProject.error} success={success} />
      {isPending || quartiers.isPending ? (
        <Skeleton className="h-96 rounded-card" />
      ) : data ? (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {quartiers.data.map((quartier) => {
            const projects = data.projects
              .filter((project) => project.quartierId === quartier.id)
              .sort((a, b) => b.votes - a.votes)
            const sum = projects.reduce((totalVotes, project) => totalVotes + project.votes, 0)
            const campaign = data.campaigns.find((item) => item.quartierId === quartier.id)

            return (
              <section key={quartier.id} aria-labelledby={`b-${quartier.id}`} className="flex flex-col gap-3 rounded-2xl bg-white shadow-sm p-4 ring-1 ring-line">
                <header className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h2 id={`b-${quartier.id}`} className="font-display text-base font-bold">{quartier.name}</h2>
                    <p className="text-xs text-ink-soft">
                      {formatFCFAShort(campaign?.envelope ?? 0, 'fr')} · {formatNumber(sum, 'fr')} votes
                      {campaign ? ` · ${campaign.endsAt ? `Fin le ${formatDate(campaign.endsAt, 'fr', { dateStyle: 'medium' })}` : 'Campagne à configurer'}` : ''}
                    </p>
                  </div>
                  {canEdit && <div className="flex gap-2">
                    {campaign && (
                      <Button
                        variant="secondary"
                        onClick={() => setCampaignToEdit(campaign)}
                        aria-label={`Modifier la campagne de ${quartier.name}`}
                        className="min-h-9 px-3 text-xs"
                      >
                        Paramètres
                      </Button>
                    )}
                    <Button
                      onClick={() => setProjectToEdit({ quartierId: quartier.id })}
                      aria-label={`Ajouter un projet à ${quartier.name}`}
                      icon={<Plus className="size-4" aria-hidden />}
                      className="min-h-9 px-3 text-xs"
                    >
                      Projet
                    </Button>
                  </div>}
                </header>
                {projects.length ? (
                  <ul className="flex flex-col gap-3">
                    {projects.map((project, index) => {
                      const percentage = sum ? Math.round((project.votes / sum) * 100) : 0
                      return (
                        <li key={project.id} className="group border-t border-line pt-3 text-sm" title={`${l(project.title)} : ${project.votes} votes`}>
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <p className={index === 0 ? 'font-semibold' : 'text-ink-soft'}>{l(project.title)}</p>
                              <p className="mt-0.5 text-xs text-ink-soft">
                                {formatNumber(project.votes, 'fr')} votes · {formatFCFAShort(project.cost, 'fr')} · {percentage} %
                              </p>
                            </div>
                            {canEdit && <div className="flex shrink-0 gap-1">
                              <button
                                type="button"
                                onClick={() => setProjectToEdit({ quartierId: quartier.id, project })}
                                className="grid size-9 place-items-center rounded-full text-ink-soft hover:bg-surface-alt hover:text-ink"
                                aria-label={`Modifier « ${project.title.fr} »`}
                              >
                                <Pencil className="size-4" aria-hidden />
                              </button>
                              {project.votes === 0 ? (
                                <button
                                  type="button"
                                  disabled={removeProject.isPending}
                                  onClick={() => {
                                    if (window.confirm(`Retirer « ${project.title.fr} » du portail ?`)) removeProject.mutate(project.id)
                                  }}
                                  className="grid size-9 place-items-center rounded-full text-ink-soft hover:bg-primary-soft hover:text-primary disabled:opacity-50"
                                  aria-label={`Retirer « ${project.title.fr} »`}
                                >
                                  <Trash2 className="size-4" aria-hidden />
                                </button>
                              ) : null}
                            </div>}
                          </div>
                          <div className="mt-2 h-2 rounded-full bg-surface-alt">
                            <div
                              className={`h-full rounded-full transition-colors ${index === 0 ? 'bg-primary' : 'bg-ink/40 group-hover:bg-ink/60'}`}
                              style={{ width: `${percentage}%` }}
                            />
                          </div>
                        </li>
                      )
                    })}
                  </ul>
                ) : (
                  <p className="border-t border-line pt-3 text-sm text-ink-soft">Aucun projet publié dans ce quartier.</p>
                )}
              </section>
            )
          })}
        </div>
      ) : null}

      <AnimatePresence>
        {campaignToEdit && (
          <CampaignPanel
            campaign={campaignToEdit}
            pending={saveCampaign.isPending}
            error={saveCampaign.error}
            onClose={() => setCampaignToEdit(null)}
            onSubmit={(values) =>
              saveCampaign.mutate({
                ...campaignToEdit,
                envelope: Number(values.envelope.replace(/\s/g, '')),
                endsAt: values.endsAt,
              })
            }
          />
        )}
        {projectToEdit && (
          <ProjectPanel
            quartierName={quartiers.data?.find((item) => item.id === projectToEdit.quartierId)?.name ?? ''}
            project={projectToEdit.project}
            pending={saveProject.isPending}
            error={saveProject.error}
            onClose={() => setProjectToEdit(null)}
            onSubmit={(fields) => saveProject.mutate({ id: projectToEdit.project?.id, quartierId: projectToEdit.quartierId, fields })}
          />
        )}
      </AnimatePresence>
    </div>
  )
}

function CampaignPanel({
  campaign,
  pending,
  error,
  onClose,
  onSubmit,
}: {
  campaign: BudgetCampaign
  pending: boolean
  error: unknown
  onClose: () => void
  onSubmit: (values: CampaignValues) => void
}) {
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<CampaignValues>({
    resolver: zodResolver(campaignSchema),
    defaultValues: { envelope: String(campaign.envelope), endsAt: campaign.endsAt },
  })

  return (
    <SlidePanel
      title="Paramètres de la campagne"
      onClose={onClose}
      footer={
        <Button form="budget-campaign" type="submit" loading={pending} className="w-full">
          Enregistrer
        </Button>
      }
    >
      <form id="budget-campaign" noValidate onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4">
        <MutationFeedback error={error} />
        <TextField
          label="Enveloppe du quartier (FCFA)"
          inputMode="numeric"
          help="Montant attribué à cette campagne de budget participatif."
          error={errors.envelope?.message}
          {...register('envelope')}
        />
        <TextField label="Date de clôture du vote" type="date" error={errors.endsAt?.message} {...register('endsAt')} />
      </form>
    </SlidePanel>
  )
}

function ProjectPanel({
  quartierName,
  project,
  pending,
  error,
  onClose,
  onSubmit,
}: {
  quartierName: string
  project?: BudgetProject
  pending: boolean
  error: unknown
  onClose: () => void
  onSubmit: (fields: ProjectFields) => void
}) {
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<ProjectValues>({
    resolver: zodResolver(projectSchema),
    defaultValues: {
      titleFr: project?.title.fr ?? '',
      titleWo: project?.title.wo ?? '',
      descriptionFr: project?.description.fr ?? '',
      descriptionWo: project?.description.wo ?? '',
      cost: project ? String(project.cost) : '',
    },
  })

  return (
    <SlidePanel
      title={project ? 'Modifier le projet' : `Nouveau projet · ${quartierName}`}
      onClose={onClose}
      footer={
        <Button form="budget-project" type="submit" loading={pending} className="w-full">
          {project ? 'Enregistrer les modifications' : 'Publier le projet'}
        </Button>
      }
    >
      <form
        id="budget-project"
        noValidate
        onSubmit={handleSubmit((values) =>
          onSubmit({
            title: { fr: values.titleFr, wo: values.titleWo },
            description: { fr: values.descriptionFr, wo: values.descriptionWo },
            cost: Number(values.cost.replace(/\s/g, '')),
          }),
        )}
        className="flex flex-col gap-4"
      >
        <MutationFeedback error={error} />
        <TextField label="Titre en français" error={errors.titleFr?.message} {...register('titleFr')} />
        <TextField label="Titre en wolof" error={errors.titleWo?.message} {...register('titleWo')} />
        <TextArea label="Description en français" rows={3} error={errors.descriptionFr?.message} {...register('descriptionFr')} />
        <TextArea label="Description en wolof" rows={3} error={errors.descriptionWo?.message} {...register('descriptionWo')} />
        <TextField
          label="Coût estimé (FCFA)"
          inputMode="numeric"
          help="Le coût est affiché avec le projet sur le portail."
          error={errors.cost?.message}
          {...register('cost')}
        />
      </form>
    </SlidePanel>
  )
}
