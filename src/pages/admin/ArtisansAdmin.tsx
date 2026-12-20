import { useEffect, useState } from 'react'
import { useCanEdit } from '@/lib/permissions'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { AnimatePresence } from 'motion/react'
import { Plus } from 'lucide-react'
import { adminApi } from '@/data/api'
import { useArtisans, useQuartiers } from '@/data/queries'
import { Button, EmptyState, ErrorState, SelectField, Skeleton, TextField } from '@/components/ui'
import type { Artisan } from '@/data/types'
import { AdminTitle, ConfirmDelete, EditButton, MutationFeedback } from './shared'
import { SlidePanel } from './SlidePanel'

const schema = z.object({
  name: z.string().trim().min(2, 'Saisissez le nom de l’artisan ou de l’atelier.').max(120, '120 caractères maximum.'),
  tradeFr: z.string().trim().min(2, 'Indiquez le métier.').max(60, '60 caractères maximum.'),
  tradeWo: z.string().trim().max(60, '60 caractères maximum.'),
  quartierId: z.string().min(1, 'Sélectionnez un quartier.'),
  phone: z
    .string()
    .refine((v) => /^[73]\d{8}$/.test(v.replace(/\D/g, '').replace(/^221/, '')), 'Numéro sénégalais à 9 chiffres (ex. 77 123 45 67).'),
})
type Values = z.infer<typeof schema>

const formatPhone = (p: string) => p.replace(/^(\d{2})(\d{3})(\d{2})(\d{2})$/, '$1 $2 $3 $4')

export default function ArtisansAdmin() {
  const { data, isPending, isError, refetch } = useArtisans()
  const quartiers = useQuartiers()
  const qc = useQueryClient()
  const [panel, setPanel] = useState<'new' | Artisan | null>(null)
  const refresh = () => void qc.invalidateQueries()
  const remove = useMutation({ mutationFn: adminApi.removeArtisan, onSuccess: refresh })
  const canEdit = useCanEdit('contents')

  return (
    <div className="flex flex-col gap-4">
      <AdminTitle title="Annuaire des artisans" intro="Artisans et commerçants de Ouakam affichés dans l’onglet « Annuaire » de la page Emploi.">
        {canEdit && (
          <Button onClick={() => setPanel('new')} icon={<Plus className="size-4" aria-hidden />} className="min-h-10 px-4 text-sm">
            Nouvel artisan
          </Button>
        )}
      </AdminTitle>
      <MutationFeedback error={remove.error} success={remove.isSuccess ? 'Artisan retiré de l’annuaire.' : undefined} />

      {isError ? (
        <ErrorState onRetry={() => void refetch()} />
      ) : isPending ? (
        <Skeleton className="h-64 rounded-card" />
      ) : data.length === 0 ? (
        <EmptyState title="L’annuaire est vide" text="Ajoutez un premier artisan avec le bouton « Nouvel artisan »." />
      ) : (
        <ul className="divide-y divide-line overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-line">
          {data.map((a) => (
            <li key={a.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
              <div className="min-w-0 flex-1">
                <p className="font-semibold">{a.name}</p>
                <p className="text-sm text-ink-soft">
                  {a.trade.fr}
                  {a.trade.wo && ` (${a.trade.wo})`} · {quartiers.data?.find((q) => q.id === a.quartierId)?.name}
                </p>
              </div>
              <span className="text-sm whitespace-nowrap tabular-nums text-ink-soft">{formatPhone(a.phone)}</span>
              {canEdit && (
                <div className="flex items-center gap-0.5">
                  <EditButton label={`Modifier « ${a.name} »`} onClick={() => setPanel(a)} />
                  <ConfirmDelete label={`Retirer « ${a.name} » de l’annuaire`} pending={remove.isPending} onConfirm={() => remove.mutate(a.id)} />
                </div>
              )}
            </li>
          ))}
        </ul>
      )}

      <AnimatePresence>
        {panel && <ArtisanForm key={panel === 'new' ? 'new' : panel.id} item={panel === 'new' ? undefined : panel} onClose={() => setPanel(null)} onDone={refresh} />}
      </AnimatePresence>
    </div>
  )
}

function ArtisanForm({ item, onClose, onDone }: { item?: Artisan; onClose: () => void; onDone: () => void }) {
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
      ? { name: item.name, tradeFr: item.trade.fr, tradeWo: item.trade.wo, quartierId: item.quartierId, phone: formatPhone(item.phone) }
      : { quartierId: quartiers.data?.[0]?.id ?? '', tradeWo: '' },
  })
  useEffect(() => {
    if (!getValues('quartierId') && quartiers.data?.[0]) setValue('quartierId', quartiers.data[0].id)
  }, [getValues, quartiers.data, setValue])
  const add = useMutation({
    mutationFn: (v: Values) => {
      const input = { name: v.name, trade: { fr: v.tradeFr, wo: v.tradeWo }, quartierId: v.quartierId, phone: v.phone }
      return item ? adminApi.updateArtisan(item.id, input) : adminApi.addArtisan(input)
    },
    onSuccess: () => {
      onDone()
      onClose()
    },
  })
  return (
    <SlidePanel
      title={item ? 'Modifier l’artisan' : 'Nouvel artisan'}
      onClose={onClose}
      footer={
        <Button form="new-artisan" type="submit" loading={add.isPending} className="w-full">
          {item ? 'Enregistrer les modifications' : 'Ajouter à l’annuaire'}
        </Button>
      }
    >
      <form id="new-artisan" noValidate onSubmit={handleSubmit((v) => add.mutate(v))} className="flex flex-col gap-4">
        <MutationFeedback error={add.error} />
        <TextField label="Nom de l’artisan ou de l’atelier" placeholder="Ex. : Menuiserie Diop" error={errors.name?.message} {...register('name')} />
        <div className="grid grid-cols-2 gap-3">
          <TextField label="Métier (français)" placeholder="Menuisier" error={errors.tradeFr?.message} {...register('tradeFr')} />
          <TextField label="Métier (wolof)" optionalLabel="facultatif" error={errors.tradeWo?.message} {...register('tradeWo')} />
        </div>
        <SelectField label="Quartier" {...register('quartierId')}>
          {quartiers.data?.map((q) => (
            <option key={q.id} value={q.id}>
              {q.name}
            </option>
          ))}
        </SelectField>
        <TextField label="Téléphone" type="tel" inputMode="tel" placeholder="77 123 45 67" error={errors.phone?.message} {...register('phone')} />
        <p className="rounded-xl bg-surface-alt p-3 text-sm leading-6 text-ink-soft">
          Le numéro sera visible par tous les habitants. Ajoutez un artisan seulement avec son accord.
        </p>
      </form>
    </SlidePanel>
  )
}
