import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import {
  ArrowRight,
  ArrowRightLeft,
  CalendarClock,
  Camera,
  CircleCheck,
  CircleCheckBig,
  HandCoins,
  Inbox,
  MapPin,
  Megaphone,
  MessageSquareWarning,
  Mic,
  Minus,
  Timer,
  TrendingDown,
  TrendingUp,
  type LucideIcon,
} from 'lucide-react'
import { useAccess } from '@/lib/permissions'
import { RELAY_ROLE } from '@/lib/relay'
import { getSession } from '@/lib/staffAuth'
import RelayDashboard from './RelayDashboard'
import RelayStats from './RelayStats'
import SuperDashboard from './SuperDashboard'
import { useAdminAidRequests, useAdminBudget, useAdminReports, useAppointments, useQuartiers } from '@/data/queries'
import type { Report, ReportType } from '@/data/types'
import { formatDate } from '@/lib/format'
import { cn, ErrorState, Skeleton } from '@/components/ui'
import { CountUp, Reveal, StaggerItem, StaggerList } from '@/components/motion'
import { ago, DEFAULT_SERVICE, HBars, quartierName, reportState, SERVICES, STATE_LABEL, StatePill } from './shared'
import { Meter, Ring, SegmentBar, Sparkline, TrendChart, type TrendPoint } from './charts'

const TYPES: ReportType[] = ['route', 'eclairage', 'dechets', 'eau', 'inondation', 'securite', 'bruit', 'autre']
const DAY = 86_400_000
/** Au-delà, un signalement non transmis est signalé « en retard ». */
const LATE_DAYS = 2

const card = 'rounded-2xl bg-white ring-1 ring-line/70 shadow-sm'
const plural = (n: number, one: string, many: string) => `${n} ${n > 1 ? many : one}`

export default function Dashboard() {
  // L'agent relais n'a que son propre tableau de bord : les signalements faits pour les habitants.
  if (getSession()?.role === RELAY_ROLE) return <RelayDashboard />
  // Le super-admin arrive sur l'état du site ; la vue de la mairie reste à un clic.
  if (getSession()?.role === 'Super-admin') return <SuperDashboard mairie={<StaffDashboard embedded />} />
  return <StaffDashboard />
}

