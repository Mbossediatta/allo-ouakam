import { useEffect, useState } from 'react'
import { useCanEdit } from '@/lib/permissions'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { AnimatePresence } from 'motion/react'
import { Construction, HeartPulse, Plus, School, Store } from 'lucide-react'
import { adminApi } from '@/data/api'
import { useFacilities, useQuartiers } from '@/data/queries'
import type { Facility } from '@/data/types'
import { Button, EmptyState, ErrorState, SelectField, Skeleton, TextField } from '@/components/ui'
import { AdminTitle, ConfirmDelete, EditButton, MutationFeedback } from './shared'
import { SlidePanel } from './SlidePanel'

const KINDS: { kind: Facility['kind']; label: string; icon: typeof School; color: string }[] = [
  { kind: 'ecole', label: 'École', icon: School, color: '#1F5FAD' },
  { kind: 'sante', label: 'Santé', icon: HeartPulse, color: '#C8102E' },
  { kind: 'marche', label: 'Marché', icon: Store, color: '#1E7F4F' },
  { kind: 'chantier', label: 'Chantier', icon: Construction, color: '#B26A00' },
]

const coordinate = (min: number, max: number, message: string) =>
  z.string().trim().min(1, 'Coordonnée requise.').refine((v) => Number.isFinite(Number(v)) && Number(v) >= min && Number(v) <= max, message)

const schema = z.object({
  kind: z.enum(['ecole', 'sante', 'marche', 'chantier']),
  name: z.string().trim().min(2, 'Saisissez le nom de l’équipement.').max(120, '120 caractères maximum.'),
  quartierId: z.string(),
  lat: coordinate(-90, 90, 'Latitude entre -90 et 90.'),
  lng: coordinate(-180, 180, 'Longitude entre -180 et 180.'),
})
type Values = z.infer<typeof schema>

export default function FacilitiesAdmin() {
  const { data, isPending, isError, refetch } = useFacilities()
  const quartiers = useQuartiers()
  const qc = useQueryClient()
  const [panel, setPanel] = useState<'new' | Facility | null>(null)
  const refresh = () => void qc.invalidateQueries()
  const remove = useMutation({ mutationFn: adminApi.removeFacility, onSuccess: refresh })
  const canEdit = useCanEdit('contents')
  const qName = (id?: string) => (id ? quartiers.data?.find((q) => q.id === id)?.name : undefined) ?? 'Sans quartier'

  return (
    <div className="flex flex-col gap-4">
      <AdminTitle
        title="Carte et équipements"
        intro="Écoles, structures de santé, marchés et chantiers affichés sur la carte « Ouakam en chiffres ». Les écoles et structures de santé rattachées à un quartier sont comptées dans ses statistiques."
      >
        {canEdit && (
          <Button onClick={() => setPanel('new')} icon={<Plus className="size-4" aria-hidden />} className="min-h-10 px-4 text-sm">
            Nouvel équipement
          </Button>
        )}
      </AdminTitle>
      <MutationFeedback error={remove.error} success={remove.isSuccess ? 'Équipement retiré de la carte.' : undefined} />

      {isError ? (
        <ErrorState onRetry={() => void refetch()} />
      ) : isPending ? (
        <Skeleton className="h-64 rounded-card" />
      ) : data.length === 0 ? (
        <EmptyState title="Aucun équipement sur la carte" text="Ajoutez un premier équipement avec le bouton « Nouvel équipement »." />
      ) : (
        <ul className="divide-y divide-line overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-line">
          {data.map((f) => {
            const kind = KINDS.find((k) => k.kind === f.kind) ?? KINDS[0]!
            const Icon = kind.icon
            return (
              <li key={f.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
                <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-surface-alt" title={kind.label}>
                  <Icon className="size-4" style={{ color: kind.color }} aria-hidden />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">{f.name}</p>
                  <p className="text-sm text-ink-soft">
                    {kind.label} · {qName(f.quartierId)} · {f.lat.toFixed(4)}, {f.lng.toFixed(4)}
                  </p>
                </div>
                {canEdit && (
                  <div className="flex items-center gap-0.5">
                    <EditButton label={`Modifier « ${f.name} »`} onClick={() => setPanel(f)} />
                    <ConfirmDelete label={`Retirer « ${f.name} » de la carte`} pending={remove.isPending} onConfirm={() => remove.mutate(f.id)} />
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      )}

      <AnimatePresence>
        {panel && <FacilityForm key={panel === 'new' ? 'new' : panel.id} item={panel === 'new' ? undefined : panel} onClose={() => setPanel(null)} onDone={refresh} />}
      </AnimatePresence>
    </div>
  )
}

function FacilityForm({ item, onClose, onDone }: { item?: Facility; onClose: () => void; onDone: () => void }) {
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
      ? { kind: item.kind, name: item.name, quartierId: item.quartierId ?? '', lat: String(item.lat), lng: String(item.lng) }
      : { kind: 'ecole', quartierId: quartiers.data?.[0]?.id ?? '', lat: '', lng: '' },
  })
  useEffect(() => {
    if (!item && !getValues('quartierId') && quartiers.data?.[0]) setValue('quartierId', quartiers.data[0].id)
  }, [item, getValues, quartiers.data, setValue])
  const add = useMutation({
    mutationFn: (v: Values) => {
      const input = { kind: v.kind, name: v.name, quartierId: v.quartierId || undefined, lat: Number(v.lat), lng: Number(v.lng) }
      return item ? adminApi.updateFacility(item.id, input) : adminApi.addFacility(input)
    },
    onSuccess: () => {
      onDone()
      onClose()
    },
  })
  return (
    <SlidePanel
      title={item ? 'Modifier l’équipement' : 'Nouvel équipement'}
      onClose={onClose}
      footer={
        <Button form="new-facility" type="submit" loading={add.isPending} className="w-full">
          {item ? 'Enregistrer les modifications' : 'Ajouter à la carte'}
        </Button>
      }
    >
      <form id="new-facility" noValidate onSubmit={handleSubmit((v) => add.mutate(v))} className="flex flex-col gap-4">
        <MutationFeedback error={add.error} />
        <TextField label="Nom" placeholder="Ex. : École Taglou 1" error={errors.name?.message} {...register('name')} />
        <div className="grid grid-cols-2 gap-3">
          <SelectField label="Type" {...register('kind')}>
            {KINDS.map((k) => (
              <option key={k.kind} value={k.kind}>
                {k.label}
              </option>
            ))}
          </SelectField>
          <SelectField label="Quartier" {...register('quartierId')}>
            {quartiers.data?.map((q) => (
              <option key={q.id} value={q.id}>
                {q.name}
              </option>
            ))}
            <option value="">Sans quartier</option>
          </SelectField>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <TextField label="Latitude" type="number" inputMode="decimal" step="any" placeholder="14.7225" error={errors.lat?.message} {...register('lat')} />
          <TextField label="Longitude" type="number" inputMode="decimal" step="any" placeholder="-17.4915" error={errors.lng?.message} {...register('lng')} />
        </div>
        <p className="rounded-xl bg-surface-alt p-3 text-sm leading-6 text-ink-soft">
          Pour obtenir les coordonnées : clic droit sur le lieu dans OpenStreetMap ou Google Maps, puis copiez les deux nombres affichés.
        </p>
      </form>
    </SlidePanel>
  )
}
