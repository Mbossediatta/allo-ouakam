import { useEffect, useState, type KeyboardEvent } from 'react'
import { Link } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { useTranslation } from 'react-i18next'
import { motion, useAnimationControls } from 'motion/react'
import {
  ArrowLeft,
  ArrowRight,
  CalendarClock,
  CircleAlert,
  Eye,
  EyeOff,
  KeyRound,
  LoaderCircle,
  Megaphone,
  MessageSquareWarning,
  UserRound,
  Wand2,
} from 'lucide-react'
import { LangSwitch } from '@/components/layout/LangSwitch'
import { Emblem } from '@/components/layout/Header'
import { PlacePhoto, cn } from '@/components/ui'
import { EASE } from '@/components/motion'
import { PHOTOS } from '@/data/photos'
import { officeState } from '@/lib/hours'
import { DEMO_ACCOUNT, signIn } from '@/lib/staffAuth'

const schema = z.object({
  identifier: z.string().trim().min(3, 'errors.required'),
  password: z.string().min(1, 'errors.required'),
})
type Values = z.infer<typeof schema>

const TOOLS = [
  { icon: MessageSquareWarning, label: 'Signalements', text: 'Transmettre au bon service, clôturer, prévenir l’habitant.' },
  { icon: CalendarClock, label: 'Rendez-vous', text: 'Confirmer les demandes faites au cabinet du maire.' },
  { icon: Megaphone, label: 'Communiqués', text: 'Publier une information sur l’accueil du portail.' },
]

/** Heure de Dakar (UTC+0) + état d'ouverture, rafraîchis chaque minute. */
function useClock() {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 30_000)
    return () => window.clearInterval(id)
  }, [])
  return now
}

/**
 * Connexion aux espaces réservés (/admin = mairie, /equipe = campagne).
 * Les deux espaces sont séparés : comptes et données distincts.
 */
