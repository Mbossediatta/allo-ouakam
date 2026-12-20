import { useRef, useState } from 'react'
import { useForm } from 'react-hook-form'
import { useCanEdit } from '@/lib/permissions'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { ImagePlus } from 'lucide-react'
import { shrinkPhoto } from '@/lib/image'
import { adminApi } from '@/data/api'
import { useAnnouncements } from '@/data/queries'
import { PHOTOS, type PhotoKey } from '@/data/photos'
import { formatDate } from '@/lib/format'
import { Button, ErrorState, NewsPhoto, SelectField, Skeleton, TextArea, TextField } from '@/components/ui'
import type { Announcement, Localized } from '@/data/types'
import { AdminTitle, ConfirmDelete, EditButton, MutationFeedback } from './shared'

const TAGS = ['Mairie', 'Sport', 'Propreté', 'Participation', 'Emploi', 'Travaux', 'Santé', 'Événement']
const PHOTO_LABEL: Record<PhotoKey, string> = {
  pirogues: 'Pirogues sur la plage',
  pecheurs: 'Pêcheurs en mer',
  canoes: 'Pirogues colorées',
  citeAssemblee: 'Cité Assemblée',
  terrain: 'Terrain de quartier',
  phare: 'Phare des Mamelles',
  mosquee: 'Mosquée de la Divinité',
}

const schema = z.object({
  title: z.string().trim().min(5, 'Titre trop court (5 caractères minimum).').max(80, '80 caractères maximum.'),
  body: z.string().trim().min(10, 'Texte trop court.').max(240, '240 caractères maximum : restez bref.'),
  tag: z.string(),
  photo: z.string(),
})
type Values = z.infer<typeof schema>
const EMPTY: Values = { title: '', body: '', tag: TAGS[0], photo: 'pirogues' }

/** Garde la traduction wolof si elle avait été saisie à part ; sinon elle suit le français. */
const keepWo = (old: Localized | undefined, fr: string): Localized => ({ fr, wo: old && old.wo !== old.fr ? old.wo : fr })

