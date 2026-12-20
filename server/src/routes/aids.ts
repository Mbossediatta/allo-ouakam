/**
 * Aides et financements.
 * - La mairie publie un dispositif (aide Tabaski, fonds pour les jeunes…) avec sa date limite et les pièces à fournir.
 * - Un habitant dépose son dossier pour un dispositif ouvert, ou une demande libre de financement (projet, association…).
 * - Les agents du module « aides » étudient chaque dossier et donnent une réponse, que l'habitant lit dans « Mon espace ».
 * Les dossiers disent la situation des familles : ni le message, ni les pièces jointes ne repartent vers le portail.
 */
import type { FastifyInstance, FastifyRequest } from 'fastify'
import { randomInt } from 'node:crypto'
import { z } from 'zod'
import type { Db } from '../db.js'
import { audit, COOKIE, isValidPhone, normalizePhone, requireStaff, staffFromToken } from '../auth.js'
import { fileUrl } from '../files.js'
import { day, iso, localized, parse, today } from '../validation.js'

export const PROGRAM_KINDS = ['aide', 'financement'] as const
/** Demande libre (sans dispositif) : ce pour quoi l'habitant demande un financement. */
export const REQUEST_CATEGORIES = ['projet', 'association', 'social', 'autre'] as const
/** delivered : aide remise au bénéficiaire (après acceptation). */
export const AID_STATUSES = ['received', 'review', 'accepted', 'refused', 'delivered'] as const
type AidStatus = (typeof AID_STATUSES)[number]

const FILE_ID = /^[A-Za-z0-9_-]{24}$/
const MAX_PHOTOS = 3
const MAX_AMOUNT = 1e11

type Localized = { fr: string; wo: string }
type ProgramRow = {
  id: number
  kind: string
  title: Localized
  description: Localized
  documents: Localized
  amount: string | null
  deadline: string
  closed: boolean
  created_at: Date | string
  /** Compteurs (espace mairie seulement). */
  total?: number
  pending?: number
  accepted?: number
}
const isOpen = (p: Pick<ProgramRow, 'closed' | 'deadline'>) => !p.closed && p.deadline >= today()
const toProgram = (p: ProgramRow) => ({
  id: String(p.id),
  kind: p.kind,
  title: p.title,
  description: p.description,
  documents: p.documents,
  amount: p.amount == null ? undefined : Number(p.amount),
  deadline: p.deadline,
  open: isOpen(p),
})
const toStaffProgram = (p: ProgramRow) => ({
  ...toProgram(p),
  closed: p.closed,
  createdAt: iso(p.created_at),
  counts: { total: Number(p.total ?? 0), pending: Number(p.pending ?? 0), accepted: Number(p.accepted ?? 0) },
})
const PROGRAMS_WITH_COUNTS = `SELECT p.*,
  (SELECT count(*)::int FROM aid_requests r WHERE r.program_id = p.id) AS total,
  (SELECT count(*)::int FROM aid_requests r WHERE r.program_id = p.id AND r.status IN ('received', 'review')) AS pending,
  (SELECT count(*)::int FROM aid_requests r WHERE r.program_id = p.id AND r.status IN ('accepted', 'delivered')) AS accepted
  FROM aid_programs p`

type RequestRow = {
  reference: string
  program_id: number | null
  category: string | null
  project_title: string | null
  amount: string | null
  name: string
  phone: string
  quartier_id: string | null
  message: string
  status: AidStatus
  answer: string | null
  relay_staff_id: number | null
  created_at: Date | string
  decided_at: Date | string | null
  program_title?: Localized | null
  photo_files?: string[] | null
  voice_file?: string | null
}
const REQUESTS = `SELECT r.*, p.title AS program_title,
  (SELECT array_agg(f.id ORDER BY f.created_at) FROM files f WHERE f.aid_request_id = r.reference AND f.kind = 'image') AS photo_files,
  (SELECT f.id FROM files f WHERE f.aid_request_id = r.reference AND f.kind = 'audio' LIMIT 1) AS voice_file
  FROM aid_requests r LEFT JOIN aid_programs p ON p.id = r.program_id`

