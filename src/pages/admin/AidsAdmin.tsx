import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { AnimatePresence } from 'motion/react'
import { Check, CircleCheckBig, Download, PackageCheck, Phone, Plus, RotateCcw, Search, UserRound, X } from 'lucide-react'
import { adminApi, type AidProgramInput } from '@/data/api'
import { fileUrl } from '@/data/http'
import { useAdminAidPrograms, useAdminAidRequests, useQuartiers } from '@/data/queries'
import type { AidCategory, AidProgramKind, AidStatus, StaffAidProgram, StaffAidRequest } from '@/data/types'
import { formatDate, formatFCFA } from '@/lib/format'
import { useCanEdit } from '@/lib/permissions'
import { Button, EmptyState, ErrorState, SelectField, Skeleton, TextArea, TextField, cn } from '@/components/ui'
import { StaggerItem, StaggerList } from '@/components/motion'
import { AdminTitle, ago, ConfirmDelete, EditButton, MutationFeedback } from './shared'
import { SlidePanel } from './SlidePanel'

const STATUS_LABEL: Record<AidStatus, string> = { received: 'Reçu', review: 'En étude', accepted: 'Accepté', refused: 'Non retenu', delivered: 'Aide remise' }
const STATUS_STYLE: Record<AidStatus, string> = {
  received: 'bg-warning/10 text-warning',
  review: 'bg-info/10 text-info',
  accepted: 'bg-success/10 text-success',
  refused: 'bg-ink/5 text-ink-soft',
  delivered: 'bg-success text-white',
}
const KIND_LABEL: Record<AidProgramKind, string> = { aide: 'Aide', financement: 'Financement' }
const CATEGORY_LABEL: Record<AidCategory, string> = {
  projet: 'Projet ou activité',
  association: 'Association, groupement',
  social: 'Situation difficile',
  autre: 'Autre',
}

type StatusFilter = 'todo' | 'accepted' | 'delivered' | 'refused' | 'all'
const FILTERS: { value: StatusFilter; label: string; match: (s: AidStatus) => boolean }[] = [
  { value: 'todo', label: 'À étudier', match: (s) => s === 'received' || s === 'review' },
  { value: 'accepted', label: 'À remettre', match: (s) => s === 'accepted' },
  { value: 'delivered', label: 'Aides remises', match: (s) => s === 'delivered' },
  { value: 'refused', label: 'Non retenus', match: (s) => s === 'refused' },
  { value: 'all', label: 'Tous', match: () => true },
]

export default function AidsAdmin() {
  const [tab, setTab] = useState<'requests' | 'programs'>('requests')
  return (
    <div className="flex flex-col gap-4">
      <AdminTitle
        title="Aides et financements"
        intro="Publiez les aides de la mairie (Tabaski, rentrée scolaire…) et étudiez les dossiers déposés par les habitants. Votre réponse s’affiche dans leur espace."
      />
      <div role="tablist" aria-label="Aides" className="flex gap-1 self-start rounded-full bg-white p-1 ring-1 ring-line">
        {(
          [
            ['requests', 'Dossiers reçus'],
            ['programs', 'Aides publiées'],
          ] as const
        ).map(([value, label]) => (
          <button
            key={value}
            role="tab"
            aria-selected={tab === value}
            onClick={() => setTab(value)}
            className={cn('min-h-9 rounded-full px-4 text-sm font-semibold transition-colors', tab === value ? 'bg-night text-white' : 'text-ink-soft hover:text-ink')}
          >
            {label}
          </button>
        ))}
      </div>
      {tab === 'requests' ? <Requests /> : <Programs />}
    </div>
  )
}

