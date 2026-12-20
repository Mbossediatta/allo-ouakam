import { useEffect, useState } from 'react'
import { useCanEdit } from '@/lib/permissions'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { AnimatePresence } from 'motion/react'
import { Mic, Plus, Radio, Square, Trash2 } from 'lucide-react'
import { adminApi } from '@/data/api'
import { useAdminVoiceJournals } from '@/data/queries'
import { formatDate, formatDuration } from '@/lib/format'
import { useRecorder } from '@/hooks/useRecorder'
import { Button, EmptyState, ErrorState, Skeleton, TextField, cn } from '@/components/ui'
import { AdminTitle, MutationFeedback } from './shared'
import { SlidePanel } from './SlidePanel'

const schema = z.object({
  week: z.string().min(1, 'Date requise.'),
  titleFr: z.string().trim().min(3, 'Titre trop court.').max(160, '160 caractères maximum.'),
  titleWo: z.string().trim().max(160, '160 caractères maximum.'),
  minutes: z.string().regex(/^\d{1,3}$/, 'Minutes (0 à 240).'),
  seconds: z.string().regex(/^[0-5]?\d$/, 'Secondes (0 à 59).'),
  /** Seulement si aucun fichier n'est choisi : son déjà hébergé ailleurs. */
  audioUrl: z.string().trim().refine((v) => !v || /^https?:\/\/\S+$/.test(v), 'Adresse web du fichier audio (https://…).'),
})
type Values = z.infer<typeof schema>

/** Lundi de la semaine en cours, AAAA-MM-JJ. */
const thisMonday = () => {
  const d = new Date()
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7))
  return d.toISOString().slice(0, 10)
}
const duration = (s: number) => `${Math.floor(s / 60)} min ${String(s % 60).padStart(2, '0')} s`