/** Vue de l'habitant (« Mon espace ») : l'état et la réponse de la mairie, rien de ce qu'il a confié. */
const toPublicRequest = (r: RequestRow) => ({
  reference: r.reference,
  programId: r.program_id == null ? undefined : String(r.program_id),
  programTitle: r.program_title ?? undefined,
  category: r.category ?? undefined,
  projectTitle: r.project_title ?? undefined,
  status: r.status,
  answer: r.answer ?? undefined,
  createdAt: iso(r.created_at),
  decidedAt: r.decided_at ? iso(r.decided_at) : undefined,
})
/** Vue complète, pour les agents du module. */
const toStaffRequest = (r: RequestRow) => ({
  ...toPublicRequest(r),
  amount: r.amount == null ? undefined : Number(r.amount),
  name: r.name,
  phone: r.phone,
  quartierId: r.quartier_id ?? undefined,
  message: r.message,
  relay: r.relay_staff_id != null,
  photoUrls: (r.photo_files ?? []).map(fileUrl),
  voiceUrl: r.voice_file ? fileUrl(r.voice_file) : undefined,
})

/** AIDE-AAAA-NNNNN, tiré au hasard. */
async function newReference(db: Pick<Db, 'query'>) {
  const year = new Date().getFullYear()
  for (let i = 0; i < 20; i++) {
    const ref = `AIDE-${year}-${randomInt(10000, 100000)}`
    if (!(await db.query(`SELECT 1 FROM aid_requests WHERE reference = $1`, [ref])).length) return ref
  }
  throw new Error('reference-exhausted')
}

const requestInput = z
  .object({
    /** Dossier pour un dispositif publié ; absent : demande libre de financement. */
    programId: z.string().optional(),
    category: z.enum(REQUEST_CATEGORIES).optional(),
    projectTitle: z.string().trim().max(120).optional(),
    amount: z.number().int().min(1).max(MAX_AMOUNT).optional(),
    name: z.string().trim().min(2).max(80),
    phone: z.string().refine(isValidPhone, 'invalid-phone'),
    quartierId: z.string().min(1),
    message: z.string().trim().max(1500).default(''),
    /** Pièces jointes déjà envoyées par POST /api/uploads. */
    photoIds: z.array(z.string().regex(FILE_ID)).max(MAX_PHOTOS).default([]),
    voiceId: z.string().regex(FILE_ID).optional(),
    /** Dossier déposé par un agent pour un habitant : réservé aux agents connectés. */
    relay: z.boolean().optional(),
  })
  .refine((r) => r.programId || (r.category && r.projectTitle && r.projectTitle.length >= 3 && r.amount), { message: 'free-request-incomplete' })
  .refine((r) => r.programId || r.message.length > 0 || r.voiceId, { message: 'empty-request' })
  .refine((r) => new Set(r.photoIds).size === r.photoIds.length, { message: 'duplicate-photo' })

const programInput = z.object({
  kind: z.enum(PROGRAM_KINDS),
  title: localized(120),
  description: localized(1200),
  documents: localized(600).default({ fr: '', wo: '' }),
  amount: z.number().int().min(1).max(MAX_AMOUNT).nullable().optional(),
  deadline: day,
})

const STATUS_ACTION: Record<AidStatus, string> = {
  received: 'Dossier d’aide remis à l’étude',
  review: 'Dossier d’aide mis à l’étude',
  accepted: 'Dossier d’aide accepté',
  refused: 'Dossier d’aide non retenu',
  delivered: 'Aide remise au bénéficiaire',
}

const fail = (statusCode: number, code: string) => Object.assign(new Error(code), { statusCode, code })

