import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { AnimatePresence } from 'motion/react'
import { Check, KeyRound, Minus, Plus, ShieldCheck, UserX, Users } from 'lucide-react'
import { adminApi } from '@/data/api'
import { useRoleMatrix, useStaff } from '@/data/queries'
import type { StaffAccount, StaffRole } from '@/data/types'
import { formatDate, isValidPhone } from '@/lib/format'
import { getSession } from '@/lib/staffAuth'
import { MODULES, MODULE_LABEL, useCanEdit, type Access } from '@/lib/permissions'
import { Button, ErrorState, SelectField, Skeleton, TextField } from '@/components/ui'
import { AdminTitle, MutationFeedback } from './shared'
import { SlidePanel } from './SlidePanel'

const ROLE_NAMES = [
  'Maire',
  'Cabinet du maire',
  'Relations avec les usagers',
  'Services techniques',
  'Communication',
  'Administrateur',
  'Agent relais',
  'Super-admin',
] as const

/** Rôle de chaque profil, pour lire le tableau ; les droits eux-mêmes viennent du serveur. */
const WHO: Record<StaffRole, string> = {
  Maire: 'Vue d’ensemble, validation des rendez-vous',
  'Cabinet du maire': 'Rendez-vous, agenda, communiqués',
  'Relations avec les usagers': 'Tri et suivi des signalements',
  'Services techniques': 'Voirie, éclairage, assainissement',
  Communication: 'Actualités, chantiers, emploi',
  Administrateur: 'Comptes, rôles, journal',
  'Agent relais': 'Signalements faits à la place des habitants',
  'Super-admin': 'Tout, plus la supervision du site (visites, erreurs, santé)',
}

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

const maskPhone = (p: string) => p.replace(/^(\d{2})(\d{3})(\d{2})(\d{2})$/, '$1 $2 $3 $4')

