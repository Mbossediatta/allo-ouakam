import { useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import {
  BellRing,
  CalendarClock,
  CalendarPlus,
  Check,
  CircleCheck,
  CloudUpload,
  HandHelping,
  Inbox,
  MapPin,
  MessageCircle,
  Mic,
  Phone,
  Scale,
  Search,
  Share,
  Smartphone,
  X,
  Send,
  Timer,
  WifiOff,
} from 'lucide-react'
import { adminApi } from '@/data/api'
import { useQuartiers, useRelayAppointments, useRelayReports, useRelayRound } from '@/data/queries'
import type { Appointment, AppointmentStatus, Report } from '@/data/types'
import { useOnline } from '@/hooks/useOnline'
import { formatDate } from '@/lib/format'
import { offlineQueue, PENDING_EVENT } from '@/lib/offlineQueue'
import { useStartRelay } from '@/lib/relay'
import { useInstall } from '@/lib/install'
import { reportWaLink } from '@/lib/whatsapp'
import { cn, ErrorState, Skeleton } from '@/components/ui'
import { CountUp, StaggerItem, StaggerList } from '@/components/motion'
import { AdminTitle, ago, reportState, StatePill } from './shared'

const prettyPhone = (p: string) => p.replace(/^(\d{2})(\d{3})(\d{2})(\d{2})$/, '$1 $2 $3 $4')
const CARD = 'rounded-2xl bg-white ring-1 ring-line/80 shadow-sm'

/** Écran de l'agent relais : sa tournée, ce qu'il fait pour les habitants, et ce qu'il doit leur annoncer. */
export default function RelayDashboard() {
  const startRelay = useStartRelay()
  const reports = useRelayReports()
  const appts = useRelayAppointments()

  const all = reports.data ?? []
  const toAnnounce = all.filter((r) => reportState(r) === 'done' && !r.relayNotifiedAt)
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  const upcoming = (appts.data ?? []).filter((a) => a.status !== 'declined' && new Date(a.slotId) >= today)
  const tiles = [
    { label: 'Aujourd’hui', hint: 'Signalements faits ce jour', value: all.filter((r) => new Date(r.createdAt) >= today).length, icon: Send, tone: 'bg-primary/10 text-primary' },
    { label: 'En cours', hint: 'À traiter ou au service', value: all.filter((r) => reportState(r) !== 'done').length, icon: Timer, tone: 'bg-warning/10 text-warning' },
    { label: 'À annoncer', hint: 'Réglés, habitant pas encore prévenu', value: toAnnounce.length, icon: BellRing, tone: 'bg-success/10 text-success' },
    { label: 'Rendez-vous', hint: 'À venir, pris pour des habitants', value: upcoming.length, icon: CalendarClock, tone: 'bg-info/10 text-info' },
  ]

  return (
    <div className="flex flex-col gap-4">
      <AdminTitle title="Tableau de bord" intro="Vous faites les démarches à la place des habitants qui ne peuvent pas les faire eux-mêmes." />

      <section className="flex flex-col gap-5 rounded-2xl bg-night p-4 text-white shadow-sm md:p-6">
        <Round />
        <div className="grid grid-cols-1 gap-2 md:grid-cols-2 lg:flex">
          <button
            type="button"
            onClick={() => startRelay('/signaler')}
            className="inline-flex min-h-14 items-center justify-center gap-2 rounded-xl bg-primary px-5 text-base font-semibold text-white transition-colors duration-150 hover:bg-primary-dark focus-visible:outline-3 focus-visible:outline-info"
          >
            <HandHelping className="size-5" aria-hidden />
            Nouveau signalement
          </button>
          <button
            type="button"
            onClick={() => startRelay('/services/rendez-vous')}
            className="inline-flex min-h-14 items-center justify-center gap-2 rounded-xl bg-white/10 px-5 text-base font-semibold text-white ring-1 ring-white/20 transition-colors duration-150 hover:bg-white/15 focus-visible:outline-3 focus-visible:outline-info"
          >
            <CalendarPlus className="size-5" aria-hidden />
            Prendre un rendez-vous
          </button>
        </div>
        <p className="flex items-start gap-2 border-t border-white/10 pt-4 text-xs leading-5 text-white/60">
          <Scale className="mt-0.5 size-4 shrink-0" aria-hidden />
          Service de la mairie, ouvert à tous les habitants sans distinction. Ne notez ni opinion politique ni intention de vote, et n’utilisez pas les numéros des habitants pour autre chose que leur demande.
        </p>
      </section>

      <Pending />
      <Install />

      <StaggerList className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {tiles.map(({ icon: Icon, tone, ...tile }) => (
          <StaggerItem key={tile.label}>
            <div className={cn(CARD, 'flex h-full flex-col gap-3 p-4')}>
              <span className="flex items-center gap-3">
                <span className={`grid size-9 shrink-0 place-items-center rounded-xl ${tone}`}>
                  <Icon className="size-[1.125rem]" aria-hidden />
                </span>
                <span className="min-w-0 truncate text-sm font-semibold text-ink">{tile.label}</span>
              </span>
              <CountUp value={reports.isPending ? 0 : tile.value} format={(n) => String(Math.round(n))} className="font-display text-3xl leading-none font-bold tabular-nums text-ink" />
              <span className="text-xs leading-4 text-ink-soft">{tile.hint}</span>
            </div>
          </StaggerItem>
        ))}
      </StaggerList>

      {toAnnounce.length > 0 && <ToAnnounce reports={toAnnounce} />}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <MyReports reports={reports} />
        <MyAppointments appts={appts} />
      </div>
    </div>
  )
}

/** Tournée du jour : le quartier où l'agent travaille. Ses signalements y sont rattachés, et le maire voit les quartiers visités. */
function Round() {
  const queryClient = useQueryClient()
  const round = useRelayRound()
  const quartiers = useQuartiers()
  const save = useMutation({
    mutationFn: adminApi.setRelayRound,
    onSuccess: (data) => queryClient.setQueryData(['admin', 'relayRound'], data),
  })
  const current = quartiers.data?.find((q) => q.id === round.data?.quartierId)

  return (
    <div className="flex flex-col gap-4 lg:flex-row lg:items-center">
      <div className="flex min-w-0 flex-1 items-start gap-3">
      <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-white/10">
        <MapPin className="size-5" aria-hidden />
      </span>
      <div className="min-w-0 flex-1">
        <h2 className="font-display text-lg leading-snug font-bold text-white">{current ? `Tournée du jour : ${current.name}` : 'Où êtes-vous aujourd’hui ?'}</h2>
        <p className="mt-0.5 text-sm leading-6 text-white/70">
          {current
            ? 'Vos signalements d’aujourd’hui sont rattachés à ce quartier.'
            : 'Choisissez le quartier de votre tournée : vos signalements y seront rattachés, et le maire verra les quartiers visités.'}
        </p>
      </div>
      </div>
      <label className="flex w-full flex-col gap-1 lg:w-64">
        <span className="sr-only">Quartier de la tournée du jour</span>
        <select
          value={round.data?.quartierId ?? ''}
          disabled={round.isPending || quartiers.isPending || save.isPending}
          onChange={(e) => e.target.value && save.mutate(e.target.value)}
          className="min-h-12 w-full rounded-xl border-0 bg-white px-3 text-base font-medium text-ink ring-1 ring-white/20 focus-visible:outline-3 focus-visible:outline-info disabled:opacity-60"
        >
          <option value="" disabled>
            Choisir le quartier…
          </option>
          {quartiers.data?.map((q) => (
            <option key={q.id} value={q.id}>
              {q.name}
            </option>
          ))}
        </select>
        {save.isError && <span role="alert" className="text-xs text-white">Non enregistré. Vérifiez la connexion et réessayez.</span>}
      </label>
    </div>
  )
}

const INSTALL_DISMISSED = 'ouakam:install-dismissed'

/** Installer l'espace mairie sur l'écran d'accueil : il s'ouvre alors comme une application, même sans réseau. */
function Install() {
  const { state, install } = useInstall()
  const [hidden, setHidden] = useState(() => localStorage.getItem(INSTALL_DISMISSED) === '1')
  if (hidden || state === 'installed' || state === 'unavailable') return null
  const dismiss = () => {
    localStorage.setItem(INSTALL_DISMISSED, '1')
    setHidden(true)
  }
  return (
    <section className={cn(CARD, 'flex flex-col gap-3 p-4 md:flex-row md:items-center md:px-5')}>
      <div className="flex min-w-0 flex-1 items-start gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">
          <Smartphone className="size-5" aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="font-display text-base font-bold">Installer l’application sur ce téléphone</h2>
          {state === 'prompt' ? (
            <p className="mt-0.5 text-sm text-ink-soft">Elle s’ouvre directement sur ce tableau de bord, en plein écran, et marche aussi sans réseau.</p>
          ) : (
            <p className="mt-0.5 text-sm text-ink-soft">
              Dans Safari, touchez <Share className="inline size-4 align-[-2px]" aria-label="Partager" /> Partager, puis « Sur l’écran d’accueil ».
            </p>
          )}
        </div>
        <button type="button" onClick={dismiss} className="grid size-10 shrink-0 place-items-center rounded-xl text-ink-soft hover:bg-surface-alt md:hidden" aria-label="Ne plus proposer">
          <X className="size-4" aria-hidden />
        </button>
      </div>
      <div className="flex gap-2">
        {state === 'prompt' && (
          <button
            type="button"
            onClick={() => void install()}
            className="inline-flex min-h-12 flex-1 items-center justify-center gap-2 rounded-xl bg-primary px-5 text-sm font-semibold text-white hover:bg-primary-dark md:min-h-10 md:flex-none"
          >
            <Smartphone className="size-4" aria-hidden />
            Installer
          </button>
        )}
        <button type="button" onClick={dismiss} className="hidden min-h-10 rounded-xl px-3 text-sm font-semibold text-ink-soft hover:bg-surface-alt md:block">
          Plus tard
        </button>
      </div>
    </section>
  )
}

/** Signalements faits sans réseau, encore sur ce téléphone. */
function Pending() {
  const online = useOnline()
  const queryClient = useQueryClient()
  const [count, setCount] = useState(() => offlineQueue.list().length)
  const [sending, setSending] = useState(false)
  const [sent, setSent] = useState(0)

  const send = async () => {
    setSending(true)
    const n = await offlineQueue.flush().finally(() => setSending(false))
    setCount(offlineQueue.list().length)
    if (n) {
      setSent(n)
      void queryClient.invalidateQueries({ queryKey: ['admin', 'relayReports'] })
    }
  }

  useEffect(() => {
    const refresh = () => setCount(offlineQueue.list().length)
    window.addEventListener(PENDING_EVENT, refresh)
    window.addEventListener('focus', refresh)
    return () => {
      window.removeEventListener(PENDING_EVENT, refresh)
      window.removeEventListener('focus', refresh)
    }
  }, [])
  // Le réseau revient : on envoie tout seul.
  useEffect(() => {
    if (online && offlineQueue.list().length) void send()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [online])

  if (!count && online && !sent) return null
  return (
    <section
      role="status"
      className={cn('flex flex-wrap items-center gap-3 rounded-2xl p-4 ring-1 md:px-5', count ? 'bg-info/5 ring-info/20' : !online ? 'bg-ink text-white ring-ink' : 'bg-success/5 ring-success/20')}
    >
      {count ? <CloudUpload className="size-5 shrink-0 text-info" aria-hidden /> : !online ? <WifiOff className="size-5 shrink-0" aria-hidden /> : <CircleCheck className="size-5 shrink-0 text-success" aria-hidden />}
      <p className="min-w-0 flex-1 text-sm">
        {count ? (
          <>
            <span className="font-semibold">
              {count} signalement{count > 1 ? 's' : ''} en attente sur ce téléphone.
            </span>{' '}
            {online ? 'Ils peuvent partir maintenant.' : 'Ils partiront tout seuls dès le retour du réseau. Ne videz pas les données du navigateur d’ici là.'}
          </>
        ) : !online ? (
          'Pas de réseau. Vous pouvez quand même faire des signalements : ils seront gardés sur ce téléphone.'
        ) : (
          `${sent} signalement${sent > 1 ? 's' : ''} en attente ${sent > 1 ? 'ont' : 'a'} été envoyé${sent > 1 ? 's' : ''}. Appelez les habitants pour leur donner leur numéro de suivi.`
        )}
      </p>
      {count > 0 && online && (
        <button
          type="button"
          onClick={() => void send()}
          disabled={sending}
          className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-info px-4 text-sm font-semibold text-white disabled:opacity-60 md:min-h-10 md:w-auto"
        >
          <Send className="size-4" aria-hidden />
          {sending ? 'Envoi…' : 'Envoyer maintenant'}
        </button>
      )}
      {sent > 0 && !count && (
        <button type="button" onClick={() => setSent(0)} className="min-h-10 rounded-xl px-3 text-sm font-semibold text-ink-soft hover:bg-white">
          Fermer
        </button>
      )}
    </section>
  )
}

/** Problèmes réglés : l'agent appelle ou passe voir l'habitant, puis le note. */
function ToAnnounce({ reports }: { reports: Report[] }) {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const notify = useMutation({
    mutationFn: adminApi.relayNotified,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['admin', 'relayReports'] }),
  })
  return (
    <section aria-labelledby="announce" className={cn(CARD, 'ring-success/30')}>
      <div className="border-b border-line/80 p-4 md:px-5">
        <h2 id="announce" className="flex items-center gap-2 font-display text-base font-bold">
          <BellRing className="size-[1.125rem] text-success" aria-hidden />
          Bonnes nouvelles à annoncer
        </h2>
        <p className="mt-1 text-xs text-ink-soft">Ces problèmes sont réglés. Prévenez chaque habitant sur WhatsApp, par téléphone ou lors de votre passage, puis notez-le.</p>
      </div>
      <ul className="divide-y divide-line/80" role="list">
        {reports.map((r) => (
          <li key={r.trackingId} className="flex flex-col gap-3 px-4 py-3 md:flex-row md:items-center md:px-5">
            <div className="min-w-0 flex-1">
              <p className="font-semibold text-ink">{r.relayFor ?? 'Habitant'}</p>
              <p className="truncate text-sm text-ink-soft">
                {t(`report.types.${r.type}`)} · <span className="font-mono text-xs">{r.trackingId}</span>
              </p>
            </div>
            <div className="grid grid-cols-3 gap-2 md:flex">
            <a
              href={reportWaLink(r, 'resolved')}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border-2 border-success px-3 text-sm font-semibold text-success hover:bg-success/5 md:min-h-10"
            >
              <MessageCircle className="size-4 shrink-0" aria-hidden />
              WhatsApp
            </a>
            <a href={`tel:+221${r.phone}`} aria-label={`Appeler le ${prettyPhone(r.phone)}`} className="inline-flex min-h-12 items-center justify-center gap-2 md:min-h-10 rounded-xl px-3 text-sm font-semibold text-primary ring-1 ring-line hover:bg-surface-alt">
              <Phone className="size-4" aria-hidden />
              {prettyPhone(r.phone)}
            </a>
            <button
              type="button"
              onClick={() => notify.mutate(r.trackingId)}
              disabled={notify.isPending && notify.variables === r.trackingId}
              className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-success px-3 text-sm font-semibold text-white disabled:opacity-60 md:min-h-10"
            >
              <Check className="size-4" aria-hidden />
              Habitant prévenu
            </button>
            </div>
          </li>
        ))}
      </ul>
      {notify.isError && (
        <p role="alert" className="border-t border-line/80 px-4 py-2 text-sm text-primary md:px-5">
          Non enregistré. Vérifiez la connexion et réessayez.
        </p>
      )}
    </section>
  )
}

