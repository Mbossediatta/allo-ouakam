/**
 * Mots de passe (scrypt, intégré à Node) et sessions des agents (cookie httpOnly).
 */
import { createHash, randomBytes, scrypt as scryptCb, timingSafeEqual, type ScryptOptions } from 'node:crypto'
import type { FastifyReply, FastifyRequest } from 'fastify'
import type { Db } from './db.js'
import { config } from './config.js'
import { allowed } from './permissions.js'

const scrypt = (password: string, salt: Buffer, keylen: number, opts: ScryptOptions) =>
  new Promise<Buffer>((resolve, reject) => scryptCb(password, salt, keylen, opts, (err, key) => (err ? reject(err) : resolve(key))))

const PARAMS = { N: 2 ** 15, r: 8, p: 1, maxmem: 64 * 1024 * 1024 }
const KEYLEN = 32

/** Format stocké : scrypt$N$r$p$sel$empreinte (base64url). */
export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16)
  const key = await scrypt(password, salt, KEYLEN, PARAMS)
  return ['scrypt', PARAMS.N, PARAMS.r, PARAMS.p, salt.toString('base64url'), key.toString('base64url')].join('$')
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [algo, n, r, p, salt, hash] = stored.split('$')
  if (algo !== 'scrypt' || !salt || !hash) return false
  const expected = Buffer.from(hash, 'base64url')
  const key = await scrypt(password, Buffer.from(salt, 'base64url'), expected.length, {
    N: Number(n),
    r: Number(r),
    p: Number(p),
    maxmem: PARAMS.maxmem,
  })
  return timingSafeEqual(key, expected)
}

/** Empreinte factice : on calcule toujours un scrypt, même pour un numéro inconnu (pas d'indice par le temps de réponse). */
let dummyHash: Promise<string> | undefined
export const getDummyHash = () => (dummyHash ??= hashPassword(randomBytes(16).toString('hex')))

/** Même normalisation que le site : chiffres seuls, sans l'indicatif 221. */
export const normalizePhone = (raw: string) => raw.replace(/\D/g, '').replace(/^221/, '')
export const isValidPhone = (raw: string) => /^[73]\d{8}$/.test(normalizePhone(raw))

export const COOKIE = 'ao_session'
const sha256 = (s: string) => createHash('sha256').update(s).digest('hex')

export interface StaffUser {
  id: number
  name: string
  role: string
  phone: string
  /** Mot de passe provisoire encore en place : seul le changement de mot de passe est permis. */
  mustChangePassword: boolean
}

export async function createSession(db: Db, staffId: number) {
  const token = randomBytes(32).toString('base64url')
  const expires = new Date(Date.now() + config.sessionHours * 3_600_000)
  await db.query(`INSERT INTO sessions (token_hash, staff_id, expires_at) VALUES ($1, $2, $3)`, [sha256(token), staffId, expires])
  // Ménage des sessions expirées, au passage
  await db.query(`DELETE FROM sessions WHERE expires_at < now()`)
  return { token, expires }
}

/** Après un changement de mot de passe : toutes les autres sessions de l'agent sont fermées. */
export async function destroyOtherSessions(db: Db, staffId: number, keepToken: string | undefined) {
  await db.query(`DELETE FROM sessions WHERE staff_id = $1 AND token_hash <> $2`, [staffId, sha256(keepToken ?? '')])
}

export async function destroySession(db: Db, token: string | undefined) {
  if (token) await db.query(`DELETE FROM sessions WHERE token_hash = $1`, [sha256(token)])
}

export async function staffFromToken(db: Db, token: string | undefined): Promise<StaffUser | null> {
  if (!token) return null
  const rows = await db.query<StaffUser>(
    `SELECT s.id, s.name, s.role, s.phone, s.must_change_password AS "mustChangePassword"
     FROM sessions x JOIN staff s ON s.id = x.staff_id
     WHERE x.token_hash = $1 AND x.expires_at > now() AND s.active`,
    [sha256(token)],
  )
  return rows[0] ?? null
}

export const cookieOptions = (expires?: Date) => ({
  path: '/api',
  httpOnly: true,
  sameSite: 'strict' as const,
  secure: config.production,
  ...(expires ? { expires } : {}),
})

declare module 'fastify' {
  interface FastifyRequest {
    staff?: StaffUser
  }
}

/**
 * À placer en preHandler des routes de l'espace mairie : session valable,
 * puis droit du rôle sur le module de la route (matrice de permissions.ts).
 */
export const requireStaff = (db: Db) => async (req: FastifyRequest, reply: FastifyReply) => {
  const staff = await staffFromToken(db, req.cookies[COOKIE])
  if (!staff) return reply.code(401).send({ error: 'unauthenticated' })
  if (staff.mustChangePassword) return reply.code(403).send({ error: 'password-change-required' })
  if (!allowed(staff.role, req.method, req.routeOptions.url ?? req.url)) return reply.code(403).send({ error: 'forbidden' })
  req.staff = staff
}

export async function audit(db: Pick<Db, 'query'>, staff: Pick<StaffUser, 'id' | 'name'>, action: string, target: string) {
  await db.query(`INSERT INTO audit (staff_id, who, action, target) VALUES ($1, $2, $3, $4)`, [staff.id, staff.name, action, target])
}
