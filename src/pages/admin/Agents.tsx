import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { AnimatePresence } from 'motion/react'
import { Check, Minus, Plus, ShieldCheck, Trash2, Users } from 'lucide-react'
import { adminApi } from '@/data/api'
import { useStaffAccountDrafts } from '@/data/queries'
import type { StaffRole } from '@/data/types'
import { formatDate } from '@/lib/format'
import { Button, ErrorState, SelectField, Skeleton, TextField } from '@/components/ui'
import { AdminTitle, MutationFeedback } from './shared'
import { SlidePanel } from './SlidePanel'
import { isValidPhone, normalizePhone } from '@/lib/format'

const ROLE_NAMES = [
  'Maire',
  'Cabinet du maire',
  'Relations avec les usagers',
  'Services techniques',
  'Communication',
  'Administrateur',
] as const

const MODULES = ['Signalements', 'Rendez-vous', 'Agenda', 'Participation', 'Contenus', 'Agents et journal'] as const
type Access = 'full' | 'read' | 'none'

const ROLES: { role: StaffRole; who: string; people: number; access: Access[] }[] = [
  { role: 'Maire', who: 'Vue d’ensemble, validation des rendez-vous', people: 1, access: ['read', 'full', 'full', 'read', 'read', 'read'] },
  { role: 'Cabinet du maire', who: 'Rendez-vous, agenda, communiqués', people: 3, access: ['read', 'full', 'full', 'read', 'full', 'none'] },
  { role: 'Relations avec les usagers', who: 'Tri et suivi des signalements', people: 4, access: ['full', 'read', 'none', 'read', 'none', 'none'] },
  { role: 'Services techniques', who: 'Voirie, éclairage, assainissement', people: 6, access: ['full', 'none', 'none', 'none', 'read', 'none'] },
  { role: 'Communication', who: 'Actualités, chantiers, emploi', people: 2, access: ['read', 'none', 'none', 'full', 'full', 'none'] },
  { role: 'Administrateur', who: 'Comptes, rôles, journal', people: 1, access: ['full', 'full', 'full', 'full', 'full', 'full'] },
]

const accountSchema = z.object({
  name: z.string().trim().min(2, 'Saisissez le nom complet.').max(80, '80 caractères maximum.'),
  phone: z.string().trim().refine(isValidPhone, 'Saisissez un numéro sénégalais valide, ex. 77 123 45 67.'),
  role: z.enum(ROLE_NAMES),
})
type AccountValues = z.infer<typeof accountSchema>

function Cell({ a }: { a: Access }) {
  if (a === 'full')
    return (
      <span className="inline-flex items-center gap-1 text-xs font-semibold text-success">
        <Check className="size-4" aria-hidden />
        Modifier
      </span>
    )
  if (a === 'read') return <span className="text-xs font-medium text-ink-soft">Consulter</span>
  return (
    <span className="inline-flex text-ink-soft/40">
      <Minus className="size-4" aria-hidden />
      <span className="sr-only">Aucun accès</span>
    </span>
  )
}

