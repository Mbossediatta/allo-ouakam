import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import {
  Activity,
  AlertTriangle,
  Bug,
  Check,
  CircleCheck,
  Database,
  Eye,
  HardDrive,
  Laptop,
  MonitorSmartphone,
  RefreshCw,
  Server,
  Smartphone,
  UserRound,
  Users,
} from 'lucide-react'
import { adminApi } from '@/data/api'
import { useSystem } from '@/data/queries'
import type { SystemOverview } from '@/data/types'
import { formatDate } from '@/lib/format'
import { Button, cn, ErrorState, Skeleton } from '@/components/ui'
import { AdminTitle, ago, ConfirmDelete, HBars, MutationFeedback, RoundButton } from './shared'
import { DailyBars, Meter, SegmentBar } from './charts'

const RED = '#c8102e'
const BLUE = '#1f5fad'
const card = 'rounded-2xl bg-white ring-1 ring-line/70 shadow-sm'

/** Nom lisible des pages du portail (les adresses arrivent déjà sans référence). */
const PAGE_LABEL: Record<string, string> = {
  '/': 'Accueil',
  '/signaler': 'Signaler un problème',
  '/suivi': 'Suivi (recherche)',
  '/suivi/…': 'Suivi d’un signalement',
  '/services': 'Services',
  '/services/rendez-vous': 'Rendez-vous avec le maire',
  '/services/budget': 'Budget participatif',
  '/services/consultation': 'Consultation',
  '/services/emploi': 'Emploi et formations',
  '/services/aides': 'Aides et financements',
  '/services/aides/demande': 'Demande d’aide',
  '/services/aides/demande/…': 'Demande d’aide',
  '/realisations': 'Chantiers',
  '/realisations/…': 'Fiche d’un chantier',
  '/actualites': 'Actualités',
  '/actualites/…': 'Fiche d’une actualité',
  '/ouakam-en-chiffres': 'Ouakam en chiffres',
  '/mon-espace': 'Mon espace',
  '/contact': 'Contact',
  '/aide': 'Aide',
  '/confidentialite': 'Confidentialité',
  '/mentions-legales': 'Mentions légales',
}

const mo = (bytes: number) => (bytes >= 1024 * 1024 * 1024 ? `${(bytes / 1024 ** 3).toFixed(1)} Go` : bytes >= 1024 * 1024 ? `${(bytes / 1024 ** 2).toFixed(1)} Mo` : `${Math.max(1, Math.round(bytes / 1024))} Ko`)
const fr = (n: number) => new Intl.NumberFormat('fr').format(n)

function duration(seconds: number) {
  const d = Math.floor(seconds / 86400)
  const h = Math.floor((seconds % 86400) / 3600)
  const m = Math.floor((seconds % 3600) / 60)
  return d ? `${d} j ${h} h` : h ? `${h} h ${m} min` : `${m} min`
}

/** Les 30 derniers jours, jours sans visite compris. */
function last30(days: SystemOverview['visits']['days']) {
  const byDay = new Map(days.map((d) => [d.day, d]))
  return Array.from({ length: 30 }, (_, i) => {
    const date = new Date()
    date.setHours(12, 0, 0, 0)
    date.setDate(date.getDate() - (29 - i))
    const key = date.toISOString().slice(0, 10)
    const d = byDay.get(key)
    return { date, value: d?.visits ?? 0, extra: d?.views ?? 0 }
  })
}

export default function SystemAdmin() {
  const { refetch, isFetching } = useSystem()
  return (
    <div className="flex flex-col gap-4">
      <AdminTitle title="Supervision du site" intro="Réservé au super-admin : fréquentation du portail, problèmes techniques, santé du système et activité des agents.">
        <Button
          variant="secondary"
          onClick={() => void refetch()}
          loading={isFetching}
          icon={<RefreshCw className="size-4" aria-hidden />}
          className="min-h-10 px-4 text-sm"
        >
          Actualiser
        </Button>
      </AdminTitle>
      <SystemBody />
    </div>
  )
}

/** Contenu de la supervision : repris tel quel sur l'accueil du super-admin. */
export function SystemBody({ tiles = true }: { tiles?: boolean }) {
  const { data, isPending, isError, refetch, dataUpdatedAt } = useSystem()
  return (
    <div className="flex flex-col gap-4">
      {isError ? (
        <ErrorState onRetry={() => void refetch()} />
      ) : isPending ? (
        <div className="flex flex-col gap-4" aria-busy="true">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-28 rounded-2xl" />
            ))}
          </div>
          <Skeleton className="h-72 rounded-2xl" />
        </div>
      ) : (
        <>
          <p className="-mt-1 text-xs text-ink-soft">Mis à jour {ago(new Date(dataUpdatedAt).toISOString())} · actualisation automatique chaque minute.</p>
          {tiles && <Tiles data={data} />}
          <Visits data={data} />
          <Problems errors={data.errors} />
          <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-[1fr_1.4fr]">
            <Health health={data.health} />
            <Agents agents={data.agents} />
          </div>
        </>
      )}
    </div>
  )
}

