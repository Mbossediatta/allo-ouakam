/**
 * Crée (ou réactive) un compte d'agent et lui donne un mot de passe provisoire.
 *
 *   npm run staff:create -- --phone "77 123 45 67" --name "Awa Diop" --role "Cabinet du maire"
 *
 * Le mot de passe est tiré au hasard et affiché une seule fois : transmettez-le à l'agent de vive voix.
 */
import { parseArgs } from 'node:util'
import { config } from '../src/config.js'
import { pgliteDb, postgresDb } from '../src/db.js'
import { migrate } from '../src/migrate.js'
import { hashPassword, isValidPhone, normalizePhone } from '../src/auth.js'
import { STAFF_ROLES, temporaryPassword } from '../src/routes/staff.js'

const ROLES: readonly string[] = STAFF_ROLES

const { values } = parseArgs({ options: { phone: { type: 'string' }, name: { type: 'string' }, role: { type: 'string' } } })
if (!values.phone || !isValidPhone(values.phone) || !values.name?.trim() || !values.role || !ROLES.includes(values.role)) {
  console.error(`Usage : npm run staff:create -- --phone "77 123 45 67" --name "Prénom Nom" --role "<rôle>"\nRôles : ${ROLES.join(', ')}`)
  process.exit(1)
}

const db = config.databaseUrl ? postgresDb(config.databaseUrl) : await pgliteDb(config.pgliteDir)
await migrate(db)
const password = temporaryPassword()
const phone = normalizePhone(values.phone)
await db.query(
  `INSERT INTO staff (phone, name, role, password_hash, must_change_password) VALUES ($1, $2, $3, $4, true)
   ON CONFLICT (phone) DO UPDATE SET name = EXCLUDED.name, role = EXCLUDED.role, password_hash = EXCLUDED.password_hash,
     active = true, must_change_password = true`,
  [phone, values.name.trim(), values.role, await hashPassword(password)],
)
// Un nouveau mot de passe ferme les sessions ouvertes avec l'ancien.
await db.query(`DELETE FROM sessions WHERE staff_id = (SELECT id FROM staff WHERE phone = $1)`, [phone])
await db.close()
console.log(`Compte prêt : ${values.name.trim()} (${values.role}), identifiant ${phone}`)
console.log(`Mot de passe provisoire (affiché une seule fois) : ${password}`)
