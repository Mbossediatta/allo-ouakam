/** Routes ouvertes aux habitants. */
import type { FastifyInstance } from 'fastify'
import { z } from 'zod'
import type { Db } from '../db.js'
import { isValidPhone, normalizePhone } from '../auth.js'
import { newTrackingId, REPORT_TYPES, toPublicReport, type ReportRow } from '../reports.js'
import { toQuartier, type QuartierRow } from './content.js'

const FILE_ID = /^[A-Za-z0-9_-]{24}$/

const reportInput = z
  .object({
    type: z.enum(REPORT_TYPES),
    message: z.string().trim().max(500),
    /** Pièces jointes déjà envoyées par POST /api/uploads. */
    photoId: z.string().regex(FILE_ID).optional(),
    voiceId: z.string().regex(FILE_ID).optional(),
    // Anciens champs (signalements restés en attente hors ligne) : la présence d'une pièce jointe se déduit des identifiants.
    hasVoice: z.boolean().optional(),
    hasPhoto: z.boolean().optional(),
    position: z.object({ lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180) }).optional(),
    phone: z.string().refine(isValidPhone, 'invalid-phone'),
    relayFor: z.string().trim().max(80).optional(),
  })
  .refine((r) => r.message.length > 0 || r.voiceId || r.photoId, { message: 'empty-report' })

const badAttachment = () => Object.assign(new Error('invalid-attachment'), { statusCode: 400, code: 'invalid-attachment' })

export async function publicRoutes(app: FastifyInstance, { db }: { db: Db }) {
  app.get('/api/health', async () => {
    await db.query('SELECT 1')
    return { ok: true }
  })

  app.get('/api/quartiers', async () => {
    const rows = await db.query<QuartierRow>(`SELECT id, name, chief_name, lat, lng, population FROM quartiers ORDER BY name`)
    return rows.map(toQuartier)
  })

  // « Mon espace » : les demandes d'un numéro, lues dans la base (donc à jour, et sur n'importe quel téléphone).
  // Mêmes protections que « mes votes » : numéro dans le corps, essais limités, et seulement la fiche publique
  // (type, numéro de suivi, état) : ni message, ni position, ni téléphone.
  // ⚠ Tant que le numéro n'est pas vérifié par SMS, quelqu'un qui connaît un numéro voit la liste de ses demandes.
  app.post('/api/reports/mine', { config: { rateLimit: { max: 20, timeWindow: '1 hour' } } }, async (req, reply) => {
    const parsed = z.object({ phone: z.string().refine(isValidPhone, 'invalid-phone') }).safeParse(req.body)
    if (!parsed.success) return reply.code(400).send({ error: 'invalid-phone' })
    const rows = await db.query<ReportRow>(`SELECT * FROM reports WHERE phone = $1 ORDER BY created_at DESC LIMIT 50`, [
      normalizePhone(parsed.data.phone),
    ])
    return rows.map(toPublicReport)
  })

  // Envoi d'un signalement : limité pour éviter les envois en rafale.
  app.post('/api/reports', { config: { rateLimit: { max: 10, timeWindow: '1 hour' } } }, async (req, reply) => {
    const parsed = reportInput.safeParse(req.body)
    if (!parsed.success) return reply.code(400).send({ error: 'invalid-report', issues: parsed.error.issues.map((i) => i.message) })
    const r = parsed.data
    const row = await db.transaction(async (tx) => {
      const id = await newTrackingId(tx)
      const [inserted] = await tx.query<ReportRow>(
        `INSERT INTO reports (tracking_id, type, message, has_voice, has_photo, lat, lng, phone, relay_for)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING *`,
        [id, r.type, r.message, !!r.voiceId, !!r.photoId, r.position?.lat ?? null, r.position?.lng ?? null, normalizePhone(r.phone), r.relayFor || null],
      )
      // Une pièce jointe n'est rattachée qu'une fois, et seulement si c'est bien un fichier d'habitant du bon type.
      for (const [fileId, kind] of [[r.photoId, 'image'], [r.voiceId, 'audio']] as const) {
        if (!fileId) continue
        const attached = await tx.query(
          `UPDATE files SET report_id = $1 WHERE id = $2 AND kind = $3 AND report_id IS NULL AND NOT public RETURNING id`,
          [id, fileId, kind],
        )
        if (!attached.length) throw badAttachment()
      }
      return inserted!
    })
    // L'habitant reçoit son numéro de suivi ; le reste de la fiche ne repart pas.
    return reply.code(201).send(toPublicReport(row))
  })

  // Suivi par numéro : limité pour empêcher de parcourir tous les numéros.
  app.get<{ Params: { id: string } }>('/api/reports/:id', { config: { rateLimit: { max: 30, timeWindow: '1 minute' } } }, async (req, reply) => {
    const id = req.params.id.trim().toUpperCase()
    const [row] = await db.query<ReportRow>(`SELECT * FROM reports WHERE tracking_id = $1`, [id])
    if (!row) return reply.code(404).send({ error: 'not-found' })
    return toPublicReport(row)
  })
}
