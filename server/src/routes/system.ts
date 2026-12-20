/**
 * Supervision du site, réservée au super-admin : visites, erreurs, santé du système, activité des agents.
 *
 * Les visites sont comptées sans cookie et sans adresse IP : seulement un total par jour, par page
 * (les références et numéros sont remplacés par « … »), par type d'appareil et par langue.
 */
import type { FastifyInstance } from 'fastify'
import { z } from 'zod'
import type { Db } from '../db.js'
import { audit, requireStaff } from '../auth.js'
import { config } from '../config.js'
import { iso, parse, today } from '../validation.js'

const STARTED_AT = new Date()
/** Place offerte par l'offre gratuite de Neon. */
const DB_LIMIT_BYTES = 512 * 1024 * 1024
/** Au-delà, une erreur jamais vue n'est plus ajoutée (les anciennes continuent d'être comptées). */
const MAX_ERROR_ROWS = 500
const LOGIN_ACTION = 'Connexion à l’espace mairie'

const BOT = /bot|crawl|spider|slurp|preview|facebookexternalhit|whatsapp|headless|lighthouse/i

/** /suivi/OUK-2026-00012 → /suivi/… : on garde la page, jamais ce qui identifie quelqu'un. */
export function normalizePath(raw: string) {
  const path = raw.split(/[?#]/)[0] ?? '/'
  if (!path.startsWith('/')) return null
  const segments = path
    .split('/')
    .filter(Boolean)
    .slice(0, 4)
    .map((s) => (/\d/.test(s) || s.length > 40 ? '…' : s.toLowerCase()))
  if (segments[0] === 'admin' || segments[0] === 'api') return null
  return ('/' + segments.join('/')).slice(0, 80)
}

const deviceOf = (ua: string) => (/mobi|android|iphone|ipad|ipod/i.test(ua) ? 'mobile' : 'desktop')

const cut = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1) + '…' : s)

/** Enregistre une erreur ; ne lève jamais (la supervision ne doit pas créer de nouvelle panne). */
export async function recordError(db: Db, source: 'server' | 'client', message: string, place: string, detail?: string) {
  try {
    const m = cut(message.trim() || 'Erreur sans message', 300)
    const p = cut(place.trim() || '?', 160)
    const d = detail ? cut(detail, 3000) : null
    const updated = await db.query(
      `UPDATE app_errors SET count = count + 1, last_at = now(), detail = COALESCE($4, detail) WHERE source = $1 AND message = $2 AND place = $3 RETURNING id`,
      [source, m, p, d],
    )
    if (updated.length) return
    const [{ n }] = (await db.query(`SELECT count(*)::int AS n FROM app_errors`)) as [{ n: number }]
    if (n >= MAX_ERROR_ROWS) return
    await db.query(
      `INSERT INTO app_errors (source, message, place, detail) VALUES ($1, $2, $3, $4)
       ON CONFLICT (source, message, place) DO UPDATE SET count = app_errors.count + 1, last_at = now()`,
      [source, m, p, d],
    )
  } catch {
    /* rien : la base est peut-être justement la cause de l'erreur */
  }
}

const viewInput = z.object({ path: z.string().max(500), lang: z.string().max(10).optional(), entry: z.boolean().optional() })
const errorInput = z.object({ message: z.string().max(2000), path: z.string().max(500), detail: z.string().max(10000).optional() })

type ErrorRow = { id: number; source: string; message: string; place: string; detail: string | null; count: number; first_at: Date | string; last_at: Date | string }
type AgentRow = {
  id: number
  name: string
  role: string
  active: boolean
  created_at: Date | string
  last_login: Date | string | null
  last_action: Date | string | null
  actions_30: number
}

const daysAgo = (n: number) => new Date(Date.now() - n * 86_400_000).toISOString().slice(0, 10)

