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
import { hashPassword } from '../src/auth.js'

let db: Db
let app: FastifyInstance
const cookies: Record<string, string> = {}

/** remoteAddress : la connexion est limitée à 10 essais par adresse ; la mise en place en ouvre une par rôle. */
const login = async (phone: string, password: string, remoteAddress?: string) => {
  const res = await app.inject({ remoteAddress, method: 'POST', url: '/api/auth/login', payload: { identifier: phone, password } })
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
  // Un super-admin ne se crée pas depuis l'espace mairie (sauf par un autre super-admin) : ici, directement en base.
  await db.query(`INSERT INTO staff (phone, name, role, password_hash) VALUES ('771119999', 'Super', 'Super-admin', $1)`, [await hashPassword('mot de passe du super-admin')])
  cookies['Super-admin'] = (await login('771119999', 'mot de passe du super-admin', '10.1.9.9')).cookie
  for (const role of STAFF_ROLES.filter((r) => r !== 'Administrateur' && r !== 'Super-admin')) {
    const phone = `7711100${n++}`
    const res = await app.inject({ method: 'POST', url: '/api/admin/staff', payload: { name: `Agent ${role}`, phone, role }, headers: { cookie: admin.cookie } })
    assert.equal(res.statusCode, 201, role)
    const temporary = res.json().temporaryPassword
    const { cookie } = await login(phone, temporary, `10.1.0.${n}`)
    // Premier passage : le mot de passe provisoire doit être remplacé.
    const changed = await app.inject({ method: 'POST', url: '/api/auth/password', payload: { current: temporary, next: 'une phrase assez longue' }, headers: { cookie } })
    assert.equal(changed.statusCode, 200, role)
    cookies[role] = cookie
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
    assert.equal(moduleOf('/api/admin/aids/requests/:reference/status'), 'aids')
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
      ['/api/admin/aids/requests', 'aids'],
      ['/api/admin/audit', 'admin'],
      ['/api/admin/system', 'system'],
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

  test('aides : les dossiers et leurs photos restent aux agents qui les instruisent', async () => {
    const quartierId = (await app.inject({ method: 'GET', url: '/api/quartiers' })).json()[0].id
    const jpeg = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(60)])
    const photo = (await app.inject({ method: 'POST', url: '/api/uploads', payload: jpeg, headers: { 'content-type': 'image/jpeg' } })).json().id
    const dossier = { name: 'Awa Ba', phone: '77 888 99 00', quartierId, category: 'social', projectTitle: 'Soins', amount: 40000, message: 'Hospitalisation.', photoIds: [photo] }
    assert.equal((await app.inject({ method: 'POST', url: '/api/aids/requests', payload: dossier })).statusCode, 201)
    const url = `/api/files/${photo}`
    assert.equal((await as('Relations avec les usagers', 'GET', url)).statusCode, 200)
    assert.equal((await as('Services techniques', 'GET', url)).statusCode, 404, 'voit les signalements, pas les aides')
    assert.equal((await as('Communication', 'GET', url)).statusCode, 404)
    const program = { kind: 'aide', title: { fr: 'Aide Tabaski' }, description: { fr: 'Moutons.' }, deadline: '2099-01-01' }
    assert.equal((await as('Communication', 'POST', '/api/admin/aids/programs', program)).statusCode, 403)
    assert.equal((await as('Cabinet du maire', 'POST', '/api/admin/aids/programs', program)).statusCode, 201)
  })

  test('comptes et quartiers : maire et administrateurs seulement', async () => {
    const account = { name: 'Nouvel agent', phone: '77 222 33 44', role: 'Communication' }
    assert.equal((await as('Cabinet du maire', 'POST', '/api/admin/staff', account)).statusCode, 403)
    assert.equal((await as('Cabinet du maire', 'GET', '/api/admin/staff')).statusCode, 403)
    assert.equal((await as('Maire', 'POST', '/api/admin/staff', account)).statusCode, 201)
    assert.equal((await as('Communication', 'POST', '/api/admin/quartiers', { name: 'Nouveau', chiefName: 'Chef' })).statusCode, 403)
  })

  test('super-admin : seul un super-admin en nomme ou en désactive un autre', async () => {
    const promote = { name: 'Intrus', phone: '77 333 40 01', role: 'Super-admin' }
    assert.equal((await as('Administrateur', 'POST', '/api/admin/staff', promote)).statusCode, 403)
    assert.equal((await as('Maire', 'POST', '/api/admin/staff', promote)).statusCode, 403)
    const [sa] = await db.query<{ id: number }>(`SELECT id FROM staff WHERE role = 'Super-admin'`)
    assert.equal((await as('Administrateur', 'POST', `/api/admin/staff/${sa!.id}/deactivate`)).statusCode, 403)
    const created = await as('Super-admin', 'POST', '/api/admin/staff', { ...promote, name: 'Deuxième super-admin' })
    assert.equal(created.statusCode, 201)
    assert.equal((await as('Super-admin', 'POST', `/api/admin/staff/${created.json().staff.id}/deactivate`)).statusCode, 200)
    assert.equal((await as('Administrateur', 'GET', '/api/admin/system')).statusCode, 403, 'la supervision reste au super-admin')
  })
})

