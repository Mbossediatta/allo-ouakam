/**
 * Agent relais : ce qu'un agent fait à la place des habitants (signalements, rendez-vous),
 * sa tournée de quartier du jour, et les chiffres de ce travail pour le maire.
 * Les routes /api/relay sont ouvertes à tout agent connecté, mais chacun n'y voit que son propre travail.
 */
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify'
import { z } from 'zod'
import type { Db } from '../db.js'
import { audit, COOKIE, requireStaff, staffFromToken } from '../auth.js'
import { toStaffReport, type ReportRow } from '../reports.js'
import { parse, today } from '../validation.js'
import { toAppointment, type AppointmentRow } from './participation.js'

/** Un quartier est « oublié » s'il n'a reçu aucune tournée depuis ce nombre de jours. */
const FORGOTTEN_AFTER_DAYS = 30

const daysAgo = (n: number) => new Date(Date.now() - n * 86_400_000).toISOString().slice(0, 10)
const num = (v: unknown) => (v == null ? 0 : Number(v))

export async function relayRoutes(app: FastifyInstance, { db }: { db: Db }) {
  /** Agent connecté (mot de passe définitif), sinon réponse d'erreur. */
  const agentOf = async (req: FastifyRequest, reply: FastifyReply) => {
    const staff = await staffFromToken(db, req.cookies[COOKIE])
    if (!staff) return void reply.code(401).send({ error: 'unauthenticated' })
    if (staff.mustChangePassword) return void reply.code(403).send({ error: 'password-change-required' })
    return staff
  }

  // ---------- Le travail de l'agent ----------
  app.get('/api/relay/reports', async (req, reply) => {
    const staff = await agentOf(req, reply)
    if (!staff) return
    const rows = await db.query<ReportRow>(`SELECT * FROM reports WHERE relay_staff_id = $1 ORDER BY created_at DESC LIMIT 300`, [staff.id])
    // Ni pièces jointes ni note interne : seulement ce que l'agent a saisi, le quartier et l'avancement.
    return rows.map((r) => ({
      ...toStaffReport(r),
      agentNote: undefined,
      service: undefined,
      relayNotifiedAt: r.relay_notified_at ? new Date(r.relay_notified_at).toISOString() : undefined,
    }))
  })

  /** L'agent a prévenu l'habitant que son problème est réglé. */
  app.post<{ Params: { id: string } }>('/api/relay/reports/:id/notified', async (req, reply) => {
    const staff = await agentOf(req, reply)
    if (!staff) return
    const [row] = await db.query<ReportRow>(
      `UPDATE reports SET relay_notified_at = now()
       WHERE tracking_id = $1 AND relay_staff_id = $2 AND resolved_at IS NOT NULL AND relay_notified_at IS NULL
       RETURNING *`,
      [req.params.id.toUpperCase(), staff.id],
    )
    if (!row) return reply.code(404).send({ error: 'not-found' })
    await audit(db, staff, 'Habitant prévenu de la résolution', `${row.tracking_id} · ${row.relay_for ?? ''}`)
    return { ok: true }
  })

  app.get('/api/relay/appointments', async (req, reply) => {
    const staff = await agentOf(req, reply)
    if (!staff) return
    const rows = await db.query<AppointmentRow>(`SELECT * FROM appointments WHERE relay_staff_id = $1 ORDER BY slot_start DESC LIMIT 200`, [staff.id])
    return rows.map(toAppointment)
  })

  /** Tournée du jour : le quartier où l'agent travaille aujourd'hui (ou null). */
  app.get('/api/relay/round', async (req, reply) => {
    const staff = await agentOf(req, reply)
    if (!staff) return
    const [row] = await db.query<{ quartier_id: string }>(`SELECT quartier_id FROM relay_rounds WHERE staff_id = $1 AND day = $2`, [staff.id, today()])
    return { day: today(), quartierId: row?.quartier_id ?? null }
  })

  app.put('/api/relay/round', async (req, reply) => {
    const staff = await agentOf(req, reply)
    if (!staff) return
    const body = parse(z.object({ quartierId: z.string().min(1) }), req.body, reply)
    if (!body) return
    const [q] = await db.query<{ name: string }>(`SELECT name FROM quartiers WHERE id = $1`, [body.quartierId])
    if (!q) return reply.code(400).send({ error: 'unknown-quartier' })
    await db.query(
      `INSERT INTO relay_rounds (staff_id, day, quartier_id) VALUES ($1, $2, $3)
       ON CONFLICT (staff_id, day) DO UPDATE SET quartier_id = EXCLUDED.quartier_id`,
      [staff.id, today(), body.quartierId],
    )
    await audit(db, staff, 'Tournée de quartier', `${today()} · ${q.name}`)
    return { day: today(), quartierId: body.quartierId }
  })

  // ---------- Pour le maire : module « signalements » (consultation) ----------
  await app.register(async (admin) => {
    admin.addHook('preHandler', requireStaff(db))

    admin.get('/api/admin/relay-stats', async () => {
      const since = daysAgo(FORGOTTEN_AFTER_DAYS)
      const [totals] = await db.query<Record<string, unknown>>(
        `SELECT
           (SELECT count(*) FROM reports WHERE relay_staff_id IS NOT NULL) AS reports,
           (SELECT count(*) FROM reports WHERE relay_staff_id IS NOT NULL AND resolved_at IS NOT NULL) AS resolved,
           (SELECT avg(extract(epoch FROM resolved_at - created_at)) / 86400 FROM reports WHERE relay_staff_id IS NOT NULL AND resolved_at IS NOT NULL) AS avg_days,
           (SELECT count(*) FROM appointments WHERE relay_staff_id IS NOT NULL) AS appointments,
           (SELECT count(DISTINCT phone) FROM (
              SELECT phone FROM reports WHERE relay_staff_id IS NOT NULL
              UNION SELECT phone FROM appointments WHERE relay_staff_id IS NOT NULL) p) AS residents`,
      )
      const quartiers = await db.query<Record<string, unknown>>(
        `SELECT q.id, q.name,
           (SELECT count(DISTINCT day) FROM relay_rounds r WHERE r.quartier_id = q.id AND r.day >= $1) AS round_days,
           (SELECT max(day) FROM relay_rounds r WHERE r.quartier_id = q.id) AS last_round,
           (SELECT count(*) FROM reports x WHERE x.quartier_id = q.id AND x.relay_staff_id IS NOT NULL) AS reports,
           (SELECT count(*) FROM reports x WHERE x.quartier_id = q.id AND x.relay_staff_id IS NOT NULL AND x.resolved_at IS NOT NULL) AS resolved,
           (SELECT avg(extract(epoch FROM resolved_at - created_at)) / 86400 FROM reports x
              WHERE x.quartier_id = q.id AND x.relay_staff_id IS NOT NULL AND x.resolved_at IS NOT NULL) AS avg_days
         FROM quartiers q ORDER BY q.name`,
        [since],
      )
      const agents = await db.query<Record<string, unknown>>(
        `SELECT s.id, s.name, s.active,
           (SELECT count(*) FROM reports x WHERE x.relay_staff_id = s.id) AS reports,
           (SELECT count(*) FROM reports x WHERE x.relay_staff_id = s.id AND x.resolved_at IS NOT NULL) AS resolved,
           (SELECT count(*) FROM appointments a WHERE a.relay_staff_id = s.id) AS appointments,
           (SELECT quartier_id FROM relay_rounds r WHERE r.staff_id = s.id AND r.day = $1) AS today_quartier
         FROM staff s
         WHERE s.role = 'Agent relais'
            OR EXISTS (SELECT 1 FROM reports x WHERE x.relay_staff_id = s.id)
            OR EXISTS (SELECT 1 FROM appointments a WHERE a.relay_staff_id = s.id)
         ORDER BY s.name`,
        [today()],
      )
      return {
        forgottenAfterDays: FORGOTTEN_AFTER_DAYS,
        totals: {
          residents: num(totals!.residents),
          reports: num(totals!.reports),
          resolved: num(totals!.resolved),
          avgDays: totals!.avg_days == null ? null : Number(totals!.avg_days),
          appointments: num(totals!.appointments),
        },
        quartiers: quartiers.map((q) => ({
          quartierId: q.id as string,
          name: q.name as string,
          roundDays: num(q.round_days),
          lastRound: (q.last_round as string | null) ?? null,
          reports: num(q.reports),
          resolved: num(q.resolved),
          avgDays: q.avg_days == null ? null : Number(q.avg_days),
        })),
        agents: agents.map((a) => ({
          id: String(a.id),
          name: a.name as string,
          active: a.active as boolean,
          reports: num(a.reports),
          resolved: num(a.resolved),
          appointments: num(a.appointments),
          todayQuartierId: (a.today_quartier as string | null) ?? null,
        })),
      }
    })
  })
}
