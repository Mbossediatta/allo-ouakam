import { Suspense, useEffect, useState } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { AnimatePresence, motion } from 'motion/react'
import {
  BriefcaseBusiness,
  Building2,
  Eye,
  HandHelping,
  CalendarPlus,
  CalendarClock,
  CalendarDays,
  ChevronRight,
  ExternalLink,
  HardHat,
  History,
  KeyRound,
  LayoutDashboard,
  Lock,
  LogOut,
  MapPin,
  Map,
  Megaphone,
  Menu,
  MessageSquareWarning,
  PiggyBank,
  Radio,
  ShieldCheck,
  Store,
  Vote,
  X,
} from 'lucide-react'
import { useAdminReports, useAppointments } from '@/data/queries'
import { usePrefs } from '@/lib/prefs'
import { RELAY_ROLE, useStartRelay } from '@/lib/relay'
import { checkSession, getSession, signOut, type StaffSession } from '@/lib/staffAuth'
import { AccessContext, type AccessMap, type Module } from '@/lib/permissions'
import { UNAUTHENTICATED_EVENT } from '@/data/http'
import { useQueryClient } from '@tanstack/react-query'
import { cn, Skeleton } from '@/components/ui'
import { EASE } from '@/components/motion'
import { reportState } from './shared'
import StaffLogin from './StaffLogin'
import { ForcedPasswordChange, PasswordPanel } from './ChangePassword'

/** module : droit nécessaire pour voir la page (aucun pour le tableau de bord). */
type NavItem = { to: string; label: string; icon: typeof LayoutDashboard; end?: boolean; count?: 'reports' | 'appointments'; module?: Module }
const NAV: { group?: string; items: NavItem[] }[] = [
  { items: [{ to: '/admin', end: true, label: 'Tableau de bord', icon: LayoutDashboard }] },
  {
    group: 'Demandes',
    items: [
      { to: '/admin/signalements', label: 'Signalements', icon: MessageSquareWarning, count: 'reports', module: 'reports' },
      { to: '/admin/rendez-vous', label: 'Rendez-vous', icon: CalendarClock, count: 'appointments', module: 'appointments' },
      { to: '/admin/agenda', label: 'Agenda du maire', icon: CalendarDays, module: 'agenda' },
    ],
  },
  {
    group: 'Participation',
    items: [
      { to: '/admin/budget', label: 'Budget participatif', icon: PiggyBank, module: 'participation' },
      { to: '/admin/consultation', label: 'Consultation', icon: Vote, module: 'participation' },
    ],
  },
  {
    group: 'Contenus',
    items: [
      { to: '/admin/actualites', label: 'Actualités', icon: Megaphone, module: 'contents' },
      { to: '/admin/chantiers', label: 'Chantiers', icon: HardHat, module: 'contents' },
      { to: '/admin/journal-vocal', label: 'Journal vocal', icon: Radio, module: 'contents' },
      { to: '/admin/emploi', label: 'Emploi et formations', icon: BriefcaseBusiness, module: 'contents' },
      { to: '/admin/artisans', label: 'Annuaire des artisans', icon: Store, module: 'contents' },
      { to: '/admin/equipements', label: 'Carte et équipements', icon: Map, module: 'contents' },
    ],
  },
  {
    group: 'Administration',
    items: [
      { to: '/admin/agents', label: 'Agents et accès', icon: ShieldCheck, module: 'admin' },
      { to: '/admin/quartiers', label: 'Quartiers', icon: MapPin, module: 'admin' },
      { to: '/admin/journal', label: 'Journal d’activité', icon: History, module: 'admin' },
    ],
  },
]