export async function aidsRoutes(app: FastifyInstance, { db }: { db: Db }) {
  // ---------- Portail ----------
  app.get('/api/aids', async () =>
    (await db.query<ProgramRow>(`SELECT * FROM aid_programs WHERE NOT closed AND deadline >= $1 ORDER BY deadline, id`, [today()])).map(toProgram),
  )

  // Un agent connecté (accueil, agent relais) dépose des dossiers pour plusieurs habitants : limite plus large.
  const requestLimit = async (req: FastifyRequest) => ((await staffFromToken(db, req.cookies[COOKIE])) ? 100 : 5)
  app.post('/api/aids/requests', { config: { rateLimit: { max: requestLimit, timeWindow: '1 hour' } } }, async (req, reply) => {
    const r = parse(requestInput, req.body, reply)
    if (!r) return
    const agent = r.relay ? await staffFromToken(db, req.cookies[COOKIE]) : null
    if (r.relay && (!agent || agent.mustChangePassword)) return reply.code(403).send({ error: 'relay-staff-only' })
    if (!(await db.query(`SELECT 1 FROM quartiers WHERE id = $1`, [r.quartierId])).length) return reply.code(400).send({ error: 'unknown-quartier' })

    let program: ProgramRow | undefined
    if (r.programId) {
      ;[program] = await db.query<ProgramRow>(`SELECT * FROM aid_programs WHERE id = $1`, [Number(r.programId) || 0])
      if (!program) return reply.code(404).send({ error: 'not-found' })
      if (!isOpen(program)) return reply.code(409).send({ error: 'program-closed' })
    }

    try {
      const row = await db.transaction(async (tx) => {
        const ref = await newReference(tx)
        await tx.query(
          `INSERT INTO aid_requests (reference, program_id, category, project_title, amount, name, phone, quartier_id, message, relay_staff_id)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
          [
            ref,
            program?.id ?? null,
            program ? null : r.category,
            program ? null : r.projectTitle,
            program ? null : r.amount,
            r.name,
            normalizePhone(r.phone),
            r.quartierId,
            r.message,
            agent?.id ?? null,
          ],
        )
        // Une pièce jointe n'est rattachée qu'une fois, et seulement si c'est bien un fichier d'habitant du bon type.
        const attachments = [...r.photoIds.map((id) => [id, 'image'] as const), ...(r.voiceId ? [[r.voiceId, 'audio'] as const] : [])]
        for (const [fileId, kind] of attachments) {
          const attached = await tx.query(
            `UPDATE files SET aid_request_id = $1
             WHERE id = $2 AND kind = $3 AND report_id IS NULL AND aid_request_id IS NULL AND NOT public RETURNING id`,
            [ref, fileId, kind],
          )
          if (!attached.length) throw fail(400, 'invalid-attachment')
        }
        if (agent) await audit(tx, agent, 'Dossier d’aide déposé pour un habitant', `${ref} · ${r.name}`)
        const [created] = await tx.query<RequestRow>(`${REQUESTS} WHERE r.reference = $1`, [ref])
        return created!
      })
      return reply.code(201).send(toPublicRequest(row))
    } catch (e) {
      // Un seul dossier par numéro et par dispositif : l'index unique tranche, même pour deux envois simultanés.
      if ((e as { code?: string }).code === '23505') return reply.code(409).send({ error: 'already-applied' })
      throw e
    }
  })

  // « Mon espace » : mêmes protections que les signalements (numéro dans le corps, essais limités).
  // ⚠ Tant que le numéro n'est pas vérifié par SMS, quelqu'un qui connaît un numéro voit l'état de ses dossiers.
  app.post('/api/aids/mine', { config: { rateLimit: { max: 20, timeWindow: '1 hour' } } }, async (req, reply) => {
    const v = parse(z.object({ phone: z.string().refine(isValidPhone, 'invalid-phone') }), req.body, reply, 'invalid-phone')
    if (!v) return
    const rows = await db.query<RequestRow>(`${REQUESTS} WHERE r.phone = $1 ORDER BY r.created_at DESC LIMIT 50`, [normalizePhone(v.phone)])
    return rows.map(toPublicRequest)
  })

  // ---------- Espace mairie ----------
  await app.register(async (admin) => {
    admin.addHook('preHandler', requireStaff(db))

    admin.get('/api/admin/aids/programs', async () =>
      (await db.query<ProgramRow>(`${PROGRAMS_WITH_COUNTS} ORDER BY p.created_at DESC`)).map(toStaffProgram),
    )
    admin.post('/api/admin/aids/programs', async (req, reply) => {
      const p = parse(programInput, req.body, reply)
      if (!p) return
      const [row] = await db.query<ProgramRow>(
        `INSERT INTO aid_programs (kind, title, description, documents, amount, deadline) VALUES ($1, $2, $3, $4, $5, $6) RETURNING *`,
        [p.kind, p.title, p.description, p.documents, p.amount ?? null, p.deadline],
      )
      await audit(db, req.staff!, 'Aide publiée', p.title.fr)
      return reply.code(201).send(toStaffProgram(row!))
    })
    admin.put<{ Params: { id: string } }>('/api/admin/aids/programs/:id', async (req, reply) => {
      const p = parse(programInput, req.body, reply)
      if (!p) return
      const [row] = await db.query<ProgramRow>(
        `UPDATE aid_programs SET kind = $2, title = $3, description = $4, documents = $5, amount = $6, deadline = $7 WHERE id = $1 RETURNING *`,
        [Number(req.params.id) || 0, p.kind, p.title, p.description, p.documents, p.amount ?? null, p.deadline],
      )
      if (!row) return reply.code(404).send({ error: 'not-found' })
      await audit(db, req.staff!, 'Aide modifiée', p.title.fr)
      return toStaffProgram(row)
    })
    admin.post<{ Params: { id: string } }>('/api/admin/aids/programs/:id/closed', async (req, reply) => {
      const c = parse(z.object({ closed: z.boolean() }), req.body, reply)
      if (!c) return
      const [row] = await db.query<ProgramRow>(`UPDATE aid_programs SET closed = $2 WHERE id = $1 RETURNING *`, [Number(req.params.id) || 0, c.closed])
      if (!row) return reply.code(404).send({ error: 'not-found' })
      await audit(db, req.staff!, c.closed ? 'Dépôt des dossiers fermé' : 'Dépôt des dossiers rouvert', row.title.fr)
      return toStaffProgram(row)
    })
    admin.delete<{ Params: { id: string } }>('/api/admin/aids/programs/:id', async (req, reply) => {
      const id = Number(req.params.id) || 0
      const [p] = await db.query<ProgramRow>(`${PROGRAMS_WITH_COUNTS} WHERE p.id = $1`, [id])
      if (!p) return reply.code(404).send({ error: 'not-found' })
      // Une aide qui a reçu des dossiers ne disparaît pas : ce serait effacer des demandes d'habitants. On la ferme.
      if (Number(p.total) > 0) return reply.code(409).send({ error: 'has-requests' })
      await db.query(`DELETE FROM aid_programs WHERE id = $1`, [id])
      await audit(db, req.staff!, 'Aide retirée', p.title.fr)
      return { ok: true }
    })

    admin.get('/api/admin/aids/requests', async () =>
      (await db.query<RequestRow>(`${REQUESTS} ORDER BY r.created_at DESC LIMIT 2000`)).map(toStaffRequest),
    )
    admin.post<{ Params: { reference: string } }>('/api/admin/aids/requests/:reference/status', async (req, reply) => {
      const s = parse(z.object({ status: z.enum(AID_STATUSES), answer: z.string().trim().max(600).optional() }), req.body, reply)
      if (!s) return
      const decided = s.status === 'accepted' || s.status === 'refused' || s.status === 'delivered'
      const updated = await db.query(
        `UPDATE aid_requests SET status = $2, answer = COALESCE($3, answer), decided_at = ${decided ? 'COALESCE(decided_at, now())' : 'NULL'}
         WHERE reference = $1 RETURNING reference`,
        [req.params.reference, s.status, s.answer || null],
      )
      if (!updated.length) return reply.code(404).send({ error: 'not-found' })
      await audit(db, req.staff!, STATUS_ACTION[s.status], req.params.reference)
      const [row] = await db.query<RequestRow>(`${REQUESTS} WHERE r.reference = $1`, [req.params.reference])
      return toStaffRequest(row!)
    })
    // Suppression définitive (doublon, dépôt par erreur) : les pièces jointes partent avec, la trace reste au journal.
    admin.delete<{ Params: { reference: string } }>('/api/admin/aids/requests/:reference', async (req, reply) => {
      const [row] = await db.query<RequestRow>(`DELETE FROM aid_requests WHERE reference = $1 RETURNING *`, [req.params.reference])
      if (!row) return reply.code(404).send({ error: 'not-found' })
      await audit(db, req.staff!, 'Dossier d’aide supprimé', `${row.reference} · ${row.name}`)
      return { ok: true }
    })
  })
}
