import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { ArrowRight, ArrowRightLeft, CalendarClock, Camera, CircleCheck, Inbox, MapPin, Mic, Minus, Timer, TrendingDown, TrendingUp } from 'lucide-react'
import { useAccess } from '@/lib/permissions'
import { RELAY_ROLE } from '@/lib/relay'
import { getSession } from '@/lib/staffAuth'
import RelayDashboard from './RelayDashboard'
import RelayStats from './RelayStats'
import { useAdminBudget, useAdminReports, useAppointments, useQuartiers } from '@/data/queries'
import type { ReportType } from '@/data/types'
import { formatDate } from '@/lib/format'
import { ErrorState, Skeleton } from '@/components/ui'
import { CountUp, Reveal, StaggerItem, StaggerList } from '@/components/motion'
import { AdminTitle, ago, DEFAULT_SERVICE, HBars, quartierName, reportState, SERVICES, STATE_LABEL, StatePill } from './shared'
import { Meter, Ring, SegmentBar, Sparkline, TrendChart, type TrendPoint } from './charts'

const TYPES: ReportType[] = ['route', 'eclairage', 'dechets', 'eau', 'inondation', 'securite', 'bruit', 'autre']

export default function Dashboard() {
  // L'agent relais n'a que son propre tableau de bord : les signalements faits pour les habitants.
  if (getSession()?.role === RELAY_ROLE) return <RelayDashboard />
  return <StaffDashboard />
}