describe('mot de passe des agents', () => {
  test('mot de passe provisoire : rien d’autre n’est permis avant de le changer', async () => {
    const created = await as('Administrateur', 'POST', '/api/admin/staff', { name: 'Fatou Sow', phone: '77 333 44 55', role: 'Communication' })
    const temporary = created.json().temporaryPassword
    const first = await login('773334455', temporary)
    assert.equal(first.body.mustChangePassword, true)
    const blocked = await app.inject({ method: 'GET', url: '/api/admin/reports', headers: { cookie: first.cookie } })
    assert.equal(blocked.statusCode, 403)
    assert.equal(blocked.json().error, 'password-change-required')

    const change = (payload: object, cookie = first.cookie) =>
      app.inject({ method: 'POST', url: '/api/auth/password', payload, headers: { cookie } })
    assert.equal((await change({ current: 'faux', next: 'une phrase assez longue' })).statusCode, 403, 'ancien mot de passe faux')
    assert.equal((await change({ current: temporary, next: 'court' })).statusCode, 400, 'trop court')
    assert.equal((await change({ current: temporary, next: temporary })).statusCode, 400, 'identique')

    // Une autre session ouverte avec l'ancien mot de passe sera fermée.
    const other = await login('773334455', temporary)
    assert.equal((await change({ current: temporary, next: 'le phare des Mamelles' })).statusCode, 200)
    const me = await app.inject({ method: 'GET', url: '/api/auth/me', headers: { cookie: first.cookie } })
    assert.equal(me.json().mustChangePassword, false)
    assert.equal((await app.inject({ method: 'GET', url: '/api/admin/reports', headers: { cookie: first.cookie } })).statusCode, 200)
    assert.equal((await app.inject({ method: 'GET', url: '/api/auth/me', headers: { cookie: other.cookie } })).statusCode, 401, 'autre session fermée')

    // L'ancien mot de passe ne marche plus, le nouveau oui.
    const old = await app.inject({ method: 'POST', url: '/api/auth/login', payload: { identifier: '773334455', password: temporary } })
    assert.equal(old.statusCode, 401)
    await login('773334455', 'le phare des Mamelles')
  })
})