// ---------- Dossiers ----------
function Requests() {
  const { data, isPending, isError, refetch } = useAdminAidRequests()
  const programs = useAdminAidPrograms()
  const quartiers = useQuartiers()
  const [status, setStatus] = useState<StatusFilter>('todo')
  const [program, setProgram] = useState('')
  const [query, setQuery] = useState('')
  const [deciding, setDeciding] = useState<StaffAidRequest | null>(null)
  const qName = (id?: string) => quartiers.data?.find((q) => q.id === id)?.name ?? '—'

  const byProgram = (data ?? []).filter((r) => !program || (program === 'free' ? !r.programId : r.programId === program))
  const q = query.trim().toLowerCase()
  const list = byProgram
    .filter((r) => FILTERS.find((f) => f.value === status)!.match(r.status))
    .filter((r) => !q || [r.name, r.phone, r.reference, r.projectTitle ?? ''].some((v) => v.toLowerCase().includes(q)))

  const exportCsv = () => {
    const cell = (v: string | number | undefined) => `"${String(v ?? '').replace(/"/g, '""')}"`
    const rows = [
      ['Référence', 'Nom', 'Téléphone', 'Quartier', 'Aide ou projet', 'Montant demandé (FCFA)', 'État', 'Réponse', 'Déposé le'],
      ...list.map((r) => [
        r.reference,
        r.name,
        r.phone,
        qName(r.quartierId),
        r.programTitle?.fr ?? r.projectTitle,
        r.amount,
        STATUS_LABEL[r.status],
        r.answer,
        formatDate(r.createdAt, 'fr', { dateStyle: 'short' }),
      ]),
    ]
    // Point-virgule et BOM : Excel en français ouvre le fichier directement, accents compris.
    const csv = '﻿' + rows.map((row) => row.map(cell).join(';')).join('\r\n')
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
    a.download = `dossiers-aides-${new Date().toISOString().slice(0, 10)}.csv`
    a.click()
    URL.revokeObjectURL(a.href)
  }

  return (
    <>
      <div className="flex flex-wrap items-center gap-3">
        <div role="tablist" aria-label="État" className="no-scrollbar flex max-w-full gap-1 overflow-x-auto rounded-full bg-white p-1 ring-1 ring-line">
          {FILTERS.map((f) => (
            <button
              key={f.value}
              role="tab"
              aria-selected={status === f.value}
              onClick={() => setStatus(f.value)}
              className={cn(
                'min-h-8 shrink-0 whitespace-nowrap rounded-full px-3.5 text-sm font-medium transition-colors',
                status === f.value ? 'bg-night text-white' : 'text-ink-soft hover:text-ink',
              )}
            >
              {f.label}
              <span className="ml-1.5 text-xs tabular-nums opacity-70">{byProgram.filter((r) => f.match(r.status)).length}</span>
            </button>
          ))}
        </div>
        <select
          value={program}
          onChange={(e) => setProgram(e.target.value)}
          aria-label="Aide"
          className="h-10 max-w-full rounded-full border border-line bg-white px-4 text-sm"
        >
          <option value="">Toutes les aides</option>
          <option value="free">Demandes libres de financement</option>
          {programs.data?.map((p) => (
            <option key={p.id} value={p.id}>
              {p.title.fr}
            </option>
          ))}
        </select>
        <label className="flex h-10 min-w-48 flex-1 items-center gap-2 rounded-full border border-line bg-white px-4 text-sm sm:max-w-64">
          <Search className="size-4 text-ink-soft" aria-hidden />
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Nom, numéro, référence" className="w-full bg-transparent outline-none" aria-label="Rechercher un dossier" />
        </label>
        <Button variant="ghost" onClick={exportCsv} disabled={!list.length} icon={<Download className="size-4" aria-hidden />} className="min-h-10 px-4 text-sm">
          Exporter la liste
        </Button>
      </div>

      {isError ? (
        <ErrorState onRetry={() => void refetch()} />
      ) : isPending ? (
        <Skeleton className="h-64 rounded-card" />
      ) : list.length === 0 ? (
        <EmptyState title="Aucun dossier" text="Aucun dossier ne correspond à ces critères." />
      ) : (
        <StaggerList className="grid grid-cols-1 gap-3 xl:grid-cols-2">
          {list.map((r) => (
            <StaggerItem key={r.reference} className="min-w-0">
              <RequestCard r={r} quartier={qName(r.quartierId)} onDecide={() => setDeciding(r)} />
            </StaggerItem>
          ))}
        </StaggerList>
      )}

      <AnimatePresence>{deciding && <Decide request={deciding} onClose={() => setDeciding(null)} />}</AnimatePresence>
    </>
  )
}