function StaffDashboard() {
  const { t } = useTranslation()
  const canSeeReports = useAccess('reports') !== 'none'
  const reports = useAdminReports(canSeeReports)
  const canSeeAppts = useAccess('appointments') !== 'none'
  const canSeeBudget = useAccess('participation') !== 'none'
  const appts = useAppointments(canSeeAppts)
  const budget = useAdminBudget(canSeeBudget)
  const quartiers = useQuartiers()

  if (!canSeeReports) return <AdminTitle title="Tableau de bord" intro="Choisissez une rubrique dans le menu." />
  if (reports.isError) return <ErrorState onRetry={() => void reports.refetch()} />
  if (reports.isPending) return <Skeleton className="h-96 rounded-card" />

  const all = reports.data
  const todo = all.filter((r) => reportState(r) === 'todo')
  const service = all.filter((r) => reportState(r) === 'service')
  const month = Date.now() - 30 * 86_400_000
  const done30 = all.filter((r) => {
    const d = r.steps.find((s) => s.step === 'resolved')?.date
    return d && new Date(d).getTime() > month
  })
  // Délai moyen entre réception et résolution, en jours
  const delays = all
    .map((r) => {
      const d = r.steps.find((s) => s.step === 'resolved')?.date
      return d ? (new Date(d).getTime() - new Date(r.createdAt).getTime()) / 86_400_000 : null
    })
    .filter((x): x is number => x !== null)
  const avgDelay = delays.length ? delays.reduce((a, b) => a + b, 0) / delays.length : 0
  const pendingAppts = appts.data?.filter((a) => a.status === 'pending').length ?? 0

  // Série quotidienne sur 14 jours (reçus / réglés)
  const DAYS = 14
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  const dayIndex = (iso?: string) => {
    if (!iso) return -1
    const d = new Date(iso)
    d.setHours(0, 0, 0, 0)
    return DAYS - 1 - Math.round((today.getTime() - d.getTime()) / 86_400_000)
  }
  const trend: TrendPoint[] = Array.from({ length: DAYS }, (_, i) => ({
    date: new Date(today.getTime() - (DAYS - 1 - i) * 86_400_000),
    received: 0,
    resolved: 0,
  }))
  for (const r of all) {
    const a = dayIndex(r.createdAt)
    if (a >= 0 && a < DAYS) trend[a].received++
    const b = dayIndex(r.steps.find((s) => s.step === 'resolved')?.date)
    if (b >= 0 && b < DAYS) trend[b].resolved++
  }
  const received7 = trend.slice(-7).reduce((s, d) => s + d.received, 0)
  const receivedPrev7 = trend.slice(0, 7).reduce((s, d) => s + d.received, 0)
  const delta = received7 - receivedPrev7

  // Délai de prise en charge (réception → transmission), en heures
  const fwdDelays = all
    .map((r) => {
      const d = r.steps.find((s) => s.step === 'forwarded')?.date
      return d ? (new Date(d).getTime() - new Date(r.createdAt).getTime()) / 3_600_000 : null
    })
    .filter((x): x is number => x !== null)
  const avgFwd = fwdDelays.length ? fwdDelays.reduce((a, b) => a + b, 0) / fwdDelays.length : 0
  const done = all.length - todo.length - service.length
  const resolutionRate = all.length ? done / all.length : 0
  const share = (n: number) => (all.length ? n / all.length : 0)
  const withPhoto = share(all.filter((r) => r.hasPhoto).length)
  const withVoice = share(all.filter((r) => r.hasVoice).length)
  const withGps = share(all.filter((r) => r.position).length)

  const openByService = SERVICES.map((s) => ({
    key: s,
    label: s,
    value: all.filter((r) => reportState(r) !== 'done' && (r.service ?? DEFAULT_SERVICE[r.type]) === s).length,
  }))
    .filter((r) => r.value > 0)
    .sort((a, b) => b.value - a.value)

  const tiles = [
    { label: 'À traiter', value: todo.length, hint: 'Reçus, pas encore transmis', to: '/admin/signalements?etat=todo', icon: Inbox, tone: 'bg-primary-soft text-primary', spark: trend.map((d) => d.received), color: '#c8102e' },
    { label: 'Au service', value: service.length, hint: 'Transmis, en cours de traitement', to: '/admin/signalements?etat=service', icon: ArrowRightLeft, tone: 'bg-info/10 text-info' },
    { label: 'Réglés sur 30 jours', value: done30.length, hint: `Délai moyen : ${avgDelay.toFixed(1).replace('.', ',')} j`, to: '/admin/signalements?etat=done', icon: CircleCheck, tone: 'bg-success/10 text-success', spark: trend.map((d) => d.resolved), color: '#1f5fad' },
    { label: 'Rendez-vous à confirmer', value: pendingAppts, hint: 'Demandes au cabinet du maire', to: '/admin/rendez-vous', icon: CalendarClock, tone: 'bg-warning/10 text-warning' },
  ].filter((tile) => canSeeAppts || tile.to !== '/admin/rendez-vous')

  const quality = [
    { label: 'Prise en charge', value: `${avgFwd.toFixed(1).replace('.', ',')} h`, hint: 'Délai moyen avant transmission au service', ratio: Math.max(0.05, 1 - avgFwd / 24), icon: Timer },
    { label: 'Avec photo', value: `${Math.round(withPhoto * 100)} %`, hint: 'Signalements illustrés', ratio: withPhoto, icon: Camera },
    { label: 'Message vocal', value: `${Math.round(withVoice * 100)} %`, hint: 'Envoyés en parlant (wolof, français)', ratio: withVoice, icon: Mic },
    { label: 'Localisés', value: `${Math.round(withGps * 100)} %`, hint: 'Avec position GPS', ratio: withGps, icon: MapPin },
  ]

  const byType = TYPES.map((ty) => ({ key: ty, label: t(`report.types.${ty}`), value: all.filter((r) => r.type === ty).length }))
    .filter((r) => r.value > 0)
    .sort((a, b) => b.value - a.value)

  const votesByQuartier = (quartiers.data ?? []).map((q) => ({
    key: q.id,
    label: q.name,
    value: budget.data?.projects.filter((p) => p.quartierId === q.id).reduce((s, p) => s + p.votes, 0) ?? 0,
  })).sort((a, b) => b.value - a.value)

  return (
    <div className="flex flex-col gap-4">
      <AdminTitle title="Tableau de bord" intro={`Situation au ${formatDate(new Date().toISOString(), 'fr', { dateStyle: 'full' })}`} />

      <StaggerList className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {tiles.map(({ icon: Icon, tone, spark, color, ...tile }) => (
          <StaggerItem key={tile.label}>
            <Link
              to={tile.to}
              className="group relative flex h-full flex-col gap-3 overflow-hidden rounded-2xl bg-white p-4 ring-1 ring-line/80 shadow-sm transition-[transform,box-shadow] duration-200 hover:-translate-y-0.5 hover:shadow-card focus-visible:outline-3 focus-visible:outline-info"
            >
              <span className="flex items-center gap-3">
                <span className={`grid size-9 shrink-0 place-items-center rounded-xl ${tone}`}>
                  <Icon className="size-[1.125rem]" aria-hidden />
                </span>
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate text-sm font-semibold text-ink">{tile.label}</span>
                  <span className="truncate text-xs text-ink-soft">{tile.hint}</span>
                </span>
                <ArrowRight className="size-4 shrink-0 text-ink-soft/60 transition-transform duration-150 group-hover:translate-x-1 group-hover:text-primary" aria-hidden />
              </span>
              <span className="flex items-end justify-between gap-3">
                <CountUp
                  value={tile.value}
                  format={(n) => String(Math.round(n))}
                  className="font-display text-3xl leading-none font-bold tabular-nums text-ink"
                />
                {spark && <Sparkline values={spark} color={color} />}
              </span>
            </Link>
          </StaggerItem>
        ))}
      </StaggerList>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1.6fr)_minmax(18rem,1fr)]">
        <Reveal className="min-w-0">
          <section aria-labelledby="trend" className="h-full rounded-2xl bg-white p-4 ring-1 ring-line/80 shadow-sm sm:p-5">
            <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 id="trend" className="font-display text-base font-bold">Activité des 14 derniers jours</h2>
                <p className="mt-1 text-xs text-ink-soft">Signalements reçus et réglés chaque jour — survolez pour le détail</p>
              </div>
              <div className="flex items-center gap-2 rounded-xl bg-surface-alt px-3 py-2">
                <span className="font-display text-2xl leading-none font-bold tabular-nums">{received7}</span>
                <span className="flex flex-col text-xs leading-4 text-ink-soft">
                  <span>reçus cette semaine</span>
                  <span className="inline-flex items-center gap-1 font-semibold text-ink">
                    {delta > 0 ? <TrendingUp className="size-3.5" aria-hidden /> : delta < 0 ? <TrendingDown className="size-3.5" aria-hidden /> : <Minus className="size-3.5" aria-hidden />}
                    {delta > 0 ? '+' : ''}{delta} vs semaine passée
                  </span>
                </span>
              </div>
            </div>
            <TrendChart data={trend} />
          </section>
        </Reveal>

        <Reveal className="min-w-0" delay={0.08}>
          <section aria-labelledby="states" className="flex h-full flex-col justify-between gap-5 rounded-2xl bg-white p-4 ring-1 ring-line/80 shadow-sm sm:p-5">
            <div>
              <h2 id="states" className="font-display text-base font-bold">Où en sont les signalements ?</h2>
              <p className="mt-1 text-xs text-ink-soft">Répartition des {all.length} signalements reçus</p>
            </div>
            <div className="flex items-center gap-5">
              <Ring value={resolutionRate} label="Taux de résolution" />
              <p className="text-sm leading-6 text-ink-soft">
                <span className="font-semibold text-ink">Taux de résolution.</span> Part des signalements déjà réglés par les services de la mairie.
              </p>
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
        </Reveal>
      </div>

      <StaggerList className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {quality.map(({ icon: Icon, ...q }) => (
          <StaggerItem key={q.label} className="flex flex-col gap-2 rounded-2xl bg-white p-4 ring-1 ring-line/80 shadow-sm">
            <span className="flex items-center gap-2 text-sm font-semibold text-ink">
              <Icon className="size-4 text-ink-soft" aria-hidden />
              {q.label}
            </span>
            <span className="font-display text-2xl leading-none font-bold tabular-nums">{q.value}</span>
            <Meter value={q.ratio} />
            <span className="text-xs text-ink-soft">{q.hint}</span>
          </StaggerItem>
        ))}
      </StaggerList>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1.6fr)_minmax(18rem,1fr)]">
        <section aria-labelledby="latest" className="min-w-0 self-start overflow-hidden rounded-2xl bg-white ring-1 ring-line/80 shadow-sm">
          <div className="flex items-center justify-between gap-3 border-b border-line/80 bg-surface-alt/50 px-4 py-4 sm:px-5">
            <h2 id="latest" className="font-display text-base font-bold">Derniers signalements</h2>
            <Link to="/admin/signalements" className="inline-flex items-center gap-1 text-sm font-semibold text-primary hover:underline">
              Tout voir <ArrowRight className="size-4" aria-hidden />
            </Link>
          </div>
          <ul className="divide-y divide-line">
            {all.slice(0, 9).map((r) => (
              <li key={r.trackingId}>
                <Link to={`/admin/signalements?id=${r.trackingId}`} className="flex min-h-[4.5rem] items-center gap-3 px-4 py-3 transition-colors duration-150 hover:bg-surface-alt/70 sm:px-5">
                  <div className="min-w-0 flex-1">
                    <p className="flex flex-wrap items-center gap-x-2 text-sm font-semibold">
                      {t(`report.types.${r.type}`)}
                      <span className="font-normal text-ink-soft">· {quartierName(r, quartiers.data ?? [])}</span>
                      {r.hasPhoto && <Camera className="size-3.5 text-ink-soft" aria-label="Avec photo" />}
                      {r.hasVoice && <Mic className="size-3.5 text-ink-soft" aria-label="Avec message vocal" />}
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
        </section>

        <div className="flex min-w-0 flex-col gap-5">
          <section aria-labelledby="by-type" className="rounded-2xl bg-white p-4 ring-1 ring-line/80 shadow-sm sm:p-5">
            <h2 id="by-type" className="font-display text-base font-bold">Signalements par type</h2>
            <p className="mb-5 mt-1 text-xs text-ink-soft">Tous les signalements reçus</p>
            <HBars rows={byType} unit="signalements" label="Nombre de signalements par type" />
          </section>
          <section aria-labelledby="by-service" className="rounded-2xl bg-white p-4 ring-1 ring-line/80 shadow-sm sm:p-5">
            <h2 id="by-service" className="font-display text-base font-bold">Charge par service</h2>
            <p className="mb-5 mt-1 text-xs text-ink-soft">Signalements encore ouverts, par service responsable</p>
            {openByService.length ? (
              <HBars rows={openByService} unit="signalements ouverts" label="Signalements ouverts par service" />
            ) : (
              <p className="text-sm text-ink-soft">Aucun signalement ouvert.</p>
            )}
          </section>
          {canSeeBudget && (
            <section aria-labelledby="by-q" className="rounded-2xl bg-white p-4 ring-1 ring-line/80 shadow-sm sm:p-5">
              <h2 id="by-q" className="font-display text-base font-bold">Votes du budget participatif</h2>
              <p className="mb-5 mt-1 text-xs text-ink-soft">Nombre de votes par quartier</p>
              {budget.isPending ? <Skeleton className="h-40" /> : <HBars rows={votesByQuartier} unit="votes" label="Votes par quartier" />}
            </section>
          )}
        </div>
      </div>

      <RelayStats />
    </div>
  )
}
