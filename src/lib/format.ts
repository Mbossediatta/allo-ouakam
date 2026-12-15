import type { Lang } from '@/data/types'

const locale = (lang: Lang) => (lang === 'wo' ? 'fr-SN' : 'fr-SN')

export const formatFCFA = (n: number, lang: Lang) =>
  `${new Intl.NumberFormat(locale(lang)).format(n)} FCFA`

/** 148 000 000 → « 148 M FCFA » pour les cartes. */
export const formatFCFAShort = (n: number, lang: Lang) =>
  n >= 1_000_000
    ? `${new Intl.NumberFormat(locale(lang), { maximumFractionDigits: 1 }).format(n / 1_000_000)} M FCFA`
    : formatFCFA(n, lang)

export const formatDate = (iso: string, lang: Lang, opts: Intl.DateTimeFormatOptions = { dateStyle: 'medium' }) =>
  new Intl.DateTimeFormat(locale(lang), opts).format(new Date(iso))

export const formatNumber = (n: number, lang: Lang) => new Intl.NumberFormat(locale(lang)).format(n)

/** Masque un numéro dans les listes : 77 •• •• 26 98 */
export const maskPhone = (phone: string) => {
  const d = phone.replace(/\D/g, '')
  return d.length >= 9 ? `${d.slice(0, 2)} •• •• ${d.slice(-4, -2)} ${d.slice(-2)}` : '•• •• ••'
}

export const formatDuration = (sec: number) =>
  `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, '0')}`

/** Numéro sénégalais : 9 chiffres commençant par 7 ou 3 (indicatif +221 accepté). */
export const normalizePhone = (raw: string) => raw.replace(/\D/g, '').replace(/^221/, '')
export const isValidPhone = (raw: string) => /^[73]\d{8}$/.test(normalizePhone(raw))
