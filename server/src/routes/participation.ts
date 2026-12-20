/**
 * Rendez-vous avec le maire, agenda, budget participatif et consultation.
 * Les habitants déposent (demande, vote, priorités) ; la mairie suit et décide.
 */
import type { FastifyInstance, FastifyRequest } from 'fastify'
import { randomInt } from 'node:crypto'
import { z } from 'zod'
import type { Db } from '../db.js'
import { audit, COOKIE, isValidPhone, normalizePhone, requireStaff, staffFromToken } from '../auth.js'
import { day, iso, localized, parse, today } from '../validation.js'

// ---------- Agenda du maire ----------
/** Règle des permanences : jours ouvrés, 9 h, 10 h, 11 h et 15 h (Dakar = UTC, pas d'heure d'été). */
const SLOT_HOURS = [9, 10, 11, 15]
const SLOT_DAYS = 10
function upcomingSlots(now = new Date()): string[] {
  const out: string[] = []
  const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()))
  for (let added = 0; added < SLOT_DAYS; ) {
    d.setUTCDate(d.getUTCDate() + 1)
    const dow = d.getUTCDay()
    if (dow === 0 || dow === 6) continue
    added++
    for (const h of SLOT_HOURS) out.push(new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), h)).toISOString())
  }
  return out
}

async function slotState(db: Db) {
  const slots = upcomingSlots()
  const blocked = new Set((await db.query<{ slot_start: Date | string }>(`SELECT slot_start FROM slot_blocks`)).map((r) => iso(r.slot_start)))
  const booked = new Set(
    (await db.query<{ slot_start: Date | string }>(`SELECT slot_start FROM appointments WHERE status <> 'declined'`)).map((r) => iso(r.slot_start)),
  )
  return slots.map((s) => ({ id: s, start: s, blocked: blocked.has(s), booked: booked.has(s), available: !blocked.has(s) && !booked.has(s) }))
}

export type AppointmentRow = { reference: string; subject: string; name: string; phone: string; slot_start: Date | string; status: string; created_at: Date | string }
export const toAppointment = (a: AppointmentRow) => ({
  reference: a.reference,
  subject: a.subject,
  name: a.name,
  phone: a.phone,
  slotId: iso(a.slot_start),
  createdAt: iso(a.created_at),
  status: a.status,
})

// ---------- Budget participatif ----------
type CampaignRow = { quartier_id: string; envelope: string; ends_at: string | null }
const toCampaign = (c: CampaignRow) => ({ quartierId: c.quartier_id, envelope: Number(c.envelope), endsAt: c.ends_at ?? '' })
type ProjectRow = { id: number; quartier_id: string; title: { fr: string; wo: string }; description: { fr: string; wo: string }; cost: string; votes: number }
const toProject = (p: ProjectRow) => ({ id: String(p.id), quartierId: p.quartier_id, title: p.title, description: p.description, cost: Number(p.cost), votes: Number(p.votes) })
const PROJECTS_WITH_VOTES = `SELECT p.*, (SELECT count(*)::int FROM budget_votes v WHERE v.project_id = p.id) AS votes FROM budget_projects p`

/** Chaque quartier a sa campagne ; une campagne non configurée a une enveloppe de 0 et pas de date. */
async function campaigns(db: Pick<Db, 'query'>) {
  return (
    await db.query<CampaignRow>(
      `SELECT q.id AS quartier_id, COALESCE(c.envelope, 0) AS envelope, c.ends_at
       FROM quartiers q LEFT JOIN budget_campaigns c ON c.quartier_id = q.id ORDER BY q.name`,
    )
  ).map(toCampaign)
}

// ---------- Consultation ----------
/** Mêmes identifiants que la liste des priorités affichée sur le portail. */
export const PRIORITY_IDS = ['proprete', 'eclairage', 'routes', 'eau', 'sante', 'ecoles', 'emploi', 'securite', 'sport'] as const

async function consultationTotals(db: Db, quartierId?: string) {
  const rows = await db.query<{ quartier_id: string; priority: string; n: number }>(
    `SELECT quartier_id, p AS priority, count(*)::int AS n
     FROM consultation_responses, unnest(priorities) AS p
     ${quartierId ? 'WHERE quartier_id = $1' : ''}
     GROUP BY quartier_id, p`,
    quartierId ? [quartierId] : [],
  )
  const byQuartier: Record<string, Record<string, number>> = {}
  for (const r of rows) (byQuartier[r.quartier_id] ??= {})[r.priority] = r.n
  return byQuartier
}