/** Garde d'accès : sans session, on affiche la connexion. */
export default function AdminRoot() {
  // On vérifie la session auprès du serveur au chargement (le cookie peut avoir expiré).
  const [session, setSession] = useState<StaffSession | null | undefined>(undefined)
  const queryClient = useQueryClient()
  const { setRelayMode } = usePrefs()
  useEffect(() => {
    const link = document.querySelector<HTMLLinkElement>('link[rel="manifest"]')
    const previous = link?.getAttribute('href')
    link?.setAttribute('href', '/espace-mairie.webmanifest')
    return () => {
      if (link && previous) link.setAttribute('href', previous)
    }
  }, [])
  useEffect(() => {
    void checkSession().then(setSession)
    const expired = () => setSession(null)
    window.addEventListener(UNAUTHENTICATED_EVENT, expired)
    return () => window.removeEventListener(UNAUTHENTICATED_EVENT, expired)
  }, [])
  if (session === undefined) return <div className="grid min-h-dvh place-items-center bg-[#f5f6f8]"><Skeleton className="h-10 w-48" /></div>
  if (!session) return <StaffLogin space="admin" onSignedIn={() => { queryClient.removeQueries({ queryKey: ['admin'] }); setSession(getSession()) }} />
  const leave = () => {
    void signOut()
    // Rien de l'espace mairie ne reste en mémoire après déconnexion, et le mode agent relais s'arrête.
    queryClient.removeQueries({ queryKey: ['admin'] })
    queryClient.removeQueries({ queryKey: ['staff-session'] })
    setRelayMode(false)
    setSession(null)
  }
  if (session.mustChangePassword) return <ForcedPasswordChange name={session.name} onDone={setSession} onSignOut={leave} />
  return (
    <AccessContext.Provider value={session.access}>
      <AdminShell
        name={session.name}
        role={session.role}
        access={session.access}
        onSignOut={leave}
      />
    </AccessContext.Provider>
  )
}

/** Menu réduit aux pages que le rôle peut ouvrir. */
const navFor = (access: AccessMap) =>
  NAV.map(({ group, items }) => ({ group, items: items.filter((i) => !i.module || access[i.module] !== 'none') })).filter((g) => g.items.length > 0)

function AdminShell({ name, role, access, onSignOut }: { name: string; role: string; access: AccessMap; onSignOut: () => void }) {
  const [open, setOpen] = useState(false)
  const [passwordOpen, setPasswordOpen] = useState(false)
  const { pathname } = useLocation()
  const current = NAV.flatMap(({ items }) => items).find((item) => item.to === pathname)
  const currentPage = current?.label ?? 'Espace mairie'
  const level = current?.module ? access[current.module] : 'full'
  useEffect(() => setOpen(false), [pathname])
  useEffect(() => {
    document.title = 'Espace mairie · Allô Ouakam'
  }, [])

  return (
    <div className="min-h-dvh bg-[#f5f6f8] lg:grid lg:grid-cols-[16rem_1fr]">
      {/* Barre mobile */}
      <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-white/10 bg-night px-4 text-white shadow-sm lg:hidden">
        <Brand />
        <button type="button" onClick={() => setOpen(true)} className="grid size-10 place-items-center rounded-xl text-white/75 transition-colors duration-150 hover:bg-white/10 hover:text-white" aria-label="Ouvrir le menu" aria-expanded={open}>
          <Menu className="size-5" aria-hidden />
        </button>
      </header>

      {/* Colonne fixe (ordinateur) */}
      <aside className="sticky top-0 hidden h-dvh flex-col border-r border-white/5 bg-night text-white lg:flex">
        <Sidebar name={name} role={role} access={access} onSignOut={onSignOut} onChangePassword={() => setPasswordOpen(true)} />
      </aside>

      {/* Tiroir (mobile) */}
      <AnimatePresence>
        {open && (
          <>
            <motion.div className="fixed inset-0 z-40 bg-night/50 lg:hidden" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setOpen(false)} />
            <motion.aside
              className="fixed inset-y-0 left-0 z-50 flex w-72 flex-col bg-night text-white shadow-float lg:hidden"
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ duration: 0.2, ease: EASE }}
            >
              <button type="button" onClick={() => setOpen(false)} className="absolute top-3 right-3 grid size-10 place-items-center rounded-full hover:bg-white/10" aria-label="Fermer le menu">
                <X className="size-5" aria-hidden />
              </button>
              <Sidebar
                name={name}
                role={role}
                access={access}
                onSignOut={onSignOut}
                onChangePassword={() => {
                  setOpen(false)
                  setPasswordOpen(true)
                }}
              />
            </motion.aside>
          </>
        )}
      </AnimatePresence>

      <main id="contenu" className="min-w-0 px-4 py-4 md:px-6 lg:px-8 lg:py-5">
        <div className="mx-auto max-w-7xl">
          <header className="mb-4 flex min-h-9 flex-wrap items-center justify-between gap-3 border-b border-line/80 pb-3">
            <div className="flex min-w-0 items-center gap-2 text-sm">
              <Building2 className="size-4 shrink-0 text-primary" aria-hidden />
              <span className="shrink-0 font-medium text-ink-soft">Espace mairie</span>
              <ChevronRight className="size-4 shrink-0 text-ink-soft/60" aria-hidden />
              <span className="truncate font-semibold text-ink">{currentPage}</span>
            </div>
          </header>
          <Suspense fallback={<Skeleton className="h-96 rounded-card" />}>
            <motion.div key={pathname} initial={{ opacity: 0, y: 5 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.2, ease: EASE }}>
              {level === 'none' ? (
                <div className="mx-auto flex max-w-md flex-col items-center gap-3 rounded-card bg-white p-8 text-center ring-1 ring-line">
                  <span className="grid size-12 place-items-center rounded-full bg-surface-alt text-ink-soft">
                    <Lock className="size-5" aria-hidden />
                  </span>
                  <h1 className="font-display text-lg font-bold">Accès réservé</h1>
                  <p className="text-sm leading-6 text-ink-soft">
                    Votre rôle ({role}) ne donne pas accès à cette page. Demandez à un administrateur si vous en avez besoin.
                  </p>
                  <Link to="/admin" className="text-sm font-semibold text-primary hover:underline">
                    Retour au tableau de bord
                  </Link>
                </div>
              ) : (
                <>
                  {level === 'read' && (
                    <p role="note" className="mb-4 flex items-center gap-2 rounded-xl border border-info/15 bg-info/5 px-4 py-2.5 text-sm text-ink">
                      <Eye className="size-4 shrink-0 text-info" aria-hidden />
                      Consultation seulement : votre rôle ({role}) ne permet pas de modifier cette page.
                    </p>
                  )}
                  <Outlet />
                </>
              )}
            </motion.div>
          </Suspense>
        </div>
      </main>
      <AnimatePresence>{passwordOpen && <PasswordPanel onClose={() => setPasswordOpen(false)} />}</AnimatePresence>
    </div>
  )
}

