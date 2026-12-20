/** Menu de l'espace mairie : pages, rubriques et icônes. Sert aussi à l'en-tête de chaque page. */
import {
  Activity,
  BriefcaseBusiness,
  CalendarClock,
  CalendarDays,
  HandCoins,
  HardHat,
  History,
  LayoutDashboard,
  Map,
  MapPin,
  Megaphone,
  MessageSquareWarning,
  PiggyBank,
  Radio,
  ShieldCheck,
  Siren,
  Store,
  Vote,
} from 'lucide-react'
import type { Module } from '@/lib/permissions'

/** module : droit nécessaire pour voir la page (aucun pour le tableau de bord). */
export type NavItem = { to: string; label: string; icon: typeof LayoutDashboard; end?: boolean; count?: 'reports' | 'appointments' | 'aids'; module?: Module }
export const NAV: { group?: string; items: NavItem[] }[] = [
  { items: [{ to: '/admin', end: true, label: 'Tableau de bord', icon: LayoutDashboard }] },
  {
    group: 'Demandes',
    items: [
      { to: '/admin/signalements', label: 'Signalements', icon: MessageSquareWarning, count: 'reports', module: 'reports' },
      { to: '/admin/rendez-vous', label: 'Rendez-vous', icon: CalendarClock, count: 'appointments', module: 'appointments' },
      { to: '/admin/aides', label: 'Aides et financements', icon: HandCoins, count: 'aids', module: 'aids' },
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
      { to: '/admin/alertes', label: 'Alertes aux habitants', icon: Siren, module: 'contents' },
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
      { to: '/admin/supervision', label: 'Supervision du site', icon: Activity, module: 'system' },
    ],
  },
]
