/**
 * Contenus publiés par la mairie : actualités, chantiers et réalisations, offres d'emploi, quartiers.
 * Lecture ouverte au portail ; écriture réservée aux agents (préfixe /api/admin).
 */
import type { FastifyInstance } from 'fastify'
import { z } from 'zod'
import type { Db } from '../db.js'
import { audit, requireStaff } from '../auth.js'
import { day, iso, localized, parse, today } from '../validation.js'
import { FILE_URL } from '../files.js'
import { sendSharePage } from '../share.js'

type Loc = { fr: string; wo: string }

// ---------- Formes renvoyées (identiques aux types du site) ----------
type AnnouncementRow = { id: number; title: Loc; body: Loc; tag: Loc | null; photo: string | null; audio_url: string | null; published_at: Date | string }
const toAnnouncement = (a: AnnouncementRow) => ({
  id: String(a.id),
  title: a.title,
  body: a.body,
  tag: a.tag ?? undefined,
  photo: a.photo ?? undefined,
  audioUrl: a.audio_url ?? undefined,
  date: iso(a.published_at),
})

type RealisationRow = {
  id: number; title: Loc; summary: Loc; quartier_id: string; status: string; date: string; cost: string | null
  partners: string[]; category: string; photo: string | null; photo_before: string | null; lat: number | null; lng: number | null
  video: string | null; video_credit: string | null
}
const toRealisation = (r: RealisationRow, withCost: boolean) => ({
  id: String(r.id),
  title: r.title,
  summary: r.summary,
  quartierId: r.quartier_id,
  status: r.status,
  date: r.date,
  // Le coût n'est visible que dans l'espace mairie.
  cost: withCost && r.cost != null ? Number(r.cost) : undefined,
  partners: r.partners,
  category: r.category,
  photo: r.photo ?? undefined,
  photoBefore: r.photo_before ?? undefined,
  video: r.video ?? undefined,
  videoCredit: r.video_credit ?? undefined,
  lat: r.lat ?? undefined,
  lng: r.lng ?? undefined,
})

type JobRow = { id: number; kind: string; title: string; organisation: string; quartier_id: string; deadline: string; contact: string }
const toJob = (j: JobRow) => ({ id: String(j.id), kind: j.kind, title: j.title, organisation: j.organisation, quartierId: j.quartier_id, deadline: j.deadline, contact: j.contact })

export type QuartierRow = { id: string; name: string; chief_name: string | null; lat: number | null; lng: number | null; population: number | null }
export const toQuartier = (q: QuartierRow) => ({
  id: q.id,
  name: q.name,
  chiefName: q.chief_name ?? undefined,
  lat: q.lat ?? undefined,
  lng: q.lng ?? undefined,
  population: q.population ?? undefined,
})

// ---------- Schémas d'entrée ----------
const STATUSES = ['done', 'ongoing', 'planned'] as const
const CATEGORIES = ['route', 'ecole', 'sante', 'eclairage', 'assainissement', 'sport', 'marche'] as const
const STATUS_LABEL = { done: 'Terminé', ongoing: 'En cours', planned: 'Prévu' }

const announcementInput = z.object({
  title: localized(120),
  body: localized(240),
  tag: localized(40).optional(),
  /** Une photo intégrée au site (clé de PHOTOS) ou une photo envoyée par la mairie. */
  photo: z.union([z.string().regex(/^[a-zA-Z]{1,40}$/), z.string().regex(FILE_URL)]).optional(),
  audioUrl: z.url().max(500).optional(),
})
const realisationInput = z.object({
  title: localized(120),
  summary: localized(400),
  quartierId: z.string().min(1),
  status: z.enum(STATUSES),
  date: day,
  cost: z.number().int().min(0).max(1e13).optional(),
  partners: z.array(z.string().trim().min(1).max(80)).max(10).optional(),
  category: z.enum(CATEGORIES),
  photo: z.string().max(500).optional(),
  photoBefore: z.string().max(500).optional(),
})
const jobInput = z.object({
  kind: z.enum(['emploi', 'stage', 'formation']),
  title: z.string().trim().min(2).max(120),
  organisation: z.string().trim().min(2).max(120),
  quartierId: z.string().min(1),
  deadline: day,
  contact: z.string().trim().min(3).max(120),
})
const quartierInput = z
  .object({
    name: z.string().trim().min(2).max(80),
    chiefName: z.string().trim().min(2).max(80),
    lat: z.number().min(-90).max(90).optional(),
    lng: z.number().min(-180).max(180).optional(),
    /** Nombre d'habitants (estimation de la mairie), facultatif. */
    population: z.number().int().min(0).max(10_000_000).optional(),
  })
  .refine((q) => (q.lat === undefined) === (q.lng === undefined), { message: 'invalid-coordinates' })

