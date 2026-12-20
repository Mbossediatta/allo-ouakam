/** Espace mairie : traitement des signalements et journal. Réservé aux agents connectés. */
import type { FastifyInstance } from 'fastify'
import { z } from 'zod'
import type { Db } from '../db.js'
import { audit, requireStaff, type StaffUser } from '../auth.js'
import { SERVICES, STAFF_REPORT_SELECT, toStaffReport, type ReportRow } from '../reports.js'

type IdParams = { Params: { id: string } }

export async function adminRoutes(app: FastifyInstance, { db }: { db: Db }) {
  app.addHook('preHandler', requireStaff(db))

  app.get('/api/admin/reports', async () => {
    const rows = await db.query<ReportRow>(`${STAFF_REPORT_SELECT} ORDER BY r.created_at DESC LIMIT 2000`)
    return rows.map(toStaffReport)
  })

  /** Modifie un signalement et l'inscrit au journal, dans la même transaction. */
  const update = (staff: StaffUser, id: string, set: string, params: unknown[], action: string) =>
    db.transaction(async (tx) => {
      const [updated] = await tx.query<ReportRow>(`UPDATE reports SET ${set} WHERE tracking_id = $1 RETURNING tracking_id`, [id.toUpperCase(), ...params])
      if (!updated) return undefined
      await audit(tx, staff, action, updated.tracking_id)
      const [row] = await tx.query<ReportRow>(`${STAFF_REPORT_SELECT} WHERE r.tracking_id = $1`, [updated.tracking_id])
      return row
    })

  app.post<IdParams>('/api/admin/reports/:id/forward', async (req, reply) => {
    const parsed = z.object({ service: z.enum(SERVICES) }).safeParse(req.body)
    if (!parsed.success) return reply.code(400).send({ error: 'invalid-service' })
    const { service } = parsed.data
    const row = await update(req.staff!, req.params.id, `forwarded_at = now(), service = $2`, [service], `Signalement transmis à « ${service} »`)
    return row ? toStaffReport(row) : reply.code(404).send({ error: 'not-found' })
  })

  app.post<IdParams>('/api/admin/reports/:id/resolve', async (req, reply) => {
    const parsed = z.object({ note: z.string().trim().max(500).default('') }).safeParse(req.body ?? {})
    if (!parsed.success) return reply.code(400).send({ error: 'invalid-note' })
    // Un signalement réglé est forcément passé par un service : on renseigne la transmission si elle manque.
    const row = await update(
      req.staff!,
      req.params.id,
      `resolved_at = now(), forwarded_at = COALESCE(forwarded_at, now()), agent_note = NULLIF($2, '')`,
      [parsed.data.note],
      'Signalement marqué réglé',
    )
    return row ? toStaffReport(row) : reply.code(404).send({ error: 'not-found' })
  })

  app.post<IdParams>('/api/admin/reports/:id/reopen', async (req, reply) => {
    const row = await update(req.staff!, req.params.id, `resolved_at = NULL`, [], 'Signalement rouvert')
    return row ? toStaffReport(row) : reply.code(404).send({ error: 'not-found' })
  })

  // Suppression définitive (doublon, faux signalement…) : photos et vocaux partent avec, la trace reste au journal.
  app.delete<IdParams>('/api/admin/reports/:id', async (req, reply) => {
    const id = req.params.id.toUpperCase()
    const deleted = await db.transaction(async (tx) => {
      const [row] = await tx.query<ReportRow>(`DELETE FROM reports WHERE tracking_id = $1 RETURNING *`, [id])
      if (row) await audit(tx, req.staff!, 'Signalement supprimé', row.tracking_id)
      return row
    })
    return deleted ? { ok: true } : reply.code(404).send({ error: 'not-found' })
  })

  // Le journal ne se modifie pas : il ne fait que se lire. Les 2000 dernières actions suffisent à la recherche.
  app.get('/api/admin/audit', async () => {
    const rows = await db.query<{ at: Date | string; who: string; action: string; target: string }>(
      `SELECT at, who, action, target FROM audit ORDER BY at DESC, id DESC LIMIT 2000`,
    )
    return rows.map((r) => ({ ...r, at: new Date(r.at).toISOString() }))
  })
}
