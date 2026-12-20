import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import useEmblaCarousel from 'embla-carousel-react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import {
  ArrowRight,
  ArrowUpRight,
  BriefcaseBusiness,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Clock,
  Construction,
  Droplet,
  HandCoins,
  Lightbulb,
  MapPin,
  MessageSquareWarning,
  Phone,
  Search,
  Trash2,
  UsersRound,
  Vote,
} from 'lucide-react'
import { NewsTicker } from '@/components/NewsTicker'
import { RealisationCard } from '@/components/RealisationCard'
import { SiteSearch } from '@/components/SiteSearch'
import { CountUp, EASE, Reveal, StaggerItem, StaggerList } from '@/components/motion'
import { ErrorState, NewsPhoto, PlacePhoto, Skeleton, VoicePill, cn } from '@/components/ui'
import { useAids, useAnnouncements, useBudget, useMayorSlots, useQuartierStats, useQuartiers, useRealisations, useVoiceJournal } from '@/data/queries'
import { fileUrl } from '@/data/http'
import { PHOTOS, type PhotoKey } from '@/data/photos'
import type { ReportType } from '@/data/types'
import { useLang } from '@/hooks/useLang'
import { formatDate, formatFCFA, formatNumber } from '@/lib/format'
import { officeState } from '@/lib/hours'

export default function Home() {
  return (
    <>
      <NewsTicker />
      <Hero />
      <QuickAccess />
      <FeaturedAid />
      <ReportFeature />
      <KeyFigures />
      <News />
      <Works />
      <Practical />
    </>
  )
}

/* 1. Grande photo, titre, recherche ---------------------------------- */

const HERO_PHOTOS: PhotoKey[] = ['pirogues', 'phare', 'citeAssemblee', 'canoes']

function Hero() {
  const { t } = useTranslation()
  const reduced = useReducedMotion()
  const [i, setI] = useState(0)

  useEffect(() => {
    if (reduced) return
    const id = window.setInterval(() => !document.hidden && setI((n) => (n + 1) % HERO_PHOTOS.length), 7000)
    return () => window.clearInterval(id)
  }, [reduced])

  const photo = PHOTOS[HERO_PHOTOS[i]]
  const chips: [string, string][] = [
    ['/signaler?type=eclairage', t('home.frequent.eclairage')],
    ['/services/budget', t('services.budget.title')],
    ['/services/rendez-vous', t('home.chips.rdv')],
    ['/services/emploi', t('home.chips.jobs')],
  ]

  return (
    <section className="relative isolate overflow-hidden bg-night text-white">
      {/* Photos qui se succèdent en fondu, avec un zoom lent */}
      <AnimatePresence initial={false}>
        <motion.div
          key={photo.src}
          className="absolute inset-0 -z-10"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 1.2, ease: 'easeInOut' }}
        >
          <motion.div className="size-full" initial={{ scale: 1 }} animate={{ scale: reduced ? 1 : 1.1 }} transition={{ duration: 9, ease: 'linear' }}>
            <PlacePhoto photo={photo} eager={i === 0} creditTop className="size-full" />
          </motion.div>
        </motion.div>
      </AnimatePresence>
      {/* Voile sombre uni pour la lisibilité */}
      <div className="pointer-events-none absolute inset-0 -z-10 bg-night/60" aria-hidden />

      <div className="container-page grid min-w-0 grid-cols-1 min-h-[30rem] items-center gap-10 pt-12 pb-28 md:min-h-[32rem] lg:min-h-[34rem] lg:grid-cols-[1.35fr_1fr] lg:pb-32">
      <div className="flex min-w-0 flex-col gap-5">
        <motion.p className="kicker text-white" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, ease: EASE }}>
          {t('home.hero.kicker')}
        </motion.p>
        <motion.h1
          className="display-title max-w-2xl text-white"
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.7, delay: 0.08, ease: EASE }}
        >
          {t('home.hero.title1')} <span className="text-[#FF8A99]">{t('home.hero.title2')}</span>
        </motion.h1>
        <motion.p
          className="max-w-xl text-base leading-7 text-white/85 lg:text-lg"
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 0.16, ease: EASE }}
        >
          {t('home.hero.lead')}
        </motion.p>
        <motion.div
          className="flex flex-col gap-4"
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 0.24, ease: EASE }}
        >
          <SiteSearch />
          <div className="no-scrollbar -mx-4 flex items-center gap-2 overflow-x-auto px-4 text-sm whitespace-nowrap md:mx-0 md:flex-wrap md:px-0">
            <span className="shrink-0 text-white/70">{t('home.search.popular')}</span>
            {chips.map(([to, label]) => (
              <Link
                key={to}
                to={to}
                className="shrink-0 rounded-full border border-white/30 bg-white/10 px-3 py-1.5 font-medium text-white transition-colors duration-150 hover:bg-white hover:text-ink"
              >
                {label}
              </Link>
            ))}
          </div>
        </motion.div>
      </div>
      <ThisWeek />
      </div>

      {/* Repères des photos */}
      <div className="absolute inset-x-0 bottom-20 hidden md:block lg:bottom-24">
        <div className="container-page flex items-center justify-end gap-2">
          {HERO_PHOTOS.map((k, n) => (
            <button key={k} type="button" onClick={() => setI(n)} aria-label={PHOTOS[k].alt} aria-current={n === i} className="grid h-8 place-items-center">
              <span className={cn('block h-1 rounded-full transition-all duration-300', n === i ? 'w-10 bg-white' : 'w-5 bg-white/40 hover:bg-white/70')} />
            </button>
          ))}
        </div>
      </div>
    </section>
  )
}

