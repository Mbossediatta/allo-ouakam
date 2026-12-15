/**
 * Horaires d'ouverture de la mairie : du lundi au vendredi, 8 h – 17 h.
 * Dakar est à UTC+0 toute l'année (pas d'heure d'été) : on lit l'heure UTC,
 * ce qui donne la bonne réponse même si le téléphone est mal réglé sur le fuseau.
 * Jours fériés non gérés : à brancher sur le calendrier de la mairie.
 */
export const OPEN_HOUR = 8
export const CLOSE_HOUR = 17

export type OfficeState =
  | { kind: 'open' }
  | { kind: 'later-today' }
  | { kind: 'closed'; reopens: Date }

export function officeState(now = new Date()): OfficeState {
  const day = now.getUTCDay() // 0 = dimanche
  const hour = now.getUTCHours()
  const weekday = day >= 1 && day <= 5
  if (weekday && hour >= OPEN_HOUR && hour < CLOSE_HOUR) return { kind: 'open' }
  if (weekday && hour < OPEN_HOUR) return { kind: 'later-today' }
  // Prochain jour ouvré
  const next = new Date(now)
  do next.setUTCDate(next.getUTCDate() + 1)
  while (next.getUTCDay() === 0 || next.getUTCDay() === 6)
  next.setUTCHours(OPEN_HOUR, 0, 0, 0)
  return { kind: 'closed', reopens: next }
}
