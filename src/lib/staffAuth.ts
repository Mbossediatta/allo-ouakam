/**
 * Session de l'espace mairie — VERSION DE DÉMONSTRATION.
 * Aucune sécurité réelle : à remplacer par une authentification côté serveur
 * (comptes nominatifs, mots de passe hachés, journal des actions) avant la mise en ligne.
 */
import { isValidPhone, normalizePhone } from './format'

export const DEMO_ACCOUNT = { identifier: '77 000 00 00', password: 'demo2026' }

export interface StaffSession {
  name: string
  role: string
}

const KEY = 'ouakam:staff-session'

export function getSession(): StaffSession | null {
  try {
    const raw = sessionStorage.getItem(KEY)
    return raw ? (JSON.parse(raw) as StaffSession) : null
  } catch {
    return null
  }
}

export function signIn(identifier: string, password: string): StaffSession | null {
  if (!isValidPhone(identifier) || normalizePhone(identifier) !== normalizePhone(DEMO_ACCOUNT.identifier) || password !== DEMO_ACCOUNT.password) return null
  const session = { name: 'Compte de démonstration', role: 'Service des relations avec les usagers' }
  sessionStorage.setItem(KEY, JSON.stringify(session))
  return session
}

export function signOut() {
  sessionStorage.removeItem(KEY)
}
