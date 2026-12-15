/** Connexion des agents de la mairie. */
import type { FastifyInstance } from 'fastify'
import { z } from 'zod'
import type { Db } from '../db.js'
import { accessFor, MATRIX, MODULES } from '../permissions.js'
import {
  audit,
  COOKIE,
  cookieOptions,
  createSession,
  destroyOtherSessions,
  destroySession,
  getDummyHash,
  hashPassword,
  normalizePhone,
  staffFromToken,
  verifyPassword,
} from '../auth.js'

const loginInput = z.object({ identifier: z.string().max(40), password: z.string().min(1).max(200) })
const passwordInput = z.object({
  current: z.string().min(1).max(200),
  // 10 caractères au moins : une phrase courte se retient mieux qu'un mot compliqué.
  next: z.string().min(10).max(200),
})

export async function authRoutes(app: FastifyInstance, { db }: { db: Db }) {
  // 10 essais par quart d'heure et par adresse : freine les attaques par devinette.
  app.post('/api/auth/login', { config: { rateLimit: { max: 10, timeWindow: '15 minutes' } } }, async (req, reply) => {
    const parsed = loginInput.safeParse(req.body)
    if (!parsed.success) return reply.code(400).send({ error: 'invalid-input' })
    const phone = normalizePhone(parsed.data.identifier)
    const [staff] = await db.query<{ id: number; name: string; role: string; phone: string; password_hash: string; must_change_password: boolean }>(
      `SELECT id, name, role, phone, password_hash, must_change_password FROM staff WHERE phone = $1 AND active`,
      [phone],
    )
    // Toujours vérifier une empreinte, même si le numéro est inconnu (même temps de réponse).
    const ok = await verifyPassword(parsed.data.password, staff?.password_hash ?? (await getDummyHash()))
    if (!staff || !ok) return reply.code(401).send({ error: 'bad-credentials' })

    const { token, expires } = await createSession(db, staff.id)
    await audit(db, staff, 'Connexion à l’espace mairie', staff.role)
    reply.setCookie(COOKIE, token, cookieOptions(expires))
    return { name: staff.name, role: staff.role, access: accessFor(staff.role), mustChangePassword: staff.must_change_password }
  })

  app.get('/api/auth/me', async (req, reply) => {
    const staff = await staffFromToken(db, req.cookies[COOKIE])
    if (!staff) return reply.code(401).send({ error: 'unauthenticated' })
    return { name: staff.name, role: staff.role, access: accessFor(staff.role), mustChangePassword: staff.mustChangePassword }
  })

  /** Changement de mot de passe par l'agent lui-même (obligatoire après un mot de passe provisoire). */
  app.post('/api/auth/password', { config: { rateLimit: { max: 10, timeWindow: '15 minutes' } } }, async (req, reply) => {
    const token = req.cookies[COOKIE]
    const staff = await staffFromToken(db, token)
    if (!staff) return reply.code(401).send({ error: 'unauthenticated' })
    const parsed = passwordInput.safeParse(req.body)
    if (!parsed.success) return reply.code(400).send({ error: 'weak-password' })
    const { current, next } = parsed.data
    if (current === next) return reply.code(400).send({ error: 'same-password' })
    const [row] = await db.query<{ password_hash: string }>(`SELECT password_hash FROM staff WHERE id = $1`, [staff.id])
    if (!row || !(await verifyPassword(current, row.password_hash))) return reply.code(403).send({ error: 'bad-credentials' })
    await db.query(`UPDATE staff SET password_hash = $2, must_change_password = false WHERE id = $1`, [staff.id, await hashPassword(next)])
    await destroyOtherSessions(db, staff.id, token)
    await audit(db, staff, 'Mot de passe changé', staff.name)
    return { ok: true }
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