const STATUS_ACTION = { confirmed: 'Rendez-vous confirmé', declined: 'Rendez-vous refusé', pending: 'Rendez-vous remis en attente' }

export async function participationRoutes(app: FastifyInstance, { db }: { db: Db }) {
  const quartierExists = async (id: string) => (await db.query(`SELECT 1 FROM quartiers WHERE id = $1`, [id])).length > 0

  // ---------- Portail ----------
  app.get('/api/slots', async () => (await slotState(db)).map(({ id, start, available }) => ({ id, start, available })))

  // Un agent connecté (agent relais) prend des rendez-vous pour plusieurs habitants : limite plus large.
  const appointmentLimit = async (req: FastifyRequest) => ((await staffFromToken(db, req.cookies[COOKIE])) ? 60 : 5)
  app.post('/api/appointments', { config: { rateLimit: { max: appointmentLimit, timeWindow: '1 hour' } } }, async (req, reply) => {
    const a = parse(
      z.object({
        subject: z.string().trim().min(3).max(300),
        name: z.string().trim().min(2).max(80),
        phone: z.string().refine(isValidPhone, 'invalid-phone'),
        slotId: z.string(),
        /** Rendez-vous pris par un agent pour un habitant : réservé aux agents connectés. */
        relay: z.boolean().optional(),
      }),
      req.body,
      reply,
    )
    if (!a) return
    const agent = a.relay ? await staffFromToken(db, req.cookies[COOKIE]) : null
    if (a.relay && (!agent || agent.mustChangePassword)) return reply.code(403).send({ error: 'relay-staff-only' })
    const slot = (await slotState(db)).find((s) => s.id === a.slotId)
    if (!slot) return reply.code(400).send({ error: 'unknown-slot' })
    if (!slot.available) return reply.code(409).send({ error: 'slot-taken' })
    try {
      const [row] = await db.query<AppointmentRow>(
        `INSERT INTO appointments (reference, subject, name, phone, slot_start, relay_staff_id) VALUES ($1, $2, $3, $4, $5, $6) RETURNING *`,
        [`RDV-${randomInt(10000, 100000)}`, a.subject, a.name, normalizePhone(a.phone), slot.start, agent?.id ?? null],
      )
      if (agent) await audit(db, agent, 'Rendez-vous pris pour un habitant', `${row!.reference} · ${a.name}`)
      return reply.code(201).send(toAppointment(row!))
    } catch (e) {
      // Deux demandes simultanées sur le même créneau : l'index unique tranche.
      if ((e as { code?: string }).code === '23505') return reply.code(409).send({ error: 'slot-taken' })
      throw e
    }
  })

  app.get<{ Params: { quartierId: string } }>('/api/budget/:quartierId', async (req, reply) => {
    const campaign = (await campaigns(db)).find((c) => c.quartierId === req.params.quartierId)
    if (!campaign) return reply.code(404).send({ error: 'not-found' })
    const projects = (await db.query<ProjectRow>(`${PROJECTS_WITH_VOTES} WHERE p.quartier_id = $1 ORDER BY p.id`, [campaign.quartierId])).map(toProject)
    return { campaign, projects }
  })

  // ⚠ Le numéro n'est pas encore vérifié par SMS : un vote par numéro, pas encore un vote par personne.
  app.post('/api/budget/votes', { config: { rateLimit: { max: 10, timeWindow: '1 hour' } } }, async (req, reply) => {
    const v = parse(z.object({ phone: z.string().refine(isValidPhone, 'invalid-phone'), projectId: z.string() }), req.body, reply)
    if (!v) return
    const [project] = await db.query<{ id: number; quartier_id: string; ends_at: string | null }>(
      `SELECT p.id, p.quartier_id, c.ends_at FROM budget_projects p LEFT JOIN budget_campaigns c ON c.quartier_id = p.quartier_id WHERE p.id = $1`,
      [Number(v.projectId) || 0],
    )
    if (!project) return reply.code(404).send({ error: 'not-found' })
    if (!project.ends_at || project.ends_at < today()) return reply.code(409).send({ error: 'vote-closed' })
    const inserted = await db.query(
      `INSERT INTO budget_votes (phone, quartier_id, project_id) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING RETURNING 1`,
      [normalizePhone(v.phone), project.quartier_id, project.id],
    )
    if (!inserted.length) return reply.code(409).send({ error: 'already-voted' })
    return { ok: true }
  })

  // Le numéro voyage dans le corps (jamais dans l'adresse, qui finit dans les journaux) et les essais sont
  // limités : on ne peut pas passer des numéros en revue pour savoir qui a voté pour quoi.
  // ⚠ Tant que le numéro n'est pas vérifié par SMS, quelqu'un qui connaît un numéro voit encore son vote.
  app.post('/api/budget/my-votes', { config: { rateLimit: { max: 20, timeWindow: '1 hour' } } }, async (req, reply) => {
    const v = parse(z.object({ phone: z.string().refine(isValidPhone, 'invalid-phone') }), req.body, reply)
    if (!v) return
    const rows = await db.query<ProjectRow>(
      `${PROJECTS_WITH_VOTES} WHERE p.id IN (SELECT project_id FROM budget_votes WHERE phone = $1)`,
      [normalizePhone(v.phone)],
    )
    return rows.map(toProject)
  })

  app.get<{ Params: { quartierId: string } }>('/api/consultation/:quartierId', async (req, reply) => {
    if (!(await quartierExists(req.params.quartierId))) return reply.code(404).send({ error: 'not-found' })
    const totals = (await consultationTotals(db, req.params.quartierId))[req.params.quartierId] ?? {}
    return { quartierId: req.params.quartierId, totals }
  })

  app.post('/api/consultation', { config: { rateLimit: { max: 5, timeWindow: '1 hour' } } }, async (req, reply) => {
    const c = parse(
      z.object({ quartierId: z.string(), priorities: z.array(z.enum(PRIORITY_IDS)).min(1).max(3).refine((p) => new Set(p).size === p.length) }),
      req.body,
      reply,
    )
    if (!c) return
    if (!(await quartierExists(c.quartierId))) return reply.code(404).send({ error: 'not-found' })
    await db.query(`INSERT INTO consultation_responses (quartier_id, priorities) VALUES ($1, $2)`, [c.quartierId, c.priorities])
    return reply.code(201).send({ ok: true })
  })

  // ---------- Espace mairie ----------
  await app.register(async (admin) => {
    admin.addHook('preHandler', requireStaff(db))

    admin.get('/api/admin/appointments', async () =>
      (await db.query<AppointmentRow>(`SELECT * FROM appointments ORDER BY created_at DESC LIMIT 1000`)).map(toAppointment),
    )
    admin.post<{ Params: { reference: string } }>('/api/admin/appointments/:reference/status', async (req, reply) => {
      const s = parse(z.object({ status: z.enum(['pending', 'confirmed', 'declined']) }), req.body, reply)
      if (!s) return
      try {
        const [row] = await db.query<AppointmentRow>(`UPDATE appointments SET status = $2 WHERE reference = $1 RETURNING *`, [req.params.reference, s.status])
        if (!row) return reply.code(404).send({ error: 'not-found' })
        await audit(db, req.staff!, STATUS_ACTION[s.status], row.reference)
        return toAppointment(row)
      } catch (e) {
        // Remettre en attente une demande refusée dont le créneau a été repris entre-temps.
        if ((e as { code?: string }).code === '23505') return reply.code(409).send({ error: 'slot-taken' })
        throw e
      }
    })

    admin.delete<{ Params: { reference: string } }>('/api/admin/appointments/:reference', async (req, reply) => {
      const [row] = await db.query<AppointmentRow>(`DELETE FROM appointments WHERE reference = $1 RETURNING *`, [req.params.reference])
      if (!row) return reply.code(404).send({ error: 'not-found' })
      await audit(db, req.staff!, 'Rendez-vous supprimé', `${row.reference} · ${row.name}`)
      return { ok: true }
    })

    admin.get('/api/admin/slots', async () => slotState(db))
    admin.post('/api/admin/slots/toggle', async (req, reply) => {
      const s = parse(z.object({ id: z.string() }), req.body, reply)
      if (!s) return
      if (!upcomingSlots().includes(s.id)) return reply.code(400).send({ error: 'unknown-slot' })
      const removed = await db.query(`DELETE FROM slot_blocks WHERE slot_start = $1 RETURNING 1`, [s.id])
      if (!removed.length) await db.query(`INSERT INTO slot_blocks (slot_start) VALUES ($1)`, [s.id])
      const label = new Date(s.id).toLocaleString('fr', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Africa/Dakar' })
      await audit(db, req.staff!, removed.length ? 'Créneau rouvert' : 'Créneau bloqué', label)
      return { blocked: !removed.length }
    })

    admin.get('/api/admin/budget', async () => ({
      campaigns: await campaigns(db),
      projects: (await db.query<ProjectRow>(`${PROJECTS_WITH_VOTES} ORDER BY p.id`)).map(toProject),
    }))
    admin.put('/api/admin/budget/campaigns', async (req, reply) => {
      const c = parse(z.object({ quartierId: z.string(), envelope: z.number().int().min(0).max(1e13), endsAt: day }), req.body, reply)
      if (!c) return
      if (!(await quartierExists(c.quartierId))) return reply.code(404).send({ error: 'not-found' })
      await db.query(
        `INSERT INTO budget_campaigns (quartier_id, envelope, ends_at) VALUES ($1, $2, $3)
         ON CONFLICT (quartier_id) DO UPDATE SET envelope = EXCLUDED.envelope, ends_at = EXCLUDED.ends_at`,
        [c.quartierId, c.envelope, c.endsAt],
      )
      await audit(db, req.staff!, 'Campagne de budget modifiée', c.quartierId)
      return { ok: true }
    })
    const projectInput = z.object({ title: localized(120), description: localized(400), cost: z.number().int().min(0).max(1e13) })
    admin.post('/api/admin/budget/projects', async (req, reply) => {
      const p = parse(projectInput.extend({ quartierId: z.string() }), req.body, reply)
      if (!p) return
      if (!(await quartierExists(p.quartierId))) return reply.code(404).send({ error: 'not-found' })
      await db.query(`INSERT INTO budget_projects (quartier_id, title, description, cost) VALUES ($1, $2, $3, $4)`, [p.quartierId, p.title, p.description, p.cost])
      await audit(db, req.staff!, 'Projet de budget ajouté', p.title.fr)
      return reply.code(201).send({ ok: true })
    })
    admin.put<{ Params: { id: string } }>('/api/admin/budget/projects/:id', async (req, reply) => {
      const p = parse(projectInput, req.body, reply)
      if (!p) return
      const updated = await db.query(`UPDATE budget_projects SET title = $2, description = $3, cost = $4 WHERE id = $1 RETURNING 1`, [
        Number(req.params.id) || 0, p.title, p.description, p.cost,
      ])
      if (!updated.length) return reply.code(404).send({ error: 'not-found' })
      await audit(db, req.staff!, 'Projet de budget modifié', p.title.fr)
      return { ok: true }
    })
    admin.delete<{ Params: { id: string } }>('/api/admin/budget/projects/:id', async (req, reply) => {
      const id = Number(req.params.id) || 0
      const [p] = await db.query<ProjectRow>(`${PROJECTS_WITH_VOTES} WHERE p.id = $1`, [id])
      if (!p) return reply.code(404).send({ error: 'not-found' })
      // Un projet qui a reçu des votes ne disparaît pas : ce serait effacer des voix.
      if (Number(p.votes) > 0) return reply.code(409).send({ error: 'has-votes' })
      await db.query(`DELETE FROM budget_projects WHERE id = $1`, [id])
      await audit(db, req.staff!, 'Projet de budget retiré', p.title.fr)
      return { ok: true }
    })

    admin.get('/api/admin/consultation', async () => {
      const totals = await consultationTotals(db)
      const quartiers = await db.query<{ id: string }>(`SELECT id FROM quartiers ORDER BY name`)
      return quartiers.map((q) => ({ quartierId: q.id, totals: totals[q.id] ?? {} }))
    })
  })
}
