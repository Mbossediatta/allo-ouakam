import { useEffect, useMemo, useRef, useState } from 'react'
import { useParams } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { useTranslation } from 'react-i18next'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Camera, CircleCheckBig, FileText, Mic, Square, Trash2, X } from 'lucide-react'
import {
  Button,
  ButtonLink,
  Checkbox,
  EmptyState,
  ErrorState,
  PageHeader,
  SelectField,
  Skeleton,
  TextArea,
  TextField,
} from '@/components/ui'
import { api } from '@/data/api'
import { useAids, useQuartiers } from '@/data/queries'
import type { AidCategory, AidProgram } from '@/data/types'
import { useLang } from '@/hooks/useLang'
import { useRecorder } from '@/hooks/useRecorder'
import { formatDate, formatDuration, isValidPhone, normalizePhone } from '@/lib/format'
import { usePrefs } from '@/lib/prefs'
import { useRelayMode } from '@/lib/relay'
import { PageAside } from '@/components/ui/PageAside'

const CATEGORIES: AidCategory[] = ['projet', 'association', 'social', 'autre']
const MAX_PHOTOS = 3

export default function DemandeAide() {
  const { programId } = useParams()
  const { relayMode, ready } = useRelayMode()
  const aids = useAids()
  const { t } = useTranslation()
  if (!ready || (programId && aids.isPending)) return <Skeleton className="container-page my-6 h-96 rounded-card" />
  if (programId && aids.isError) return <ErrorState onRetry={() => void aids.refetch()} />
  const program = programId ? aids.data?.find((p) => p.id === programId) : undefined
  if (programId && !program)
    return (
      <div className="container-page max-w-xl">
        <EmptyState
          title={t('aids.form.closed')}
          text={t('aids.form.closedText')}
          action={<ButtonLink to="/services/aides">{t('aids.title')}</ButtonLink>}
        />
      </div>
    )
  return <AidForm program={program} relayMode={relayMode} />
}

