/**
 * Territoire : équipements de la carte, annuaire des artisans, journal vocal, statistiques par quartier.
 * Lecture ouverte au portail ; écriture réservée aux agents (préfixe /api/admin).
 */
import type { FastifyInstance } from 'fastify'
import { z } from 'zod'
import type { Db } from '../db.js'
import { audit, isValidPhone, normalizePhone, requireStaff } from '../auth.js'
import { day, iso, localized, parse } from '../validation.js'
import { FILE_URL } from '../files.js'

type Loc = { fr: string; wo: string }

export const FACILITY_KINDS = ['ecole', 'sante', 'marche', 'chantier'] as const
const KIND_LABEL: Record<(typeof FACILITY_KINDS)[number], string> = { ecole: 'École', sante: 'Santé', marche: 'Marché', chantier: 'Chantier' }

// ---------- Formes renvoyées (identiques aux types du site) ----------
type FacilityRow = { id: number; kind: string; name: string; quartier_id: string | null; lat: number; lng: number }
const toFacility = (f: FacilityRow) => ({ id: String(f.id), kind: f.kind, name: f.name, quartierId: f.quartier_id ?? undefined, lat: f.lat, lng: f.lng })

type ArtisanRow = { id: number; name: string; trade: Loc; quartier_id: string; phone: string }
const toArtisan = (a: ArtisanRow) => ({ id: String(a.id), name: a.name, trade: a.trade, quartierId: a.quartier_id, phone: a.phone })

type JournalRow = { id: number; week: string; title: Loc; duration_sec: number; audio_url: string; published_at: Date | string }
const toJournal = (j: JournalRow) => ({
  id: String(j.id),
  week: j.week,
  title: j.title,
  durationSec: j.duration_sec,
  audioUrl: j.audio_url,
  publishedAt: iso(j.published_at),
})

// ---------- Schémas d'entrée ----------
const facilityInput = z.object({
  kind: z.enum(FACILITY_KINDS),
  name: z.string().trim().min(2).max(120),
  quartierId: z.string().min(1).optional(),
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
})
const artisanInput = z.object({
  name: z.string().trim().min(2).max(120),
  trade: localized(60),
  quartierId: z.string().min(1),
  phone: z.string().refine(isValidPhone, 'invalid-phone'),
})
const journalInput = z.object({
  /** Lundi de la semaine concernée (AAAA-MM-JJ). */
  week: day,
  title: localized(160),
  durationSec: z.number().int().min(1).max(4 * 3600),
  /** Fichier envoyé par l'espace mairie (/api/files/…) ou hébergé ailleurs (https://…). */
  audioUrl: z.union([z.string().regex(FILE_URL), z.url({ protocol: /^https?$/ }).max(500)]),
})

