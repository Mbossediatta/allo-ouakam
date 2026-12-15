/** Modules de l'espace mairie : base vide au départ, tout passe par l'API. */
import { after, before, describe, test } from 'node:test'
import assert from 'node:assert/strict'
import type { FastifyInstance } from 'fastify'
import { pgliteDb, type Db } from '../src/db.js'
import { migrate } from '../src/migrate.js'
import { DEMO_STAFF, seed } from '../src/seed.js'
import { buildApp } from '../src/app.js'

let db: Db
let app: FastifyInstance
let cookie: string

before(async () => {
  db = await pgliteDb()
  await migrate(db)
  await seed(db, { demo: true })
  app = await buildApp(db, { rateLimit: false })
  const res = await app.inject({ method: 'POST', url: '/api/auth/login', payload: { identifier: DEMO_STAFF.phone, password: DEMO_STAFF.password } })
  cookie = `ao_session=${res.cookies.find((c) => c.name === 'ao_session')!.value}`
})
after(async () => {
  await app.close()
  await db.close()
})

type Method = 'GET' | 'POST' | 'PUT' | 'DELETE'
const call = (method: Method, url: string, payload?: unknown, auth = true) =>
  app.inject({ method, url, payload: payload as object, headers: auth ? { cookie } : {} })
const inAYear = new Date(Date.now() + 365 * 86_400_000).toISOString().slice(0, 10)

describe('aucune donnée fictive au départ', () => {
  test('tout est vide sauf les quartiers et le compte de démonstration', async () => {
    for (const url of ['/api/admin/reports', '/api/admin/appointments', '/api/admin/realisations', '/api/admin/jobs', '/api/announcements']) {
      assert.deepEqual((await call('GET', url)).json(), [], url)
    }
    const budget = (await call('GET', '/api/admin/budget')).json()
    assert.equal(budget.projects.length, 0)
    assert.ok(budget.campaigns.every((c: { envelope: number }) => c.envelope === 0))
    const consultation = (await call('GET', '/api/admin/consultation')).json()
    assert.ok(consultation.every((c: { totals: object }) => Object.keys(c.totals).length === 0))
  })
})

describe('rendez-vous et agenda', () => {
  test('demande d’un habitant → confirmation par la mairie ; créneau pris une seule fois', async () => {
    const slots = (await call('GET', '/api/slots', undefined, false)).json()
    assert.equal(slots.length, 40)
    const slotId = slots[0].id
    const payload = { subject: 'Projet d’association', name: 'Awa Diop', phone: '77 111 22 33', slotId }
    const res = await call('POST', '/api/appointments', payload, false)
    assert.equal(res.statusCode, 201)
    const ref = res.json().reference
    assert.equal((await call('POST', '/api/appointments', payload, false)).statusCode, 409, 'créneau déjà pris')

    const after = (await call('GET', '/api/slots', undefined, false)).json()
    assert.equal(after.find((s: { id: string }) => s.id === slotId).available, false)

    assert.equal((await call('POST', `/api/admin/appointments/${ref}/status`, { status: 'confirmed' })).json().status, 'confirmed')
    // Refusé : le créneau se libère
    await call('POST', `/api/admin/appointments/${ref}/status`, { status: 'declined' })
    assert.equal((await call('GET', '/api/slots', undefined, false)).json().find((s: { id: string }) => s.id === slotId).available, true)
  })

  test('la mairie bloque puis rouvre un créneau', async () => {
    const id = (await call('GET', '/api/admin/slots')).json()[5].id
    assert.equal((await call('POST', '/api/admin/slots/toggle', { id })).json().blocked, true)
    const s = (await call('GET', '/api/admin/slots')).json().find((x: { id: string }) => x.id === id)
    assert.equal(s.blocked, true)
    assert.equal(s.available, false)
    assert.equal((await call('POST', '/api/admin/slots/toggle', { id })).json().blocked, false)
    assert.equal((await call('POST', '/api/admin/slots/toggle', { id: '2020-01-01T09:00:00.000Z' })).statusCode, 400)
  })
})

