/** Assemble le serveur. Séparé de index.ts pour que les tests le créent sans écouter de port. */
import Fastify from 'fastify'
import cookie from '@fastify/cookie'
import rateLimit from '@fastify/rate-limit'
import type { Db } from './db.js'
import { config } from './config.js'
import { publicRoutes } from './routes/public.js'
import { authRoutes } from './routes/auth.js'
import { adminRoutes } from './routes/admin.js'
import { contentRoutes } from './routes/content.js'
import { participationRoutes } from './routes/participation.js'
import { staffRoutes } from './routes/staff.js'
import { territoryRoutes } from './routes/territory.js'
import { filesRoutes } from './routes/files.js'
import { relayRoutes } from './routes/relay.js'
import { aidsRoutes } from './routes/aids.js'
import { alertsRoutes } from './routes/alerts.js'
import { recordError, systemRoutes } from './routes/system.js'

export async function buildApp(db: Db, opts: { logger?: boolean; rateLimit?: boolean } = {}) {
  const app = Fastify({
    logger: opts.logger ? { level: 'info', redact: ['req.headers.cookie', 'res.headers["set-cookie"]'] } : false,
    bodyLimit: 64 * 1024,
    // Derrière un proxy (Render, Nginx…), pour que la limite de débit voie la vraie adresse.
    trustProxy: config.production,
  })

  await app.register(cookie)
  await app.register(rateLimit, { global: false, ...(opts.rateLimit === false ? { max: Number.MAX_SAFE_INTEGER } : {}) })

  // En-têtes de sécurité de base pour une API JSON
  app.addHook('onSend', async (_req, reply) => {
    reply.header('X-Content-Type-Options', 'nosniff')
    // Les fichiers publics se mettent en cache ; tout le reste de l'API, jamais.
    if (!reply.hasHeader('Cache-Control')) reply.header('Cache-Control', 'no-store')
  })

  // CORS minimal : seulement l'origine du site, si elle est déclarée (en dev, le proxy Vite évite le besoin).
  if (config.webOrigin) {
    app.addHook('onRequest', async (req, reply) => {
      if (req.headers.origin === config.webOrigin) {
        reply.header('Access-Control-Allow-Origin', config.webOrigin)
        reply.header('Access-Control-Allow-Credentials', 'true')
        reply.header('Vary', 'Origin')
        if (req.method === 'OPTIONS') {
          reply.header('Access-Control-Allow-Methods', 'GET,POST,PUT,PATCH,DELETE')
          reply.header('Access-Control-Allow-Headers', 'Content-Type')
          return reply.code(204).send()
        }
      }
    })
  }

  app.setErrorHandler<Error & { statusCode?: number; code?: string }>((err, req, reply) => {
    const status = err.statusCode ?? 500
    if (status >= 500) {
      req.log.error(err)
      void recordError(db, 'server', err.message, `${req.method} ${req.routeOptions.url ?? req.url.split('?')[0]}`, err.stack)
    }
    reply.code(status).send({ error: status === 429 ? 'too-many-requests' : status >= 500 ? 'server-error' : err.code ?? 'bad-request' })
  })

  await app.register(publicRoutes, { db })
  await app.register(authRoutes, { db })
  await app.register(adminRoutes, { db })
  await app.register(contentRoutes, { db })
  await app.register(participationRoutes, { db })
  await app.register(staffRoutes, { db })
  await app.register(territoryRoutes, { db })
  await app.register(relayRoutes, { db })
  await app.register(aidsRoutes, { db })
  await app.register(alertsRoutes, { db })
  await app.register(systemRoutes, { db })
  await app.register(filesRoutes, { db })
  return app
}