describe('agent relais', () => {
  const report = { type: 'eclairage', message: 'Lampadaire éteint', position: { lat: 14.72, lng: -17.49 }, phone: '77 222 33 44' }

  test('ne voit rien de l’espace mairie, mais signale pour un habitant et retrouve ses signalements', async () => {
    for (const url of ['/api/admin/reports', '/api/admin/appointments', '/api/admin/staff', '/api/admin/audit'])
      assert.equal((await as('Agent relais', 'GET', url)).statusCode, 403, url)

    const sent = await as('Agent relais', 'POST', '/api/reports', { ...report, relayFor: 'Moussa Fall' })
    assert.equal(sent.statusCode, 201)
    const id = sent.json().trackingId as string
    // Un autre agent signale aussi : il n'apparaît pas dans la liste de l'agent relais.
    await as('Administrateur', 'POST', '/api/reports', { ...report, relayFor: 'Awa Ndiaye' })

    const mine = await as('Agent relais', 'GET', '/api/relay/reports')
    assert.equal(mine.statusCode, 200)
    const list = mine.json() as { trackingId: string; relayFor: string; agentNote?: string }[]
    assert.deepEqual(list.map((r) => r.trackingId), [id])
    assert.equal(list[0]!.relayFor, 'Moussa Fall')
  })

  test('la liste demande une session', async () => {
    for (const url of ['/api/relay/reports', '/api/relay/appointments', '/api/relay/round'])
      assert.equal((await app.inject({ method: 'GET', url })).statusCode, 401, url)
  })

  test('tournée du jour : les signalements sont rattachés au quartier visité', async () => {
    const [q] = await db.query<{ id: string }>(`SELECT id FROM quartiers ORDER BY id LIMIT 1`)
    assert.equal((await as('Agent relais', 'PUT', '/api/relay/round', { quartierId: 'inconnu' })).statusCode, 400)
    const set = await as('Agent relais', 'PUT', '/api/relay/round', { quartierId: q!.id })
    assert.equal(set.statusCode, 200)
    assert.equal((await as('Agent relais', 'GET', '/api/relay/round')).json().quartierId, q!.id)

    const id = (await as('Agent relais', 'POST', '/api/reports', { ...report, relayFor: 'Fatou Gueye' })).json().trackingId as string
    const [row] = await db.query<{ quartier_id: string }>(`SELECT quartier_id FROM reports WHERE tracking_id = $1`, [id])
    assert.equal(row!.quartier_id, q!.id)
  })

  test('habitant prévenu : seulement un signalement réglé, et une seule fois', async () => {
    const id = (await as('Agent relais', 'POST', '/api/reports', { ...report, relayFor: 'Ibrahima Sarr' })).json().trackingId as string
    assert.equal((await as('Agent relais', 'POST', `/api/relay/reports/${id}/notified`)).statusCode, 404, 'pas encore réglé')
    await db.query(`UPDATE reports SET resolved_at = now() WHERE tracking_id = $1`, [id])
    assert.equal((await as('Administrateur', 'POST', `/api/relay/reports/${id}/notified`)).statusCode, 404, 'pas le signalement de cet agent')
    assert.equal((await as('Agent relais', 'POST', `/api/relay/reports/${id}/notified`)).statusCode, 200)
    assert.equal((await as('Agent relais', 'POST', `/api/relay/reports/${id}/notified`)).statusCode, 404, 'déjà prévenu')
    const mine = (await as('Agent relais', 'GET', '/api/relay/reports')).json() as { trackingId: string; relayNotifiedAt?: string }[]
    assert.ok(mine.find((r) => r.trackingId === id)!.relayNotifiedAt)
  })

  test('rendez-vous pour un habitant : réservé aux agents, retrouvé dans sa liste', async () => {
    const slot = ((await app.inject({ method: 'GET', url: '/api/slots' })).json() as { id: string; available: boolean }[]).find((s) => s.available)!
    const rdv = { subject: 'Demande d’aide sociale', name: 'Mariama Ba', phone: '77 444 55 66', slotId: slot.id, relay: true }
    assert.equal((await app.inject({ method: 'POST', url: '/api/appointments', payload: rdv })).statusCode, 403)
    const made = await as('Agent relais', 'POST', '/api/appointments', rdv)
    assert.equal(made.statusCode, 201)
    const list = (await as('Agent relais', 'GET', '/api/relay/appointments')).json() as { reference: string }[]
    assert.deepEqual(list.map((a) => a.reference), [made.json().reference])
  })

  test('chiffres pour le maire : réservés à qui voit les signalements', async () => {
    assert.equal((await as('Agent relais', 'GET', '/api/admin/relay-stats')).statusCode, 403)
    const res = await as('Maire', 'GET', '/api/admin/relay-stats')
    assert.equal(res.statusCode, 200)
    const stats = res.json()
    assert.ok(stats.totals.reports >= 4)
    // Habitants aidés = numéros distincts : le même habitant (77 222 33 44) dans les signalements, plus celui du rendez-vous.
    assert.equal(stats.totals.residents, 2)
    assert.equal(stats.totals.appointments, 1)
    const agent = stats.agents.find((a: { name: string }) => a.name === 'Agent Agent relais')
    assert.ok(agent.todayQuartierId)
    assert.ok(stats.quartiers.some((q: { roundDays: number }) => q.roundDays === 1))
  })
})