function AidForm({ program, relayMode }: { program?: AidProgram; relayMode: boolean }) {
  const { t } = useTranslation()
  const { lang, l } = useLang()
  const { verifiedPhone } = usePrefs()
  const quartiers = useQuartiers()
  const qc = useQueryClient()
  const recorder = useRecorder()
  const [photos, setPhotos] = useState<{ file: File; url: string }[]>([])
  const [explainError, setExplainError] = useState('')
  const free = !program

  const schema = useMemo(
    () =>
      z.object({
        category: free ? z.enum(['projet', 'association', 'social', 'autre'], { message: 'errors.required' }) : z.string().optional(),
        projectTitle: free ? z.string().trim().min(3, 'errors.required') : z.string().optional(),
        amount: free ? z.string().refine((v) => Number(v.replace(/\D/g, '')) > 0, 'aids.form.amountError') : z.string().optional(),
        name: z.string().trim().min(2, 'errors.required'),
        phone: z.string().refine(isValidPhone, 'errors.phone'),
        quartierId: z.string().min(1, 'errors.required'),
        message: z.string().max(1500),
        consent: z.boolean().refine((v) => v, 'errors.consent'),
      }),
    [free],
  )
  type Values = z.infer<typeof schema>
  const {
    register,
    handleSubmit,
    getValues,
    setValue,
    formState: { errors },
  } = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { category: '', projectTitle: '', amount: '', name: '', phone: relayMode ? '' : verifiedPhone, quartierId: '', message: '', consent: false },
  })
  useEffect(() => {
    if (!getValues('quartierId') && quartiers.data?.length === 1) setValue('quartierId', quartiers.data[0]!.id)
  }, [getValues, quartiers.data, setValue])
  // Les aperçus sont libérés quand on retire une photo, et tous en quittant la page.
  const photosRef = useRef(photos)
  useEffect(() => {
    photosRef.current = photos
  }, [photos])
  useEffect(() => () => photosRef.current.forEach((p) => URL.revokeObjectURL(p.url)), [])
  const removePhoto = (p: { url: string }) => {
    URL.revokeObjectURL(p.url)
    setPhotos((all) => all.filter((x) => x !== p))
  }

  const mutation = useMutation({
    mutationFn: api.submitAidRequest,
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['myAidRequests'] }),
  })
  const errorText = (code?: string) =>
    code === 'already-applied' ? t('aids.form.alreadyApplied') : code === 'program-closed' ? t('aids.form.closed') : t('aids.form.sendError')

  if (mutation.isSuccess)
    return (
      <div className="container-page flex max-w-xl flex-col gap-6">
        <div className="flex flex-col items-start gap-3">
          <p className="flex items-center gap-2 font-medium text-success">
            <CircleCheckBig className="size-5" aria-hidden />
            {t('aids.form.successTitle')}
          </p>
          <h1 className="page-title">{program ? l(program.title) : t('aids.form.titleFree')}</h1>
          <p className="text-ink-soft">{t(relayMode ? 'aids.form.successTextRelay' : 'aids.form.successText')}</p>
        </div>
        <section aria-label={t('report.receipt')} className="rounded-card border border-ink-soft/40">
          <p className="eyebrow border-b border-dashed border-ink-soft/40 px-4 py-2">{t('report.receipt')}</p>
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 p-4">
            <dt className="text-ink-soft">{t('aids.reference')}</dt>
            <dd className="font-display text-lg font-bold">{mutation.data.reference}</dd>
            <dt className="text-ink-soft">{t('aids.sentOn')}</dt>
            <dd>{formatDate(mutation.data.createdAt, lang, { dateStyle: 'long' })}</dd>
          </dl>
        </section>
        {relayMode ? (
          <ButtonLink to="/admin">{t('common.relayDashboard')}</ButtonLink>
        ) : (
          <ButtonLink to="/mon-espace">{t('aids.form.followCta')}</ButtonLink>
        )}
      </div>
    )

  const onSubmit = (v: Values) => {
    if (free && !v.message.trim() && !recorder.blob) return setExplainError(t('aids.form.explainError'))
    mutation.mutate({
      programId: program?.id,
      category: free ? (v.category as AidCategory) : undefined,
      projectTitle: free ? v.projectTitle?.trim() : undefined,
      amount: free ? Number(v.amount?.replace(/\D/g, '')) : undefined,
      name: v.name.trim(),
      phone: normalizePhone(v.phone),
      quartierId: v.quartierId,
      message: v.message.trim(),
      photos: photos.map((p) => p.file),
      voice: recorder.blob ?? undefined,
      relay: relayMode || undefined,
    })
  }
  const tr = (key?: string) => (key ? t(key) : undefined)

  return (
    <div className="container-page flex flex-col gap-8">
      <PageHeader
        title={program ? l(program.title) : t('aids.form.titleFree')}
        intro={program ? t('aids.form.introProgram') : t('aids.form.introFree')}
        back
      />
      <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_19rem] lg:gap-14">
        <div className="flex min-w-0 max-w-3xl flex-col gap-8">
          {program && l(program.documents) && (
            <div className="rounded-card bg-sand p-5">
              <p className="flex items-center gap-2 font-bold">
                <FileText className="size-5 text-primary" aria-hidden />
                {t('aids.documents')}
              </p>
              <p className="mt-1 whitespace-pre-line">{l(program.documents)}</p>
            </div>
          )}

          <form noValidate className="flex flex-col gap-5" onSubmit={handleSubmit(onSubmit)}>
            {free && (
              <>
                <SelectField label={t('aids.form.category')} error={tr(errors.category?.message)} {...register('category')}>
                  <option value="">{t('aids.form.choose')}</option>
                  {CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {t(`aids.categories.${c}`)}
                    </option>
                  ))}
                </SelectField>
                <TextField
                  label={t('aids.form.projectTitle')}
                  placeholder={t('aids.form.projectTitlePh')}
                  error={tr(errors.projectTitle?.message)}
                  {...register('projectTitle')}
                />
                <TextField
                  label={t('aids.form.amount')}
                  inputMode="numeric"
                  placeholder={t('aids.form.amountPh')}
                  error={tr(errors.amount?.message)}
                  {...register('amount')}
                />
              </>
            )}
            <TextField
              label={relayMode ? t('report.relayFor') : t('rdv.name')}
              autoComplete={relayMode ? 'off' : 'name'}
              error={tr(errors.name?.message)}
              {...register('name')}
            />
            <TextField
              label={relayMode ? t('report.phoneRelay') : t('report.phone')}
              type="tel"
              inputMode="tel"
              autoComplete={relayMode ? 'off' : 'tel'}
              placeholder="77 123 45 67"
              error={tr(errors.phone?.message)}
              {...register('phone')}
            />
            <SelectField label={t('aids.form.quartier')} error={tr(errors.quartierId?.message)} {...register('quartierId')}>
              <option value="">{t('aids.form.choose')}</option>
              {quartiers.data?.map((q) => (
                <option key={q.id} value={q.id}>
                  {q.name}
                </option>
              ))}
            </SelectField>
            <TextArea
              label={free ? t('aids.form.messageFree') : t('aids.form.messageProgram')}
              optionalLabel={free ? undefined : t('common.optional')}
              placeholder={free ? t('aids.form.messageFreePh') : t('aids.form.messageProgramPh')}
              {...register('message', { onChange: () => setExplainError('') })}
            />

            {/* Photos des papiers */}
            <fieldset className="flex flex-col gap-3">
              <legend className="font-medium">
                {t('aids.form.photos')} <span className="font-normal text-ink-soft">({t('common.optional')})</span>
              </legend>
              <p className="caption -mt-1">{t('aids.form.photosHint')}</p>
              {photos.length > 0 && (
                <ul className="grid grid-cols-3 gap-3">
                  {photos.map((p, i) => (
                    <li key={p.url} className="relative">
                      <img src={p.url} alt={t('aids.form.photoAlt', { n: i + 1 })} className="aspect-square w-full rounded-control object-cover ring-1 ring-line" />
                      <button
                        type="button"
                        onClick={() => removePhoto(p)}
                        aria-label={t('aids.form.removePhoto', { n: i + 1 })}
                        className="absolute top-1.5 right-1.5 grid size-9 place-items-center rounded-full bg-night/80 text-white hover:bg-primary"
                      >
                        <X className="size-4" aria-hidden />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              {photos.length < MAX_PHOTOS && (
                <label className="flex min-h-20 cursor-pointer items-center justify-center gap-3 rounded-card border-2 border-dashed border-line bg-surface-alt px-5 py-4 font-medium transition-colors duration-200 hover:border-primary/50 focus-within:outline-3 focus-within:outline-info">
                  <Camera className="size-6" strokeWidth={1.75} aria-hidden />
                  {t('aids.form.addPhoto')}
                  <input
                    type="file"
                    accept="image/*"
                    className="sr-only"
                    onChange={(e) => {
                      const f = e.target.files?.[0]
                      e.target.value = ''
                      if (f) setPhotos((all) => [...all, { file: f, url: URL.createObjectURL(f) }].slice(0, MAX_PHOTOS))
                    }}
                  />
                </label>
              )}
            </fieldset>

            {/* Message vocal : pour expliquer de vive voix, en wolof ou en français */}
            {recorder.supported && (
              <div className="flex flex-col gap-2 rounded-card bg-surface-alt p-4">
                <p className="font-medium">
                  {t('report.voice')} <span className="font-normal text-ink-soft">({t('common.optional')})</span>
                </p>
                <p className="caption">{t('aids.form.voiceHint')}</p>
                {recorder.url ? (
                  <div className="flex flex-wrap items-center gap-3">
                    <audio src={recorder.url} controls className="h-12 max-w-full flex-1" />
                    <Button type="button" variant="ghost" onClick={recorder.clear} icon={<Trash2 className="size-5" aria-hidden />}>
                      {t('common.delete')}
                    </Button>
                  </div>
                ) : (
                  <Button
                    type="button"
                    variant={recorder.recording ? 'primary' : 'secondary'}
                    onClick={() => {
                      setExplainError('')
                      void (recorder.recording ? recorder.stop() : recorder.start())
                    }}
                    icon={recorder.recording ? <Square className="size-5" aria-hidden /> : <Mic className="size-5" aria-hidden />}
                  >
                    {recorder.recording ? `${t('report.stop')} · ${formatDuration(recorder.seconds)}` : t('report.record')}
                  </Button>
                )}
                {recorder.error && <p className="caption">{t('report.micError')}</p>}
              </div>
            )}

            {explainError && (
              <p role="alert" className="text-sm font-medium text-primary">
                {explainError}
              </p>
            )}
            <Checkbox label={t('report.consent')} error={tr(errors.consent?.message)} {...register('consent')} />
            {mutation.isError && (
              <p role="alert" className="rounded-card bg-primary-soft p-4 font-medium text-primary-dark">
                {errorText(mutation.error.message)}
              </p>
            )}
            <Button type="submit" block loading={mutation.isPending} disabled={recorder.recording}>
              {t('aids.form.submit')}
            </Button>
          </form>
        </div>
        <PageAside topic="aids" />
      </div>
    </div>
  )
}