export default function Agents() {
  const drafts = useStaffAccountDrafts()
  const queryClient = useQueryClient()
  const [adding, setAdding] = useState(false)
  const [success, setSuccess] = useState('')

  const remove = useMutation({
    mutationFn: adminApi.removeStaffAccountDraft,
    onMutate: () => setSuccess(''),
    onSuccess: () => {
      setSuccess('La fiche de démonstration a été retirée.')
      void queryClient.invalidateQueries({ queryKey: ['admin', 'staffAccountDrafts'] })
    },
  })

  return (
    <div className="flex flex-col gap-4">
      <AdminTitle
        title="Agents et accès"
        intro="Préparez les fiches des agents avec leur numéro de connexion et attribuez un rôle. Les accès réels seront activés lors du branchement du backend."
      >
        <Button
          onClick={() => {
            setSuccess('')
            setAdding(true)
          }}
          icon={<Plus className="size-4" aria-hidden />}
          className="min-h-10 px-4 text-sm"
        >
          Ajouter un agent
        </Button>
      </AdminTitle>

      <MutationFeedback error={remove.error} success={success} />

      <section aria-labelledby="account-drafts-title" className="flex flex-col gap-3">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 id="account-drafts-title" className="font-display text-lg font-bold">Fiches d’agents préparées</h2>
            <p className="mt-1 text-sm text-ink-soft">Données de démonstration, sans compte de connexion actif.</p>
          </div>
          {drafts.data && (
            <span className="rounded-full bg-white px-3 py-1 text-xs font-semibold text-ink-soft ring-1 ring-line">
              {drafts.data.length} fiche{drafts.data.length === 1 ? '' : 's'}
            </span>
          )}
        </div>

        {drafts.isError ? (
          <ErrorState onRetry={() => void drafts.refetch()} />
        ) : drafts.isPending ? (
          <Skeleton className="h-28 rounded-2xl" />
        ) : drafts.data.length ? (
          <ul className="grid gap-3 md:grid-cols-2">
            {drafts.data.map((draft) => (
              <li key={draft.id} className="flex min-w-0 items-start gap-3 rounded-2xl bg-white p-4 ring-1 ring-line/80 shadow-sm">
                <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary-soft text-primary">
                  <Users className="size-5" aria-hidden />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold">{draft.name}</p>
                  <p className="truncate text-sm text-ink-soft">{draft.phone || 'Téléphone à renseigner'}</p>
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <span className="rounded-full bg-surface-alt px-2.5 py-1 text-xs font-semibold">{draft.role}</span>
                    <span className="text-xs text-ink-soft">Fiche démo · {formatDate(draft.createdAt, 'fr', { dateStyle: 'medium' })}</span>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={remove.isPending}
                  onClick={() => {
                    if (window.confirm(`Retirer la fiche de démonstration de ${draft.name} ?`)) remove.mutate(draft.id)
                  }}
                  className="grid size-9 shrink-0 place-items-center rounded-xl text-ink-soft transition-colors duration-150 hover:bg-primary-soft hover:text-primary disabled:opacity-50"
                  aria-label={`Retirer la fiche de ${draft.name}`}
                  aria-busy={remove.isPending || undefined}
                >
                  <Trash2 className="size-4" aria-hidden />
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <div className="flex items-center gap-3 rounded-2xl bg-white p-5 ring-1 ring-line/80">
            <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-surface-alt text-ink-soft">
              <ShieldCheck className="size-5" aria-hidden />
            </span>
            <p className="text-sm text-ink-soft">Aucune fiche préparée. Ajoutez un agent pour commencer.</p>
          </div>
        )}
      </section>

      <section aria-labelledby="roles-title" className="flex flex-col gap-3">
        <div>
          <h2 id="roles-title" className="font-display text-lg font-bold">Rôles et autorisations</h2>
          <p className="mt-1 text-sm text-ink-soft">Matrice indicative des permissions prévues pour chaque profil.</p>
        </div>
        <div className="overflow-x-auto rounded-2xl bg-white ring-1 ring-line/80 shadow-sm">
          <table className="w-full min-w-[46rem] text-left text-sm">
            <thead className="border-b border-line/80 bg-surface-alt/60 text-xs text-ink-soft">
              <tr>
                <th scope="col" className="px-4 py-3 font-semibold">Rôle</th>
                {MODULES.map((module) => (
                  <th key={module} scope="col" className="px-3 py-3 font-semibold">
                    {module}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {ROLES.map((role) => (
                <tr key={role.role} className="transition-colors duration-150 hover:bg-surface-alt/40">
                  <th scope="row" className="px-4 py-3 font-normal">
                    <span className="block font-semibold">{role.role}</span>
                    <span className="text-xs text-ink-soft">
                      {role.who} · {role.people} {role.people > 1 ? 'comptes' : 'compte'} démo
                    </span>
                  </th>
                  {role.access.map((access, index) => (
                    <td key={`${role.role}-${MODULES[index]}`} className="px-3 py-3">
                      <Cell a={access} />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <p className="rounded-2xl border border-info/15 bg-info/5 p-4 text-sm leading-6 text-ink">
        <span className="font-semibold">Mode démo.</span> Les fiches et numéros sont enregistrés dans ce navigateur uniquement. Aucun mot de passe n’est défini,
        aucune invitation n’est envoyée et aucun nouvel agent ne peut encore se connecter. L’authentification et l’application réelle des permissions restent à faire côté serveur.
      </p>

      <AnimatePresence>
        {adding && (
          <NewStaffAccount
            existingPhones={drafts.data?.map((draft) => draft.phone).filter(Boolean) ?? []}
            onClose={() => setAdding(false)}
            onCreated={() => {
              setSuccess('La fiche de démonstration a été préparée.')
              setAdding(false)
            }}
          />
        )}
      </AnimatePresence>
    </div>
  )
}

function NewStaffAccount({
  existingPhones,
  onClose,
  onCreated,
}: {
  existingPhones: string[]
  onClose: () => void
  onCreated: () => void
}) {
  const queryClient = useQueryClient()
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<AccountValues>({
    resolver: zodResolver(accountSchema),
    defaultValues: { role: 'Relations avec les usagers' },
  })

  const create = useMutation({
    mutationFn: adminApi.addStaffAccountDraft,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['admin', 'staffAccountDrafts'] })
      onCreated()
    },
  })

  const submit = (values: AccountValues) => {
    const phone = values.phone.trim()
    const normalizedPhone = normalizePhone(phone)
    if (existingPhones.some((existing) => normalizePhone(existing) === normalizedPhone)) {
      setError('phone', { type: 'validate', message: 'Une fiche existe déjà pour ce numéro.' })
      return
    }
    create.mutate({ ...values, phone })
  }

  return (
    <SlidePanel
      title="Ajouter un agent"
      onClose={onClose}
      footer={
        <Button form="new-staff-account" type="submit" loading={create.isPending} className="w-full">
          Préparer la fiche
        </Button>
      }
    >
      <form id="new-staff-account" noValidate onSubmit={handleSubmit(submit)} className="flex flex-col gap-4">
        <MutationFeedback error={create.error} />
        <TextField label="Nom complet" autoComplete="name" error={errors.name?.message} {...register('name')} />
        <TextField
          label="Numéro de téléphone de connexion"
          type="tel"
          autoComplete="tel"
          placeholder="77 123 45 67"
          help="Ce numéro servira d’identifiant après l’intégration du serveur. Aucun SMS ne sera envoyé en mode démo."
          error={errors.phone?.message}
          {...register('phone')}
        />
        <SelectField label="Rôle" error={errors.role?.message} {...register('role')}>
          {ROLE_NAMES.map((role) => (
            <option key={role} value={role}>
              {role}
            </option>
          ))}
        </SelectField>
        <p className="rounded-xl bg-surface-alt p-3 text-sm leading-6 text-ink-soft">
          Cette action prépare une fiche locale. L’accès, le mot de passe et les autorisations ne seront activés qu’après l’intégration serveur.
        </p>
      </form>
    </SlidePanel>
  )
}