export default function StaffLogin({ space, onSignedIn }: { space: 'admin' | 'equipe'; onSignedIn?: () => void }) {
  const { t } = useTranslation()
  const now = useClock()
  const open = officeState(now).kind === 'open'
  const shake = useAnimationControls()
  const [notice, setNotice] = useState(false)
  /** Raison du refus : identifiants, trop d'essais, serveur injoignable. */
  const [denied, setDenied] = useState<false | 'credentials' | 'too-many' | 'offline'>(false)
  const [busy, setBusy] = useState(false)
  const [reveal, setReveal] = useState(false)
  const [caps, setCaps] = useState(false)
  const isAdmin = space === 'admin'

  const {
    register,
    handleSubmit,
    setValue,
    setFocus,
    formState: { errors },
  } = useForm<Values>({ resolver: zodResolver(schema) })

  useEffect(() => {
    document.title = `${t(`staff.${space}.title`)} · Allô Ouakam`
  }, [space, t])

  const onCaps = (e: KeyboardEvent<HTMLInputElement>) => setCaps(e.getModifierState?.('CapsLock') ?? false)

  const submit = handleSubmit(async (v) => {
    setBusy(true)
    setDenied(false)
    if (isAdmin && onSignedIn) {
      let session: Awaited<ReturnType<typeof signIn>> = null
      let reason: 'credentials' | 'too-many' | 'offline' = 'credentials'
      try {
        ;[session] = await Promise.all([signIn(v.identifier, v.password), new Promise((r) => setTimeout(r, 400))])
      } catch (e) {
        reason = (e as { status?: number }).status === 429 ? 'too-many' : 'offline'
      }
      setBusy(false)
      if (session) return onSignedIn()
      setDenied(reason)
      void shake.start({ x: [0, -10, 10, -6, 6, 0], transition: { duration: 0.4 } })
      setFocus('password')
    } else {
      await new Promise((r) => setTimeout(r, 650))
      setBusy(false)
      setNotice(true)
    }
  })

  const fillDemo = () => {
    setValue('identifier', DEMO_ACCOUNT.identifier, { shouldValidate: true })
    setValue('password', DEMO_ACCOUNT.password, { shouldValidate: true })
    setDenied(false)
  }

  const time = new Intl.DateTimeFormat('fr', { hour: '2-digit', minute: '2-digit', timeZone: 'Africa/Dakar' }).format(now)
  const field =
    'peer h-12 w-full rounded-control border bg-white pr-4 pl-11 text-base text-ink transition-[border-color,box-shadow] duration-200 placeholder:text-ink-soft/70 focus:border-ink focus:ring-4 focus:ring-ink/5 focus:outline-none'

  return (
    <div className="min-h-dvh bg-white lg:grid lg:grid-cols-[1.1fr_1fr]">
      {/* ---------- Visuel : le phare des Mamelles ---------- */}
      <aside className="relative isolate flex h-56 flex-col justify-between overflow-hidden bg-night p-5 text-white sm:h-64 lg:sticky lg:top-0 lg:h-dvh lg:p-10">
        <motion.div
          className="absolute inset-0 -z-10"
          initial={{ scale: 1.08 }}
          animate={{ scale: 1 }}
          transition={{ duration: 1.6, ease: EASE }}
        >
          <PlacePhoto photo={PHOTOS.phare} eager className="h-full [&_figcaption]:hidden" />
        </motion.div>
        <div className="absolute inset-0 -z-10 bg-night/60" aria-hidden />

        <div className="flex items-center justify-between gap-4">
          <Link to="/" className="flex items-center gap-3" aria-label="Allô Ouakam, portail habitants">
            <Emblem className="size-10" />
            <span className="flex flex-col leading-tight">
              <span className="font-display text-lg font-bold">Allô Ouakam</span>
              <span className="text-xs text-white/70">Mairie de Ouakam</span>
            </span>
          </Link>
          <p className="hidden items-center gap-2 rounded-full bg-white/10 px-3 py-1.5 text-xs font-medium backdrop-blur-sm sm:flex">
            <span className={cn('size-2 rounded-full', open ? 'bg-[#3ddc84]' : 'bg-white/50')} aria-hidden />
            {open ? 'Mairie ouverte' : 'Mairie fermée'} · Dakar {time}
          </p>
        </div>

        <div className="hidden lg:block">
          <motion.p
            className="kicker text-white/80"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.2, ease: EASE }}
          >
            {t(`staff.${space}.title`)}
          </motion.p>
          <motion.h2
            className="mt-3 max-w-lg font-display text-4xl leading-[1.1] font-bold tracking-tight text-white"
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.3, ease: EASE }}
          >
            Chaque demande d’habitant arrive ici. Chaque réponse part d’ici.
          </motion.h2>
          <ul className="mt-8 grid max-w-xl grid-cols-3 gap-3">
            {TOOLS.map(({ icon: Icon, label, text }, i) => (
              <motion.li
                key={label}
                className="rounded-card border border-white/15 bg-white/[0.06] p-4 backdrop-blur-sm"
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.5, delay: 0.45 + i * 0.08, ease: EASE }}
              >
                <Icon className="size-5 text-white" aria-hidden />
                <p className="mt-3 text-sm font-semibold">{label}</p>
                <p className="mt-1 text-xs leading-5 text-white/70">{text}</p>
              </motion.li>
            ))}
          </ul>
          <a href={PHOTOS.phare.page} target="_blank" rel="noopener noreferrer" className="mt-8 inline-block text-[0.6875rem] text-white/50 hover:text-white/80">
            Photo : {PHOTOS.phare.credit} · {PHOTOS.phare.license}
          </a>
        </div>

        <p className="font-display text-xl leading-tight font-bold lg:hidden">{t(`staff.${space}.title`)}</p>
      </aside>

      {/* ---------- Formulaire ---------- */}
      <main id="contenu" className="flex min-h-[calc(100dvh-14rem)] flex-col px-5 py-6 sm:px-10 lg:min-h-dvh lg:py-8">
        <div className="flex items-center justify-between gap-4">
          <Link to="/" className="inline-flex min-h-10 items-center gap-2 text-sm font-medium text-ink-soft hover:text-ink">
            <ArrowLeft className="size-4" aria-hidden />
            {t('staff.backPublic')}
          </Link>
          <LangSwitch />
        </div>

        <motion.div
          className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center py-6 lg:py-10"
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.1, ease: EASE }}
        >
          <span className={cn('grid size-12 place-items-center rounded-2xl', isAdmin ? 'bg-primary-soft text-primary' : 'bg-ink/5 text-ink')}>
            <KeyRound className="size-5" aria-hidden />
          </span>
          <h1 className="mt-4 font-display text-2xl font-bold tracking-tight sm:text-3xl">{t('staff.login')}</h1>
          <p className="mt-1.5 text-ink-soft">{t(`staff.${space}.intro`)}</p>

          <motion.form noValidate onSubmit={submit} animate={shake} className="mt-8 flex flex-col gap-5">
            <div className="flex flex-col gap-2">
              <label htmlFor="identifier" className="text-sm font-semibold">
                {isAdmin ? t('staff.admin.identifier') : t('staff.identifier')}
              </label>
              <div className="relative">
                <UserRound className="pointer-events-none absolute top-1/2 left-4 size-[18px] -translate-y-1/2 text-ink-soft" aria-hidden />
                <input
                  id="identifier"
                  autoComplete="username"
                  inputMode={isAdmin ? 'tel' : 'email'}
                  placeholder={isAdmin ? '77 123 45 67' : 'prenom.nom@commune-ouakam.com'}
                  className={cn(field, errors.identifier || denied === 'credentials' ? 'border-primary' : 'border-line')}
                  aria-invalid={!!errors.identifier || denied === 'credentials' || undefined}
                  {...register('identifier')}
                />
              </div>
              {errors.identifier?.message && <FieldError>{t(errors.identifier.message)}</FieldError>}
            </div>

            <div className="flex flex-col gap-2">
              <div className="flex items-baseline justify-between">
                <label htmlFor="password" className="text-sm font-semibold">{t('staff.password')}</label>
                <button type="button" className="text-sm font-medium text-ink-soft underline-offset-4 hover:text-ink hover:underline" onClick={() => setNotice(true)}>
                  {t('staff.forgot')}
                </button>
              </div>
              <div className="relative">
                <KeyRound className="pointer-events-none absolute top-1/2 left-4 size-[18px] -translate-y-1/2 text-ink-soft" aria-hidden />
                <input
                  id="password"
                  type={reveal ? 'text' : 'password'}
                  autoComplete="current-password"
                  className={cn(field, 'pr-12', errors.password || denied === 'credentials' ? 'border-primary' : 'border-line')}
                  aria-invalid={!!errors.password || denied === 'credentials' || undefined}
                  onKeyUp={onCaps}
                  onKeyDown={onCaps}
                  {...register('password')}
                />
                <button
                  type="button"
                  onClick={() => setReveal((r) => !r)}
                  className="absolute top-1/2 right-1.5 grid size-9 -translate-y-1/2 place-items-center rounded-lg text-ink-soft hover:bg-surface-alt hover:text-ink"
                  aria-label={reveal ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
                  aria-pressed={reveal}
                >
                  {reveal ? <EyeOff className="size-[18px]" aria-hidden /> : <Eye className="size-[18px]" aria-hidden />}
                </button>
              </div>
              {caps && <p className="text-xs font-medium text-warning">Majuscules activées</p>}
              {errors.password?.message && <FieldError>{t(errors.password.message)}</FieldError>}
            </div>

            {denied && (
              <motion.p
                role="alert"
                initial={{ opacity: 0, y: -4 }}
                animate={{ opacity: 1, y: 0 }}
                className="flex items-start gap-2 rounded-control bg-primary-soft px-3 py-2.5 text-sm font-medium text-primary-dark"
              >
                <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
                {denied === 'too-many'
                  ? 'Trop d’essais. Patientez un quart d’heure avant de réessayer.'
                  : denied === 'offline'
                    ? 'Le serveur de la mairie ne répond pas. Vérifiez la connexion, puis réessayez.'
                    : 'Identifiant ou mot de passe incorrect. Vérifiez et réessayez.'}
              </motion.p>
            )}
            {notice && (
              <p role="status" className="rounded-control bg-info/10 px-3 py-2.5 text-sm font-medium text-info">
                {isAdmin ? 'Pour réinitialiser votre mot de passe, contactez le service informatique de la mairie.' : t(`staff.${space}.soon`)}
              </p>
            )}

            <button
              type="submit"
              disabled={busy}
              className={cn(
                'group mt-1 inline-flex h-12 w-full items-center justify-center gap-2 rounded-full font-semibold text-white transition-[background-color,transform] duration-150 active:scale-[0.98] disabled:opacity-70',
                isAdmin ? 'bg-primary hover:bg-primary-dark' : 'bg-night hover:bg-night-soft',
              )}
            >
              {busy ? (
                <LoaderCircle className="size-5 animate-spin" aria-hidden />
              ) : (
                <>
                  {t('staff.submit')}
                  <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" aria-hidden />
                </>
              )}
            </button>
          </motion.form>

          {/* Compte de développement : jamais affiché dans la version mise en ligne. */}
          {isAdmin && import.meta.env.DEV && (
            <div className="mt-8 flex items-center gap-4 rounded-card border border-dashed border-sand-dark bg-sand/60 p-4">
              <div className="min-w-0 flex-1 text-sm">
                <p className="font-semibold">Compte de développement</p>
                <p className="mt-0.5 truncate font-mono text-xs text-ink-soft">{DEMO_ACCOUNT.identifier}</p>
                <p className="font-mono text-xs text-ink-soft">{DEMO_ACCOUNT.password}</p>
              </div>
              <button
                type="button"
                onClick={fillDemo}
                className="inline-flex min-h-10 shrink-0 items-center gap-2 rounded-full bg-white px-4 text-sm font-semibold shadow-card ring-1 ring-line transition-transform hover:-translate-y-0.5"
              >
                <Wand2 className="size-4 text-primary" aria-hidden />
                Remplir pour moi
              </button>
            </div>
          )}
        </motion.div>

        <p className="text-center text-xs text-ink-soft">
          Accès réservé au personnel de la mairie. La session se ferme à la fermeture du navigateur.
        </p>
      </main>
    </div>
  )
}

function FieldError({ children }: { children: React.ReactNode }) {
  return (
    <p role="alert" className="flex items-center gap-1.5 text-sm font-medium text-primary">
      <CircleAlert className="size-4 shrink-0" aria-hidden />
      {children}
    </p>
  )
}