function Brand() {
  return (
    <Link to="/admin" className="flex items-center gap-3 rounded-xl outline-offset-4">
      <span className="grid size-9 place-items-center rounded-xl bg-primary font-display text-sm font-extrabold shadow-sm shadow-primary/20">AO</span>
      <span className="flex flex-col leading-tight">
        <span className="font-display text-[0.9375rem] font-bold tracking-tight">Allô Ouakam</span>
        <span className="mt-0.5 text-[0.6875rem] text-white/55">Espace mairie</span>
      </span>
    </Link>
  )
}

function Sidebar({
  name,
  role,
  access,
  onSignOut,
  onChangePassword,
}: {
  name: string
  role: string
  access: AccessMap
  onSignOut: () => void
  onChangePassword: () => void
}) {
  const navigate = useNavigate()
  const startRelay = useStartRelay()
  const reports = useAdminReports(access.reports !== 'none')
  const appts = useAppointments(access.appointments !== 'none')
  const counts = {
    reports: reports.data?.filter((r) => reportState(r) === 'todo').length ?? 0,
    appointments: appts.data?.filter((a) => a.status === 'pending').length ?? 0,
  }
  return (
    <div className="flex h-full flex-col px-3.5 py-5">
      <div className="px-2.5">
        <Brand />
      </div>
      <nav aria-label="Espace mairie" data-lenis-prevent className="no-scrollbar mt-7 flex min-h-0 flex-1 touch-pan-y flex-col gap-4 overflow-y-auto overscroll-y-contain">
        {navFor(access).map(({ group, items }) => (
          <div key={group ?? 'main'} className="flex flex-col gap-1">
            {group && <p className="px-3 pb-1 text-[0.625rem] font-bold tracking-[0.12em] text-white/40 uppercase">{group}</p>}
        {items.map(({ to, end, label, icon: Icon, count }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            className={({ isActive }) =>
              cn(
                'relative flex min-h-10 items-center gap-3 rounded-xl px-3 text-[0.8125rem] font-medium transition-[background-color,color] duration-150',
                isActive ? 'bg-white/10 text-white' : 'text-white/65 hover:bg-white/5 hover:text-white',
              )
            }
          >
            {({ isActive }) => (
              <>
                {isActive && <motion.span layoutId="admin-nav" className="absolute inset-y-2 left-0 w-0.5 rounded-full bg-primary" transition={{ duration: 0.18, ease: EASE }} />}
                <Icon className="size-[1.125rem]" aria-hidden />
                <span className="flex-1">{label}</span>
                {count && counts[count] > 0 && (
                  <span className="rounded-full bg-primary px-1.5 text-[0.6875rem] leading-5 font-bold tabular-nums" aria-label={`${counts[count]} en attente`}>
                    {counts[count]}
                  </span>
                )}
              </>
            )}
          </NavLink>
        ))}
          </div>
        ))}
        {/* Agent relais : ses deux démarches sont directement dans le menu. */}
        {role === RELAY_ROLE && (
          <div className="flex flex-col gap-1">
            <p className="px-3 pb-1 text-[0.625rem] font-bold tracking-[0.12em] text-white/40 uppercase">Pour un habitant</p>
            {[
              { label: 'Nouveau signalement', icon: HandHelping, to: '/signaler' as const },
              { label: 'Prendre un rendez-vous', icon: CalendarPlus, to: '/services/rendez-vous' as const },
            ].map(({ label, icon: Icon, to }) => (
              <button
                key={to}
                type="button"
                onClick={() => startRelay(to)}
                className="flex min-h-12 items-center gap-3 rounded-xl px-3 text-left text-[0.875rem] font-medium text-white/80 transition-[background-color,color] duration-150 hover:bg-white/5 hover:text-white"
              >
                <Icon className="size-[1.125rem]" aria-hidden />
                {label}
              </button>
            ))}
          </div>
        )}
      </nav>

      {/* Mode agent relais : l'agent remplit, sur le site public, le signalement d'un habitant sans smartphone. */}
      {role !== RELAY_ROLE && (
      <button
        type="button"
        onClick={() => startRelay()}
        className="mt-4 flex min-h-10 items-center gap-3 rounded-xl bg-primary px-3 text-[0.8125rem] font-semibold text-white transition-colors duration-150 hover:bg-primary-dark"
      >
        <HandHelping className="size-[1.125rem]" aria-hidden />
        Signaler pour un habitant
      </button>
      )}

      <div className="mt-4 flex items-center gap-2.5 border-t border-white/10 pt-4">
        <span className="grid size-9 shrink-0 place-items-center rounded-full bg-white/10 text-xs font-bold ring-1 ring-white/10" aria-hidden>
          {name.slice(0, 1)}
        </span>
        <div className="min-w-0 flex-1 leading-tight">
          <p className="truncate text-sm font-semibold">{name}</p>
          <p className="truncate text-[0.6875rem] text-white/55">{role}</p>
        </div>
        <button
          type="button"
          title="Changer mon mot de passe"
          onClick={onChangePassword}
          className="grid size-9 shrink-0 place-items-center rounded-xl text-white/65 transition-colors duration-150 hover:bg-white/10 hover:text-white"
        >
          <KeyRound className="size-4" aria-hidden />
          <span className="sr-only">Changer mon mot de passe</span>
        </button>
        <Link to="/" title="Voir le portail habitants" className="grid size-9 shrink-0 place-items-center rounded-xl text-white/65 transition-colors duration-150 hover:bg-white/10 hover:text-white">
          <ExternalLink className="size-4" aria-hidden />
          <span className="sr-only">Voir le portail habitants</span>
        </Link>
        <button
          type="button"
          title="Se déconnecter"
          onClick={() => {
            onSignOut()
            navigate('/admin')
          }}
          className="grid size-9 shrink-0 place-items-center rounded-xl text-white/65 transition-colors duration-150 hover:bg-white/10 hover:text-white"
        >
          <LogOut className="size-4" aria-hidden />
          <span className="sr-only">Se déconnecter</span>
        </button>
      </div>
    </div>
  )
}