function RequestCard({ r, quartier, onDecide }: { r: StaffAidRequest; quartier: string; onDecide: () => void }) {
  const canEdit = useCanEdit('aids')
  const qc = useQueryClient()
  const refresh = () => void qc.invalidateQueries({ queryKey: ['admin'] })
  const remove = useMutation({ mutationFn: () => adminApi.removeAidRequest(r.reference), onSuccess: refresh })
  const deliver = useMutation({ mutationFn: () => adminApi.setAidRequest(r.reference, 'delivered'), onSuccess: refresh })
  return (
    <article className="flex h-full flex-col gap-3 rounded-2xl bg-white shadow-sm p-4 ring-1 ring-line">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-semibold">{r.programTitle?.fr ?? r.projectTitle}</p>
          <p className="text-sm text-ink-soft">
            {r.programTitle ? 'Aide publiée' : `${CATEGORY_LABEL[r.category ?? 'autre']}${r.amount ? ` · ${formatFCFA(r.amount, 'fr')}` : ''}`}
          </p>
        </div>
        <span className={cn('rounded-full px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap', STATUS_STYLE[r.status])}>{STATUS_LABEL[r.status]}</span>
      </div>
      <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
        <span className="inline-flex items-center gap-1.5 font-medium">
          <UserRound className="size-3.5 text-ink-soft" aria-hidden />
          {r.name}
        </span>
        <a href={`tel:+221${r.phone}`} className="inline-flex items-center gap-1.5 text-primary underline-offset-4 hover:underline">
          <Phone className="size-3.5" aria-hidden />
          {r.phone.replace(/(\d{2})(\d{3})(\d{2})(\d{2})/, '$1 $2 $3 $4')}
        </a>
        <span className="text-ink-soft">{quartier}</span>
        {r.relay && <span className="rounded-full bg-sand px-2 py-0.5 text-xs">Déposé par un agent</span>}
      </p>
      {r.message && <p className="whitespace-pre-line text-sm">{r.message}</p>}
      {r.photoUrls.length > 0 && (
        <ul className="flex gap-2">
          {r.photoUrls.map((url, i) => (
            <li key={url}>
              <a href={fileUrl(url)} target="_blank" rel="noopener noreferrer" title="Ouvrir la photo en grand" className="block overflow-hidden rounded-control ring-1 ring-line">
                <img src={fileUrl(url)} alt={`Pièce jointe ${i + 1}`} loading="lazy" className="size-20 bg-surface-alt object-cover" />
              </a>
            </li>
          ))}
        </ul>
      )}
      {r.voiceUrl && (
        <audio controls preload="metadata" src={fileUrl(r.voiceUrl)} className="w-full">
          <a href={fileUrl(r.voiceUrl)}>Écouter le message vocal</a>
        </audio>
      )}
      {r.answer && (
        <p className="rounded-control bg-sand p-3 text-sm">
          <span className="font-semibold">Réponse envoyée : </span>
          {r.answer}
        </p>
      )}
      <div className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3">
        <span className="text-xs text-ink-soft">
          {r.reference} · déposé {ago(r.createdAt)}
        </span>
        {canEdit && (
          <div className="flex flex-wrap items-center gap-1.5">
            <ConfirmDelete label={`Supprimer le dossier ${r.reference}`} pending={remove.isPending} onConfirm={() => remove.mutate()} />
            {r.status === 'accepted' && (
              <Button variant="whatsapp" className="min-h-9 px-4 text-sm" loading={deliver.isPending} onClick={() => deliver.mutate()} icon={<PackageCheck className="size-4" aria-hidden />}>
                Aide remise
              </Button>
            )}
            <Button variant={r.status === 'accepted' ? 'ghost' : 'primary'} className="min-h-9 px-4 text-sm" onClick={onDecide}>
              {r.status === 'received' || r.status === 'review' ? 'Répondre' : 'Modifier'}
            </Button>
          </div>
        )}
      </div>
      <MutationFeedback error={remove.error ?? deliver.error} />
    </article>
  )
}

function Decide({ request, onClose }: { request: StaffAidRequest; onClose: () => void }) {
  const qc = useQueryClient()
  const [status, setStatus] = useState<AidStatus>(request.status === 'received' ? 'review' : request.status)
  const [answer, setAnswer] = useState(request.answer ?? '')
  const save = useMutation({
    mutationFn: () => adminApi.setAidRequest(request.reference, status, answer.trim() || undefined),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['admin'] })
      onClose()
    },
  })
  const needsAnswer = (status === 'accepted' || status === 'refused') && !answer.trim()
  return (
    <SlidePanel
      title={`Dossier ${request.reference}`}
      onClose={onClose}
      footer={
        <Button className="w-full" loading={save.isPending} disabled={needsAnswer} onClick={() => save.mutate()}>
          Enregistrer
        </Button>
      }
    >
      <div className="flex flex-col gap-5">
        <MutationFeedback error={save.error} />
        <p className="text-sm text-ink-soft">
          {request.name} · {request.programTitle?.fr ?? request.projectTitle}
        </p>
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1 font-medium">Décision</legend>
          {(
            [
              ['review', 'En étude', 'Le dossier est en cours d’examen.', Search],
              ['accepted', 'Accepté', 'L’habitant est prévenu dans son espace.', Check],
              ['refused', 'Non retenu', 'Expliquez brièvement pourquoi.', X],
              ['delivered', 'Aide remise', 'Le bénéficiaire a reçu son aide : le dossier est terminé.', PackageCheck],
            ] as const
          ).map(([value, label, hint, Icon]) => (
            <label
              key={value}
              className={cn(
                'flex cursor-pointer items-start gap-3 rounded-control border p-3 transition-colors has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-info',
                status === value ? 'border-primary bg-primary-soft' : 'border-line hover:border-primary/50',
              )}
            >
              <input type="radio" name="status" value={value} checked={status === value} onChange={() => setStatus(value)} className="sr-only" />
              <Icon className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden />
              <span className="flex flex-col">
                <span className="font-semibold">{label}</span>
                <span className="text-sm text-ink-soft">{hint}</span>
              </span>
            </label>
          ))}
        </fieldset>
        <TextArea
          label="Réponse à l’habitant"
          help="Elle s’affiche dans « Mon espace » de l’habitant. Ex. : « Retrait à la mairie le 10 juin, avec votre carte d’identité. »"
          error={needsAnswer ? 'Écrivez la réponse avant d’accepter ou de refuser.' : undefined}
          value={answer}
          maxLength={600}
          onChange={(e) => setAnswer(e.target.value)}
        />
      </div>
    </SlidePanel>
  )
}