export default function Agents() {
  const staff = useStaff()
  const queryClient = useQueryClient()
  const [adding, setAdding] = useState(false)
  const [success, setSuccess] = useState('')
  /** Mot de passe provisoire du compte qui vient d'être créé : affiché une seule fois. */
  const [created, setCreated] = useState<{ staff: StaffAccount; temporaryPassword: string } | null>(null)
  const me = getSession()
  // Créer et désactiver des comptes : droit « modifier » sur l'administration (maire, administrateurs).
  const canManage = useCanEdit('admin')
  const matrix = useRoleMatrix()

  const deactivate = useMutation({
    mutationFn: adminApi.deactivateStaff,
    onMutate: () => {
      setSuccess('')
      setCreated(null)
    },
    onSuccess: (s) => {
      setSuccess(`Le compte de ${s.name} est désactivé : il ne peut plus se connecter.`)
      void queryClient.invalidateQueries({ queryKey: ['admin', 'staff'] })
    },
  })

  const active = staff.data?.filter((s) => s.active) ?? []
  const inactive = staff.data?.filter((s) => !s.active) ?? []

  return (
    <div className="flex flex-col gap-4">
      <AdminTitle
        title="Agents et accès"
        intro="Comptes de connexion à l’espace mairie. Chaque agent se connecte avec son numéro de téléphone et son mot de passe."
      >
        {canManage && (
          <Button
            onClick={() => {
              setSuccess('')
              setCreated(null)
              setAdding(true)
            }}
            icon={<Plus className="size-4" aria-hidden />}
            className="min-h-10 px-4 text-sm"
          >
            Ajouter un agent
          </Button>
        )}
      </AdminTitle>

      <MutationFeedback error={deactivate.error} success={success} />

      {created && (
        <div role="status" className="flex flex-col gap-3 rounded-2xl border border-success/20 bg-success/5 p-4 sm:flex-row sm:items-center">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-success/10 text-success">
            <KeyRound className="size-5" aria-hidden />
          </span>
          <div className="min-w-0 flex-1 text-sm leading-6">
            <p className="font-semibold">Compte créé pour {created.staff.name}</p>
            <p className="text-ink-soft">
              Identifiant <span className="font-mono text-ink">{maskPhone(created.staff.phone)}</span> · mot de passe provisoire{' '}
              <span className="rounded bg-white px-1.5 py-0.5 font-mono font-semibold text-ink ring-1 ring-line">{created.temporaryPassword}</span>
            </p>
            <p className="text-ink-soft">Transmettez-le à l’agent de vive voix. Il ne sera plus jamais affiché.</p>
          </div>
          <Button variant="secondary" onClick={() => setCreated(null)} className="min-h-10 shrink-0 px-4 text-sm">
            C’est noté
          </Button>
        </div>
      )}

      <section aria-labelledby="accounts-title" className="flex flex-col gap-3">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <h2 id="accounts-title" className="font-display text-lg font-bold">Comptes actifs</h2>
          {staff.data && (
            <span className="rounded-full bg-white px-3 py-1 text-xs font-semibold text-ink-soft ring-1 ring-line">
              {active.length} compte{active.length === 1 ? '' : 's'}
            </span>
          )}
        </div>

        {staff.isError ? (
          <ErrorState onRetry={() => void staff.refetch()} />
        ) : staff.isPending ? (
          <Skeleton className="h-28 rounded-2xl" />
        ) : active.length ? (
          <ul className="grid gap-3 md:grid-cols-2">
            {active.map((s) => (
              <li key={s.id} className="flex min-w-0 items-start gap-3 rounded-2xl bg-white p-4 ring-1 ring-line/80 shadow-sm">
                <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary-soft text-primary">
                  <Users className="size-5" aria-hidden />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold">{s.name}</p>
                  <p className="truncate text-sm text-ink-soft">{maskPhone(s.phone)}</p>
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <span className="rounded-full bg-surface-alt px-2.5 py-1 text-xs font-semibold">{s.role}</span>
                    <span className="text-xs text-ink-soft">Depuis le {formatDate(s.createdAt, 'fr', { dateStyle: 'medium' })}</span>
                  </div>
                </div>
                {canManage && s.name !== me?.name && (
                  <button
                    type="button"
                    disabled={deactivate.isPending}
                    onClick={() => {
                      if (window.confirm(`Désactiver le compte de ${s.name} ? Il ne pourra plus se connecter.`)) deactivate.mutate(s.id)
                    }}
                    className="grid size-9 shrink-0 place-items-center rounded-xl text-ink-soft transition-colors duration-150 hover:bg-primary-soft hover:text-primary disabled:opacity-50"
                    aria-label={`Désactiver le compte de ${s.name}`}
                    aria-busy={deactivate.isPending || undefined}
                  >
                    <UserX className="size-4" aria-hidden />
                  </button>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <div className="flex items-center gap-3 rounded-2xl bg-white p-5 ring-1 ring-line/80">
            <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-surface-alt text-ink-soft">
              <ShieldCheck className="size-5" aria-hidden />
            </span>
            <p className="text-sm text-ink-soft">Aucun compte actif.</p>
          </div>
        )}

        {inactive.length > 0 && (
          <p className="text-sm text-ink-soft">
            Comptes désactivés : {inactive.map((s) => `${s.name} (${s.role})`).join(', ')}.
          </p>
        )}
      </section>

      <section aria-labelledby="roles-title" className="flex flex-col gap-3">
        <div>
          <h2 id="roles-title" className="font-display text-lg font-bold">Rôles et autorisations</h2>
          <p className="mt-1 text-sm text-ink-soft">
            Ce tableau est appliqué par le serveur à chaque action : un agent ne voit que les modules de son rôle, et ne modifie que ceux marqués « Modifier ».
          </p>
        </div>
        <div className="overflow-x-auto rounded-2xl bg-white ring-1 ring-line/80 shadow-sm">
          <table className="w-full min-w-[46rem] text-left text-sm">
            <thead className="border-b border-line/80 bg-surface-alt/60 text-xs text-ink-soft">
              <tr>
                <th scope="col" className="px-4 py-3 font-semibold">Rôle</th>
                {MODULES.map((module) => (
                  <th key={module} scope="col" className="px-3 py-3 font-semibold">
                    {MODULE_LABEL[module]}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {ROLE_NAMES.map((role) => {
                const n = active.filter((s) => s.role === role).length
                const access = matrix.data?.roles[role]
                return (
                  <tr key={role} className="transition-colors duration-150 hover:bg-surface-alt/40">
                    <th scope="row" className="px-4 py-3 font-normal">
                      <span className="block font-semibold">{role}</span>
                      <span className="text-xs text-ink-soft">
                        {WHO[role]} · {n} compte{n > 1 ? 's' : ''}
                      </span>
                    </th>
                    {MODULES.map((module) => (
                      <td key={`${role}-${module}`} className="px-3 py-3">
                        {access ? <Cell a={access[module]} /> : <Skeleton className="h-4 w-16" />}
                      </td>
                    ))}
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </section>

      <AnimatePresence>
        {adding && (
          <NewStaffAccount
            onClose={() => setAdding(false)}
            onCreated={(result) => {
              setCreated(result)
              setAdding(false)
            }}
          />
        )}
      </AnimatePresence>
    </div>
  )
}

function NewStaffAccount({ onClose, onCreated }: { onClose: () => void; onCreated: (r: { staff: StaffAccount; temporaryPassword: string }) => void }) {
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
    mutationFn: adminApi.addStaff,
    onSuccess: async (result) => {
      await queryClient.invalidateQueries({ queryKey: ['admin', 'staff'] })
      onCreated(result)
    },
    onError: (e) => {
      if (e.message === 'phone-exists') setError('phone', { type: 'validate', message: 'Un compte existe déjà pour ce numéro.' })
    },
  })

  return (
    <SlidePanel
      title="Ajouter un agent"
      onClose={onClose}
      footer={
        <Button form="new-staff-account" type="submit" loading={create.isPending} className="w-full">
          Créer le compte
        </Button>
      }
    >
      <form id="new-staff-account" noValidate onSubmit={handleSubmit((v) => create.mutate(v))} className="flex flex-col gap-4">
        {create.error?.message !== 'phone-exists' && <MutationFeedback error={create.error} />}
        <TextField label="Nom complet" autoComplete="off" error={errors.name?.message} {...register('name')} />
        <TextField
          label="Numéro de téléphone de connexion"
          type="tel"
          autoComplete="off"
          placeholder="77 123 45 67"
          help="Ce numéro sera son identifiant de connexion."
          error={errors.phone?.message}
          {...register('phone')}
        />
        <SelectField label="Rôle" error={errors.role?.message} {...register('role')}>
          {ROLE_NAMES.filter((role) => role !== 'Super-admin' || getSession()?.role === 'Super-admin').map((role) => (
            <option key={role} value={role}>
              {role}
            </option>
          ))}
        </SelectField>
        <p className="rounded-xl bg-surface-alt p-3 text-sm leading-6 text-ink-soft">
          Un mot de passe provisoire sera généré et affiché une seule fois, à transmettre à l’agent. Il devra le remplacer par son propre mot de passe à sa première connexion.
        </p>
      </form>
    </SlidePanel>
  )
}
