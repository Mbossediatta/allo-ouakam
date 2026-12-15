import { FileText, House, LayoutList, MessageSquareWarning, UserRound } from 'lucide-react'

export const NAV_ITEMS = [
  { to: '/', key: 'home', icon: House, end: true },
  { to: '/signaler', key: 'report', icon: MessageSquareWarning },
  { to: '/realisations', key: 'realisations', icon: FileText },
  { to: '/services', key: 'services', icon: LayoutList },
  { to: '/mon-espace', key: 'me', icon: UserRound },
] as const