export default function NewsAdmin() {
  const news = useAnnouncements()
  const qc = useQueryClient()
  const { register, handleSubmit, reset, watch, setValue, formState: { errors } } = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: EMPTY,
  })
  const refresh = () => void qc.invalidateQueries()
  const [editing, setEditing] = useState<Announcement | null>(null)
  const formRef = useRef<HTMLFormElement>(null)
  const publish = useMutation({
    mutationFn: (v: Values) => {
      const input = {
        title: keepWo(editing?.title, v.title),
        body: keepWo(editing?.body, v.body),
        tag: keepWo(editing?.tag, v.tag),
        photo: v.photo || undefined,
        // L'audio éventuel du communiqué ne se change pas ici : il est conservé.
        audioUrl: editing?.audioUrl,
      }
      return editing ? adminApi.updateAnnouncement(editing.id, input) : adminApi.publish(input)
    },
    onSuccess: () => {
      reset(EMPTY)
      setEditing(null)
      refresh()
    },
  })
  const startEdit = (n: Announcement) => {
    publish.reset()
    setEditing(n)
    reset({ title: n.title.fr, body: n.body.fr, tag: n.tag?.fr ?? TAGS[0], photo: n.photo ?? '' })
    formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }
  const cancelEdit = () => {
    setEditing(null)
    reset(EMPTY)
  }
  const unpublish = useMutation({ mutationFn: adminApi.unpublish, onSuccess: refresh })
  const canEdit = useCanEdit('contents')
  const photo = watch('photo')
  const fileInput = useRef<HTMLInputElement>(null)
  const upload = useMutation({
    mutationFn: async (file: File) => adminApi.upload(await shrinkPhoto(file)),
    onSuccess: (f) => setValue('photo', f.url),
  })
  const bodyLen = watch('body')?.length ?? 0

  return (
    <div className="flex flex-col gap-4">
      <AdminTitle title="Actualités" intro="Les communiqués publiés ici apparaissent aussitôt sur la page d’accueil du portail." />

      <div className={canEdit ? 'grid gap-4 lg:grid-cols-[1fr_1.1fr]' : 'grid gap-4'}>
        {canEdit && <form ref={formRef} noValidate onSubmit={handleSubmit((v) => publish.mutate(v))} className="flex flex-col gap-4 self-start rounded-2xl bg-white shadow-sm p-5 ring-1 ring-line lg:sticky lg:top-5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-base font-bold">{editing ? 'Modifier le communiqué' : 'Nouveau communiqué'}</h2>
            {editing && <Button type="button" variant="ghost" className="min-h-8 px-3 text-sm" onClick={cancelEdit}>Annuler</Button>}
          </div>
          <MutationFeedback error={publish.error} success={publish.isSuccess ? 'Communiqué enregistré sur la page d’accueil.' : undefined} />
          <TextField label="Titre" placeholder="Ex. : Coupure d’eau mardi matin" error={errors.title?.message} {...register('title')} />
          <TextArea label="Texte" help={`${bodyLen} / 240 caractères`} error={errors.body?.message} rows={3} {...register('body')} />
          <div className="grid gap-4 sm:grid-cols-2">
            <SelectField label="Rubrique" {...register('tag')}>
              {[...TAGS, ...(watch('tag') && !TAGS.includes(watch('tag')) ? [watch('tag')] : [])].map((t) => <option key={t}>{t}</option>)}
            </SelectField>
            <SelectField label="Photo" {...register('photo')}>
              {photo.startsWith('/api/files/') && <option value={photo}>Photo envoyée</option>}
              {(Object.keys(PHOTOS) as PhotoKey[]).map((k) => <option key={k} value={k}>{PHOTO_LABEL[k]}</option>)}
              <option value="">Sans photo</option>
            </SelectField>
          </div>
          <NewsPhoto photo={photo} alt="Aperçu de la photo" className="h-32 rounded-control" />
          <input
            ref={fileInput}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="sr-only"
            tabIndex={-1}
            onChange={(e) => {
              const f = e.target.files?.[0]
              if (f) upload.mutate(f)
              e.target.value = ''
            }}
          />
          <Button type="button" variant="secondary" loading={upload.isPending} onClick={() => fileInput.current?.click()}>
            <ImagePlus className="size-4" aria-hidden /> Envoyer une photo de l’événement
          </Button>
          <MutationFeedback error={upload.error} />
          <p className="text-xs text-ink-soft">La traduction en wolof est à saisir par le service communication avant la mise en ligne réelle.</p>
          <Button type="submit" loading={publish.isPending} className="w-full">{editing ? 'Enregistrer les modifications' : 'Publier'}</Button>
        </form>}

        <section aria-labelledby="published" className="rounded-2xl bg-white shadow-sm ring-1 ring-line">
          <h2 id="published" className="border-b border-line px-4 py-3 font-display text-base font-bold">En ligne</h2>
          {news.isError ? (
            <div className="p-4"><ErrorState onRetry={() => void news.refetch()} /></div>
          ) : news.isPending ? (
            <Skeleton className="m-4 h-40" />
          ) : (
            <>
            <div className="p-4 empty:hidden">
              <MutationFeedback error={unpublish.error} success={unpublish.isSuccess ? 'Communiqué retiré de la page d’accueil.' : undefined} />
            </div>
            {news.data.length === 0 && <p className="px-4 py-6 text-sm text-ink-soft">Aucun communiqué en ligne. Le premier publié apparaîtra ici et sur la page d’accueil.</p>}
            <ul className="divide-y divide-line">
              {news.data.map((n) => (
                <li key={n.id} className={`flex gap-3 px-4 py-3 ${editing?.id === n.id ? 'bg-primary-soft/50' : ''}`}>
                  <NewsPhoto photo={n.photo} alt="" className="h-14 w-20 shrink-0 rounded-lg [&_figcaption]:hidden" />
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-semibold text-primary uppercase">{n.tag?.fr} <span className="font-normal text-ink-soft normal-case">· {formatDate(n.date, 'fr', { day: 'numeric', month: 'long' })}</span></p>
                    <p className="truncate font-semibold">{n.title.fr}</p>
                    <p className="line-clamp-1 text-sm text-ink-soft">{n.body.fr}</p>
                  </div>
                  {canEdit && (
                    <div className="flex shrink-0 items-center gap-0.5 self-center">
                      <EditButton label={`Modifier « ${n.title.fr} »`} onClick={() => startEdit(n)} />
                      <ConfirmDelete
                        label={`Retirer « ${n.title.fr} »`}
                        pending={unpublish.isPending}
                        onConfirm={() => {
                          if (editing?.id === n.id) cancelEdit()
                          unpublish.mutate(n.id)
                        }}
                      />
                    </div>
                  )}
                </li>
              ))}
            </ul>
            </>
          )}
        </section>
      </div>
    </div>
  )
}