/** Identifiant lisible tiré du nom : « Cité Avion » → cite-avion (suffixe -2, -3… si déjà pris). */
const slug = (name: string) =>
  name.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'quartier'
const sameName = (a: string, b: string) => slug(a) === slug(b)

export async function contentRoutes(app: FastifyInstance, { db }: { db: Db }) {
  const quartierExists = async (id: string) => (await db.query(`SELECT 1 FROM quartiers WHERE id = $1`, [id])).length > 0

  // ---------- Portail (lecture) ----------
  app.get('/api/announcements', async () =>
    (await db.query<AnnouncementRow>(`SELECT * FROM announcements ORDER BY published_at DESC LIMIT 50`)).map(toAnnouncement),
  )
  const findAnnouncement = async (raw: string) => {
    const id = Number(raw)
    return Number.isInteger(id) ? (await db.query<AnnouncementRow>(`SELECT * FROM announcements WHERE id = $1`, [id]))[0] : undefined
  }
  const findRealisation = async (raw: string) => {
    const id = Number(raw)
    return Number.isInteger(id) ? (await db.query<RealisationRow>(`SELECT * FROM realisations WHERE id = $1`, [id]))[0] : undefined
  }
  app.get<{ Params: { id: string } }>('/api/announcements/:id', async (req, reply) => {
    const a = await findAnnouncement(req.params.id)
    return a ? toAnnouncement(a) : reply.code(404).send({ error: 'not-found' })
  })

  // Liens à partager (WhatsApp, Facebook…) : aperçu avec titre, texte et photo, puis la vraie page.
  app.get<{ Params: { id: string } }>('/api/partage/actualites/:id', async (req, reply) => {
    const a = await findAnnouncement(req.params.id)
    if (!a) return reply.redirect('/', 302)
    return sendSharePage(req, reply, { path: `/actualites/${a.id}`, title: a.title.fr, description: a.body.fr, photo: a.photo })
  })
  app.get<{ Params: { id: string } }>('/api/partage/realisations/:id', async (req, reply) => {
    const r = await findRealisation(req.params.id)
    if (!r) return reply.redirect('/realisations', 302)
    return sendSharePage(req, reply, { path: `/realisations/${r.id}`, title: r.title.fr, description: r.summary.fr, photo: r.photo })
  })

  app.get('/api/realisations', async () =>
    (await db.query<RealisationRow>(`SELECT * FROM realisations ORDER BY date DESC, id DESC`)).map((r) => toRealisation(r, false)),
  )
  app.get<{ Params: { id: string } }>('/api/realisations/:id', async (req, reply) => {
    const r = await findRealisation(req.params.id)
    return r ? toRealisation(r, false) : reply.code(404).send({ error: 'not-found' })
  })
  // Le portail ne montre que les offres encore ouvertes.
  app.get('/api/jobs', async () =>
    (await db.query<JobRow>(`SELECT * FROM jobs WHERE deadline >= $1 ORDER BY deadline`, [today()])).map(toJob),
  )

  // ---------- Espace mairie ----------
  await app.register(async (admin) => {
    admin.addHook('preHandler', requireStaff(db))

    // Actualités
    admin.post('/api/admin/announcements', async (req, reply) => {
      const a = parse(announcementInput, req.body, reply)
      if (!a) return
      const [row] = await db.query<AnnouncementRow>(
        `INSERT INTO announcements (title, body, tag, photo, audio_url) VALUES ($1, $2, $3, $4, $5) RETURNING *`,
        [a.title, a.body, a.tag ?? null, a.photo ?? null, a.audioUrl ?? null],
      )
      await audit(db, req.staff!, 'Communiqué publié', a.title.fr)
      return reply.code(201).send(toAnnouncement(row!))
    })
    admin.put<{ Params: { id: string } }>('/api/admin/announcements/:id', async (req, reply) => {
      const a = parse(announcementInput, req.body, reply)
      if (!a) return
      const [row] = await db.query<AnnouncementRow>(
        `UPDATE announcements SET title = $2, body = $3, tag = $4, photo = $5, audio_url = $6 WHERE id = $1 RETURNING *`,
        [Number(req.params.id) || 0, a.title, a.body, a.tag ?? null, a.photo ?? null, a.audioUrl ?? null],
      )
      if (!row) return reply.code(404).send({ error: 'not-found' })
      await audit(db, req.staff!, 'Communiqué modifié', a.title.fr)
      return toAnnouncement(row)
    })
    admin.delete<{ Params: { id: string } }>('/api/admin/announcements/:id', async (req, reply) => {
      const [row] = await db.query<AnnouncementRow>(`DELETE FROM announcements WHERE id = $1 RETURNING *`, [Number(req.params.id) || 0])
      if (!row) return reply.code(404).send({ error: 'not-found' })
      await audit(db, req.staff!, 'Communiqué retiré', row.title.fr)
      return { ok: true }
    })

    // Chantiers et réalisations
    admin.get('/api/admin/realisations', async () =>
      (await db.query<RealisationRow>(`SELECT * FROM realisations ORDER BY date DESC, id DESC`)).map((r) => toRealisation(r, true)),
    )
    admin.post('/api/admin/realisations', async (req, reply) => {
      const r = parse(realisationInput, req.body, reply)
      if (!r) return
      const [q] = await db.query<QuartierRow>(`SELECT * FROM quartiers WHERE id = $1`, [r.quartierId])
      if (!q) return reply.code(400).send({ error: 'unknown-quartier' })
      const [row] = await db.query<RealisationRow>(
        `INSERT INTO realisations (title, summary, quartier_id, status, date, cost, partners, category, photo, photo_before, lat, lng)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12) RETURNING *`,
        [r.title, r.summary, r.quartierId, r.status, r.date, r.cost ?? null, JSON.stringify(r.partners ?? ['Mairie de Ouakam']), r.category, r.photo ?? null, r.photoBefore ?? null, q.lat, q.lng],
      )
      await audit(db, req.staff!, 'Chantier ajouté', r.title.fr)
      return reply.code(201).send(toRealisation(row!, true))
    })
    admin.post<{ Params: { id: string } }>('/api/admin/realisations/:id/status', async (req, reply) => {
      const s = parse(z.object({ status: z.enum(STATUSES) }), req.body, reply)
      if (!s) return
      const [row] = await db.query<RealisationRow>(`UPDATE realisations SET status = $2 WHERE id = $1 RETURNING *`, [Number(req.params.id) || 0, s.status])
      if (!row) return reply.code(404).send({ error: 'not-found' })
      await audit(db, req.staff!, `Chantier passé « ${STATUS_LABEL[s.status]} »`, row.title.fr)
      return toRealisation(row, true)
    })
    // La vidéo et ses crédits ne se changent pas ici : ils restent tels quels.
    admin.put<{ Params: { id: string } }>('/api/admin/realisations/:id', async (req, reply) => {
      const r = parse(realisationInput, req.body, reply)
      if (!r) return
      const [q] = await db.query<QuartierRow>(`SELECT * FROM quartiers WHERE id = $1`, [r.quartierId])
      if (!q) return reply.code(400).send({ error: 'unknown-quartier' })
      const [row] = await db.query<RealisationRow>(
        `UPDATE realisations SET title = $2, summary = $3, quartier_id = $4, status = $5, date = $6, cost = $7,
           partners = COALESCE($8, partners), category = $9, photo = $10, photo_before = $11, lat = $12, lng = $13
         WHERE id = $1 RETURNING *`,
        [Number(req.params.id) || 0, r.title, r.summary, r.quartierId, r.status, r.date, r.cost ?? null,
          r.partners ? JSON.stringify(r.partners) : null, r.category, r.photo ?? null, r.photoBefore ?? null, q.lat, q.lng],
      )
      if (!row) return reply.code(404).send({ error: 'not-found' })
      await audit(db, req.staff!, 'Chantier modifié', r.title.fr)
      return toRealisation(row, true)
    })
    admin.delete<{ Params: { id: string } }>('/api/admin/realisations/:id', async (req, reply) => {
      const [row] = await db.query<RealisationRow>(`DELETE FROM realisations WHERE id = $1 RETURNING *`, [Number(req.params.id) || 0])
      if (!row) return reply.code(404).send({ error: 'not-found' })
      await audit(db, req.staff!, 'Chantier retiré', row.title.fr)
      return { ok: true }
    })

    // Emploi et formations (la mairie voit aussi les offres échues)
    admin.get('/api/admin/jobs', async () => (await db.query<JobRow>(`SELECT * FROM jobs ORDER BY deadline DESC`)).map(toJob))
    admin.post('/api/admin/jobs', async (req, reply) => {
      const j = parse(jobInput, req.body, reply)
      if (!j) return
      if (!(await quartierExists(j.quartierId))) return reply.code(400).send({ error: 'unknown-quartier' })
      const [row] = await db.query<JobRow>(
        `INSERT INTO jobs (kind, title, organisation, quartier_id, deadline, contact) VALUES ($1, $2, $3, $4, $5, $6) RETURNING *`,
        [j.kind, j.title, j.organisation, j.quartierId, j.deadline, j.contact],
      )
      await audit(db, req.staff!, 'Offre publiée', j.title)
      return reply.code(201).send(toJob(row!))
    })
    admin.put<{ Params: { id: string } }>('/api/admin/jobs/:id', async (req, reply) => {
      const j = parse(jobInput, req.body, reply)
      if (!j) return
      if (!(await quartierExists(j.quartierId))) return reply.code(400).send({ error: 'unknown-quartier' })
      const [row] = await db.query<JobRow>(
        `UPDATE jobs SET kind = $2, title = $3, organisation = $4, quartier_id = $5, deadline = $6, contact = $7 WHERE id = $1 RETURNING *`,
        [Number(req.params.id) || 0, j.kind, j.title, j.organisation, j.quartierId, j.deadline, j.contact],
      )
      if (!row) return reply.code(404).send({ error: 'not-found' })
      await audit(db, req.staff!, 'Offre modifiée', j.title)
      return toJob(row)
    })
    admin.delete<{ Params: { id: string } }>('/api/admin/jobs/:id', async (req, reply) => {
      const [row] = await db.query<JobRow>(`DELETE FROM jobs WHERE id = $1 RETURNING *`, [Number(req.params.id) || 0])
      if (!row) return reply.code(404).send({ error: 'not-found' })
      await audit(db, req.staff!, 'Offre retirée', row.title)
      return { ok: true }
    })

    // Quartiers
    const insertQuartier = async (tx: Pick<Db, 'query'>, q: z.infer<typeof quartierInput>, taken: Set<string>) => {
      let id = slug(q.name)
      for (let n = 2; taken.has(id); n++) id = `${slug(q.name)}-${n}`
      taken.add(id)
      const [row] = await tx.query<QuartierRow>(
        `INSERT INTO quartiers (id, name, chief_name, lat, lng, population) VALUES ($1, $2, $3, $4, $5, $6) RETURNING *`,
        [id, q.name, q.chiefName, q.lat ?? null, q.lng ?? null, q.population ?? null],
      )
      return toQuartier(row!)
    }
    const allQuartiers = () => db.query<QuartierRow>(`SELECT * FROM quartiers`)

    admin.post('/api/admin/quartiers', async (req, reply) => {
      const q = parse(quartierInput, req.body, reply, 'invalid-quartier')
      if (!q) return
      const existing = await allQuartiers()
      if (existing.some((x) => sameName(x.name, q.name))) return reply.code(409).send({ error: 'quartier-exists' })
      const created = await insertQuartier(db, q, new Set(existing.map((x) => x.id)))
      await audit(db, req.staff!, 'Quartier ajouté', `${q.name} · ${q.chiefName}`)
      return reply.code(201).send(created)
    })
    admin.post('/api/admin/quartiers/import', async (req, reply) => {
      const list = parse(z.array(quartierInput).min(1).max(200), req.body, reply, 'invalid-quartier')
      if (!list) return
      const existing = await allQuartiers()
      const names = existing.map((x) => x.name)
      const result = await db.transaction(async (tx) => {
        const taken = new Set(existing.map((x) => x.id))
        const imported = []
        const duplicates: string[] = []
        for (const q of list) {
          if (names.some((n) => sameName(n, q.name))) {
            duplicates.push(q.name)
            continue
          }
          names.push(q.name)
          imported.push(await insertQuartier(tx, q, taken))
        }
        if (imported.length) await audit(tx, req.staff!, 'Quartiers importés', `${imported.length} ajoutés · ${duplicates.length} doublons ignorés`)
        return { imported, duplicates }
      })
      return result
    })
    admin.put<{ Params: { id: string } }>('/api/admin/quartiers/:id', async (req, reply) => {
      const q = parse(quartierInput, req.body, reply, 'invalid-quartier')
      if (!q) return
      const existing = await allQuartiers()
      if (existing.some((x) => x.id !== req.params.id && sameName(x.name, q.name))) return reply.code(409).send({ error: 'quartier-exists' })
      const [row] = await db.query<QuartierRow>(
        `UPDATE quartiers SET name = $2, chief_name = $3, lat = $4, lng = $5, population = $6 WHERE id = $1 RETURNING *`,
        [req.params.id, q.name, q.chiefName, q.lat ?? null, q.lng ?? null, q.population ?? null],
      )
      if (!row) return reply.code(404).send({ error: 'not-found' })
      await audit(db, req.staff!, 'Quartier modifié', `${q.name} · ${q.chiefName}`)
      return toQuartier(row)
    })
  })
}