export async function systemRoutes(app: FastifyInstance, { db }: { db: Db }) {
  // ---------- Portail : envoyés par le navigateur des habitants ----------
  app.post('/api/metrics/view', { config: { rateLimit: { max: 120, timeWindow: '1 minute' } } }, async (req, reply) => {
    const v = viewInput.safeParse(req.body)
    const ua = req.headers['user-agent'] ?? ''
    const path = v.success ? normalizePath(v.data.path) : null
    if (!v.success || !path || !ua || BOT.test(ua)) return reply.code(204).send()
    const lang = v.data.lang?.startsWith('wo') ? 'wo' : 'fr'
    await db.query(
      `INSERT INTO page_views (day, path, device, lang, views, visits) VALUES ($1, $2, $3, $4, 1, $5)
       ON CONFLICT (day, path, device, lang) DO UPDATE SET views = page_views.views + 1, visits = page_views.visits + EXCLUDED.visits`,
      [today(), path, deviceOf(ua), lang, v.data.entry ? 1 : 0],
    )
    return reply.code(204).send()
  })

  app.post('/api/metrics/error', { config: { rateLimit: { max: 20, timeWindow: '1 minute' } } }, async (req, reply) => {
    const e = errorInput.safeParse(req.body)
    const ua = req.headers['user-agent'] ?? ''
    if (!e.success || BOT.test(ua)) return reply.code(204).send()
    const place = normalizePath(e.data.path) ?? e.data.path.split(/[?#]/)[0]!.slice(0, 80)
    const detail = [e.data.detail, `Appareil : ${deviceOf(ua) === 'mobile' ? 'téléphone' : 'ordinateur'} · ${cut(ua, 200)}`].filter(Boolean).join('\n\n')
    await recordError(db, 'client', e.data.message, place, detail)
    return reply.code(204).send()
  })

  // ---------- Espace mairie : module « supervision » ----------
  await app.register(async (admin) => {
    admin.addHook('preHandler', requireStaff(db))

    admin.get('/api/admin/system', async () => {
      // Au-delà de 13 mois, les visites ne servent plus : on les efface.
      await db.query(`DELETE FROM page_views WHERE day < $1`, [daysAgo(400)])
      const from30 = daysAgo(29)
      const from60 = daysAgo(59)
      const from7 = daysAgo(6)

      const days = await db.query<{ day: string; views: number; visits: number }>(
        `SELECT day, sum(views)::int AS views, sum(visits)::int AS visits FROM page_views WHERE day >= $1 GROUP BY day ORDER BY day`,
        [from30],
      )
      const sumSince = async (from: string, to = today()) => {
        const [r] = await db.query<{ views: number; visits: number }>(
          `SELECT COALESCE(sum(views), 0)::int AS views, COALESCE(sum(visits), 0)::int AS visits FROM page_views WHERE day >= $1 AND day <= $2`,
          [from, to],
        )
        return r ?? { views: 0, visits: 0 }
      }
      const group = (col: 'path' | 'device' | 'lang', limit = 12) =>
        db.query<{ key: string; views: number }>(
          `SELECT ${col} AS key, sum(views)::int AS views FROM page_views WHERE day >= $1 GROUP BY ${col} ORDER BY views DESC, key LIMIT ${limit}`,
          [from30],
        )

      const errors = await db.query<ErrorRow>(`SELECT * FROM app_errors ORDER BY last_at DESC LIMIT 100`)

      let dbBytes: number | null = null
      try {
        const [r] = await db.query<{ n: string | number }>(`SELECT pg_database_size(current_database()) AS n`)
        dbBytes = Number(r?.n ?? 0)
      } catch {
        dbBytes = null
      }
      const [files] = await db.query<{ n: number; bytes: string | number }>(`SELECT count(*)::int AS n, COALESCE(sum(octet_length(data)), 0) AS bytes FROM files`)
      const count = async (table: string) => ((await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM ${table}`))[0]?.n ?? 0)
      const [version] = await db.query<{ version: number }>(`SELECT version FROM schema_version`)

      const agents = await db.query<AgentRow>(
        `SELECT s.id, s.name, s.role, s.active, s.created_at,
                max(a.at) FILTER (WHERE a.action = $1) AS last_login,
                max(a.at) FILTER (WHERE a.action <> $1) AS last_action,
                (count(a.id) FILTER (WHERE a.action <> $1 AND a.at >= now() - interval '30 days'))::int AS actions_30
           FROM staff s LEFT JOIN audit a ON a.staff_id = s.id
          GROUP BY s.id ORDER BY s.active DESC, last_login DESC NULLS LAST, s.name`,
        [LOGIN_ACTION],
      )

      return {
        visits: {
          days,
          today: await sumSince(today()),
          last7: await sumSince(from7),
          last30: await sumSince(from30),
          previous30: await sumSince(from60, daysAgo(30)),
          pages: await group('path'),
          devices: await group('device'),
          langs: await group('lang'),
        },
        errors: errors.map((e) => ({
          id: String(e.id),
          source: e.source,
          message: e.message,
          place: e.place,
          detail: e.detail ?? undefined,
          count: e.count,
          firstAt: iso(e.first_at),
          lastAt: iso(e.last_at),
        })),
        health: {
          database: config.databaseUrl ? 'PostgreSQL' : 'PGlite (local)',
          dbBytes,
          dbLimitBytes: DB_LIMIT_BYTES,
          files: { count: files?.n ?? 0, bytes: Number(files?.bytes ?? 0) },
          rows: {
            reports: await count('reports'),
            aidRequests: await count('aid_requests'),
            appointments: await count('appointments'),
            audit: await count('audit'),
            pageViews: await count('page_views'),
          },
          schemaVersion: version?.version ?? 0,
          commit: process.env.RENDER_GIT_COMMIT?.slice(0, 7) ?? null,
          node: process.version,
          startedAt: STARTED_AT.toISOString(),
          uptimeSeconds: Math.round(process.uptime()),
          memoryMb: Math.round(process.memoryUsage().rss / 1024 / 1024),
        },
        agents: agents.map((a) => ({
          id: String(a.id),
          name: a.name,
          role: a.role,
          active: a.active,
          createdAt: iso(a.created_at),
          lastLogin: a.last_login ? iso(a.last_login) : null,
          lastAction: a.last_action ? iso(a.last_action) : null,
          actions30: a.actions_30,
        })),
      }
    })

    /** Problème réglé : on retire l'erreur de la liste (elle reviendra si elle se reproduit). */
    admin.delete<{ Params: { id: string } }>('/api/admin/system/errors/:id', async (req, reply) => {
      const [row] = await db.query<ErrorRow>(`DELETE FROM app_errors WHERE id = $1 RETURNING *`, [Number(req.params.id) || 0])
      if (!row) return reply.code(404).send({ error: 'not-found' })
      await audit(db, req.staff!, 'Erreur marquée comme réglée', cut(row.message, 120))
      return { ok: true }
    })
    admin.delete('/api/admin/system/errors', async (req) => {
      const rows = await db.query(`DELETE FROM app_errors RETURNING id`)
      await audit(db, req.staff!, 'Liste des erreurs vidée', `${rows.length} erreur${rows.length > 1 ? 's' : ''}`)
      return { ok: true }
    })
  })
}
