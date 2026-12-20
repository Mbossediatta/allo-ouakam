/**
 * Comptes des agents. Seuls le maire et les administrateurs peuvent en créer ou en désactiver.
 * Un nouveau compte reçoit un mot de passe provisoire, renvoyé une seule fois.
 */
import type { FastifyInstance } from 'fastify'
import { randomBytes } from 'node:crypto'
import { z } from 'zod'
import type { Db } from '../db.js'
import { audit, hashPassword, isValidPhone, normalizePhone, requireStaff } from '../auth.js'
import { iso, parse } from '../validation.js'
import { SUPER_ADMIN } from '../permissions.js'

export const STAFF_ROLES = ['Maire', 'Cabinet du maire', 'Relations avec les usagers', 'Services techniques', 'Communication', 'Administrateur', 'Agent relais', 'Super-admin'] as const

/** Lettres et chiffres sans caractères ambigus (0/O, 1/l) : facile à dicter au téléphone. */
export function temporaryPassword() {
  const alphabet = 'abcdefghjkmnpqrstuvwxyz23456789'
  return [...randomBytes(12)].map((b) => alphabet[b % alphabet.length]).join('')
}

type StaffRow = { id: number; name: string; phone: string; role: string; active: boolean; created_at: Date | string }
const toStaff = (s: StaffRow) => ({ id: String(s.id), name: s.name, phone: s.phone, role: s.role, active: s.active, createdAt: iso(s.created_at) })

export async function staffRoutes(app: FastifyInstance, { db }: { db: Db }) {
  // Module « administration » : seuls le maire et les administrateurs créent ou désactivent des comptes.
  app.addHook('preHandler', requireStaff(db))

  app.get('/api/admin/staff', async () => (await db.query<StaffRow>(`SELECT * FROM staff ORDER BY active DESC, name`)).map(toStaff))

  app.post('/api/admin/staff', async (req, reply) => {
    const s = parse(
      z.object({ name: z.string().trim().min(2).max(80), phone: z.string().refine(isValidPhone, 'invalid-phone'), role: z.enum(STAFF_ROLES) }),
      req.body,
      reply,
    )
    if (!s) return
    // Un administrateur ne peut pas se donner plus de droits qu'il n'en a en créant un super-admin.
    if (s.role === SUPER_ADMIN && req.staff!.role !== SUPER_ADMIN) return reply.code(403).send({ error: 'forbidden' })
    const phone = normalizePhone(s.phone)
    if ((await db.query(`SELECT 1 FROM staff WHERE phone = $1`, [phone])).length) return reply.code(409).send({ error: 'phone-exists' })
    const password = temporaryPassword()
    const [row] = await db.query<StaffRow>(
      `INSERT INTO staff (phone, name, role, password_hash, must_change_password) VALUES ($1, $2, $3, $4, true) RETURNING *`,
      [phone, s.name, s.role, await hashPassword(password)],
    )
    await audit(db, req.staff!, 'Compte d’agent créé', `${s.name} · ${s.role}`)
    return reply.code(201).send({ staff: toStaff(row!), temporaryPassword: password })
  })

  app.post<{ Params: { id: string } }>('/api/admin/staff/:id/deactivate', async (req, reply) => {
    const id = Number(req.params.id) || 0
    if (id === req.staff!.id) return reply.code(409).send({ error: 'cannot-deactivate-self' })
    const [target] = await db.query<StaffRow>(`SELECT * FROM staff WHERE id = $1`, [id])
    if (target?.role === SUPER_ADMIN && req.staff!.role !== SUPER_ADMIN) return reply.code(403).send({ error: 'forbidden' })
    const [row] = await db.query<StaffRow>(`UPDATE staff SET active = false WHERE id = $1 RETURNING *`, [id])
    if (!row) return reply.code(404).send({ error: 'not-found' })
    // Ses sessions ouvertes sont fermées sur-le-champ.
    await db.query(`DELETE FROM sessions WHERE staff_id = $1`, [id])
    await audit(db, req.staff!, 'Compte d’agent désactivé', `${row.name} · ${row.role}`)
    return toStaff(row)
  })
}