/** embedded : affiché sous l'accueil du super-admin, qui a déjà son propre bandeau. */
function StaffDashboard({ embedded = false }: { embedded?: boolean }) {
  const { t } = useTranslation()
  const session = getSession()
  const canSeeReports = useAccess('reports') !== 'none'
  const canSeeAppts = useAccess('appointments') !== 'none'
  const canSeeBudget = useAccess('participation') !== 'none'
  const canSeeAids = useAccess('aids') !== 'none'
  const canPublish = useAccess('contents') === 'full'
  const canPublishAids = useAccess('aids') === 'full'
  const reports = useAdminReports(canSeeReports)
  const appts = useAppointments(canSeeAppts)
  const aids = useAdminAidRequests(canSeeAids)
  const budget = useAdminBudget(canSeeBudget)
  const quartiers = useQuartiers()

  if (canSeeReports && reports.isError) return <ErrorState onRetry={() => void reports.refetch()} />
  if (canSeeReports && reports.isPending) return <DashboardSkeleton />

  const all = reports.data ?? []
  const now = Date.now()
  const todo = all.filter((r) => reportState(r) === 'todo')
  const service = all.filter((r) => reportState(r) === 'service')
  const done = all.length - todo.length - service.length
  const resolvedAt = (r: Report) => r.steps.find((s) => s.step === 'resolved')?.date
  const done30 = all.filter((r) => {
    const d = resolvedAt(r)
    return d && new Date(d).getTime() > now - 30 * DAY
  })
  const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0)
  const avgDelay = avg(all.flatMap((r) => (resolvedAt(r) ? [(new Date(resolvedAt(r)!).getTime() - new Date(r.createdAt).getTime()) / DAY] : [])))
  const pendingAppts = (appts.data ?? []).filter((a) => a.status === 'pending')
  const newAids = (aids.data ?? []).filter((r) => r.status === 'received')
  const studyAids = (aids.data ?? []).filter((r) => r.status === 'received' || r.status === 'review')

  // Série quotidienne sur 14 jours (reçus / réglés)
  const DAYS = 14
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  const dayIndex = (iso?: string) => {
    if (!iso) return -1
    const d = new Date(iso)
    d.setHours(0, 0, 0, 0)
    return DAYS - 1 - Math.round((today.getTime() - d.getTime()) / DAY)
  }
  const trend: TrendPoint[] = Array.from({ length: DAYS }, (_, i) => ({ date: new Date(today.getTime() - (DAYS - 1 - i) * DAY), received: 0, resolved: 0 }))
  for (const r of all) {
    const a = dayIndex(r.createdAt)
    if (a >= 0 && a < DAYS) trend[a]!.received++
    const b = dayIndex(resolvedAt(r))
    if (b >= 0 && b < DAYS) trend[b]!.resolved++
  }
  const received7 = trend.slice(-7).reduce((s, d) => s + d.received, 0)
  const delta = received7 - trend.slice(0, 7).reduce((s, d) => s + d.received, 0)

  const avgFwd = avg(
    all.flatMap((r) => {
      const d = r.steps.find((s) => s.step === 'forwarded')?.date
      return d ? [(new Date(d).getTime() - new Date(r.createdAt).getTime()) / 3_600_000] : []
    }),
  )
  const resolutionRate = all.length ? done / all.length : 0
  const share = (n: number) => (all.length ? n / all.length : 0)
  const withPhoto = share(all.filter((r) => r.hasPhoto).length)
  const withVoice = share(all.filter((r) => r.hasVoice).length)
  const withGps = share(all.filter((r) => r.position).length)
  const late = todo.filter((r) => now - new Date(r.createdAt).getTime() > LATE_DAYS * DAY)

  // ---------- Bandeau d'accueil ----------
  const firstName = session?.name.split(' ')[0] ?? ''
  const hour = new Date().getHours()
  const pending = [
    canSeeReports && todo.length > 0 && plural(todo.length, 'signalement à traiter', 'signalements à traiter'),
    canSeeAppts && pendingAppts.length > 0 && plural(pendingAppts.length, 'rendez-vous à confirmer', 'rendez-vous à confirmer'),
    canSeeAids && newAids.length > 0 && plural(newAids.length, 'nouveau dossier d’aide', 'nouveaux dossiers d’aide'),
  ].filter((x): x is string => !!x)

  const actions: { to: string; label: string; icon: LucideIcon }[] = [
    ...(canSeeReports ? [{ to: '/admin/signalements?etat=todo', label: 'Traiter les signalements', icon: MessageSquareWarning }] : []),
    ...(canPublish ? [{ to: '/admin/actualites', label: 'Publier une actualité', icon: Megaphone }] : []),
    ...(canPublishAids ? [{ to: '/admin/aides', label: 'Gérer les aides', icon: HandCoins }] : []),
  ]

  // ---------- Tuiles ----------
  type Tile = { label: string; value: number; hint: string; to: string; icon: LucideIcon; accent: string; chip: string; spark?: number[]; sparkColor?: string; alert?: string }
  const tiles: Tile[] = [
    ...(canSeeReports
      ? [
          {
            label: 'À traiter',
            value: todo.length,
            hint: 'Reçus, pas encore transmis',
            to: '/admin/signalements?etat=todo',
            icon: Inbox,
            accent: 'bg-primary',
            chip: 'bg-primary-soft text-primary',
            spark: trend.map((d) => d.received),
            sparkColor: '#c8102e',
            alert: late.length ? `${late.length} en retard` : undefined,
          },
          { label: 'Au service', value: service.length, hint: 'Transmis, en cours', to: '/admin/signalements?etat=service', icon: ArrowRightLeft, accent: 'bg-info', chip: 'bg-info/10 text-info' },
          {
            label: 'Réglés sur 30 jours',
            value: done30.length,
            hint: `En ${avgDelay.toFixed(1).replace('.', ',')} j en moyenne`,
            to: '/admin/signalements?etat=done',
            icon: CircleCheck,
            accent: 'bg-success',
            chip: 'bg-success/10 text-success',
            spark: trend.map((d) => d.resolved),
            sparkColor: '#1f5fad',
          },
        ]
      : []),
    ...(canSeeAppts
      ? [{ label: 'Rendez-vous', value: pendingAppts.length, hint: 'À confirmer au cabinet', to: '/admin/rendez-vous', icon: CalendarClock, accent: 'bg-warning', chip: 'bg-warning/10 text-warning' }]
      : []),
    ...(canSeeAids
      ? [{ label: 'Dossiers d’aide', value: studyAids.length, hint: 'À étudier', to: '/admin/aides', icon: HandCoins, accent: 'bg-night', chip: 'bg-sand text-ink' }]
      : []),
  ]

  // ---------- Priorités ----------
  type Task = { key: string; to: string; icon: LucideIcon; chip: string; title: string; sub: string; badge: string; urgent?: boolean; at: number }
  const tasks: Task[] = ([
    ...todo.map((r) => {
      const days = Math.floor((now - new Date(r.createdAt).getTime()) / DAY)
      return {
        key: r.trackingId,
        to: `/admin/signalements?id=${r.trackingId}`,
        icon: MessageSquareWarning,
        chip: 'bg-primary-soft text-primary',
        title: t(`report.types.${r.type}`),
        sub: `${quartierName(r, quartiers.data ?? [])} · ${r.trackingId}`,
        badge: days >= 1 ? `depuis ${days} j` : ago(r.createdAt),
        urgent: days >= LATE_DAYS,
        at: new Date(r.createdAt).getTime(),
      }
    }),
    ...pendingAppts.map((a) => ({
      key: a.reference,
      to: '/admin/rendez-vous',
      icon: CalendarClock,
      chip: 'bg-warning/10 text-warning',
      title: `Rendez-vous · ${a.name}`,
      sub: a.subject,
      badge: formatDate(a.slotId, 'fr', { weekday: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }),
      at: new Date(a.createdAt).getTime(),
    })),
    ...newAids.map((r) => ({
      key: r.reference,
      to: '/admin/aides',
      icon: HandCoins,
      chip: 'bg-sand text-ink',
      title: `Aide · ${r.name}`,
      sub: r.programTitle?.fr ?? r.projectTitle ?? '',
      badge: ago(r.createdAt),
      at: new Date(r.createdAt).getTime(),
    })),
  ] as Task[])
    // Les retards d’abord, puis le plus ancien.
    .sort((a, b) => Number(!!b.urgent) - Number(!!a.urgent) || a.at - b.at)

  const quality = [
    { label: 'Prise en charge', value: `${avgFwd.toFixed(1).replace('.', ',')} h`, hint: 'Délai moyen avant transmission', ratio: Math.max(0.05, 1 - avgFwd / 24), icon: Timer },
    { label: 'Avec photo', value: `${Math.round(withPhoto * 100)} %`, hint: 'Signalements illustrés', ratio: withPhoto, icon: Camera },
    { label: 'Message vocal', value: `${Math.round(withVoice * 100)} %`, hint: 'Envoyés en parlant', ratio: withVoice, icon: Mic },
    { label: 'Localisés', value: `${Math.round(withGps * 100)} %`, hint: 'Avec position GPS', ratio: withGps, icon: MapPin },
  ]
  const byType = TYPES.map((ty) => ({ key: ty, label: t(`report.types.${ty}`), value: all.filter((r) => r.type === ty).length }))
    .filter((r) => r.value > 0)
    .sort((a, b) => b.value - a.value)
  const openByService = SERVICES.map((s) => ({
    key: s,
    label: s,
    value: all.filter((r) => reportState(r) !== 'done' && (r.service ?? DEFAULT_SERVICE[r.type]) === s).length,
  }))
    .filter((r) => r.value > 0)
    .sort((a, b) => b.value - a.value)
  const openByQuartier = Object.entries(
    all.filter((r) => reportState(r) !== 'done').reduce<Record<string, number>>((acc, r) => {
      const q = quartierName(r, quartiers.data ?? [])
      acc[q] = (acc[q] ?? 0) + 1
      return acc
    }, {}),
  )
    .map(([label, value]) => ({ key: label, label, value }))
    .sort((a, b) => b.value - a.value)
  const votesByQuartier = (quartiers.data ?? [])
    .map((q) => ({ key: q.id, label: q.name, value: budget.data?.projects.filter((p) => p.quartierId === q.id).reduce((s, p) => s + p.votes, 0) ?? 0 }))
    .sort((a, b) => b.value - a.value)

  return (
    <div className="flex flex-col gap-4">
      {/* ---------- Bandeau d'accueil ---------- */}
      {!embedded && (
      <Reveal>
        <section aria-labelledby="hello" className="relative isolate overflow-hidden rounded-3xl bg-night p-5 text-white shadow-card sm:px-6 sm:py-5">
          <div aria-hidden className="absolute -top-28 -right-20 -z-10 size-96 rounded-full bg-primary/35 blur-3xl" />
          <div aria-hidden className="absolute -bottom-40 left-1/3 -z-10 size-96 rounded-full bg-info/20 blur-3xl" />
          <div
            aria-hidden
            className="absolute inset-0 -z-10 opacity-[0.07]"
            style={{ backgroundImage: 'radial-gradient(circle at 1px 1px, white 1px, transparent 0)', backgroundSize: '22px 22px' }}
          />
          <div className="grid items-center gap-6 lg:grid-cols-[minmax(0,1fr)_auto]">
            <div className="flex min-w-0 flex-col gap-2">
              <p className="text-sm font-medium text-white/60 first-letter:uppercase">{formatDate(new Date().toISOString(), 'fr', { dateStyle: 'full' })}</p>
              <h1 id="hello" className="font-display text-2xl leading-tight font-bold tracking-tight sm:text-[1.75rem]">
                {hour < 18 ? 'Bonjour' : 'Bonsoir'}
                {firstName && `, ${firstName}`}
              </h1>
              <p className="max-w-2xl text-[0.9375rem] leading-6 text-white/80">
                {pending.length ? (
                  <>
                    Aujourd’hui à la mairie de Ouakam : <span className="font-semibold text-white">{pending.join(', ')}</span>.
                  </>
                ) : (
                  <span className="inline-flex items-center gap-2">
                    <CircleCheckBig className="size-5 text-white" aria-hidden />
                    Tout est à jour. Aucune demande n’attend de réponse.
                  </span>
                )}
              </p>
              {actions.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-2">
                  {actions.map(({ to, label, icon: Icon }, i) => (
                    <Link
                      key={to}
                      to={to}
                      className={cn(
                        'inline-flex min-h-10 items-center gap-2 rounded-full px-4 text-sm font-semibold transition-colors duration-150',
                        i === 0 ? 'bg-primary text-white hover:bg-primary-dark' : 'bg-white/10 text-white ring-1 ring-white/15 hover:bg-white/20',
                      )}
                    >
                      <Icon className="size-4" aria-hidden />
                      {label}
                    </Link>
                  ))}
                </div>
              )}
            </div>
            {canSeeReports && (
              <div className="flex items-center gap-3 rounded-2xl bg-white/5 p-3 ring-1 ring-white/10 backdrop-blur-sm">
                <Ring value={resolutionRate} size={88} color="#ffffff" label="Taux de résolution" onDark />
                <div className="flex flex-col gap-1">
                  <p className="font-display font-bold">Taux de résolution</p>
                  <p className="max-w-44 text-sm leading-5 text-white/65">{plural(done, 'signalement réglé', 'signalements réglés')} sur {all.length}</p>
                </div>
              </div>
            )}
          </div>
        </section>
      </Reveal>
      )}

      {/* ---------- Tuiles ---------- */}
      {tiles.length > 0 && (
        <StaggerList className={cn('grid grid-cols-1 gap-3 sm:grid-cols-2', tiles.length >= 5 ? 'lg:grid-cols-3 2xl:grid-cols-5' : 'lg:grid-cols-4')}>
          {tiles.map(({ icon: Icon, accent, chip, spark, sparkColor, alert, ...tile }) => (
            <StaggerItem key={tile.label}>
              <Link
                to={tile.to}
                className={cn(card, 'group relative flex h-full flex-col gap-3 overflow-hidden p-4 transition-[transform,box-shadow] duration-200 hover:-translate-y-0.5 hover:shadow-card focus-visible:outline-3 focus-visible:outline-info')}
              >
                <span aria-hidden className={cn('absolute inset-x-0 top-0 h-1', accent)} />
                <span className="flex items-center gap-3">
                  <span className={cn('grid size-9 shrink-0 place-items-center rounded-xl', chip)}>
                    <Icon className="size-5" aria-hidden />
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="truncate text-sm font-semibold text-ink">{tile.label}</span>
                    <span className="truncate text-xs text-ink-soft">{tile.hint}</span>
                  </span>
                  <ArrowRight className="size-4 shrink-0 text-ink-soft/50 transition-transform duration-150 group-hover:translate-x-1 group-hover:text-primary" aria-hidden />
                </span>
                <span className="mt-auto flex items-end justify-between gap-3">
                  <span className="flex flex-col gap-1.5">
                    <CountUp value={tile.value} format={(n) => String(Math.round(n))} className="font-display text-3xl leading-none font-bold tabular-nums text-ink" />
                    {alert && (
                      <span className="inline-flex w-fit items-center gap-1 rounded-full bg-primary-soft px-2 py-0.5 text-xs font-semibold text-primary-dark">
                        <Timer className="size-3" aria-hidden />
                        {alert}
                      </span>
                    )}
                  </span>
                  {spark && <Sparkline values={spark} color={sparkColor} />}
                </span>
              </Link>
            </StaggerItem>
          ))}
        </StaggerList>
      )}

      {!canSeeReports ? (
        <Priorities tasks={tasks} />
      ) : (
        <>
          {/* ---------- Activité et priorités ---------- */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1.6fr)_minmax(20rem,1fr)]">
            <Reveal className="min-w-0">
              <section aria-labelledby="trend" className={cn(card, 'h-full p-4 sm:p-5')}>
                <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h2 id="trend" className="font-display text-base font-bold">Activité des 14 derniers jours</h2>
                    <p className="mt-1 text-xs text-ink-soft">Signalements reçus et réglés chaque jour. Survolez pour le détail.</p>
                  </div>
                  <div className="flex items-center gap-2.5 rounded-xl bg-surface-alt px-3 py-2">
                    <span className="font-display text-2xl leading-none font-bold tabular-nums">{received7}</span>
                    <span className="flex flex-col text-xs leading-4 text-ink-soft">
                      <span>reçus cette semaine</span>
                      <span className="inline-flex items-center gap-1 font-semibold text-ink">
                        {delta > 0 ? <TrendingUp className="size-3.5" aria-hidden /> : delta < 0 ? <TrendingDown className="size-3.5" aria-hidden /> : <Minus className="size-3.5" aria-hidden />}
                        {delta > 0 ? '+' : ''}
                        {delta} par rapport à la semaine passée
                      </span>
                    </span>
                  </div>
                </div>
                <TrendChart data={trend} height={190} />
              </section>
            </Reveal>
            <Reveal className="min-w-0" delay={0.08}>
              <Priorities tasks={tasks} />
            </Reveal>
          </div>

          {/* ---------- Avancement et qualité ---------- */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(20rem,1fr)_minmax(0,1.6fr)]">
            <section aria-labelledby="states" className={cn(card, 'flex flex-col gap-4 p-5')}>
              <div>
                <h2 id="states" className="font-display text-base font-bold">Où en sont les signalements ?</h2>
                <p className="mt-1 text-xs text-ink-soft">Répartition des {all.length} signalements reçus</p>
              </div>
              <SegmentBar
                unit="signalements"
                segments={[
                  { key: 'todo', label: STATE_LABEL.todo, value: todo.length, color: '#9a5b00', icon: <Inbox className="size-3.5" aria-hidden /> },
                  { key: 'service', label: STATE_LABEL.service, value: service.length, color: '#1f5fad', icon: <ArrowRightLeft className="size-3.5" aria-hidden /> },
                  { key: 'done', label: STATE_LABEL.done, value: done, color: '#1e7f4f', icon: <CircleCheck className="size-3.5" aria-hidden /> },
                ]}
              />
            </section>
            <StaggerList className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {quality.map(({ icon: Icon, ...q }) => (
                <StaggerItem key={q.label} className={cn(card, 'flex items-center gap-4 p-4')}>
                  <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-surface-alt text-ink">
                    <Icon className="size-5" aria-hidden />
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col gap-1.5">
                    <span className="flex items-baseline justify-between gap-2">
                      <span className="truncate text-sm font-semibold">{q.label}</span>
                      <span className="font-display text-xl leading-none font-bold tabular-nums">{q.value}</span>
                    </span>
                    <Meter value={q.ratio} />
                    <span className="truncate text-xs text-ink-soft">{q.hint}</span>
                  </span>
                </StaggerItem>
              ))}
            </StaggerList>
          </div>

          {/* ---------- Détail ---------- */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1.6fr)_minmax(20rem,1fr)]">
            <section aria-labelledby="latest" className={cn(card, 'min-w-0 overflow-hidden')}>
              <div className="flex items-center justify-between gap-3 border-b border-line/80 px-5 py-4">
                <h2 id="latest" className="font-display text-base font-bold">Derniers signalements</h2>
                <Link to="/admin/signalements" className="inline-flex items-center gap-1 text-sm font-semibold text-primary hover:underline">
                  Tout voir <ArrowRight className="size-4" aria-hidden />
                </Link>
              </div>
              {all.length === 0 ? (
                <p className="px-5 py-8 text-center text-sm text-ink-soft">Aucun signalement reçu pour l’instant.</p>
              ) : (
                <ul className="divide-y divide-line">
                  {all.slice(0, 8).map((r) => (
                    <li key={r.trackingId}>
                      <Link to={`/admin/signalements?id=${r.trackingId}`} className="flex min-h-[4.5rem] items-center gap-3 px-5 py-3 transition-colors duration-150 hover:bg-surface-alt/70">
                        <span className="grid size-10 shrink-0 place-items-center rounded-full bg-surface-alt text-ink-soft" aria-hidden>
                          {r.hasPhoto ? <Camera className="size-4" /> : r.hasVoice ? <Mic className="size-4" /> : <MessageSquareWarning className="size-4" />}
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="flex flex-wrap items-center gap-x-2 text-sm font-semibold">
                            {t(`report.types.${r.type}`)}
                            <span className="font-normal text-ink-soft">· {quartierName(r, quartiers.data ?? [])}</span>
                          </p>
                          <p className="truncate text-sm text-ink-soft">{r.message || 'Message vocal uniquement'}</p>
                        </div>
                        <div className="flex shrink-0 flex-col items-end gap-1">
                          <StatePill state={reportState(r)} />
                          <span className="text-xs text-ink-soft">{ago(r.createdAt)}</span>
                        </div>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <BarsCard id="by-quartier" title="Signalements ouverts par quartier" sub="Où il reste le plus à faire" rows={openByQuartier} unit="signalements ouverts" empty="Aucun signalement ouvert." />
          </div>

          {/* Cartes côte à côte : aucune colonne ne s'allonge seule en laissant un vide à côté. */}
          <div className={cn('grid grid-cols-1 items-start gap-4 md:grid-cols-2', canSeeBudget && 'xl:grid-cols-3')}>
            <BarsCard id="by-service" title="Charge par service" sub="Signalements ouverts, par service responsable" rows={openByService} unit="signalements ouverts" empty="Aucun signalement ouvert." />
            <BarsCard id="by-type" title="Signalements par type" sub="Tous les signalements reçus" rows={byType} unit="signalements" empty="Aucun signalement reçu." />
            {canSeeBudget &&
              (budget.isPending ? (
                <Skeleton className="h-40 rounded-2xl" />
              ) : (
                <BarsCard
                  id="by-votes"
                  title="Votes du budget participatif"
                  sub="Nombre de votes par quartier"
                  rows={votesByQuartier.filter((q) => q.value > 0)}
                  unit="votes"
                  empty="Aucun vote pour l’instant."
                />
              ))}
          </div>

          <RelayStats />
        </>
      )}
    </div>
  )
}

/** Ce qui attend une action : les retards d'abord, puis le plus ancien. */
function Priorities({ tasks }: { tasks: { key: string; to: string; icon: LucideIcon; chip: string; title: string; sub: string; badge: string; urgent?: boolean }[] }) {
  const shown = tasks.slice(0, 6)
  return (
    <section aria-labelledby="priorities" className={cn(card, 'flex h-full flex-col overflow-hidden')}>
      <div className="flex items-center justify-between gap-3 border-b border-line/80 px-5 py-4">
        <div>
          <h2 id="priorities" className="font-display text-base font-bold">À faire en priorité</h2>
          <p className="mt-0.5 text-xs text-ink-soft">Les demandes qui attendent depuis le plus longtemps</p>
        </div>
        {tasks.length > 0 && <span className="rounded-full bg-night px-2.5 py-0.5 text-xs font-bold text-white tabular-nums">{tasks.length}</span>}
      </div>
      {shown.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-2 px-5 py-10 text-center">
          <span className="grid size-12 place-items-center rounded-full bg-success/10 text-success">
            <CircleCheckBig className="size-6" aria-hidden />
          </span>
          <p className="font-semibold">Rien en attente</p>
          <p className="text-sm text-ink-soft">Toutes les demandes ont reçu une réponse.</p>
        </div>
      ) : (
        <ul className="divide-y divide-line">
          {shown.map(({ key, to, icon: Icon, chip, title, sub, badge, urgent }) => (
            <li key={key}>
              <Link to={to} className="flex items-center gap-3 px-5 py-3 transition-colors duration-150 hover:bg-surface-alt/70">
                <span className={cn('grid size-9 shrink-0 place-items-center rounded-xl', chip)}>
                  <Icon className="size-4" aria-hidden />
                </span>
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate text-sm font-semibold">{title}</span>
                  <span className="truncate text-xs text-ink-soft">{sub}</span>
                </span>
                <span
                  className={cn(
                    'inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold whitespace-nowrap',
                    urgent ? 'bg-primary-soft text-primary-dark' : 'bg-surface-alt text-ink-soft',
                  )}
                >
                  {urgent && <Timer className="size-3" aria-label="En retard" />}
                  {badge}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

function BarsCard({ id, title, sub, rows, unit, empty }: { id: string; title: string; sub: string; rows: { key: string; label: string; value: number }[]; unit: string; empty: string }) {
  return (
    <section aria-labelledby={id} className={cn(card, 'p-5')}>
      <h2 id={id} className="font-display text-base font-bold">{title}</h2>
      <p className="mt-1 mb-5 text-xs text-ink-soft">{sub}</p>
      {rows.length ? <HBars rows={rows} unit={unit} label={title} /> : <p className="text-sm text-ink-soft">{empty}</p>}
    </section>
  )
}

function DashboardSkeleton() {
  return (
    <div className="flex flex-col gap-5" aria-busy="true">
      <Skeleton className="h-52 rounded-3xl" />
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-36 rounded-2xl" />
        ))}
      </div>
      <Skeleton className="h-72 rounded-2xl" />
    </div>
  )
}