function MyReports({ reports }: { reports: ReturnType<typeof useRelayReports> }) {
  const { t } = useTranslation()
  const [query, setQuery] = useState('')
  const all = reports.data ?? []
  const list = useMemo(() => {
    const q = query.trim().toLowerCase()
    const digits = q.replace(/\D/g, '')
    if (!q) return all
    return all.filter((r) => r.trackingId.toLowerCase().includes(q) || (r.relayFor ?? '').toLowerCase().includes(q) || (digits.length >= 3 && r.phone.includes(digits)))
  }, [all, query])

  return (
    <section aria-labelledby="mine" className={cn(CARD, 'min-w-0 self-start')}>
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line/80 p-4 md:px-5">
        <div>
          <h2 id="mine" className="font-display text-base font-bold">Mes signalements</h2>
          <p className="mt-1 text-xs text-ink-soft">Un habitant demande où en est sa demande ? Cherchez son nom, son numéro ou OUK-…</p>
        </div>
        <label className="relative w-full md:w-64">
          <span className="sr-only">Rechercher un signalement</span>
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-soft" aria-hidden />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Nom, téléphone ou OUK-…"
            className="min-h-10 w-full rounded-xl border border-line bg-surface-alt pr-3 pl-9 text-sm outline-none focus:border-primary focus:bg-white"
          />
        </label>
      </div>
      {reports.isError ? (
        <div className="p-4">
          <ErrorState onRetry={() => void reports.refetch()} />
        </div>
      ) : reports.isPending ? (
        <div className="flex flex-col gap-2 p-4">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-16 rounded-xl" />)}</div>
      ) : list.length === 0 ? (
        <Empty text={all.length === 0 ? 'Aucun signalement pour l’instant. Commencez avec « Nouveau signalement ».' : 'Aucun résultat pour cette recherche.'} />
      ) : (
        <ul className="divide-y divide-line/80" role="list">
          {list.map((r) => (
            <li key={r.trackingId} className="grid grid-cols-1 gap-2 px-4 py-3 md:grid-cols-[minmax(0,1fr)_auto] md:items-center md:px-5">
              <div className="min-w-0">
                <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span className="font-semibold text-ink">{r.relayFor ?? 'Habitant'}</span>
                  <span className="inline-flex items-center gap-1 text-xs text-ink-soft">
                    <Phone className="size-3.5" aria-hidden />
                    {prettyPhone(r.phone)}
                  </span>
                </p>
                <p className="mt-0.5 truncate text-sm text-ink-soft">
                  {t(`report.types.${r.type}`)}
                  {r.message ? ` · ${r.message}` : r.hasVoice ? ' · message vocal' : ''}
                  {!r.message && r.hasVoice && <Mic className="ml-1 inline size-3.5" aria-hidden />}
                </p>
                <p className="mt-0.5 text-xs text-ink-soft">
                  <span className="font-mono font-semibold text-primary">{r.trackingId}</span>
                  {' · '}
                  <time dateTime={r.createdAt} title={formatDate(r.createdAt, 'fr', { dateStyle: 'medium', timeStyle: 'short' })}>
                    {ago(r.createdAt)}
                  </time>
                  {r.relayNotifiedAt && ' · habitant prévenu'}
                </p>
              </div>
              <StatePill state={reportState(r)} />
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

const APPT_STATUS: Record<AppointmentStatus, { label: string; style: string }> = {
  pending: { label: 'En attente', style: 'bg-warning/10 text-warning' },
  confirmed: { label: 'Confirmé', style: 'bg-success/10 text-success' },
  declined: { label: 'Refusé', style: 'bg-surface-alt text-ink-soft' },
}

function MyAppointments({ appts }: { appts: ReturnType<typeof useRelayAppointments> }) {
  // Les prochains d'abord, puis les passés.
  const list = useMemo(() => {
    const now = Date.now()
    const items = appts.data ?? []
    const next = items.filter((a) => new Date(a.slotId).getTime() >= now).sort((a, b) => a.slotId.localeCompare(b.slotId))
    const past = items.filter((a) => new Date(a.slotId).getTime() < now)
    return [...next, ...past]
  }, [appts.data])

  return (
    <section aria-labelledby="my-appts" className={cn(CARD, 'min-w-0 self-start')}>
      <div className="border-b border-line/80 p-4 md:px-5">
        <h2 id="my-appts" className="font-display text-base font-bold">Mes rendez-vous pris</h2>
        <p className="mt-1 text-xs text-ink-soft">Le cabinet confirme chaque rendez-vous ; prévenez l’habitant de la réponse.</p>
      </div>
      {appts.isError ? (
        <div className="p-4">
          <ErrorState onRetry={() => void appts.refetch()} />
        </div>
      ) : appts.isPending ? (
        <div className="flex flex-col gap-2 p-4">{[0, 1].map((i) => <Skeleton key={i} className="h-16 rounded-xl" />)}</div>
      ) : list.length === 0 ? (
        <Empty text="Aucun rendez-vous pris pour l’instant." />
      ) : (
        <ul className="divide-y divide-line/80" role="list">
          {list.map((a: Appointment) => (
            <li key={a.reference} className="flex items-start gap-3 px-4 py-3 md:px-5">
              <div className="min-w-0 flex-1">
                <p className="font-semibold text-ink">{a.name}</p>
                <p className="truncate text-sm text-ink-soft">{a.subject}</p>
                <p className="mt-0.5 text-xs text-ink-soft">
                  {formatDate(a.slotId, 'fr', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })} · {prettyPhone(a.phone)} ·{' '}
                  <span className="font-mono">{a.reference}</span>
                </p>
              </div>
              <span className={cn('shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold', APPT_STATUS[a.status].style)}>{APPT_STATUS[a.status].label}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

function Empty({ text }: { text: string }) {
  return (
    <div className="flex flex-col items-center gap-2 px-4 py-10 text-center text-ink-soft">
      <Inbox className="size-8" aria-hidden />
      <p className="text-sm">{text}</p>
    </div>
  )
}