function Tile({ icon: Icon, label, value, sub, tone = 'default', children }: { icon: typeof Eye; label: string; value: string; sub?: string; tone?: 'default' | 'bad' | 'good'; children?: React.ReactNode }) {
  return (
    <div className={cn(card, 'flex flex-col gap-2 p-4')}>
      <span className="flex items-center gap-2 text-xs font-medium text-ink-soft">
        <span className={cn('grid size-8 place-items-center rounded-lg', tone === 'bad' ? 'bg-primary text-white' : tone === 'good' ? 'bg-success/10 text-success' : 'bg-primary-soft text-primary')}>
          <Icon className="size-4" aria-hidden />
        </span>
        {label}
      </span>
      <span className="font-display text-3xl font-bold tabular-nums">{value}</span>
      {sub && <span className="text-xs text-ink-soft">{sub}</span>}
      {children}
    </div>
  )
}

function Tiles({ data }: { data: SystemOverview }) {
  const { visits, errors, health } = data
  const prev = visits.previous30.visits
  const trend = prev ? Math.round(((visits.last30.visits - prev) / prev) * 100) : null
  const used = health.dbBytes !== null ? health.dbBytes / health.dbLimitBytes : null
  const occurrences = errors.reduce((s, e) => s + e.count, 0)
  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      <Tile icon={Eye} label="Visites aujourd’hui" value={fr(visits.today.visits)} sub={`${fr(visits.today.views)} pages vues`} />
      <Tile
        icon={Users}
        label="Visites sur 30 jours"
        value={fr(visits.last30.visits)}
        sub={trend === null ? `${fr(visits.last30.views)} pages vues` : `${trend >= 0 ? '+' : ''}${trend} % par rapport aux 30 jours d’avant`}
      />
      <Tile
        icon={errors.length ? AlertTriangle : CircleCheck}
        label="Problèmes techniques"
        value={fr(errors.length)}
        sub={errors.length ? `${fr(occurrences)} fois au total` : 'Aucun problème signalé'}
        tone={errors.length ? 'bad' : 'good'}
      />
      <Tile
        icon={Database}
        label="Place utilisée dans la base"
        value={used === null ? '—' : `${Math.round(used * 100)} %`}
        sub={health.dbBytes === null ? 'Mesure indisponible' : `${mo(health.dbBytes)} sur ${mo(health.dbLimitBytes)} (offre gratuite)`}
        tone={used !== null && used > 0.8 ? 'bad' : 'default'}
      >
        {used !== null && <Meter value={used} color={used > 0.8 ? RED : BLUE} />}
      </Tile>
    </div>
  )
}

function Visits({ data }: { data: SystemOverview }) {
  const { visits } = data
  const pages = visits.pages.map((p) => ({ key: p.key, label: PAGE_LABEL[p.key] ?? p.key, value: p.views }))
  const devices = ['mobile', 'desktop'].map((k) => visits.devices.find((d) => d.key === k)?.views ?? 0)
  const langs = ['fr', 'wo'].map((k) => visits.langs.find((d) => d.key === k)?.views ?? 0)
  const empty = visits.last30.views === 0
  return (
    <section aria-labelledby="visits" className="grid grid-cols-1 items-start gap-4 xl:grid-cols-[1.6fr_1fr]">
      <div className={cn(card, 'p-5')}>
        <h2 id="visits" className="font-display text-base font-bold">Fréquentation du portail</h2>
        <p className="mt-1 mb-4 text-xs text-ink-soft">
          Visites par jour sur 30 jours · une visite = un habitant qui ouvre le site (survolez une barre pour les pages vues). Comptées sans cookie, sans adresse IP.
        </p>
        {empty ? (
          <p className="rounded-xl bg-surface-alt p-4 text-sm text-ink-soft">
            Aucune visite enregistrée pour l’instant. Le comptage se fait sur la version en ligne du site (pas pendant les essais sur l’ordinateur).
          </p>
        ) : (
          <DailyBars data={last30(visits.days)} unit="Visites" extraLabel="Pages vues" label="Visites du portail par jour, 30 derniers jours" />
        )}
      </div>
      <div className="flex flex-col gap-4">
        <div className={cn(card, 'p-5')}>
          <h3 className="font-display text-base font-bold">Pages les plus vues</h3>
          <p className="mt-1 mb-4 text-xs text-ink-soft">30 derniers jours</p>
          {pages.length ? <HBars rows={pages.slice(0, 8)} unit="pages vues" label="Pages les plus vues" /> : <p className="text-sm text-ink-soft">Pas encore de données.</p>}
        </div>
        {!empty && (
          <div className={cn(card, 'grid gap-5 p-5 sm:grid-cols-2 xl:grid-cols-1')}>
            <div>
              <h3 className="mb-3 flex items-center gap-2 font-display text-sm font-bold">
                <MonitorSmartphone className="size-4 text-ink-soft" aria-hidden /> Appareils
              </h3>
              <SegmentBar
                unit="pages vues"
                segments={[
                  { key: 'mobile', label: 'Téléphone', value: devices[0]!, color: RED, icon: <Smartphone className="size-3" aria-hidden /> },
                  { key: 'desktop', label: 'Ordinateur', value: devices[1]!, color: BLUE, icon: <Laptop className="size-3" aria-hidden /> },
                ]}
              />
            </div>
            <div>
              <h3 className="mb-3 font-display text-sm font-bold">Langue choisie</h3>
              <SegmentBar
                unit="pages vues"
                segments={[
                  { key: 'fr', label: 'Français', value: langs[0]!, color: RED },
                  { key: 'wo', label: 'Wolof', value: langs[1]!, color: BLUE },
                ]}
              />
            </div>
          </div>
        )}
      </div>
    </section>
  )
}

