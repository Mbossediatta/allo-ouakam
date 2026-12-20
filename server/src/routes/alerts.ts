/**
 * Alertes aux habitants : coupure d'eau ou d'électricité, nettoyage, sécurité…
 * Le portail affiche en bandeau les alertes dont le dernier jour n'est pas passé, les urgentes d'abord.
 */
import type { FastifyInstance } from 'fastify'
import { z } from 'zod'
import type { Db } from '../db.js'
import { audit, requireStaff } from '../auth.js'
import { day, iso, localized, parse, today } from '../validation.js'

export const ALERT_LEVELS = ['info', 'urgent'] as const

type AlertRow = { id: number; level: string; message: { fr: string; wo: string }; ends_on: string; created_at: Date | string }
const toAlert = (a: AlertRow) => ({ id: String(a.id), level: a.level, message: a.message, endsOn: a.ends_on, createdAt: iso(a.created_at), active: a.ends_on >= today() })

const alertInput = z.object({ level: z.enum(ALERT_LEVELS), message: localized(200), endsOn: day })

export async function alertsRoutes(app: FastifyInstance, { db }: { db: Db }) {
  app.get('/api/alerts', async () =>
    (
      await db.query<AlertRow>(`SELECT * FROM alerts WHERE ends_on >= $1 ORDER BY (level = 'urgent') DESC, created_at DESC LIMIT 5`, [today()])
    ).map(toAlert),
  )

  await app.register(async (admin) => {
    admin.addHook('preHandler', requireStaff(db))
    admin.get('/api/admin/alerts', async () => (await db.query<AlertRow>(`SELECT * FROM alerts ORDER BY created_at DESC LIMIT 100`)).map(toAlert))
    admin.post('/api/admin/alerts', async (req, reply) => {
      const a = parse(alertInput, req.body, reply)
      if (!a) return
      const [row] = await db.query<AlertRow>(`INSERT INTO alerts (level, message, ends_on) VALUES ($1, $2, $3) RETURNING *`, [a.level, a.message, a.endsOn])
      await audit(db, req.staff!, a.level === 'urgent' ? 'Alerte urgente publiée' : 'Alerte publiée', a.message.fr)
      return reply.code(201).send(toAlert(row!))
    })
    admin.put<{ Params: { id: string } }>('/api/admin/alerts/:id', async (req, reply) => {
      const a = parse(alertInput, req.body, reply)
      if (!a) return
      const [row] = await db.query<AlertRow>(`UPDATE alerts SET level = $2, message = $3, ends_on = $4 WHERE id = $1 RETURNING *`, [
        Number(req.params.id) || 0,
        a.level,
        a.message,
        a.endsOn,
      ])
      if (!row) return reply.code(404).send({ error: 'not-found' })
      await audit(db, req.staff!, 'Alerte modifiée', a.message.fr)
      return toAlert(row)
    })
    admin.delete<{ Params: { id: string } }>('/api/admin/alerts/:id', async (req, reply) => {
      const [row] = await db.query<AlertRow>(`DELETE FROM alerts WHERE id = $1 RETURNING *`, [Number(req.params.id) || 0])
      if (!row) return reply.code(404).send({ error: 'not-found' })
      await audit(db, req.staff!, 'Alerte retirée', row.message.fr)
      return { ok: true }
    })
  })
}
