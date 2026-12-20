/** Gestion dans l'espace mairie : suppression, modification, aide remise, alertes, journal en lecture seule. */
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
let quartierId: string
let ip = 0

const JPEG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(60)])
const inAWeek = new Date(Date.now() + 7 * 86_400_000).toISOString().slice(0, 10)

before(async () => {
  db = await pgliteDb()
  await migrate(db)
  await seed(db, { demo: true })
  app = await buildApp(db, { rateLimit: false })
  const res = await app.inject({ method: 'POST', url: '/api/auth/login', payload: { identifier: DEMO_STAFF.phone, password: DEMO_STAFF.password } })
  cookie = `ao_session=${res.cookies.find((c) => c.name === 'ao_session')!.value}`
  quartierId = (await app.inject({ method: 'GET', url: '/api/quartiers' })).json()[0].id
})
after(async () => {
  await app.close()
  await db.close()
})

type Method = 'GET' | 'POST' | 'PUT' | 'DELETE'
const call = (method: Method, url: string, payload?: unknown, auth = true) =>
  app.inject({ method, url, payload: payload as object, headers: auth ? { cookie } : {}, remoteAddress: `10.8.${++ip >> 8}.${ip & 255}` })
const upload = async () => (await app.inject({ method: 'POST', url: '/api/uploads', payload: JPEG, headers: { 'content-type': 'image/jpeg' } })).json().id as string
const fileCount = async (id: string) => (await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM files WHERE id = $1`, [id]))[0]!.n
const lastAction = async () => (await call('GET', '/api/admin/audit')).json()[0].action as string

describe('suppression', () => {
  test('signalement : supprimé avec sa photo, la trace reste au journal', async () => {
    const photoId = await upload()
    const id = (await call('POST', '/api/reports', { type: 'route', message: 'Doublon', phone: '77 123 45 67', photoId }, false)).json().trackingId
    assert.equal((await call('DELETE', `/api/admin/reports/${id}`)).statusCode, 200)
    assert.equal((await call('GET', `/api/reports/${id}`, undefined, false)).statusCode, 404)
    assert.equal(await fileCount(photoId), 0, 'la photo part avec')
    assert.equal(await lastAction(), 'Signalement supprimé')
    assert.equal((await call('DELETE', `/api/admin/reports/${id}`)).statusCode, 404)
  })

  test('rendez-vous : supprimé, le créneau se libère', async () => {
    const slotId = (await call('GET', '/api/slots', undefined, false)).json()[0].id
    const ref = (await call('POST', '/api/appointments', { subject: 'Projet de quartier', name: 'Awa Diop', phone: '77 111 22 33', slotId }, false)).json().reference
    assert.equal((await call('DELETE', `/api/admin/appointments/${ref}`)).statusCode, 200)
    assert.equal((await call('GET', '/api/slots', undefined, false)).json()[0].available, true)
  })

  test('le journal d’activité ne se modifie ni ne s’efface', async () => {
    for (const method of ['PUT', 'DELETE', 'POST'] as const) {
      assert.equal((await call(method, '/api/admin/audit', {})).statusCode, 404, method)
    }
  })
})

describe('aides', () => {
  test('aide remise après acceptation ; dossier supprimé avec ses pièces', async () => {
    const programId = (
      await call('POST', '/api/admin/aids/programs', { kind: 'aide', title: { fr: 'Aide Tabaski' }, description: { fr: 'Un mouton par famille.' }, deadline: inAWeek })
    ).json().id
    const photoId = await upload()
    const ref = (await call('POST', '/api/aids/requests', { programId, name: 'Moussa Fall', phone: '78 000 11 22', quartierId, photoIds: [photoId] }, false)).json().reference
    await call('POST', `/api/admin/aids/requests/${ref}/status`, { status: 'accepted', answer: 'Retrait samedi.' })
    const delivered = (await call('POST', `/api/admin/aids/requests/${ref}/status`, { status: 'delivered' })).json()
    assert.equal(delivered.status, 'delivered')
    assert.equal(delivered.answer, 'Retrait samedi.', 'la réponse est gardée')
    assert.equal((await call('GET', '/api/admin/aids/programs')).json()[0].counts.accepted, 1, 'une aide remise compte comme acceptée')
    assert.equal((await call('POST', '/api/aids/mine', { phone: '780001122' }, false)).json()[0].status, 'delivered')

    assert.equal((await call('DELETE', `/api/admin/aids/requests/${ref}`)).statusCode, 200)
    assert.equal(await fileCount(photoId), 0)
    assert.equal((await call('GET', '/api/admin/aids/requests')).json().length, 0)
    assert.equal(await lastAction(), 'Dossier d’aide supprimé')
  })
})

describe('modification des contenus', () => {
  test('actualité, offre, chantier, artisan et équipement se modifient', async () => {
    const news = (await call('POST', '/api/admin/announcements', { title: { fr: 'Coupure' }, body: { fr: 'Mardi.' } })).json()
    const edited = (await call('PUT', `/api/admin/announcements/${news.id}`, { title: { fr: 'Coupure d’eau' }, body: { fr: 'Mardi matin.' } })).json()
    assert.equal(edited.title.fr, 'Coupure d’eau')
    assert.equal(edited.date, news.date, 'la date de publication ne bouge pas')

    const job = { kind: 'emploi', title: 'Animateur', organisation: 'Mairie de Ouakam', quartierId, deadline: inAWeek, contact: '77 000 00 00' }
    const jobId = (await call('POST', '/api/admin/jobs', job)).json().id
    assert.equal((await call('PUT', `/api/admin/jobs/${jobId}`, { ...job, title: 'Animatrice' })).json().title, 'Animatrice')

    const work = { title: { fr: 'Route' }, summary: { fr: 'Pavage.' }, quartierId, status: 'planned', date: inAWeek, category: 'route' }
    const workId = (await call('POST', '/api/admin/realisations', work)).json().id
    const workEdited = (await call('PUT', `/api/admin/realisations/${workId}`, { ...work, status: 'ongoing', cost: 5000000 })).json()
    assert.equal(workEdited.status, 'ongoing')
    assert.equal(workEdited.cost, 5000000)

    const artisan = { name: 'Atelier Ndiaye', trade: { fr: 'Menuisier' }, quartierId, phone: '77 222 33 44' }
    const artisanId = (await call('POST', '/api/admin/artisans', artisan)).json().id
    assert.equal((await call('PUT', `/api/admin/artisans/${artisanId}`, { ...artisan, phone: '76 222 33 44' })).json().phone, '762223344')

    const facility = { kind: 'ecole', name: 'École A', quartierId, lat: 14.72, lng: -17.49 }
    const facilityId = (await call('POST', '/api/admin/facilities', facility)).json().id
    assert.equal((await call('PUT', `/api/admin/facilities/${facilityId}`, { ...facility, name: 'École B' })).json().name, 'École B')

    assert.equal((await call('PUT', '/api/admin/jobs/999999', job)).statusCode, 404)
  })
})

describe('alertes aux habitants', () => {
  test('affichées jusqu’à leur dernier jour, urgentes d’abord ; réservées aux contenus', async () => {
    assert.equal((await call('POST', '/api/admin/alerts', { level: 'info', message: { fr: 'Nettoyage samedi' }, endsOn: inAWeek })).statusCode, 201)
    const urgent = (await call('POST', '/api/admin/alerts', { level: 'urgent', message: { fr: 'Coupure d’eau demain' }, endsOn: inAWeek })).json()
    await call('POST', '/api/admin/alerts', { level: 'urgent', message: { fr: 'Ancienne alerte' }, endsOn: '2020-01-01' })

    const shown = (await call('GET', '/api/alerts', undefined, false)).json()
    assert.deepEqual(shown.map((a: { message: { fr: string } }) => a.message.fr), ['Coupure d’eau demain', 'Nettoyage samedi'])
    assert.equal((await call('GET', '/api/admin/alerts')).json().length, 3, 'la mairie voit aussi les anciennes')

    assert.equal((await call('PUT', `/api/admin/alerts/${urgent.id}`, { level: 'info', message: { fr: 'Coupure d’eau annulée' }, endsOn: inAWeek })).statusCode, 200)
    assert.equal((await call('DELETE', `/api/admin/alerts/${urgent.id}`)).statusCode, 200)
    assert.equal((await call('GET', '/api/alerts', undefined, false)).json().length, 1)
    assert.equal((await call('POST', '/api/admin/alerts', { level: 'info', message: { fr: 'x' }, endsOn: inAWeek }, false)).statusCode, 401)
  })
})