describe('contenus publiés', () => {
  test('actualité publiée par la mairie → visible sur le portail → retirée', async () => {
    const res = await call('POST', '/api/admin/announcements', { title: { fr: 'Coupure d’eau', wo: '' }, body: { fr: 'Mardi matin', wo: '' }, tag: { fr: 'Eau', wo: '' } })
    assert.equal(res.statusCode, 201)
    const id = res.json().id
    assert.equal((await call('GET', '/api/announcements', undefined, false)).json()[0].title.fr, 'Coupure d’eau')
    await call('DELETE', `/api/admin/announcements/${id}`)
    assert.deepEqual((await call('GET', '/api/announcements', undefined, false)).json(), [])
  })

  test('chantier : le coût reste interne, le statut change', async () => {
    const res = await call('POST', '/api/admin/realisations', {
      title: { fr: 'Pavage', wo: '' }, summary: { fr: 'Rue de la mosquée', wo: '' }, quartierId: 'taglou',
      status: 'planned', date: '2027-01-15', cost: 12_000_000, category: 'route',
    })
    assert.equal(res.statusCode, 201)
    const id = res.json().id
    assert.equal(res.json().lat, 14.7231, 'placé au centre du quartier')
    const pub = (await call('GET', `/api/realisations/${id}`, undefined, false)).json()
    assert.equal(pub.cost, undefined)
    assert.equal((await call('POST', `/api/admin/realisations/${id}/status`, { status: 'ongoing' })).json().status, 'ongoing')
    assert.equal((await call('POST', '/api/admin/realisations', { title: { fr: 'X', wo: '' } })).statusCode, 400)
  })

  test('offre d’emploi : les offres échues disparaissent du portail, pas de l’espace mairie', async () => {
    const base = { kind: 'emploi', title: 'Agent d’entretien', organisation: 'Mairie', quartierId: 'taglou', contact: '33 800 00 00' }
    await call('POST', '/api/admin/jobs', { ...base, deadline: inAYear })
    await call('POST', '/api/admin/jobs', { ...base, title: 'Offre close', deadline: '2020-01-01' })
    assert.equal((await call('GET', '/api/jobs', undefined, false)).json().length, 1)
    assert.equal((await call('GET', '/api/admin/jobs')).json().length, 2)
  })

  test('quartiers : ajout, doublon refusé (accents et casse ignorés), import, modification', async () => {
    const res = await call('POST', '/api/admin/quartiers', { name: 'Ngor Village', chiefName: 'Modou Fall' })
    assert.equal(res.json().id, 'ngor-village')
    assert.equal((await call('POST', '/api/admin/quartiers', { name: 'ngor  village', chiefName: 'X Y' })).statusCode, 409)
    const imp = (await call('POST', '/api/admin/quartiers/import', [{ name: 'Cite Avion', chiefName: 'A B' }, { name: 'Nouveau', chiefName: 'C D' }])).json()
    assert.deepEqual(imp.duplicates, ['Cite Avion'])
    assert.equal(imp.imported.length, 1)
    assert.equal((await call('PUT', '/api/admin/quartiers/ngor-village', { name: 'Ngor', chiefName: 'Modou Fall', lat: 14.75, lng: -17.51 })).json().lat, 14.75)
  })
})

