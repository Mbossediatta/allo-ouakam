/**
 * Messages WhatsApp « en un clic » (liens wa.me) : l'agent ouvre WhatsApp sur le numéro de l'habitant,
 * le message est déjà écrit, il n'a plus qu'à l'envoyer. Rien ne passe par un service payant.
 * Les messages sont en français et en wolof : la mairie ne sait pas quelle langue lit l'habitant.
 */
import type { Report, ReportType } from '@/data/types'
import { normalizePhone } from './format'

/** Numéro WhatsApp de la mairie (celui du contact publié sur le site). À changer ici seulement. */
export const MAIRIE_WHATSAPP = '776770606'

/** Lien qui ouvre WhatsApp sur ce numéro sénégalais, message déjà écrit. */
export const waLink = (phone: string, text: string) => `https://wa.me/221${normalizePhone(phone)}?text=${encodeURIComponent(text)}`

const TYPES: Record<ReportType, { fr: string; wo: string }> = {
  dechets: { fr: 'Déchets', wo: 'Mbalit' },
  eclairage: { fr: 'Éclairage', wo: 'Lamp yi' },
  route: { fr: 'Route', wo: 'Yoon' },
  eau: { fr: 'Caniveau et eau', wo: 'Kanaal ak ndox' },
  inondation: { fr: 'Inondation', wo: 'Mbënn' },
  securite: { fr: 'Danger', wo: 'Musiba' },
  bruit: { fr: 'Bruit', wo: 'Coow' },
  autre: { fr: 'Autre', wo: 'Leneen' },
}

export type NotifyStep = 'received' | 'forwarded' | 'resolved'

/** Étape à annoncer : la plus avancée du signalement. */
export const currentStep = (r: Report): NotifyStep =>
  r.steps.find((s) => s.step === 'resolved')?.date ? 'resolved' : r.steps.find((s) => s.step === 'forwarded')?.date ? 'forwarded' : 'received'

/** Message à l'habitant sur l'avancée de son signalement, avec le lien de suivi. */
export function reportMessage(r: Report, step: NotifyStep = currentStep(r)) {
  const id = r.trackingId
  const type = TYPES[r.type] ?? TYPES.autre
  const service = r.service ?? 'concerné'
  const hello = r.relayFor ? `Bonjour ${r.relayFor}, ` : 'Bonjour, '
  const salam = r.relayFor ? `Asalaa maalekum ${r.relayFor}, ` : 'Asalaa maalekum, '
  const fr = {
    received: `votre demande ${id} (${type.fr}) est bien arrivée à la mairie. Nous vous tiendrons informé.`,
    forwarded: `votre demande ${id} (${type.fr}) a été transmise au service ${service}.`,
    resolved: `bonne nouvelle : votre demande ${id} (${type.fr}) est réglée. Merci de l’avoir signalée !`,
  }[step]
  const wo = {
    received: `sa laaj ${id} (${type.wo}) agsi na ci méeri bi. Dinañu la xamal fi mu tollu.`,
    forwarded: `sa laaj ${id} (${type.wo}) yónnee nañu ko ci sërwis ${service}.`,
    resolved: `xibaar bu baax : sa laaj ${id} (${type.wo}) saafara nañu ko. Jërëjëf ci li nga ko yégle !`,
  }[step]
  const note = step === 'resolved' && r.agentNote ? `\nNote de la mairie : ${r.agentNote}` : ''
  const url = `${window.location.origin}/suivi/${id}`
  return `*Mairie de Ouakam · Méeri Ouakam*\n\n${hello}${fr}${note}\n\n${salam}${wo}\n\nSuivi / Toppal : ${url}`
}

/** Lien WhatsApp vers l'habitant pour l'étape actuelle de son signalement. */
export const reportWaLink = (r: Report, step?: NotifyStep) => waLink(r.phone, reportMessage(r, step))