/** Trois informations vivantes, mises à jour par la mairie depuis son espace. */
function ThisWeek() {
  const { t } = useTranslation()
  const { lang, l } = useLang()
  const news = useAnnouncements()
  const slots = useMayorSlots()
  const budget = useBudget('mbenguene')
  const latest = news.data?.[0]
  const next = slots.data?.find((s) => s.available)
  const endsAt = budget.data?.campaign.endsAt
  const days = endsAt ? Math.max(0, Math.ceil((new Date(endsAt).getTime() - Date.now()) / 86_400_000)) : null

  const rows = [
    latest && {
      to: '/#notices-title',
      label: l(latest.tag ?? { fr: t('home.week.news'), wo: t('home.week.news') }),
      value: l(latest.title),
      meta: formatDate(latest.date, lang, { day: 'numeric', month: 'long' }),
    },
    days !== null && {
      to: '/services/budget',
      label: t('home.week.budget'),
      value: t('home.week.budgetDays', { count: days }),
      meta: formatDate(endsAt!, lang, { day: 'numeric', month: 'long' }),
    },
    next && {
      to: '/services/rendez-vous',
      label: t('home.week.mayor'),
      value: formatDate(next.start, lang, { weekday: 'long', day: 'numeric', month: 'long' }),
      meta: formatDate(next.start, lang, { hour: '2-digit', minute: '2-digit' }),
    },
  ].filter(Boolean) as { to: string; label: string; value: string; meta: string }[]

  return (
    <motion.aside
      aria-labelledby="week-title"
      className="hidden self-center rounded-2xl border border-white/15 bg-night/55 p-5 backdrop-blur-md lg:block"
      initial={{ opacity: 0, x: 24 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ duration: 0.7, delay: 0.35, ease: EASE }}
    >
      <h2 id="week-title" className="flex items-center gap-2 text-sm font-semibold text-white">
        <span className="relative flex size-2" aria-hidden>
          <span className="absolute inset-0 animate-ping rounded-full bg-[#FF8A99]/70" />
          <span className="relative size-2 rounded-full bg-[#FF8A99]" />
        </span>
        {t('home.week.title')}
      </h2>
      {rows.length === 0 ? (
        <Skeleton className="mt-4 h-40 bg-white/10" />
      ) : (
        <ul className="mt-3 divide-y divide-white/10">
          {rows.map((row) => (
            <li key={row.label}>
              <Link to={row.to} className="group flex items-center gap-3 py-3">
                <div className="min-w-0 flex-1">
                  <p className="text-[0.6875rem] font-semibold tracking-[0.08em] text-white/60 uppercase">{row.label}</p>
                  <p className="truncate font-semibold text-white first-letter:uppercase">{row.value}</p>
                  <p className="text-xs text-white/60">{row.meta}</p>
                </div>
                <ArrowRight className="size-4 shrink-0 text-white/50 transition-transform group-hover:translate-x-0.5 group-hover:text-white" aria-hidden />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </motion.aside>
  )
}

/* 2. Accès rapides : panneau de cartes posé à cheval sur la photo ------ */

function QuickAccess() {
  const { t } = useTranslation()
  const items = [
    { to: '/signaler', icon: MessageSquareWarning, title: t('nav.reportCta'), desc: t('home.quick.report') },
    { to: '/suivi', icon: Search, title: t('services.track.title'), desc: t('services.track.desc') },
    { to: '/services/rendez-vous', icon: CalendarDays, title: t('services.rdv.short'), desc: t('services.rdv.desc') },
    { to: '/services/budget', icon: Vote, title: t('services.budget.title'), desc: t('home.quick.budget') },
    { to: '/services/consultation', icon: UsersRound, title: t('services.consult.title'), desc: t('home.quick.consult') },
    { to: '/services/emploi', icon: BriefcaseBusiness, title: t('services.jobs.short'), desc: t('home.quick.jobs') },
  ]
  return (
    <section aria-labelledby="quick-title" className="container-page relative z-10 -mt-16 lg:-mt-20">
      <h2 id="quick-title" className="sr-only">
        {t('home.quick.title')}
      </h2>
      <StaggerList className="grid grid-cols-3 gap-px overflow-hidden rounded-2xl bg-line shadow-float ring-1 ring-black/5 md:grid-cols-3 lg:grid-cols-6">
        {items.map(({ to, icon: Icon, title, desc }) => (
          <StaggerItem key={to} className="bg-white">
            <Link to={to} className="group flex h-full flex-col items-center gap-2 p-3 text-center transition-colors duration-200 hover:bg-sand sm:items-start sm:p-4 sm:text-left lg:p-5">
              <span className="grid size-10 place-items-center rounded-lg bg-primary-soft text-primary transition-all duration-300 group-hover:bg-primary group-hover:text-white">
                <Icon className="size-5" strokeWidth={1.75} aria-hidden />
              </span>
              <span className="font-display text-[0.8125rem] leading-4 font-bold sm:text-[0.9375rem] sm:leading-5">{title}</span>
              <span className="hidden text-[0.8125rem] leading-5 text-ink-soft lg:block">{desc}</span>
            </Link>
          </StaggerItem>
        ))}
      </StaggerList>
    </section>
  )
}

/* Aide en vedette : la plus proche de sa date limite, tant que le dépôt est ouvert. */

function FeaturedAid() {
  const { t } = useTranslation()
  const { lang, l } = useLang()
  const { data } = useAids()
  const open = (data ?? []).filter((p) => p.open).sort((a, b) => a.deadline.localeCompare(b.deadline))
  const aid = open[0]
  if (!aid) return null
  const now = new Date()
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())
  const daysLeft = Math.round((Date.parse(aid.deadline) - today) / 86_400_000)
  return (
    <section aria-labelledby="featured-aid" className="container-page mt-8 lg:mt-10">
      <Reveal>
        <div className="relative flex flex-col gap-5 overflow-hidden rounded-2xl bg-sand p-5 ring-1 ring-black/5 sm:p-7 md:flex-row md:items-center">
          <span className="grid size-14 shrink-0 place-items-center rounded-2xl bg-primary text-white shadow-float">
            <HandCoins className="size-7" strokeWidth={1.75} aria-hidden />
          </span>
          <div className="min-w-0 flex-1">
            <p className="kicker text-primary">
              {t(aid.kind === 'financement' ? 'home.aid.kickerFunding' : 'home.aid.kicker')}
              {daysLeft >= 0 && daysLeft <= 7 && (
                <span className="ml-2 rounded-full bg-primary px-2 py-0.5 text-[0.6875rem] tracking-normal text-white normal-case">
                  {daysLeft === 0 ? t('home.aid.lastDay') : t('home.aid.daysLeft', { count: daysLeft })}
                </span>
              )}
            </p>
            <h2 id="featured-aid" className="mt-1 font-display text-xl leading-tight font-bold sm:text-2xl">
              {l(aid.title)}
            </h2>
            <p className="mt-1.5 text-sm text-ink-soft">
              {t('home.aid.until', { date: formatDate(aid.deadline, lang, { day: 'numeric', month: 'long' }) })}
              {aid.amount ? ` · ${formatFCFA(aid.amount, lang)}` : ''}
            </p>
          </div>
          <div className="flex flex-wrap gap-2 md:flex-col md:items-stretch">
            <Link
              to={`/services/aides/demande/${aid.id}`}
              className="inline-flex min-h-12 items-center justify-center gap-2 rounded-full bg-primary px-6 font-semibold text-white transition-colors hover:bg-primary-dark"
            >
              {t('home.aid.apply')}
              <ArrowRight className="size-4" aria-hidden />
            </Link>
            {open.length > 1 && (
              <Link to="/services/aides" className="inline-flex min-h-10 items-center justify-center rounded-full px-4 text-sm font-semibold underline-offset-4 hover:underline">
                {t('home.aid.all', { count: open.length })}
              </Link>
            )}
          </div>
        </div>
      </Reveal>
    </section>
  )
}

/* 3. Bloc Signaler (sombre) + suivi ------------------------------------ */

const FREQUENT: { type: ReportType; icon: typeof Trash2 }[] = [
  { type: 'eclairage', icon: Lightbulb },
  { type: 'dechets', icon: Trash2 },
  { type: 'route', icon: Construction },
  { type: 'eau', icon: Droplet },
]

function ReportFeature() {
  const { t } = useTranslation()
  return (
    <section aria-labelledby="report-title" className="container-page mt-16 lg:mt-20">
      <Reveal>
        <div className="grid overflow-hidden rounded-2xl bg-night text-white lg:grid-cols-[1.2fr_1fr]">
          <div className="flex flex-col gap-5 p-6 sm:p-8 lg:p-10">
            <p className="kicker text-[#FF6B7F]">{t('home.report.kicker')}</p>
            <h2 id="report-title" className="section-title text-white">
              {t('home.title')}
            </h2>
            <p className="max-w-lg text-white/75">{t('home.lead')}</p>
            <ul className="grid grid-cols-1 gap-2 md:grid-cols-2">
              {FREQUENT.map(({ type, icon: Icon }) => (
                <li key={type}>
                  <Link
                    to={`/signaler?type=${type}`}
                    className="group flex min-h-12 items-center gap-3 rounded-lg bg-white/5 px-3 ring-1 ring-white/10 transition-all duration-200 hover:bg-white/10 hover:ring-white/25"
                  >
                    <Icon className="size-5 shrink-0 text-[#FF6B7F]" strokeWidth={1.75} aria-hidden />
                    <span className="flex-1 text-sm font-medium">{t(`home.frequent.${type}`)}</span>
                    <ArrowUpRight
                      className="size-4 text-white/40 transition-all duration-200 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-white"
                      aria-hidden
                    />
                  </Link>
                </li>
              ))}
            </ul>
            <div className="flex flex-col gap-4 md:flex-row md:items-start">
              <Link
                to="/signaler"
                className="inline-flex min-h-12 items-center justify-center gap-2 rounded-full bg-primary px-7 font-bold text-white transition-all duration-200 hover:bg-[#E0193A] active:scale-[0.97]"
              >
                {t('home.reportCta')}
                <ArrowRight className="size-5" aria-hidden />
              </Link>
              <TrackInline />
            </div>
          </div>
          <PlacePhoto photo={PHOTOS.pecheurs} className="h-56 lg:h-auto" />
        </div>
      </Reveal>
    </section>
  )
}

function TrackInline() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const [value, setValue] = useState('')
  const [error, setError] = useState(false)
  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault()
        const id = value.trim().toUpperCase().replace(/^#/, '').replace(/\s+/g, '')
        if (!/^OUK-\d{4}-\d{3,}$/.test(id)) return setError(true)
        navigate(`/suivi/${id}`)
      }}
      className="flex flex-col gap-1"
    >
      <label htmlFor="home-track" className="sr-only">
        {t('home.track.label')}
      </label>
      <div className={cn('flex items-center rounded-full bg-white/10 p-1 pl-4 ring-1', error ? 'ring-[#FF6B7F]' : 'ring-white/15')}>
        <input
          id="home-track"
          value={value}
          onChange={(e) => {
            setValue(e.target.value)
            setError(false)
          }}
          placeholder={t('home.track.short')}
          autoCapitalize="characters"
          autoComplete="off"
          aria-invalid={error || undefined}
          aria-describedby={error ? 'home-track-err' : undefined}
          className="min-h-10 w-40 min-w-0 flex-1 bg-transparent font-mono text-sm tracking-wide text-white uppercase placeholder:font-sans placeholder:tracking-normal placeholder:text-white/50 placeholder:normal-case focus:outline-none"
        />
        <button type="submit" className="min-h-10 rounded-full bg-white px-4 text-sm font-bold text-night">
          {t('home.track.submit')}
        </button>
      </div>
      {error && (
        <p id="home-track-err" className="px-4 text-xs text-[#FF9AA8]">
          {t('home.track.error')}
        </p>
      )}
    </form>
  )
}

/* 4. Chiffres clés (bande rouge) --------------------------------------- */

function KeyFigures() {
  const { t } = useTranslation()
  const { lang } = useLang()
  const { data: works } = useRealisations()
  const { data: stats } = useQuartierStats()
  const { data: quartiers } = useQuartiers()

  const done = works?.filter((r) => r.status === 'done').length ?? 0
  const people = stats ? Object.values(stats).reduce((s, q) => s + q.population, 0) : 0
  const figures = [
    { value: works?.length ?? 0, label: t('home.figures.works'), format: (n: number) => String(Math.round(n)) },
    { value: done, label: t('home.figures.done'), format: (n: number) => String(Math.round(n)) },
    { value: quartiers?.length ?? 0, label: t('home.figures.quartiers'), format: (n: number) => String(Math.round(n)) },
    { value: people, label: t('home.figures.people'), format: (n: number) => formatNumber(Math.round(n / 100) * 100, lang) },
    // Un chiffre pas encore renseigné (0) ne s'affiche pas : « 0 habitants » ferait croire à une erreur.
  ].filter((f) => f.value > 0)

  return (
    <section aria-labelledby="figures-title" className="relative mt-12 overflow-hidden bg-primary text-white lg:mt-16">
      {/* Cercles concentriques en filigrane (rappel du faisceau du phare des Mamelles) */}
      <svg viewBox="0 0 200 200" className="pointer-events-none absolute -top-12 -right-12 size-56 text-white/[0.07]" aria-hidden>
        <circle cx="100" cy="100" r="98" fill="none" stroke="currentColor" strokeWidth="2" />
        <circle cx="100" cy="100" r="70" fill="none" stroke="currentColor" strokeWidth="2" />
        <circle cx="100" cy="100" r="42" fill="none" stroke="currentColor" strokeWidth="2" />
      </svg>
      <div className="container-page relative py-7 lg:py-9">
        <div className="mb-5 flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
          <div>
            <p className="kicker text-white/80">{t('home.figures.kicker')}</p>
            <h2 id="figures-title" className="mt-1 font-display text-lg font-bold tracking-tight text-white lg:text-xl">
              {t('home.figures.title')}
            </h2>
          </div>
          <Link to="/ouakam-en-chiffres" className="group inline-flex items-center gap-2 text-sm font-semibold text-white/90 hover:text-white">
            {t('home.figures.more')}
            <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" aria-hidden />
          </Link>
        </div>
        <dl className={cn('grid grid-cols-2 gap-x-6 gap-y-5', figures.length >= 4 ? 'lg:grid-cols-4' : 'lg:grid-cols-3')}>
          {figures.map((f, n) => (
            <Reveal key={f.label} delay={n * 0.08} className="flex flex-col-reverse gap-1 border-l-2 border-white/30 pl-3 lg:pl-4">
              <dt className="text-xs text-white/80 lg:text-sm">{f.label}</dt>
              <dd className="font-display text-2xl leading-none font-extrabold tracking-tight tabular-nums lg:text-3xl">
                <CountUp value={f.value} format={f.format} />
              </dd>
            </Reveal>
          ))}
        </dl>
        <p className="mt-4 text-[0.6875rem] text-white/60">{t('home.figures.note')}</p>
      </div>
    </section>
  )
}

/* 5. Actualités en cartes avec photos ---------------------------------- */

function News() {
  const { t } = useTranslation()
  const { lang, l } = useLang()
  const news = useAnnouncements()
  const journal = useVoiceJournal()

  return (
    <section aria-labelledby="notices-title" className="container-page mt-16 lg:mt-20">
      <SectionHead variant="line" title={t('home.notices.title')} id="notices-title" />
      {news.isPending ? (
        <div className="grid gap-4 lg:grid-cols-3 lg:gap-5" role="status" aria-label={t('states.loading')}>
          <Skeleton className="h-96 rounded-card lg:col-span-2" />
          <Skeleton className="h-96 rounded-card" />
        </div>
      ) : news.isError ? (
        <ErrorState onRetry={() => void news.refetch()} />
      ) : (
        <StaggerList className="grid gap-4 lg:grid-cols-3 lg:gap-5">
          {/* La grande carte et les trois à côté ; les autres sur la page Actualités. */}
          {news.data.slice(0, 4).map((n, i) => {
            const big = i === 0
            return (
              <StaggerItem key={n.id} className={cn(big && 'lg:col-span-2 lg:row-span-3')}>
                <article className={cn('group relative flex h-full flex-col overflow-hidden rounded-card bg-white ring-1 ring-line transition-shadow duration-300 hover:shadow-float', !big && 'lg:flex-row')}>
                  {n.photo && (n.photo.startsWith('/api/files/') || PHOTOS[n.photo as PhotoKey]) && (
                    <div className={cn('overflow-hidden', big ? 'flex min-h-56 flex-1 flex-col' : 'lg:w-40 lg:shrink-0')}>
                      <div className={cn('h-full transition-transform duration-700 ease-out group-hover:scale-105', big && 'flex-1')}>
                        <NewsPhoto photo={n.photo} alt={l(n.title)} className={big ? 'h-full min-h-56' : 'h-32 lg:h-full lg:min-h-32'} />
                      </div>
                    </div>
                  )}
                  <div className={cn('flex flex-col gap-1.5 p-4 lg:p-5', !big && 'flex-1')}>
                    <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-semibold tracking-[0.06em] uppercase">
                      {n.tag && <span className="text-primary">{l(n.tag)}</span>}
                      <time dateTime={n.date} className="whitespace-nowrap text-ink-soft">
                        {formatDate(n.date, lang, { day: 'numeric', month: 'long' })}
                      </time>
                    </p>
                    <h3 className={cn('font-display font-bold tracking-tight', big ? 'text-xl lg:text-2xl' : 'text-base leading-6')}>
                      {/* Toute la carte est cliquable ; le lien reste le titre, pour les lecteurs d'écran. */}
                      <Link to={`/actualites/${n.id}`} className="after:absolute after:inset-0 after:content-[''] focus-visible:outline-none focus-visible:after:rounded-card focus-visible:after:ring-2 focus-visible:after:ring-primary">
                        {l(n.title)}
                      </Link>
                    </h3>
                    <p className={cn('text-ink-soft', !big && 'line-clamp-2 text-sm')}>{l(n.body)}</p>
                  </div>
                </article>
              </StaggerItem>
            )
          })}
          {journal.data && (
            <StaggerItem>
              <div className="flex h-full flex-col justify-between gap-4 rounded-card bg-primary-soft p-5 lg:p-6">
                <p className="kicker">{t('home.news.radio')}</p>
                <VoicePill
                  src={fileUrl(journal.data.audioUrl)}
                  label={t('home.notices.journal')}
                  title={l(journal.data.title)}
                  meta={t('home.notices.duration', { count: Math.round(journal.data.durationSec / 60) })}
                />
              </div>
            </StaggerItem>
          )}
        </StaggerList>
      )}
      <Link
        to="/actualites"
        className="group mt-6 inline-flex min-h-12 items-center gap-2 rounded-full bg-night px-6 font-semibold text-white transition-colors hover:bg-primary"
      >
        {t('news.all')}
        <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" aria-hidden />
      </Link>
    </section>
  )
}

/* 6. Réalisations : carrousel de cartes (Embla) ------------------------ */

function Works() {
  const { t } = useTranslation()
  const { data, isPending, isError, refetch } = useRealisations()
  const [ref, api] = useEmblaCarousel({ align: 'start', containScroll: 'trimSnaps' })
  const [edges, setEdges] = useState({ prev: false, next: true })
  const few = (data?.length ?? 0) <= 3

  useEffect(() => {
    if (!api) return
    const update = () => setEdges({ prev: api.canScrollPrev(), next: api.canScrollNext() })
    update()
    api.on('select', update).on('reInit', update)
    return () => {
      api.off('select', update).off('reInit', update)
    }
  }, [api])

  const arrows = (
    <div className="flex items-center gap-2">
      {(
        [
          [ChevronLeft, () => api?.scrollPrev(), !edges.prev, t('home.carousel.prev')],
          [ChevronRight, () => api?.scrollNext(), !edges.next, t('home.carousel.next')],
        ] as const
      ).map(([I, onClick, disabled, label]) => (
        <button
          key={label}
          type="button"
          onClick={onClick}
          disabled={disabled}
          aria-label={label}
          className="grid size-11 place-items-center rounded-full bg-white text-ink ring-1 ring-line transition-all duration-200 hover:bg-night hover:text-white disabled:opacity-40 disabled:hover:bg-white disabled:hover:text-ink"
        >
          <I className="size-5" aria-hidden />
        </button>
      ))}
    </div>
  )

  return (
    <section aria-labelledby="works-title" className="mt-16 bg-sand py-14 lg:mt-20 lg:py-20">
      <div className="container-page">
        <SectionHead kicker={t('home.works.kicker')} title={t('home.works.title')} id="works-title" action={few ? undefined : arrows} />
        {isPending ? (
          <div className="flex gap-6 overflow-hidden" role="status" aria-label={t('states.loading')}>
            {[0, 1, 2].map((n) => (
              <Skeleton key={n} className="h-80 w-[80%] shrink-0 rounded-card md:w-[45%] lg:w-[31%]" />
            ))}
          </div>
        ) : isError ? (
          <ErrorState onRetry={() => void refetch()} />
        ) : few ? (
          // Peu de chantiers : une grille pleine plutôt qu'un carrousel à moitié vide.
          <ul className="grid gap-4 py-2 sm:grid-cols-2 lg:grid-cols-3">
            {data.map((r) => (
              <li key={r.id} className="min-w-0">
                <RealisationCard r={r} />
              </li>
            ))}
          </ul>
        ) : (
          <div ref={ref} className="overflow-hidden">
            <ul className="flex gap-4 py-2">
              {data.map((r) => (
                <li key={r.id} className="min-w-0 flex-[0_0_78%] sm:flex-[0_0_48%] md:flex-[0_0_36%] lg:flex-[0_0_24%]">
                  <RealisationCard r={r} />
                </li>
              ))}
            </ul>
          </div>
        )}
        <div className="mt-8 flex items-center justify-between gap-4">
          <Link
            to="/realisations"
            className="group inline-flex min-h-12 items-center gap-2 rounded-full bg-night px-6 font-semibold text-white transition-colors hover:bg-primary"
          >
            {t('home.works.all', { count: data?.length ?? 0 })}
            <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" aria-hidden />
          </Link>
          {!few && <div className="md:hidden">{arrows}</div>}
        </div>
      </div>
    </section>
  )
}

/* 7. Infos pratiques --------------------------------------------------- */

function Practical() {
  const { t } = useTranslation()
  const { lang } = useLang()
  const state = officeState()
  const { data: quartiers } = useQuartiers()
  const budget = useBudget(quartiers?.[0]?.id ?? '')
  const endsAt = budget.data?.campaign.endsAt

  return (
    <section aria-labelledby="practical-title" className="container-page mt-16 lg:mt-20">
      <SectionHead variant="lead" title={t('home.practical.title')} lead={t('home.practical.lead')} id="practical-title" />
      <div className="grid gap-4 lg:grid-cols-3 lg:gap-5">
        <Reveal className="flex flex-col gap-4 rounded-card bg-white p-5 ring-1 ring-line lg:p-6">
          <p className="flex items-center gap-2 text-sm font-semibold">
            <span className={cn('size-2 rounded-full', state.kind === 'open' ? 'bg-success' : 'bg-ink-soft/40')} />
            {state.kind === 'open' ? t('header.open') : t('header.closed')}
          </p>
          <h3 className="font-display text-lg font-bold">{t('home.practical.visit')}</h3>
          <ul className="flex flex-col gap-3 text-[0.9375rem]">
            <li className="flex gap-3">
              <MapPin className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden />
              <span>
                {t('pages.contact.address')}{' '}
                <a href={t('pages.contact.mapUrl')} target="_blank" rel="noopener noreferrer" className="font-semibold whitespace-nowrap text-primary hover:underline">
                  {t('pages.contact.mapLabel')}
                </a>
              </span>
            </li>
            <li className="flex gap-3">
              <Clock className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden />
              {t('pages.contact.hours')}
            </li>
            <li className="flex gap-3">
              <Phone className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden />
              <a href={`tel:${t('pages.contact.phoneTel')}`} className="font-semibold hover:underline">
                {t('pages.contact.phone')}
              </a>
            </li>
          </ul>
          <Link to="/contact" className="group mt-auto inline-flex items-center gap-2 font-semibold text-primary">
            {t('home.practical.contact')}
            <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" aria-hidden />
          </Link>
        </Reveal>

        <Reveal delay={0.08} className="relative flex min-h-72 flex-col justify-end overflow-hidden rounded-card text-white">
          <div className="absolute inset-0">
            <PlacePhoto photo={PHOTOS.terrain} className="size-full" />
          </div>
          <div className="pointer-events-none absolute inset-0 bg-night/55" aria-hidden />
          <div className="relative flex flex-col gap-3 p-5 lg:p-6">
            <p className="kicker text-white">{t('services.budget.title')}</p>
            <h3 className="font-display text-xl font-bold text-white">
              {endsAt ? t('home.slides.budget.titleDate', { date: formatDate(endsAt, lang, { day: 'numeric', month: 'long' }) }) : t('home.slides.budget.title')}
            </h3>
            <Link
              to="/services/budget"
              className="mt-2 inline-flex min-h-11 w-fit items-center gap-2 rounded-full bg-white px-5 font-bold text-night transition-colors hover:bg-primary hover:text-white"
            >
              {t('home.slides.budget.link')}
              <ArrowRight className="size-4" aria-hidden />
            </Link>
          </div>
        </Reveal>

        <Reveal delay={0.16} className="flex flex-col gap-3 rounded-card bg-night p-5 text-white lg:p-6">
          <span className="grid size-12 place-items-center rounded-xl bg-white/10">
            <CalendarDays className="size-6" strokeWidth={1.75} aria-hidden />
          </span>
          <h3 className="font-display text-xl font-bold text-white">{t('services.rdv.title')}</h3>
          <p className="text-white/75">{t('home.practical.rdv')}</p>
          <Link
            to="/services/rendez-vous"
            className="mt-auto inline-flex min-h-11 w-fit items-center gap-2 rounded-full bg-primary px-5 font-bold transition-colors hover:bg-[#E0193A]"
          >
            {t('home.practical.rdvCta')}
            <ArrowRight className="size-4" aria-hidden />
          </Link>
        </Reveal>
      </div>
    </section>
  )
}

/* ---------------------------------------------------------------------- */

/**
 * En-tête de section. Trois styles pour casser la répétition :
 * « kicker » (petit surtitre rouge), « line » (titre + filet jusqu'au bord), « lead » (titre + phrase d'accroche).
 */
function SectionHead({
  kicker,
  title,
  id,
  action,
  variant = 'kicker',
  lead,
}: {
  kicker?: string
  title: string
  id: string
  action?: React.ReactNode
  variant?: 'kicker' | 'line' | 'lead'
  lead?: string
}) {
  if (variant === 'line')
    return (
      <Reveal className="mb-6 flex items-center gap-5 lg:mb-8">
        <h2 id={id} className="section-title shrink-0">
          {title}
        </h2>
        <span className="h-px flex-1 bg-line" aria-hidden />
        {action && <div className="hidden shrink-0 md:block">{action}</div>}
      </Reveal>
    )
  if (variant === 'lead')
    return (
      <Reveal className="mb-6 grid gap-2 lg:mb-8 lg:grid-cols-[1fr_1fr] lg:items-end lg:gap-10">
        <h2 id={id} className="section-title">
          {title}
        </h2>
        {lead && <p className="max-w-md text-ink-soft lg:justify-self-end lg:text-right">{lead}</p>}
      </Reveal>
    )
  return (
    <Reveal className="mb-6 flex items-end justify-between gap-6 lg:mb-8">
      <div className="flex flex-col gap-2">
        {kicker && <p className="kicker">{kicker}</p>}
        <h2 id={id} className="section-title max-w-2xl">
          {title}
        </h2>
      </div>
      {action && <div className="hidden shrink-0 md:block">{action}</div>}
    </Reveal>
  )
}
