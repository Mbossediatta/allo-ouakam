/**
 * Matrice des rôles : qui peut consulter ou modifier quel module de l'espace mairie.
 * C'est la seule source de vérité : le serveur l'applique à chaque requête, et le site
 * la reçoit (GET /api/auth/me, /api/auth/roles) pour n'afficher que ce qui est permis.
 */
export const MODULES = ['reports', 'appointments', 'agenda', 'participation', 'contents', 'aids', 'admin', 'system'] as const
export type Module = (typeof MODULES)[number]
export type Access = 'none' | 'read' | 'full'

const row = (...a: Access[]) => Object.fromEntries(MODULES.map((m, i) => [m, a[i]!])) as Record<Module, Access>

// Aides : les dossiers disent la situation des familles ; seuls ceux qui les instruisent les voient.
// Supervision (visites, erreurs, santé du système, activité des agents) : réservée au super-admin.
//                                           signalements  rendez-vous  agenda  participation  contenus  aides  administration  supervision
export const MATRIX: Record<string, Record<Module, Access>> = {
  Maire:                        row('read',  'full', 'full', 'read', 'read', 'full', 'full', 'none'),
  'Cabinet du maire':           row('read',  'full', 'full', 'read', 'full', 'full', 'none', 'none'),
  'Relations avec les usagers': row('full',  'read', 'none', 'read', 'none', 'full', 'none', 'none'),
  'Services techniques':        row('full',  'none', 'none', 'none', 'read', 'none', 'none', 'none'),
  Communication:                row('read',  'none', 'none', 'full', 'full', 'none', 'none', 'none'),
  Administrateur:               row('full',  'full', 'full', 'full', 'full', 'full', 'full', 'none'),
  // Fait les signalements à la place des habitants (route /api/relay) ; ne voit rien d'autre.
  'Agent relais':               row('none',  'none', 'none', 'none', 'none', 'none', 'none', 'none'),
  // Responsable technique du site : tout, plus la supervision. Seul un super-admin peut en nommer un autre.
  'Super-admin':                row('full',  'full', 'full', 'full', 'full', 'full', 'full', 'full'),
}

export const SUPER_ADMIN = 'Super-admin'

const NO_ACCESS = row('none', 'none', 'none', 'none', 'none', 'none', 'none', 'none')
export const accessFor = (role: string) => MATRIX[role] ?? NO_ACCESS

/** Module d'une route de l'espace mairie, d'après son adresse. Inconnue : administration (le plus restrictif). */
const PREFIXES: [string, Module][] = [
  ['/api/admin/reports', 'reports'],
  ['/api/admin/relay-stats', 'reports'],
  ['/api/admin/appointments', 'appointments'],
  ['/api/admin/slots', 'agenda'],
  ['/api/admin/budget', 'participation'],
  ['/api/admin/consultation', 'participation'],
  ['/api/admin/announcements', 'contents'],
  ['/api/admin/realisations', 'contents'],
  ['/api/admin/jobs', 'contents'],
  ['/api/admin/artisans', 'contents'],
  ['/api/admin/facilities', 'contents'],
  ['/api/admin/voice-journals', 'contents'],
  ['/api/admin/uploads', 'contents'],
  ['/api/admin/aids', 'aids'],
  ['/api/admin/alerts', 'contents'],
  ['/api/admin/quartiers', 'admin'],
  ['/api/admin/staff', 'admin'],
  ['/api/admin/audit', 'admin'],
  ['/api/admin/system', 'system'],
]
export function moduleOf(url: string): Module {
  const path = url.split('?')[0]!
  return PREFIXES.find(([p]) => path === p || path.startsWith(p + '/'))?.[1] ?? 'admin'
}

/** Lire demande « consulter » ; tout le reste demande « modifier ». */
export function allowed(role: string, method: string, url: string) {
  const access = accessFor(role)[moduleOf(url)]
  return method === 'GET' || method === 'HEAD' ? access !== 'none' : access === 'full'
}