describe('budget participatif et consultation', () => {
  test('campagne, projet, vote unique par numéro et par quartier, projet voté non supprimable', async () => {
    assert.equal((await call('POST', '/api/admin/budget/projects', { quartierId: 'mbenguene', title: { fr: 'Bancs', wo: '' }, description: { fr: 'Place', wo: '' }, cost: 5_000_000 })).statusCode, 201)
    const projectId = (await call('GET', '/api/budget/mbenguene', undefined, false)).json().projects[0].id
    // Campagne pas encore ouverte : vote refusé
    assert.equal((await call('POST', '/api/budget/votes', { phone: '771112233', projectId }, false)).statusCode, 409)
    await call('PUT', '/api/admin/budget/campaigns', { quartierId: 'mbenguene', envelope: 40_000_000, endsAt: inAYear })

    assert.equal((await call('POST', '/api/budget/votes', { phone: '771112233', projectId }, false)).statusCode, 200)
    assert.equal((await call('POST', '/api/budget/votes', { phone: '+221 77 111 22 33', projectId }, false)).json().error, 'already-voted')
    assert.equal((await call('GET', '/api/budget/mbenguene', undefined, false)).json().projects[0].votes, 1)
    assert.equal((await call('POST', '/api/budget/my-votes', { phone: '771112233' }, false)).json()[0].id, projectId)
    // L'ancienne adresse, qui mettait le numéro dans l'URL, n'existe plus.
    assert.equal((await call('GET', '/api/budget/my-votes?phone=771112233', undefined, false)).statusCode, 404)
    assert.equal((await call('DELETE', `/api/admin/budget/projects/${projectId}`)).json().error, 'has-votes')
  })

  test('consultation : jusqu’à 3 priorités connues, totaux par quartier', async () => {
    assert.equal((await call('POST', '/api/consultation', { quartierId: 'taglou', priorities: ['proprete', 'eau'] }, false)).statusCode, 201)
    await call('POST', '/api/consultation', { quartierId: 'taglou', priorities: ['proprete'] }, false)
    assert.deepEqual((await call('GET', '/api/consultation/taglou', undefined, false)).json().totals, { proprete: 2, eau: 1 })
    for (const priorities of [['inconnue'], ['eau', 'eau'], ['eau', 'sante', 'sport', 'ecoles']]) {
      assert.equal((await call('POST', '/api/consultation', { quartierId: 'taglou', priorities }, false)).statusCode, 400)
    }
  })
})

describe('comptes des agents', () => {
  test('création avec mot de passe provisoire, connexion, désactivation', async () => {
    const res = await call('POST', '/api/admin/staff', { name: 'Awa Diop', phone: '77 555 66 77', role: 'Communication' })
    assert.equal(res.statusCode, 201)
    const { staff, temporaryPassword } = res.json()
    const login = await app.inject({ method: 'POST', url: '/api/auth/login', payload: { identifier: '775556677', password: temporaryPassword } })
    assert.equal(login.statusCode, 200)
    const agentCookie = `ao_session=${login.cookies.find((c) => c.name === 'ao_session')!.value}`

    // Un agent « Communication » ne peut pas créer de compte
    const forbidden = await app.inject({ method: 'POST', url: '/api/admin/staff', headers: { cookie: agentCookie }, payload: { name: 'X Y', phone: '771234000', role: 'Maire' } })
    assert.equal(forbidden.statusCode, 403)

    assert.equal((await call('POST', `/api/admin/staff/${staff.id}/deactivate`)).json().active, false)
    // Sa session est fermée et il ne peut plus se connecter
    assert.equal((await app.inject({ method: 'GET', url: '/api/auth/me', headers: { cookie: agentCookie } })).statusCode, 401)
    assert.equal((await app.inject({ method: 'POST', url: '/api/auth/login', payload: { identifier: '775556677', password: temporaryPassword } })).statusCode, 401)
  })

  test('numéro déjà utilisé refusé ; on ne peut pas se désactiver soi-même', async () => {
    assert.equal((await call('POST', '/api/admin/staff', { name: 'Doublon', phone: DEMO_STAFF.phone, role: 'Maire' })).statusCode, 409)
    const me = (await call('GET', '/api/admin/staff')).json().find((s: { phone: string }) => s.phone === DEMO_STAFF.phone)
    assert.equal((await call('POST', `/api/admin/staff/${me.id}/deactivate`)).statusCode, 409)
  })

  test('chaque action de la mairie est au journal', async () => {
    const actions = (await call('GET', '/api/admin/audit')).json().map((e: { action: string }) => e.action)
    for (const a of ['Communiqué publié', 'Chantier ajouté', 'Offre publiée', 'Quartier ajouté', 'Projet de budget ajouté', 'Rendez-vous confirmé', 'Créneau bloqué', 'Compte d’agent créé', 'Compte d’agent désactivé']) {
      assert.ok(actions.includes(a), a)
    }
  })
})

