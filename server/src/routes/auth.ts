/** Connexion des agents de la mairie. */
import type { FastifyInstance } from 'fastify'
import { z } from 'zod'
import type { Db } from '../db.js'
import { accessFor, MATRIX, MODULES } from '../permissions.js'
import { audit, COOKIE, cookieOptions, createSession, destroySession, getDummyHash, normalizePhone, staffFromToken, verifyPassword } from '../auth.js'

const loginInput = z.object({ identifier: z.string().max(40), password: z.string().min(1).max(200) })

export async function authRoutes(app: FastifyInstance, { db }: { db: Db }) {
  // 10 essais par quart d'heure et par adresse : freine les attaques par devinette.
  app.post('/api/auth/login', { config: { rateLimit: { max: 10, timeWindow: '15 minutes' } } }, async (req, reply) => {
    const parsed = loginInput.safeParse(req.body)
    if (!parsed.success) return reply.code(400).send({ error: 'invalid-input' })
    const phone = normalizePhone(parsed.data.identifier)
    const [staff] = await db.query<{ id: number; name: string; role: string; phone: string; password_hash: string }>(
      `SELECT id, name, role, phone, password_hash FROM staff WHERE phone = $1 AND active`,
      [phone],
    )
    // Toujours vérifier une empreinte, même si le numéro est inconnu (même temps de réponse).
    const ok = await verifyPassword(parsed.data.password, staff?.password_hash ?? (await getDummyHash()))
    if (!staff || !ok) return reply.code(401).send({ error: 'bad-credentials' })

    const { token, expires } = await createSession(db, staff.id)
    await audit(db, staff, 'Connexion à l’espace mairie', staff.role)
    reply.setCookie(COOKIE, token, cookieOptions(expires))
    return { name: staff.name, role: staff.role, access: accessFor(staff.role) }
  })

  app.get('/api/auth/me', async (req, reply) => {
    const staff = await staffFromToken(db, req.cookies[COOKIE])
    if (!staff) return reply.code(401).send({ error: 'unauthenticated' })
    return { name: staff.name, role: staff.role, access: accessFor(staff.role) }
  })

  /** Matrice complète, affichée dans « Agents et accès ». */
  app.get('/api/auth/roles', async (req, reply) => {
    if (!(await staffFromToken(db, req.cookies[COOKIE]))) return reply.code(401).send({ error: 'unauthenticated' })
    return { modules: MODULES, roles: MATRIX }
  })

  app.post('/api/auth/logout', async (req, reply) => {
    await destroySession(db, req.cookies[COOKIE])
    reply.clearCookie(COOKIE, cookieOptions())
    return { ok: true }
  })
}
