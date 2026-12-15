import { Suspense, useEffect, useState } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { AnimatePresence, motion } from 'motion/react'
import {
  BriefcaseBusiness,
  Building2,
  CalendarClock,
  CalendarDays,
  ChevronRight,
  ExternalLink,
  HardHat,
  History,
  LayoutDashboard,
  LogOut,
  MapPin,
  Megaphone,
  Menu,
  MessageSquareWarning,
  PiggyBank,
  ShieldCheck,
  Vote,
  X,
} from 'lucide-react'
import { useAdminReports, useAppointments } from '@/data/queries'
import { getSession, signOut } from '@/lib/staffAuth'
import { cn, Skeleton } from '@/components/ui'
import { EASE } from '@/components/motion'
import { reportState } from './shared'
import StaffLogin from './StaffLogin'

type NavItem = { to: string; label: string; icon: typeof LayoutDashboard; end?: boolean; count?: 'reports' | 'appointments' }
const NAV: { group?: string; items: NavItem[] }[] = [
  { items: [{ to: '/admin', end: true, label: 'Tableau de bord', icon: LayoutDashboard }] },
  {
    group: 'Demandes',
    items: [
      { to: '/admin/signalements', label: 'Signalements', icon: MessageSquareWarning, count: 'reports' },
      { to: '/admin/rendez-vous', label: 'Rendez-vous', icon: CalendarClock, count: 'appointments' },
      { to: '/admin/agenda', label: 'Agenda du maire', icon: CalendarDays },
    ],
  },
  {
    group: 'Participation',
    items: [
      { to: '/admin/budget', label: 'Budget participatif', icon: PiggyBank },
      { to: '/admin/consultation', label: 'Consultation', icon: Vote },
    ],
  },
  {
    group: 'Contenus',
    items: [
      { to: '/admin/actualites', label: 'Actualités', icon: Megaphone },
      { to: '/admin/chantiers', label: 'Chantiers', icon: HardHat },
      { to: '/admin/emploi', label: 'Emploi et formations', icon: BriefcaseBusiness },
    ],
  },
  {
    group: 'Administration',
    items: [
      { to: '/admin/agents', label: 'Agents et accès', icon: ShieldCheck },
      { to: '/admin/quartiers', label: 'Quartiers', icon: MapPin },
      { to: '/admin/journal', label: 'Journal d’activité', icon: History },
    ],
  },
]

/** Garde d'accès : sans session, on affiche la connexion. */
export default function AdminRoot() {
  const [session, setSession] = useState(getSession)
  if (!session) return <StaffLogin space="admin" onSignedIn={() => setSession(getSession())} />
  return <AdminShell name={session.name} role={session.role} onSignOut={() => { signOut(); setSession(null) }} />
}

function AdminShell({ name, role, onSignOut }: { name: string; role: string; onSignOut: () => void }) {
  const [open, setOpen] = useState(false)
  const { pathname } = useLocation()
  const currentPage = NAV.flatMap(({ items }) => items).find((item) => item.to === pathname)?.label ?? 'Espace mairie'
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
        <Sidebar name={name} role={role} onSignOut={onSignOut} />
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
              <Sidebar name={name} role={role} onSignOut={onSignOut} />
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
            <span className="inline-flex items-center gap-2 rounded-full bg-white px-3 py-1.5 text-xs font-semibold text-ink-soft ring-1 ring-line/80">
              <span className="size-2 rounded-full bg-warning" aria-hidden />
              Mode démo
            </span>
          </header>
          <Suspense fallback={<Skeleton className="h-96 rounded-card" />}>
            <motion.div key={pathname} initial={{ opacity: 0, y: 5 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.2, ease: EASE }}>
              <Outlet />
            </motion.div>
          </Suspense>
        </div>
      </main>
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

function Sidebar({ name, role, onSignOut }: { name: string; role: string; onSignOut: () => void }) {
  const navigate = useNavigate()
  const reports = useAdminReports()
  const appts = useAppointments()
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
        {NAV.map(({ group, items }) => (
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
      </nav>

      <div className="mt-4 flex items-center gap-2.5 border-t border-white/10 pt-4">
        <span className="grid size-9 shrink-0 place-items-center rounded-full bg-white/10 text-xs font-bold ring-1 ring-white/10" aria-hidden>
          {name.slice(0, 1)}
        </span>
        <div className="min-w-0 flex-1 leading-tight">
          <p className="truncate text-sm font-semibold">{name}</p>
          <p className="truncate text-[0.6875rem] text-white/55">{role}</p>
        </div>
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