// ---------- Aides publiées ----------
function Programs() {
  const { data, isPending, isError, refetch } = useAdminAidPrograms()
  const qc = useQueryClient()
  const canEdit = useCanEdit('aids')
  const [editing, setEditing] = useState<StaffAidProgram | 'new' | null>(null)
  const refresh = () => void qc.invalidateQueries()
  const toggle = useMutation({ mutationFn: (p: StaffAidProgram) => adminApi.setAidProgramClosed(p.id, !p.closed), onSuccess: refresh })
  const remove = useMutation({ mutationFn: adminApi.removeAidProgram, onSuccess: refresh })
  const today = new Date().toISOString().slice(0, 10)

  return (
    <>
      {canEdit && (
        <Button onClick={() => setEditing('new')} icon={<Plus className="size-4" aria-hidden />} className="min-h-10 self-start px-4 text-sm">
          Publier une aide
        </Button>
      )}
      <MutationFeedback error={toggle.error ?? remove.error} />
      {isError ? (
        <ErrorState onRetry={() => void refetch()} />
      ) : isPending ? (
        <Skeleton className="h-64 rounded-card" />
      ) : data.length === 0 ? (
        <EmptyState title="Aucune aide publiée" text="Publiez une aide (Tabaski, rentrée scolaire, fonds pour les jeunes…) : les habitants pourront déposer leur dossier en ligne." />
      ) : (
        <ul className="divide-y divide-line overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-line">
          {data.map((p) => {
            const state = p.closed ? 'Terminée' : p.deadline < today ? 'Date passée' : 'Ouverte'
            return (
              <li key={p.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
                <span className={cn('rounded-full px-2.5 py-0.5 text-xs font-semibold', p.open ? 'bg-success/10 text-success' : 'bg-ink/5 text-ink-soft')}>{state}</span>
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">{p.title.fr}</p>
                  <p className="text-sm text-ink-soft">
                    {KIND_LABEL[p.kind]} · jusqu’au {formatDate(p.deadline, 'fr', { day: 'numeric', month: 'short', year: 'numeric' })}
                    {p.amount != null && ` · ${formatFCFA(p.amount, 'fr')}`}
                  </p>
                </div>
                <p className="text-sm tabular-nums">
                  <span className="font-semibold">{p.counts.total}</span> dossier{p.counts.total > 1 ? 's' : ''} ·{' '}
                  <span className="font-semibold">{p.counts.pending}</span> à étudier · <span className="font-semibold">{p.counts.accepted}</span> accepté
                  {p.counts.accepted > 1 ? 's' : ''}
                </p>
                {canEdit && (
                  <div className="flex flex-wrap items-center gap-1">
                    <EditButton label={`Modifier « ${p.title.fr} »`} onClick={() => setEditing(p)} />
                    {p.counts.total === 0 && (
                      <ConfirmDelete label={`Retirer « ${p.title.fr} »`} pending={remove.isPending} onConfirm={() => remove.mutate(p.id)} />
                    )}
                    <Button
                      variant={p.closed ? 'secondary' : 'ghost'}
                      className="min-h-9 px-3 text-sm"
                      disabled={toggle.isPending}
                      onClick={() => toggle.mutate(p)}
                      icon={p.closed ? <RotateCcw className="size-4" aria-hidden /> : <CircleCheckBig className="size-4" aria-hidden />}
                    >
                      {p.closed ? 'Rouvrir' : 'Marquer comme terminée'}
                    </Button>
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      )}
      <AnimatePresence>
        {editing && <ProgramForm program={editing === 'new' ? undefined : editing} onClose={() => setEditing(null)} onDone={refresh} />}
      </AnimatePresence>
    </>
  )
}

const programSchema = z.object({
  kind: z.enum(['aide', 'financement']),
  titleFr: z.string().trim().min(3, 'Intitulé trop court.').max(120),
  titleWo: z.string().trim().max(120),
  descriptionFr: z.string().trim().min(10, 'Décrivez l’aide en une ou deux phrases.').max(1200),
  descriptionWo: z.string().trim().max(1200),
  documentsFr: z.string().trim().max(600),
  documentsWo: z.string().trim().max(600),
  amount: z.string().refine((v) => !v.trim() || Number(v.replace(/\D/g, '')) > 0, 'Montant en FCFA, ou laissez vide.'),
  deadline: z.string().min(1, 'Date limite requise.'),
})
type ProgramValues = z.infer<typeof programSchema>

function ProgramForm({ program, onClose, onDone }: { program?: StaffAidProgram; onClose: () => void; onDone: () => void }) {
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<ProgramValues>({
    resolver: zodResolver(programSchema),
    defaultValues: {
      kind: program?.kind ?? 'aide',
      titleFr: program?.title.fr ?? '',
      titleWo: program?.title.wo ?? '',
      descriptionFr: program?.description.fr ?? '',
      descriptionWo: program?.description.wo ?? '',
      documentsFr: program?.documents.fr ?? '',
      documentsWo: program?.documents.wo ?? '',
      amount: program?.amount != null ? String(program.amount) : '',
      deadline: program?.deadline ?? '',
    },
  })
  const save = useMutation({
    mutationFn: (v: ProgramValues) => {
      const input: AidProgramInput = {
        kind: v.kind,
        title: { fr: v.titleFr, wo: v.titleWo },
        description: { fr: v.descriptionFr, wo: v.descriptionWo },
        documents: { fr: v.documentsFr, wo: v.documentsWo },
        amount: v.amount.trim() ? Number(v.amount.replace(/\D/g, '')) : null,
        deadline: v.deadline,
      }
      return program ? adminApi.updateAidProgram(program.id, input) : adminApi.addAidProgram(input)
    },
    onSuccess: () => {
      onDone()
      onClose()
    },
  })
  return (
    <SlidePanel
      title={program ? 'Modifier l’aide' : 'Publier une aide'}
      onClose={onClose}
      footer={
        <Button form="aid-program" type="submit" loading={save.isPending} className="w-full">
          {program ? 'Enregistrer' : 'Publier l’aide'}
        </Button>
      }
    >
      <form id="aid-program" noValidate onSubmit={handleSubmit((v) => save.mutate(v))} className="flex flex-col gap-4">
        <MutationFeedback error={save.error} />
        <SelectField label="Type" {...register('kind')}>
          <option value="aide">Aide (Tabaski, rentrée scolaire, vivres…)</option>
          <option value="financement">Financement (fonds pour les jeunes, les femmes, les GIE…)</option>
        </SelectField>
        <TextField label="Intitulé" placeholder="Ex. : Aide Tabaski 2027" error={errors.titleFr?.message} {...register('titleFr')} />
        <TextArea label="Description" placeholder="À qui s’adresse l’aide, ce qu’elle comprend, comment elle est remise." error={errors.descriptionFr?.message} {...register('descriptionFr')} />
        <TextArea label="Pièces à fournir" optionalLabel="facultatif" placeholder="Ex. : carte d’identité, certificat de résidence" {...register('documentsFr')} />
        <div className="grid grid-cols-2 gap-3">
          <TextField label="Montant par personne (FCFA)" optionalLabel="facultatif" inputMode="numeric" error={errors.amount?.message} {...register('amount')} />
          <TextField label="Date limite de dépôt" type="date" error={errors.deadline?.message} {...register('deadline')} />
        </div>
        <details className="rounded-control border border-line p-3">
          <summary className="cursor-pointer font-medium">Version en wolof (facultatif)</summary>
          <div className="mt-3 flex flex-col gap-4">
            <p className="text-xs text-ink-soft">Sans traduction, le texte français s’affiche aussi en wolof.</p>
            <TextField label="Intitulé en wolof" {...register('titleWo')} />
            <TextArea label="Description en wolof" {...register('descriptionWo')} />
            <TextArea label="Pièces à fournir en wolof" {...register('documentsWo')} />
          </div>
        </details>
      </form>
    </SlidePanel>
  )
}