export async function territoryRoutes(app: FastifyInstance, { db }: { db: Db }) {
  const quartierExists = async (id: string) => (await db.query(`SELECT 1 FROM quartiers WHERE id = $1`, [id])).length > 0
  const byId = (raw: string) => Number(raw) || 0

  // ---------- Portail (lecture) ----------
  app.get('/api/facilities', async () =>
    (await db.query<FacilityRow>(`SELECT * FROM facilities ORDER BY kind, name`)).map(toFacility),
  )
  app.get('/api/artisans', async () =>
    (await db.query<ArtisanRow>(`SELECT * FROM artisans ORDER BY name`)).map(toArtisan),
  )
  /** Les derniers numéros, du plus récent au plus ancien ; le portail affiche le premier. */
  app.get('/api/voice-journals', async () =>
    (await db.query<JournalRow>(`SELECT * FROM voice_journals ORDER BY week DESC, id DESC LIMIT 20`)).map(toJournal),
  )
  /** Par quartier : population saisie par la mairie, écoles et structures de santé comptées sur la carte. */
  app.get('/api/quartier-stats', async () => {
    const rows = await db.query<{ id: string; population: number | null; ecoles: number; sante: number }>(
      `SELECT q.id, q.population,
              count(f.id) FILTER (WHERE f.kind = 'ecole')::int AS ecoles,
              count(f.id) FILTER (WHERE f.kind = 'sante')::int AS sante
         FROM quartiers q LEFT JOIN facilities f ON f.quartier_id = q.id
        GROUP BY q.id, q.population`,
    )
    return Object.fromEntries(rows.map((r) => [r.id, { population: r.population ?? 0, ecoles: r.ecoles, sante: r.sante }]))
  })

  // ---------- Espace mairie ----------
  await app.register(async (admin) => {
    admin.addHook('preHandler', requireStaff(db))

    // Équipements de la carte
    admin.post('/api/admin/facilities', async (req, reply) => {
      const f = parse(facilityInput, req.body, reply)
      if (!f) return
      if (f.quartierId && !(await quartierExists(f.quartierId))) return reply.code(400).send({ error: 'unknown-quartier' })
      const [row] = await db.query<FacilityRow>(
        `INSERT INTO facilities (kind, name, quartier_id, lat, lng) VALUES ($1, $2, $3, $4, $5) RETURNING *`,
        [f.kind, f.name, f.quartierId ?? null, f.lat, f.lng],
      )
      await audit(db, req.staff!, `Équipement ajouté (${KIND_LABEL[f.kind]})`, f.name)
      return reply.code(201).send(toFacility(row!))
    })
    admin.put<{ Params: { id: string } }>('/api/admin/facilities/:id', async (req, reply) => {
      const f = parse(facilityInput, req.body, reply)
      if (!f) return
      if (f.quartierId && !(await quartierExists(f.quartierId))) return reply.code(400).send({ error: 'unknown-quartier' })
      const [row] = await db.query<FacilityRow>(
        `UPDATE facilities SET kind = $2, name = $3, quartier_id = $4, lat = $5, lng = $6 WHERE id = $1 RETURNING *`,
        [byId(req.params.id), f.kind, f.name, f.quartierId ?? null, f.lat, f.lng],
      )
      if (!row) return reply.code(404).send({ error: 'not-found' })
      await audit(db, req.staff!, 'Équipement modifié', f.name)
      return toFacility(row)
    })
    admin.delete<{ Params: { id: string } }>('/api/admin/facilities/:id', async (req, reply) => {
      const [row] = await db.query<FacilityRow>(`DELETE FROM facilities WHERE id = $1 RETURNING *`, [byId(req.params.id)])
      if (!row) return reply.code(404).send({ error: 'not-found' })
      await audit(db, req.staff!, 'Équipement retiré', row.name)
      return { ok: true }
    })

    // Annuaire des artisans
    admin.post('/api/admin/artisans', async (req, reply) => {
      const a = parse(artisanInput, req.body, reply)
      if (!a) return
      if (!(await quartierExists(a.quartierId))) return reply.code(400).send({ error: 'unknown-quartier' })
      const [row] = await db.query<ArtisanRow>(
        `INSERT INTO artisans (name, trade, quartier_id, phone) VALUES ($1, $2, $3, $4) RETURNING *`,
        [a.name, a.trade, a.quartierId, normalizePhone(a.phone)],
      )
      await audit(db, req.staff!, 'Artisan ajouté à l’annuaire', a.name)
      return reply.code(201).send(toArtisan(row!))
    })
    admin.put<{ Params: { id: string } }>('/api/admin/artisans/:id', async (req, reply) => {
      const a = parse(artisanInput, req.body, reply)
      if (!a) return
      if (!(await quartierExists(a.quartierId))) return reply.code(400).send({ error: 'unknown-quartier' })
      const [row] = await db.query<ArtisanRow>(
        `UPDATE artisans SET name = $2, trade = $3, quartier_id = $4, phone = $5 WHERE id = $1 RETURNING *`,
        [byId(req.params.id), a.name, a.trade, a.quartierId, normalizePhone(a.phone)],
      )
      if (!row) return reply.code(404).send({ error: 'not-found' })
      await audit(db, req.staff!, 'Artisan modifié', a.name)
      return toArtisan(row)
    })
    admin.delete<{ Params: { id: string } }>('/api/admin/artisans/:id', async (req, reply) => {
      const [row] = await db.query<ArtisanRow>(`DELETE FROM artisans WHERE id = $1 RETURNING *`, [byId(req.params.id)])
      if (!row) return reply.code(404).send({ error: 'not-found' })
      await audit(db, req.staff!, 'Artisan retiré de l’annuaire', row.name)
      return { ok: true }
    })

    // Journal vocal
    admin.post('/api/admin/voice-journals', async (req, reply) => {
      const j = parse(journalInput, req.body, reply)
      if (!j) return
      const [row] = await db.query<JournalRow>(
        `INSERT INTO voice_journals (week, title, duration_sec, audio_url) VALUES ($1, $2, $3, $4) RETURNING *`,
        [j.week, j.title, j.durationSec, j.audioUrl],
      )
      await audit(db, req.staff!, 'Journal vocal publié', j.title.fr)
      return reply.code(201).send(toJournal(row!))
    })
    admin.delete<{ Params: { id: string } }>('/api/admin/voice-journals/:id', async (req, reply) => {
      const [row] = await db.query<JournalRow>(`DELETE FROM voice_journals WHERE id = $1 RETURNING *`, [byId(req.params.id)])
      if (!row) return reply.code(404).send({ error: 'not-found' })
      await audit(db, req.staff!, 'Journal vocal retiré', row.title.fr)
      return { ok: true }
    })
  })
}
