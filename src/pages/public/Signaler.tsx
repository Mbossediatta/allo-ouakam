import { useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { AnimatePresence, motion } from 'motion/react'
import { EASE } from '@/components/motion'
import { PageAside } from '@/components/ui/PageAside'
import { scrollToTop } from '@/lib/smoothScroll'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { useTranslation } from 'react-i18next'
import { useMutation } from '@tanstack/react-query'
import {
  ArrowLeft,
  CircleCheckBig,
  ArrowRight,
  Camera,
  CircleCheck,
  CircleHelp,
  Construction,
  Copy,
  Droplet,
  Lightbulb,
  LocateFixed,
  MapPin,
  Mic,
  ShieldAlert,
  Square,
  Trash2,
  Volume2,
  Waves,
  CloudUpload,
} from 'lucide-react'
import { Button, ButtonLink, Checkbox, PageHeader, Skeleton, Stepper, TextArea, TextField, cn } from '@/components/ui'
import { api } from '@/data/api'
import type { Report, ReportType } from '@/data/types'
import { useRecorder } from '@/hooks/useRecorder'
import { formatDuration, isValidPhone, normalizePhone } from '@/lib/format'
import { offlineQueue } from '@/lib/offlineQueue'
import { usePrefs } from '@/lib/prefs'
import { useRelayMode } from '@/lib/relay'

const TYPES: { type: ReportType; icon: typeof Trash2 }[] = [
  { type: 'route', icon: Construction },
  { type: 'eclairage', icon: Lightbulb },
  { type: 'dechets', icon: Trash2 },
  { type: 'eau', icon: Droplet },
  { type: 'inondation', icon: Waves },
  { type: 'securite', icon: ShieldAlert },
  { type: 'bruit', icon: Volume2 },
  { type: 'autre', icon: CircleHelp },
]

const schema = (relay: boolean) =>
  z.object({
    message: z.string().max(500),
    phone: z.string().refine(isValidPhone, 'errors.phone'),
    relayFor: relay ? z.string().trim().min(2, 'errors.required') : z.string().optional(),
    consent: z.boolean().refine((v) => v, 'errors.consent'),
  })
type FormValues = z.infer<ReturnType<typeof schema>>

export default function Signaler() {
  // Mode agent relais : on attend que le serveur confirme la session d'agent avant d'ouvrir le formulaire.
  const { relayMode, ready } = useRelayMode()
  if (!ready) return <Skeleton className="container-page my-6 h-96 rounded-card" />
  return <SignalerForm relayMode={relayMode} />
}

function SignalerForm({ relayMode }: { relayMode: boolean }) {
  const { t } = useTranslation()
  const { verifiedPhone } = usePrefs()
  // Depuis l'accueil (« Lampadaire en panne »…), le type arrive déjà choisi : on passe à l'étape 2.
  const [params] = useSearchParams()
  const preset = TYPES.find((x) => x.type === params.get('type'))?.type ?? null
  const [step, setStep] = useState(preset ? 2 : 1)
  const [type, setType] = useState<ReportType | null>(preset)
  const [photo, setPhoto] = useState<File | null>(null)
  const [photoUrl, setPhotoUrl] = useState('')
  const [position, setPosition] = useState<{ lat: number; lng: number } | undefined>()
  const [geo, setGeo] = useState<'idle' | 'loading' | 'ok' | 'error'>('idle')
  const [step2Error, setStep2Error] = useState('')
  const [queued, setQueued] = useState(false)
  const [copied, setCopied] = useState(false)
  const recorder = useRecorder()
  const headingRef = useRef<HTMLHeadingElement>(null)

  const {
    register,
    handleSubmit,
    watch,
    reset,
    formState: { errors },
  } = useForm<FormValues>({
    resolver: zodResolver(schema(relayMode)),
    defaultValues: { message: '', phone: relayMode ? '' : verifiedPhone, relayFor: '', consent: false },
  })

  const mutation = useMutation({ mutationFn: api.submitReport })

  useEffect(() => () => { if (photoUrl) URL.revokeObjectURL(photoUrl) }, [photoUrl])
  // Changement d'étape : on remonte en haut, puis le focus va au titre (lecteur d'écran et clavier)
  const stepChanged = useRef(false)
  const firstStep = useRef(true)
  useEffect(() => {
    if (firstStep.current) {
      firstStep.current = false
      return
    }
    stepChanged.current = true
    scrollToTop()
  }, [step])

  const locate = () => {
    if (!('geolocation' in navigator)) return setGeo('error')
    setGeo('loading')
    navigator.geolocation.getCurrentPosition(
      (p) => {
        setPosition({ lat: p.coords.latitude, lng: p.coords.longitude })
        setGeo('ok')
      },
      () => setGeo('error'),
      { enableHighAccuracy: true, timeout: 10000 },
    )
  }

  const goStep3 = () => {
    const hasContent = !!photo || !!recorder.blob || watch('message').trim().length > 0
    if (!hasContent) return setStep2Error(t('report.needSomething'))
    setStep2Error('')
    setStep(3)
  }

  const onSubmit = async (values: FormValues) => {
    const input = {
      type: type!,
      message: values.message.trim(),
      photo: photo ?? undefined,
      voice: recorder.blob ?? undefined,
      position,
      phone: normalizePhone(values.phone),
      relayFor: relayMode ? values.relayFor : undefined,
    }
    if (!navigator.onLine) {
      await offlineQueue.add(input)
      setQueued(true)
      return
    }
    mutation.mutate(input)
  }

  const restart = () => {
    mutation.reset()
    reset()
    setQueued(false)
    setType(null)
    setPhoto(null)
    setPhotoUrl('')
    setPosition(undefined)
    setGeo('idle')
    recorder.clear()
    setStep(1)
  }

  if (mutation.isSuccess || queued)
    return <Success report={mutation.data} queued={queued} relayMode={relayMode} onRestart={restart} copied={copied} setCopied={setCopied} />

  return (
    <div className="container-page flex flex-col gap-8">
      <PageHeader title={t('report.title')} listen>
        <Stepper current={step} total={3} />
      </PageHeader>

      <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_19rem] lg:gap-14">
      <div className="min-w-0 max-w-3xl">
      <AnimatePresence mode="wait" initial={false}>
      <motion.section
        key={step}
        initial={{ opacity: 0, x: 32 }}
        animate={{ opacity: 1, x: 0 }}
        exit={{ opacity: 0, x: -32 }}
        transition={{ duration: 0.25, ease: EASE }}
        onAnimationComplete={() => {
          if (!stepChanged.current) return
          stepChanged.current = false
          headingRef.current?.focus({ preventScroll: true })
        }}
        className="flex flex-col gap-6"
      >
          <h2 ref={headingRef} tabIndex={-1} className="section-title outline-none">
            {t(`report.s${step}Title`)}
          </h2>

          {step === 1 && (
            <ul className="grid grid-cols-2 gap-3 md:grid-cols-4" role="list">
              {TYPES.map(({ type: ty, icon: Icon }) => (
                <li key={ty}>
                  <button
                    type="button"
                    aria-pressed={type === ty}
                    onClick={() => {
                      setType(ty)
                      setStep(2)
                    }}
                    className={cn(
                      'group flex h-full w-full flex-col items-start gap-3 rounded-card bg-white p-4 text-left ring-1 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-card active:scale-[0.98]',
                      type === ty ? 'ring-2 ring-primary' : 'ring-line',
                    )}
                  >
                    <span className="grid size-10 place-items-center rounded-xl bg-primary-soft text-primary transition-colors duration-200 group-hover:bg-primary group-hover:text-white">
                      <Icon className="size-5" strokeWidth={1.75} aria-hidden />
                    </span>
                    <span className="font-display text-[0.9375rem] leading-5 font-bold [overflow-wrap:anywhere]">{t(`report.types.${ty}`)}</span>
                    <span className="text-xs leading-4 text-ink-soft">{t(`report.typeHints.${ty}`)}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}

          {step === 2 && (
            <div className="flex flex-col gap-5">
              {/* Photo */}
              <div className="flex flex-col gap-2">
                {photoUrl && (
                  <img src={photoUrl} alt={t('report.photoPreview')} className="aspect-video w-full rounded-card object-cover" />
                )}
                <label className="flex min-h-32 cursor-pointer flex-col items-center justify-center gap-1 rounded-card border-2 border-dashed border-line bg-surface-alt px-5 py-6 text-center text-ink-soft transition-colors duration-200 hover:border-primary/50 focus-within:outline-3 focus-within:outline-info">
                  <Camera className="mb-1 size-8 text-ink" strokeWidth={1.75} aria-hidden />
                  <span className="font-medium text-ink">{photo ? t('report.photoChange') : t('report.photo')}</span>
                  {!photo && <span className="text-[0.9375rem]">{t('report.photoHint')}</span>}
                  <input
                    type="file"
                    accept="image/*"
                    capture="environment"
                    className="sr-only"
                    onChange={(e) => {
                      const f = e.target.files?.[0]
                      if (!f) return
                      setPhoto(f)
                      setPhotoUrl(URL.createObjectURL(f))
                      setStep2Error('')
                    }}
                  />
                </label>
              </div>

              {/* Position */}
              <div className="flex flex-col gap-2">
                <p className="font-display text-lg font-semibold">{t('report.location')}</p>
                <div className="flex min-h-12 items-center gap-3 rounded-control border border-line bg-surface pl-4">
                  {geo === 'ok' ? (
                    <CircleCheck className="size-5 shrink-0 text-success" aria-hidden />
                  ) : (
                    <MapPin className="size-5 shrink-0 text-primary" aria-hidden />
                  )}
                  <span className="flex-1 truncate" aria-live="polite">
                    {geo === 'ok' ? t('report.locationFound') : t('report.locationDefault')}
                  </span>
                  <button
                    type="button"
                    onClick={locate}
                    disabled={geo === 'loading'}
                    aria-label={t('report.position')}
                    className="grid size-12 shrink-0 place-items-center rounded-control text-primary hover:bg-primary-soft disabled:opacity-60"
                  >
                    <LocateFixed className={cn('size-6', geo === 'loading' && 'animate-pulse')} aria-hidden />
                  </button>
                </div>
                {geo === 'error' && (
                  <p role="alert" className="flex items-start gap-2 text-sm text-ink-soft">
                    <MapPin className="mt-0.5 size-4 shrink-0" aria-hidden />
                    {t('report.positionError')}
                  </p>
                )}
              </div>

              {/* Message écrit */}
              <TextArea
                label={t('report.message')}
                optionalLabel={t('common.optional')}
                placeholder={t('report.messagePlaceholder')}
                {...register('message', { onChange: () => setStep2Error('') })}
              />

              {/* Message vocal */}
              {recorder.supported && (
                <div className="flex flex-col gap-2 rounded-card bg-surface-alt p-4">
                  <p className="font-medium">
                    {t('report.voice')} <span className="font-normal text-ink-soft">({t('common.optional')})</span>
                  </p>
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
                        setStep2Error('')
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

              {step2Error && (
                <p role="alert" className="text-sm font-medium text-primary">
                  {step2Error}
                </p>
              )}

              <div className="flex flex-col-reverse gap-3 md:flex-row md:justify-between">
                <Button type="button" variant="ghost" onClick={() => setStep(1)} icon={<ArrowLeft className="size-5" aria-hidden />}>
                  {t('common.previous')}
                </Button>
                <Button type="button" block onClick={goStep3} icon={<ArrowRight className="size-5" aria-hidden />} className="flex-row-reverse">
                  {t('common.next')}
                </Button>
              </div>
            </div>
          )}

          {step === 3 && (
            <form onSubmit={handleSubmit(onSubmit)} noValidate className="flex flex-col gap-5">
              {relayMode && (
                <TextField
                  label={t('report.relayFor')}
                  help={t('report.relayForHelp')}
                  error={errors.relayFor?.message && t(errors.relayFor.message)}
                  {...register('relayFor')}
                />
              )}
              <TextField
                label={relayMode ? t('report.phoneRelay') : t('report.phone')}
                type="tel"
                inputMode="tel"
                autoComplete={relayMode ? 'off' : 'tel'}
                placeholder="77 123 45 67"
                help={t('report.phoneHelp')}
                error={errors.phone?.message && t(errors.phone.message)}
                {...register('phone')}
              />
              <Checkbox
                label={t('report.consent')}
                error={errors.consent?.message && t(errors.consent.message)}
                {...register('consent')}
              />
              {mutation.isError && (
                <p role="alert" className="text-sm font-medium text-primary">
                  {(() => {
                    const code = mutation.error && 'code' in mutation.error ? mutation.error.code : ''
                    if (code === 'unsupported-file') return t('report.fileUnsupported')
                    if (code === 'file-too-large') return t('report.fileTooLarge')
                    return t('states.errorText')
                  })()}
                </p>
              )}
              <div className="flex flex-col-reverse gap-3 md:flex-row md:justify-between">
                <Button type="button" variant="ghost" onClick={() => setStep(2)} icon={<ArrowLeft className="size-5" aria-hidden />}>
                  {t('common.previous')}
                </Button>
                <Button type="submit" block loading={mutation.isPending}>
                  {mutation.isPending ? t('common.sending') : t('report.submit')}
                </Button>
              </div>
            </form>
          )}
      </motion.section>
      </AnimatePresence>
      </div>
      <PageAside topic="report" />
      </div>
    </div>
  )
}


function Success({
  report,
  queued,
  relayMode,
  onRestart,
  copied,
  setCopied,
}: {
  report?: Report
  queued: boolean
  relayMode: boolean
  onRestart: () => void
  copied: boolean
  setCopied: (v: boolean) => void
}) {
  useEffect(() => scrollToTop(), [])
  const { t, i18n } = useTranslation()
  const ref = useRef<HTMLHeadingElement>(null)
  useEffect(() => ref.current?.focus(), [])
  return (
    <div className="container-page flex max-w-xl flex-col gap-6 py-8">
      <div className="flex flex-col gap-2">
        {!queued && (
          <svg viewBox="0 0 52 52" className="mb-2 size-14 text-success" aria-hidden>
            <motion.circle cx="26" cy="26" r="24" fill="none" stroke="currentColor" strokeWidth="2.5"
              initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.5, ease: EASE }} />
            <motion.path d="M15 27 l7 7 l15 -16" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"
              initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.35, delay: 0.4, ease: EASE }} />
          </svg>
        )}
        <p className={cn('flex items-center gap-2 font-medium', queued ? 'text-info' : 'text-success')}>
          {queued ? <CloudUpload className="size-5" aria-hidden /> : <CircleCheckBig className="size-5" aria-hidden />}
          {queued ? t('report.queuedTitle') : t('report.successTitle')}
        </p>
        <h1 ref={ref} tabIndex={-1} className="page-title outline-none">
          {queued ? t('report.queuedHeading') : t('report.successHeading')}
        </h1>
        <p className="text-ink-soft">
          {queued ? t(relayMode ? 'report.queuedTextRelay' : 'report.queuedText') : t(relayMode ? 'report.successTextRelay' : 'report.successText')}
        </p>
      </div>

      {report && (
        /* Récépissé : ce que l'habitant garde, comme au guichet. */
        <motion.section
          aria-label={t('report.receipt')}
          className="rounded-card border border-ink-soft/40"
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, delay: 0.5, ease: EASE }}
        >
          <p className="eyebrow border-b border-dashed border-ink-soft/40 px-4 py-2">{t('report.receipt')}</p>
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 p-4">
            <dt className="text-ink-soft">{t('track.label')}</dt>
            <dd className="flex items-center justify-between gap-2">
              <span className="font-mono text-lg font-semibold tracking-wide text-primary">{report.trackingId}</span>
              <button
                type="button"
                onClick={() => {
                  void navigator.clipboard?.writeText(report.trackingId)
                  setCopied(true)
                }}
                className="inline-flex min-h-10 items-center gap-1 rounded-control px-2 text-sm font-medium text-ink-soft hover:bg-surface-alt"
              >
                <Copy className="size-4" aria-hidden />
                {copied ? t('common.copied') : t('common.copyShort')}
              </button>
            </dd>
            <dt className="text-ink-soft">{t('report.receiptType')}</dt>
            <dd className="font-medium">{t(`report.types.${report.type}`)}</dd>
            <dt className="text-ink-soft">{t('report.receiptDate')}</dt>
            <dd className="font-medium">
              {new Intl.DateTimeFormat('fr-SN', { dateStyle: 'long', timeStyle: 'short' }).format(new Date(report.createdAt))}
            </dd>
          </dl>
          <p className="border-t border-line px-4 py-3 text-sm text-ink-soft" lang={i18n.resolvedLanguage}>
            {t('report.receiptDelay')}
          </p>
        </motion.section>
      )}

      <div className="flex flex-col gap-2">
        {relayMode && (
          <ButtonLink to="/admin" block>
            {t('common.relayDashboard')}
          </ButtonLink>
        )}
        {report && !relayMode && (
          <ButtonLink to={`/suivi/${report.trackingId}`} block>
            {t('report.track')}
          </ButtonLink>
        )}
        <Button variant="ghost" onClick={onRestart} block>
          {t('report.newReport')}
        </Button>
      </div>
    </div>
  )
}