export default function VoiceJournalAdmin() {
  const { data, isPending, isError, refetch } = useAdminVoiceJournals()
  const qc = useQueryClient()
  const [adding, setAdding] = useState(false)
  const refresh = () => void qc.invalidateQueries()
  const remove = useMutation({ mutationFn: adminApi.removeVoiceJournal, onSuccess: refresh })
  const canEdit = useCanEdit('contents')

  return (
    <div className="flex flex-col gap-4">
      <AdminTitle title="Journal vocal" intro="Le numéro le plus récent est proposé à l’écoute sur la page d’accueil du portail.">
        {canEdit && (
          <Button onClick={() => setAdding(true)} icon={<Plus className="size-4" aria-hidden />} className="min-h-10 px-4 text-sm">
            Nouveau numéro
          </Button>
        )}
      </AdminTitle>
      <MutationFeedback error={remove.error} success={remove.isSuccess ? 'Numéro retiré.' : undefined} />

      {isError ? (
        <ErrorState onRetry={() => void refetch()} />
      ) : isPending ? (
        <Skeleton className="h-64 rounded-card" />
      ) : data.length === 0 ? (
        <EmptyState title="Aucun numéro publié" text="Publiez un premier journal vocal avec le bouton « Nouveau numéro »." />
      ) : (
        <ul className="divide-y divide-line overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-line">
          {data.map((j, i) => (
            <li key={j.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
              <span className={cn('grid size-9 shrink-0 place-items-center rounded-xl', i === 0 ? 'bg-primary text-white' : 'bg-surface-alt text-ink-soft')}>
                <Radio className="size-4" aria-hidden />
              </span>
              <div className="min-w-0 flex-1">
                <p className="font-semibold">
                  {j.title.fr}
                  {i === 0 && <span className="ml-2 rounded-full bg-primary-soft px-2 py-0.5 text-xs font-semibold text-primary">En ligne</span>}
                </p>
                <p className="text-sm text-ink-soft">
                  Semaine du {formatDate(j.week, 'fr', { day: 'numeric', month: 'long', year: 'numeric' })} · {duration(j.durationSec)}
                </p>
              </div>
              {j.audioUrl && (
                <audio controls preload="none" src={j.audioUrl} className="h-9 max-w-full">
                  <a href={j.audioUrl}>Écouter</a>
                </audio>
              )}
              {canEdit && (
              <button
                type="button"
                disabled={remove.isPending}
                onClick={() => remove.mutate(j.id)}
                aria-busy={remove.isPending || undefined}
                className="grid size-9 place-items-center rounded-full text-ink-soft hover:bg-primary-soft hover:text-primary disabled:opacity-50"
                aria-label={`Retirer « ${j.title.fr} »`}
              >
                <Trash2 className="size-4" aria-hidden />
              </button>
              )}
            </li>
          ))}
        </ul>
      )}

      <AnimatePresence>{adding && <NewJournal onClose={() => setAdding(false)} onDone={refresh} />}</AnimatePresence>
    </div>
  )
}

function NewJournal({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const [file, setFile] = useState<File | null>(null)
  const [fileError, setFileError] = useState('')
  const {
    register,
    handleSubmit,
    setValue,
    setError,
    formState: { errors },
  } = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { week: thisMonday(), titleFr: '', titleWo: '', minutes: '', seconds: '0', audioUrl: '' },
  })

  // Enregistrement au micro : il devient le fichier du numéro, avec sa durée.
  const recorder = useRecorder()
  const recordedSeconds = recorder.seconds
  useEffect(() => {
    if (!recorder.blob) return
    const ext = recorder.blob.type.includes('mp4') ? 'm4a' : recorder.blob.type.includes('ogg') ? 'ogg' : 'webm'
    setFile(new File([recorder.blob], `journal-vocal.${ext}`, { type: recorder.blob.type }))
    setFileError('')
    setValue('minutes', String(Math.floor(recordedSeconds / 60)), { shouldValidate: true })
    setValue('seconds', String(recordedSeconds % 60), { shouldValidate: true })
    // recordedSeconds est lu au moment où l'enregistrement s'arrête.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [recorder.blob, setValue])
  const add = useMutation({
    mutationFn: async (v: Values) => {
      // Le fichier est envoyé d'abord ; son adresse est ensuite enregistrée avec le numéro.
      const audioUrl = file ? (await adminApi.upload(file)).url : v.audioUrl
      return adminApi.addVoiceJournal({
        week: v.week,
        title: { fr: v.titleFr, wo: v.titleWo },
        durationSec: Math.max(1, Number(v.minutes) * 60 + Number(v.seconds)),
        audioUrl,
      })
    },
    onSuccess: () => {
      onDone()
      onClose()
    },
  })
  return (
    <SlidePanel
      title="Nouveau numéro"
      onClose={onClose}
      footer={
        <Button form="new-journal" type="submit" loading={add.isPending} disabled={recorder.recording} className="w-full">
          Publier le numéro
        </Button>
      }
    >
      <form id="new-journal" noValidate onSubmit={handleSubmit((v) => {
          if (!file && !v.audioUrl) return setError('audioUrl', { message: 'Enregistrez le journal, choisissez un fichier ou collez son adresse.' })
          add.mutate(v)
        })} className="flex flex-col gap-4">
        <MutationFeedback error={add.error} />
        {add.error && 'code' in add.error && (add.error.code === 'unsupported-file' || add.error.code === 'file-too-large') && (
          <p role="alert" className="text-sm text-danger">
            {add.error.code === 'file-too-large' ? 'Fichier trop lourd (40 Mo au plus).' : 'Format non reconnu : envoyez un MP3, M4A, OGG, WebM ou WAV.'}
          </p>
        )}
        <TextField label="Titre (français)" placeholder="Les nouvelles de Ouakam — semaine 50" error={errors.titleFr?.message} {...register('titleFr')} />
        <TextField label="Titre (wolof)" optionalLabel="facultatif" placeholder="Xibaaru Ouakam — ayu-bés 50" error={errors.titleWo?.message} {...register('titleWo')} />
        <TextField label="Semaine du" type="date" error={errors.week?.message} {...register('week')} />
        <div className="grid grid-cols-2 gap-3">
          <TextField label="Durée : minutes" type="number" inputMode="numeric" min={0} max={240} error={errors.minutes?.message} {...register('minutes')} />
          <TextField label="secondes" type="number" inputMode="numeric" min={0} max={59} error={errors.seconds?.message} {...register('seconds')} />
        </div>
        {recorder.supported && (
          <div className="flex flex-col gap-2 rounded-xl bg-surface-alt p-3">
            <p className="text-sm font-semibold text-ink">Enregistrer au micro</p>
            {recorder.url ? (
              <div className="flex flex-wrap items-center gap-2">
                <audio src={recorder.url} controls className="h-10 max-w-full flex-1" />
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => {
                    recorder.clear()
                    setFile(null)
                  }}
                  icon={<Trash2 className="size-4" aria-hidden />}
                  className="min-h-10 px-3 text-sm"
                >
                  Recommencer
                </Button>
              </div>
            ) : (
              <Button
                type="button"
                variant={recorder.recording ? 'primary' : 'secondary'}
                onClick={() => void (recorder.recording ? recorder.stop() : recorder.start())}
                icon={recorder.recording ? <Square className="size-4" aria-hidden /> : <Mic className="size-4" aria-hidden />}
                className="min-h-10 self-start px-4 text-sm"
              >
                {recorder.recording ? `Arrêter · ${formatDuration(recorder.seconds)}` : 'Commencer l’enregistrement'}
              </Button>
            )}
            {recorder.error && (
              <p role="alert" className="text-sm text-danger">
                Micro inaccessible : autorisez le micro pour ce site dans le navigateur, puis réessayez.
              </p>
            )}
            <p className="text-xs text-ink-soft">Parlez près du micro, dans un endroit calme. La durée se remplit d’elle-même.</p>
          </div>
        )}
        {!recorder.blob && !recorder.recording && (
        <div className="flex flex-col gap-2">
          <label htmlFor="journal-file" className="text-sm font-semibold text-ink">
            {recorder.supported ? 'Ou choisir un fichier audio' : 'Fichier audio'}
          </label>
          <input
            id="journal-file"
            type="file"
            accept="audio/*,.mp3,.m4a,.ogg,.webm,.wav"
            onChange={(e) => {
              const f = e.target.files?.[0] ?? null
              setFileError('')
              if (f && f.size > 40 * 1024 * 1024) {
                setFile(null)
                e.target.value = ''
                return setFileError('Fichier trop lourd (40 Mo au plus).')
              }
              setFile(f)
              if (!f) return
              // Durée lue dans le fichier, pour éviter de la saisir.
              const url = URL.createObjectURL(f)
              const probe = new Audio()
              probe.preload = 'metadata'
              probe.onloadedmetadata = () => {
                if (Number.isFinite(probe.duration) && probe.duration > 0) {
                  const total = Math.round(probe.duration)
                  setValue('minutes', String(Math.floor(total / 60)), { shouldValidate: true })
                  setValue('seconds', String(total % 60), { shouldValidate: true })
                }
                URL.revokeObjectURL(url)
              }
              probe.onerror = () => URL.revokeObjectURL(url)
              probe.src = url
            }}
            className="block w-full rounded-xl border border-line bg-white p-3 text-sm text-ink file:mr-3 file:rounded-lg file:border-0 file:bg-primary-soft file:px-3 file:py-2 file:font-semibold file:text-primary"
          />
          {fileError && <p role="alert" className="text-sm text-danger">{fileError}</p>}
          <p className="text-xs text-ink-soft">MP3 de préférence, 40 Mo au plus. La durée se remplit d’elle-même.</p>
        </div>
        )}
        {!file && !recorder.recording && (
          <TextField
            label="Ou adresse d’un fichier déjà en ligne"
            type="url"
            optionalLabel="facultatif"
            placeholder="https://…/journal-semaine-50.mp3"
            error={errors.audioUrl?.message}
            {...register('audioUrl')}
          />
        )}
      </form>
    </SlidePanel>
  )
}