function Problems({ errors }: { errors: SystemOverview['errors'] }) {
  const qc = useQueryClient()
  const refresh = () => void qc.invalidateQueries({ queryKey: ['admin', 'system'] })
  const resolve = useMutation({ mutationFn: adminApi.resolveError, onSuccess: refresh })
  const clear = useMutation({ mutationFn: adminApi.clearErrors, onSuccess: refresh })
  return (
    <section aria-labelledby="problems" className={cn(card, 'overflow-hidden')}>
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line/80 px-5 py-4">
        <div>
          <h2 id="problems" className="font-display text-base font-bold">Problèmes techniques</h2>
          <p className="mt-0.5 text-xs text-ink-soft">Erreurs du serveur et pages qui ont planté chez les habitants, regroupées. « Réglé » les retire ; elles reviennent si elles se reproduisent.</p>
        </div>
        {errors.length > 1 && <ConfirmDelete label="Vider la liste des erreurs" text="Tout effacer" pending={clear.isPending} onConfirm={() => clear.mutate()} />}
      </div>
      <div className="px-5 pt-3 empty:hidden">
        <MutationFeedback error={resolve.error ?? clear.error} />
      </div>
      {errors.length === 0 ? (
        <p className="flex items-center gap-3 px-5 py-6 text-sm">
          <span className="grid size-9 place-items-center rounded-full bg-success/10 text-success">
            <CircleCheck className="size-5" aria-hidden />
          </span>
          Aucun problème signalé. Tout fonctionne.
        </p>
      ) : (
        <ul className="divide-y divide-line">
          {errors.map((e) => (
            <ErrorItem key={e.id} e={e} onResolve={() => resolve.mutate(e.id)} pending={resolve.isPending && resolve.variables === e.id} />
          ))}
        </ul>
      )}
    </section>
  )
}

function ErrorItem({ e, onResolve, pending }: { e: SystemOverview['errors'][number]; onResolve: () => void; pending: boolean }) {
  const [open, setOpen] = useState(false)
  const server = e.source === 'server'
  return (
    <li className="px-5 py-3">
      <div className="flex items-start gap-3">
        <span className={cn('mt-0.5 grid size-8 shrink-0 place-items-center rounded-lg', server ? 'bg-night text-white' : 'bg-primary-soft text-primary')} title={server ? 'Serveur' : 'Site des habitants'}>
          {server ? <Server className="size-4" aria-hidden /> : <Bug className="size-4" aria-hidden />}
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-xs text-ink-soft">
            <span className="font-semibold text-ink">{server ? 'Serveur' : 'Site des habitants'}</span> · {PAGE_LABEL[e.place] ?? e.place}
          </p>
          <p className="font-mono text-sm break-words">{e.message}</p>
          <p className="mt-0.5 text-xs text-ink-soft">
            <b className="text-ink tabular-nums">{fr(e.count)} fois</b> · dernière fois {ago(e.lastAt)} · première le {formatDate(e.firstAt, 'fr', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}
          </p>
          {e.detail && (
            <>
              <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} className="mt-1 text-xs font-semibold text-primary hover:underline">
                {open ? 'Masquer le détail technique' : 'Voir le détail technique'}
              </button>
              {open && <pre className="mt-2 max-h-56 overflow-auto rounded-lg bg-surface-alt p-3 text-[0.6875rem] leading-5 whitespace-pre-wrap">{e.detail}</pre>}
            </>
          )}
        </div>
        <RoundButton label="Marquer comme réglé" onClick={onResolve} disabled={pending}>
          <Check className="size-4" aria-hidden />
        </RoundButton>
      </div>
    </li>
  )
}

