import type { ReactNode } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Activity, AlertTriangle, CircleCheckBig, Globe, History, Landmark, ShieldCheck } from 'lucide-react'
import { useSystem } from '@/data/queries'
import { getSession } from '@/lib/staffAuth'
import { formatDate } from '@/lib/format'
import { cn } from '@/components/ui'
import { Reveal } from '@/components/motion'
import { Ring } from './charts'
import { SystemBody } from './SystemAdmin'

/**
 * Accueil du super-admin : d'abord l'état du site (visites, problèmes, santé, agents),
 * et la vue de la mairie à un clic (le même tableau de bord que l'administrateur).
 */
export default function SuperDashboard({ mairie }: { mairie: ReactNode }) {
  const [params, setParams] = useSearchParams()
  const view = params.get('vue') === 'mairie' ? 'mairie' : 'site'
  const { data } = useSystem()
  const firstName = getSession()?.name.split(' ')[0]
  const hour = new Date().getHours()
  const problems = data?.errors.length ?? 0
  const used = data?.health.dbBytes != null ? data.health.dbBytes / data.health.dbLimitBytes : null
  const neverLogged = data?.agents.filter((a) => a.active && !a.lastLogin).length ?? 0

  const status = !data
    ? 'Vérification de l’état du site…'
    : problems
      ? `${problems} problème${problems > 1 ? 's' : ''} technique${problems > 1 ? 's' : ''} à regarder`
      : used !== null && used > 0.8
        ? 'La base de données est presque pleine'
        : 'Le site fonctionne normalement'
  const ok = Boolean(data) && !problems && !(used !== null && used > 0.8)

  const tabs = [
    { key: 'site', label: 'Le site', icon: Globe },
    { key: 'mairie', label: 'La mairie', icon: Landmark },
  ] as const

  return (
    <div className="flex flex-col gap-4">
      <Reveal>
        <section aria-labelledby="super-hello" className="relative isolate overflow-hidden rounded-3xl bg-night p-5 text-white shadow-card sm:px-6 sm:py-5">
          <div aria-hidden className="absolute -top-28 -right-20 -z-10 size-96 rounded-full bg-info/35 blur-3xl" />
          <div aria-hidden className="absolute -bottom-40 left-1/3 -z-10 size-96 rounded-full bg-primary/25 blur-3xl" />
          <div
            aria-hidden
            className="absolute inset-0 -z-10 opacity-[0.07]"
            style={{ backgroundImage: 'radial-gradient(circle at 1px 1px, white 1px, transparent 0)', backgroundSize: '22px 22px' }}
          />
          <div className="grid items-center gap-6 lg:grid-cols-[minmax(0,1fr)_auto]">
            <div className="flex min-w-0 flex-col gap-2">
              <p className="inline-flex items-center gap-2 text-sm font-medium text-white/60">
                <ShieldCheck className="size-4" aria-hidden />
                Super-admin · <span className="first-letter:uppercase">{formatDate(new Date().toISOString(), 'fr', { dateStyle: 'full' })}</span>
              </p>
              <h1 id="super-hello" className="font-display text-2xl leading-tight font-bold tracking-tight sm:text-[1.75rem]">
                {hour < 18 ? 'Bonjour' : 'Bonsoir'}
                {firstName && `, ${firstName}`}
              </h1>
              <p className="inline-flex items-center gap-2 text-[0.9375rem] leading-6 text-white/85">
                {ok ? <CircleCheckBig className="size-5 shrink-0" aria-hidden /> : data && <AlertTriangle className="size-5 shrink-0 text-[#FF6B7F]" aria-hidden />}
                <span className={cn(!ok && data && 'font-semibold text-white')}>{status}</span>
                {data && (
                  <span className="text-white/60">
                    · {data.visits.today.visits} visite{data.visits.today.visits > 1 ? 's' : ''} aujourd’hui
                    {neverLogged > 0 && ` · ${neverLogged} agent${neverLogged > 1 ? 's' : ''} jamais connecté${neverLogged > 1 ? 's' : ''}`}
                  </span>
                )}
              </p>
              <div className="mt-2 flex flex-wrap gap-2">
                <Link to="/admin/supervision" className="inline-flex min-h-10 items-center gap-2 rounded-full bg-primary px-4 text-sm font-semibold text-white transition-colors hover:bg-primary-dark">
                  <Activity className="size-4" aria-hidden /> Supervision détaillée
                </Link>
                <Link to="/admin/agents" className="inline-flex min-h-10 items-center gap-2 rounded-full bg-white/10 px-4 text-sm font-semibold text-white ring-1 ring-white/15 transition-colors hover:bg-white/20">
                  <ShieldCheck className="size-4" aria-hidden /> Agents et accès
                </Link>
                <Link to="/admin/journal" className="inline-flex min-h-10 items-center gap-2 rounded-full bg-white/10 px-4 text-sm font-semibold text-white ring-1 ring-white/15 transition-colors hover:bg-white/20">
                  <History className="size-4" aria-hidden /> Journal d’activité
                </Link>
              </div>
            </div>
            {used !== null && (
              <div className="flex items-center gap-3 rounded-2xl bg-white/5 p-3 ring-1 ring-white/10 backdrop-blur-sm">
                <Ring value={used} size={88} color={used > 0.8 ? '#FF6B7F' : '#ffffff'} label="Place utilisée dans la base" onDark />
                <div className="flex flex-col gap-1">
                  <p className="font-display font-bold">Base de données</p>
                  <p className="max-w-44 text-sm leading-5 text-white/65">Place utilisée sur l’offre gratuite de Neon</p>
                </div>
              </div>
            )}
          </div>
        </section>
      </Reveal>

      <div role="tablist" aria-label="Vue" className="flex gap-1 self-start rounded-full bg-white p-1 shadow-sm ring-1 ring-line">
        {tabs.map(({ key, label, icon: Icon }) => (
          <button
            key={key}
            role="tab"
            aria-selected={view === key}
            onClick={() => setParams(key === 'mairie' ? { vue: 'mairie' } : {}, { replace: true })}
            className={cn(
              'inline-flex min-h-9 items-center gap-2 rounded-full px-4 text-sm font-semibold transition-colors',
              view === key ? 'bg-night text-white' : 'text-ink-soft hover:text-ink',
            )}
          >
            <Icon className="size-4" aria-hidden />
            {label}
          </button>
        ))}
      </div>

      <div role="tabpanel">{view === 'site' ? <SystemBody /> : mairie}</div>
    </div>
  )
}
