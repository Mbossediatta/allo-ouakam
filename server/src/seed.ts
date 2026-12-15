/**
 * Données de départ.
 * - Quartiers de Ouakam : toujours (si la table est vide).
 * - Compte de démonstration (pour se connecter en développement) : seulement si SEED_DEMO=1, jamais en production.
 *   Aucune donnée fictive : signalements, rendez-vous, contenus… partent vides.
 */
import type { Db } from './db.js'
import { hashPassword } from './auth.js'

const QUARTIERS = [
  { id: 'mbenguene', name: 'Mbenguène', lat: 14.7262, lng: -17.4951 },
  { id: 'taglou', name: 'Taglou', lat: 14.7231, lng: -17.4978 },
  { id: 'gouye-sor', name: 'Gouye Sor', lat: 14.7205, lng: -17.4932 },
  { id: 'cite-avion', name: 'Cité Avion', lat: 14.7279, lng: -17.4876 },
  { id: 'cite-mamelles', name: 'Cité Mamelles', lat: 14.7188, lng: -17.4882 },
  { id: 'cite-comico', name: 'Cité Comico', lat: 14.7154, lng: -17.4921 },
]

/** Le même que celui affiché sur la page de connexion de démonstration. */
export const DEMO_STAFF = { phone: '770000000', password: 'demo2026', name: 'Compte de démonstration', role: 'Administrateur' }


export async function seed(db: Db, { demo }: { demo: boolean }) {
  const [{ n }] = (await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM quartiers`)) as [{ n: number }]
  if (n === 0) {
    for (const q of QUARTIERS) {
      await db.query(`INSERT INTO quartiers (id, name, lat, lng) VALUES ($1, $2, $3, $4)`, [q.id, q.name, q.lat, q.lng])
    }
  }
  if (!demo) return

  const existing = await db.query(`SELECT 1 FROM staff WHERE phone = $1`, [DEMO_STAFF.phone])
  if (!existing.length) {
    await db.query(`INSERT INTO staff (phone, name, role, password_hash) VALUES ($1, $2, $3, $4)`, [
      DEMO_STAFF.phone,
      DEMO_STAFF.name,
      DEMO_STAFF.role,
      await hashPassword(DEMO_STAFF.password),
    ])
  }
}
