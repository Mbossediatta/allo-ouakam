/**
 * Session de l'espace mairie : le serveur pose un cookie httpOnly ; le navigateur ne garde
 * que le nom et le rôle affichés, pour l'en-tête.
 */
import { http } from '@/data/http'
import { NO_ACCESS, type AccessMap } from './permissions'

/** Compte de développement : n'existe que si le serveur tourne avec SEED_DEMO=1 (jamais en production). */
export const DEMO_ACCOUNT = { identifier: '77 000 00 00', password: 'demo2026' }

export interface StaffSession {
  name: string
  role: string
  /** Droits par module, donnés par le serveur. */
  access: AccessMap
  /** Mot de passe provisoire : l'agent doit d'abord le remplacer. */
  mustChangePassword?: boolean
}

const KEY = 'ouakam:staff-session'

/** Dernière session connue (affichage seulement : le serveur reste seul juge). */
export function getSession(): StaffSession | null {
  try {
    const raw = sessionStorage.getItem(KEY)
    if (!raw) return null
    const s = JSON.parse(raw) as Partial<StaffSession>
    return s.name && s.role ? { name: s.name, role: s.role, access: { ...NO_ACCESS, ...s.access }, mustChangePassword: s.mustChangePassword } : null
  } catch {
    return null
  }
}
const remember = (s: StaffSession | null) => (s ? sessionStorage.setItem(KEY, JSON.stringify(s)) : sessionStorage.removeItem(KEY))

/** Vérifie auprès du serveur que la session est toujours valable. */
export async function checkSession(): Promise<StaffSession | null> {
  const s = await http<StaffSession>('GET', '/api/auth/me').catch(() => null)
  remember(s)
  return s
}

/** null si identifiants refusés ; lève une erreur si le serveur est injoignable ou limite les essais. */
export async function signIn(identifier: string, password: string): Promise<StaffSession | null> {
  try {
    const s = await http<StaffSession>('POST', '/api/auth/login', { identifier, password })
    remember(s)
    return s
  } catch (e) {
    if ((e as { status?: number }).status === 401) return null
    throw e
  }
}

/** Remplace le mot de passe de l'agent connecté ; ses autres sessions sont fermées par le serveur. */
export async function changePassword(current: string, next: string) {
  await http('POST', '/api/auth/password', { current, next })
  return checkSession()
}

/** Copie hors connexion des données de l'agent (voir vite.config.ts, cache « agent-api »). */
const AGENT_CACHE = 'agent-api'

export async function signOut() {
  remember(null)
  if ('caches' in window) await caches.delete(AGENT_CACHE).catch(() => false)
  await http('POST', '/api/auth/logout').catch(() => undefined)
}