describe('territoire : équipements, artisans, journal vocal, statistiques', () => {
  test('tout part vide', async () => {
    for (const url of ['/api/facilities', '/api/artisans', '/api/voice-journals']) {
      assert.deepEqual((await call('GET', url, undefined, false)).json(), [], url)
    }
  })

  test('écriture réservée aux agents', async () => {
    const res = await call('POST', '/api/admin/facilities', { kind: 'ecole', name: 'École', lat: 14.72, lng: -17.49 }, false)
    assert.equal(res.statusCode, 401)
  })

  test('les statistiques comptent les équipements et reprennent la population saisie', async () => {
    const q = (await call('GET', '/api/quartiers', undefined, false)).json().find((x: { id: string }) => x.id === 'taglou')
    const put = await call('PUT', '/api/admin/quartiers/taglou', { name: q.name, chiefName: 'Chef Taglou', lat: q.lat, lng: q.lng, population: 11800 })
    assert.equal(put.json().population, 11800)

    for (const [kind, name] of [['ecole', 'École Taglou 1'], ['ecole', 'École Taglou 2'], ['sante', 'Poste de santé'], ['marche', 'Marché']]) {
      const res = await call('POST', '/api/admin/facilities', { kind, name, quartierId: 'taglou', lat: 14.72, lng: -17.49 })
      assert.equal(res.statusCode, 201, name)
    }
    assert.equal((await call('POST', '/api/admin/facilities', { kind: 'ecole', name: 'X', quartierId: 'inconnu', lat: 1, lng: 1 })).statusCode, 400)

    const stats = (await call('GET', '/api/quartier-stats', undefined, false)).json()
    assert.deepEqual(stats.taglou, { population: 11800, ecoles: 2, sante: 1 })
    assert.deepEqual(stats.mbenguene, { population: 0, ecoles: 0, sante: 0 })

    const facilities = (await call('GET', '/api/facilities', undefined, false)).json()
    assert.equal(facilities.length, 4)
    assert.equal((await call('DELETE', `/api/admin/facilities/${facilities[0].id}`)).statusCode, 200)
    assert.equal((await call('GET', '/api/facilities', undefined, false)).json().length, 3)
  })

  test('annuaire des artisans : numéro validé et normalisé', async () => {
    const bad = await call('POST', '/api/admin/artisans', { name: 'Garage Gueye', trade: { fr: 'Mécanicien' }, quartierId: 'taglou', phone: '12' })
    assert.equal(bad.statusCode, 400)
    const res = await call('POST', '/api/admin/artisans', { name: 'Garage Gueye', trade: { fr: 'Mécanicien' }, quartierId: 'taglou', phone: '+221 77 123 45 67' })
    assert.equal(res.statusCode, 201)
    assert.equal(res.json().phone, '771234567')
    assert.deepEqual(res.json().trade, { fr: 'Mécanicien', wo: '' })
    assert.equal((await call('DELETE', `/api/admin/artisans/${res.json().id}`)).statusCode, 200)
  })

  test('journal vocal : le plus récent en premier', async () => {
    const base = { title: { fr: 'Les nouvelles de Ouakam' }, durationSec: 184, audioUrl: 'https://exemple.sn/journal.mp3' }
    assert.equal((await call('POST', '/api/admin/voice-journals', { ...base, week: '2026-12-01' })).statusCode, 201)
    assert.equal((await call('POST', '/api/admin/voice-journals', { ...base, week: '2026-12-08' })).statusCode, 201)
    assert.equal((await call('POST', '/api/admin/voice-journals', { ...base, week: '2026-12-15', audioUrl: 'javascript:alert(1)' })).statusCode, 400)
    const list = (await call('GET', '/api/voice-journals', undefined, false)).json()
    assert.deepEqual(list.map((j: { week: string }) => j.week), ['2026-12-08', '2026-12-01'])
  })
})
