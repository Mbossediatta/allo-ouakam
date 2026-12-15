/** Signalements : forme renvoyée au site (identique au type Report du front). */
import { randomInt } from 'node:crypto'
import type { Db } from './db.js'

export const REPORT_TYPES = ['dechets', 'eclairage', 'route', 'eau', 'inondation', 'securite', 'bruit', 'autre'] as const

export const SERVICES = [
  'Voirie',
  'Éclairage public',
  'Propreté',
  'Assainissement',
  'Protection civile',
  'Police municipale',
  'Cabinet du maire',
] as const

export interface ReportRow {
  tracking_id: string
  type: string
  message: string
  has_voice: boolean
  has_photo: boolean
  lat: number | null
  lng: number | null
  phone: string
  relay_for: string | null
  quartier_id: string | null
  service: string | null
  agent_note: string | null
  created_at: Date | string
  forwarded_at: Date | string | null
  resolved_at: Date | string | null
  relay_notified_at?: Date | string | null
  /** Pièces jointes (requête de l'espace mairie seulement). */
  photo_file?: string | null
  voice_file?: string | null
}

/** Pour l'espace mairie : la fiche et l'identifiant de ses pièces jointes. */
export const STAFF_REPORT_SELECT = `SELECT r.*,
  (SELECT f.id FROM files f WHERE f.report_id = r.tracking_id AND f.kind = 'image' LIMIT 1) AS photo_file,
  (SELECT f.id FROM files f WHERE f.report_id = r.tracking_id AND f.kind = 'audio' LIMIT 1) AS voice_file
  FROM reports r`

const iso = (d: Date | string | null) => (d == null ? undefined : new Date(d).toISOString())

const steps = (r: ReportRow) => [
  { step: 'received', date: iso(r.created_at) },
  { step: 'forwarded', date: iso(r.forwarded_at) },
  { step: 'resolved', date: iso(r.resolved_at) },
]

/** Vue complète, pour l'espace mairie. */
export const toStaffReport = (r: ReportRow) => ({
  trackingId: r.tracking_id,
  type: r.type,
  message: r.message,
  hasVoice: r.has_voice,
  hasPhoto: r.has_photo,
  position: r.lat != null && r.lng != null ? { lat: r.lat, lng: r.lng } : undefined,
  phone: r.phone,
  relayFor: r.relay_for ?? undefined,
  quartierId: r.quartier_id ?? undefined,
  service: r.service ?? undefined,
  agentNote: r.agent_note ?? undefined,
  photoUrl: r.photo_file ? `/api/files/${r.photo_file}` : undefined,
  voiceUrl: r.voice_file ? `/api/files/${r.voice_file}` : undefined,
  createdAt: iso(r.created_at)!,
  steps: steps(r),
})

/**
 * Vue publique (suivi par numéro) : le numéro de suivi suffit pour la voir,
 * donc ni message, ni téléphone, ni position — seulement le type et l'avancement.
 */
export const toPublicReport = (r: ReportRow) => ({
  trackingId: r.tracking_id,
  type: r.type,
  message: '',
  hasVoice: false,
  hasPhoto: false,
  phone: '',
  service: r.service ?? undefined,
  createdAt: iso(r.created_at)!,
  steps: steps(r),
})

/** OUK-AAAA-NNNNN, tiré au hasard (pas de numéros consécutifs à deviner). */
export async function newTrackingId(db: Pick<Db, 'query'>) {
  const year = new Date().getFullYear()
  for (let i = 0; i < 20; i++) {
    const id = `OUK-${year}-${randomInt(10000, 100000)}`
    const taken = await db.query(`SELECT 1 FROM reports WHERE tracking_id = $1`, [id])
    if (!taken.length) return id
  }
  throw new Error('tracking-id-exhausted')
}
