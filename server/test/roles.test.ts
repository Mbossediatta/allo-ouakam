/** Matrice des rôles : chaque rôle ne consulte et ne modifie que ses modules. */
import { after, before, describe, test } from 'node:test'
import assert from 'node:assert/strict'
import type { FastifyInstance } from 'fastify'
import { pgliteDb, type Db } from '../src/db.js'
import { migrate } from '../src/migrate.js'
import { DEMO_STAFF, seed } from '../src/seed.js'
import { buildApp } from '../src/app.js'
import { MATRIX, moduleOf } from '../src/permissions.js'
import { STAFF_ROLES } from '../src/routes/staff.js'

let db: Db
let app: FastifyInstance
const cookies: Record<string, string> = {}

const login = async (phone: string, password: string) => {
  const res = await app.inject({ method: 'POST', url: '/api/auth/login', payload: { identifier: phone, password } })
  assert.equal(res.statusCode, 200, `connexion ${phone}`)
  return { cookie: `ao_session=${res.cookies.find((c) => c.name === 'ao_session')!.value}`, body: res.json() }
}

before(async () => {
  db = await pgliteDb()
  await migrate(db)
  await seed(db, { demo: true })
  app = await buildApp(db, { rateLimit: false })
  const admin = await login(DEMO_STAFF.phone, DEMO_STAFF.password)
  cookies.Administrateur = admin.cookie
  // Un compte par rôle, créé par l'administrateur.
  let n = 10
  for (const role of STAFF_ROLES.filter((r) => r !== 'Administrateur')) {
    const phone = `7711100${n++}`
    const res = await app.inject({ method: 'POST', url: '/api/admin/staff', payload: { name: `Agent ${role}`, phone, role }, headers: { cookie: admin.cookie } })
    assert.equal(res.statusCode, 201, role)
    cookies[role] = (await login(phone, res.json().temporaryPassword)).cookie
  }
})
after(async () => {
  await app.close()
  await db.close()
})

const as = (role: string, method: 'GET' | 'POST' | 'PUT' | 'DELETE', url: string, payload?: object) =>
  app.inject({ method, url, payload, headers: { cookie: cookies[role]! } })

describe('matrice des rôles', () => {
  test('tous les rôles de compte ont une ligne dans la matrice', () => {
    for (const role of STAFF_ROLES) assert.ok(MATRIX[role], role)
  })

  test('chaque route de l’espace mairie relève d’un module ; l’inconnu est le plus restrictif', () => {
    assert.equal(moduleOf('/api/admin/reports/:id/forward'), 'reports')
    assert.equal(moduleOf('/api/admin/slots/toggle'), 'agenda')
    assert.equal(moduleOf('/api/admin/voice-journals/:id'), 'contents')
    assert.equal(moduleOf('/api/admin/reportsX'), 'admin', 'pas de faux préfixe')
    assert.equal(moduleOf('/api/admin/nouveau-module'), 'admin')
  })

  test('la session renvoie les droits du rôle', async () => {
    const me = (await as('Services techniques', 'GET', '/api/auth/me')).json()
    assert.equal(me.role, 'Services techniques')
    assert.deepEqual(me.access, MATRIX['Services techniques'])
    const roles = (await as('Communication', 'GET', '/api/auth/roles')).json()
    assert.deepEqual(roles.roles, MATRIX)
  })

  test('consultation : chaque rôle lit ses modules, et seulement eux', async () => {
    const reads: [string, string][] = [
      ['/api/admin/reports', 'reports'],
      ['/api/admin/appointments', 'appointments'],
      ['/api/admin/slots', 'agenda'],
      ['/api/admin/budget', 'participation'],
      ['/api/admin/realisations', 'contents'],
      ['/api/admin/audit', 'admin'],
    ]
    for (const role of STAFF_ROLES) {
      for (const [url, module] of reads) {
        const expected = MATRIX[role]![module as keyof (typeof MATRIX)[string]] === 'none' ? 403 : 200
        assert.equal((await as(role, 'GET', url)).statusCode, expected, `${role} GET ${url}`)
      }
    }
  })

  test('modification : « consulter » ne suffit pas', async () => {
    const news = { title: { fr: 'Coupure d’eau' }, body: { fr: 'Mardi matin.' } }
    // Contenus : Communication modifie, Services techniques consulte seulement.
    assert.equal((await as('Communication', 'POST', '/api/admin/announcements', news)).statusCode, 201)
    assert.equal((await as('Services techniques', 'POST', '/api/admin/announcements', news)).statusCode, 403)
    assert.equal((await as('Maire', 'POST', '/api/admin/announcements', news)).statusCode, 403, 'le maire consulte les contenus')

    // Signalements : les services techniques traitent, la communication consulte.
    const created = await app.inject({ method: 'POST', url: '/api/reports', payload: { type: 'route', message: 'Nid-de-poule', phone: '77 123 45 67' } })
    const id = created.json().trackingId
    assert.equal((await as('Communication', 'POST', `/api/admin/reports/${id}/forward`, { service: 'Voirie' })).statusCode, 403)
    assert.equal((await as('Services techniques', 'POST', `/api/admin/reports/${id}/forward`, { service: 'Voirie' })).statusCode, 200)

    // Agenda : le cabinet bloque un créneau ; les relations avec les usagers ne le voient même pas.
    const slot = (await app.inject({ method: 'GET', url: '/api/slots' })).json()[0].id
    assert.equal((await as('Relations avec les usagers', 'POST', '/api/admin/slots/toggle', { id: slot })).statusCode, 403)
    assert.equal((await as('Cabinet du maire', 'POST', '/api/admin/slots/toggle', { id: slot })).statusCode, 200)

    // Envoi de médias : relève des contenus.
    const mp3 = Buffer.concat([Buffer.from('ID3\x04'), Buffer.alloc(60)])
    const upload = (role: string) =>
      app.inject({ method: 'POST', url: '/api/admin/uploads', payload: mp3, headers: { cookie: cookies[role]!, 'content-type': 'audio/mpeg' } })
    assert.equal((await upload('Services techniques')).statusCode, 403)
    assert.equal((await upload('Communication')).statusCode, 201)
  })

  test('comptes et quartiers : maire et administrateurs seulement', async () => {
    const account = { name: 'Nouvel agent', phone: '77 222 33 44', role: 'Communication' }
    assert.equal((await as('Cabinet du maire', 'POST', '/api/admin/staff', account)).statusCode, 403)
    assert.equal((await as('Cabinet du maire', 'GET', '/api/admin/staff')).statusCode, 403)
    assert.equal((await as('Maire', 'POST', '/api/admin/staff', account)).statusCode, 201)
    assert.equal((await as('Communication', 'POST', '/api/admin/quartiers', { name: 'Nouveau', chiefName: 'Chef' })).statusCode, 403)
  })
})