function Health({ health }: { health: SystemOverview['health'] }) {
  const rows: [string, string][] = [
    ['Base de données', health.database],
    ['Place utilisée', health.dbBytes === null ? 'Mesure indisponible' : `${mo(health.dbBytes)} sur ${mo(health.dbLimitBytes)}`],
    ['Photos, sons et documents', `${fr(health.files.count)} fichiers · ${mo(health.files.bytes)}`],
    ['Signalements', fr(health.rows.reports)],
    ['Dossiers d’aide', fr(health.rows.aidRequests)],
    ['Rendez-vous', fr(health.rows.appointments)],
    ['Lignes du journal', fr(health.rows.audit)],
    ['Version de la base', `n° ${health.schemaVersion}`],
    ['Version du code', health.commit ?? 'Inconnue (en local)'],
    ['Serveur démarré', `il y a ${duration(health.uptimeSeconds)}`],
    ['Mémoire du serveur', `${health.memoryMb} Mo`],
  ]
  return (
    <section aria-labelledby="health" className={cn(card, 'p-5')}>
      <div className="flex items-center justify-between gap-3">
        <h2 id="health" className="flex items-center gap-2 font-display text-base font-bold">
          <HardDrive className="size-4 text-ink-soft" aria-hidden /> Santé du système
        </h2>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-success/10 px-2.5 py-1 text-xs font-semibold text-success">
          <Activity className="size-3.5" aria-hidden /> Serveur en marche
        </span>
      </div>
      <p className="mt-1 mb-4 text-xs text-ink-soft">
        Sur l’offre gratuite, le serveur s’endort après 15 minutes sans visite : le premier chargement peut alors prendre jusqu’à une minute.
      </p>
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
        {rows.map(([k, v]) => (
          <div key={k} className="contents">
            <dt className="text-ink-soft">{k}</dt>
            <dd className="text-right font-medium tabular-nums">{v}</dd>
          </div>
        ))}
      </dl>
    </section>
  )
}

function Agents({ agents }: { agents: SystemOverview['agents'] }) {
  const month = Date.now() - 30 * 86_400_000
  return (
    <section aria-labelledby="agents" className={cn(card, 'overflow-hidden')}>
      <div className="border-b border-line/80 px-5 py-4">
        <h2 id="agents" className="flex items-center gap-2 font-display text-base font-bold">
          <UserRound className="size-4 text-ink-soft" aria-hidden /> Activité des agents
        </h2>
        <p className="mt-0.5 text-xs text-ink-soft">Dernière connexion, dernière action et nombre d’actions sur 30 jours (connexions non comptées).</p>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[34rem] text-sm">
          <thead className="bg-surface-alt text-left text-xs text-ink-soft">
            <tr>
              <th scope="col" className="px-5 py-2 font-medium">Agent</th>
              <th scope="col" className="px-3 py-2 font-medium">Dernière connexion</th>
              <th scope="col" className="px-3 py-2 font-medium">Dernière action</th>
              <th scope="col" className="px-5 py-2 text-right font-medium">Actions (30 j)</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {agents.map((a) => {
              const never = !a.lastLogin
              const asleep = !never && new Date(a.lastLogin!).getTime() < month
              return (
                <tr key={a.id} className={cn(!a.active && 'opacity-60')}>
                  <td className="px-5 py-2.5">
                    <span className="block font-semibold">{a.name}</span>
                    <span className="text-xs text-ink-soft">{a.role}</span>
                  </td>
                  <td className="px-3 py-2.5">
                    {!a.active ? (
                      <span className="rounded-full bg-ink/5 px-2 py-0.5 text-xs font-semibold text-ink-soft">Compte désactivé</span>
                    ) : never ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-warning/10 px-2 py-0.5 text-xs font-semibold text-warning">
                        <AlertTriangle className="size-3" aria-hidden /> Jamais connecté
                      </span>
                    ) : (
                      <span className={cn(asleep && 'font-semibold text-warning')}>
                        {ago(a.lastLogin!)}
                        {asleep && <span className="block text-xs font-normal">Absent depuis plus de 30 jours</span>}
                      </span>
                    )}
                  </td>
                  <td className="px-3 py-2.5 text-ink-soft">{a.lastAction ? ago(a.lastAction) : '—'}</td>
                  <td className="px-5 py-2.5 text-right font-semibold tabular-nums">{fr(a.actions30)}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </section>
  )
}
