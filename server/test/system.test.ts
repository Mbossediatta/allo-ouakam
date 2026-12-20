/** Supervision : visites sans donnée personnelle, erreurs regroupées, santé et activité des agents. */
import { after, before, describe, test } from 'node:test'
import assert from 'node:assert/strict'
import type { FastifyInstance } from 'fastify'
import { pgliteDb, type Db } from '../src/db.js'
import { migrate } from '../src/migrate.js'
import { DEMO_STAFF, seed } from '../src/seed.js'
import { buildApp } from '../src/app.js'
import { hashPassword } from '../src/auth.js'
import { normalizePath, recordError } from '../src/routes/system.js'

let db: Db
let app: FastifyInstance
let superCookie = ''
const PHONE_UA = 'Mozilla/5.0 (Linux; Android 13) Mobile Safari/537.36'
const DESKTOP_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/130.0'
let ip = 0
const send = (url: string, payload: object, ua = PHONE_UA) =>
  app.inject({ method: 'POST', url, payload, headers: { 'user-agent': ua }, remoteAddress: `10.9.0.${++ip % 250}` })

const login = async (phone: string, password: string) => {
  const res = await app.inject({ method: 'POST', url: '/api/auth/login', payload: { identifier: phone, password }, remoteAddress: `10.8.0.${++ip % 250}` })
  assert.equal(res.statusCode, 200)
  return `ao_session=${res.cookies.find((c) => c.name === 'ao_session')!.value}`
}

before(async () => {
  db = await pgliteDb()
  await migrate(db)
  await seed(db, { demo: true })
  app = await buildApp(db)
  await db.query(`INSERT INTO staff (phone, name, role, password_hash) VALUES ('771234000', 'Responsable du site', 'Super-admin', $1)`, [
    await hashPassword('mot de passe du super-admin'),
  ])
  superCookie = await login('771234000', 'mot de passe du super-admin')
})
after(async () => {
  await app.close()
  await db.close()
})

const overview = async () => {
  const res = await app.inject({ method: 'GET', url: '/api/admin/system', headers: { cookie: superCookie } })
  assert.equal(res.statusCode, 200)
  return res.json()
}

describe('supervision', () => {
  test('les adresses ne gardent jamais ce qui identifie quelqu’un', () => {
    assert.equal(normalizePath('/suivi/OUK-2026-00012?x=1'), '/suivi/…')
    assert.equal(normalizePath('/services/aides/demande/12'), '/services/aides/demande/…')
    assert.equal(normalizePath('/Services/Emploi#top'), '/services/emploi')
    assert.equal(normalizePath('/admin/journal'), null, 'l’espace mairie n’est pas compté')
    assert.equal(normalizePath('https://ailleurs.example/'), null)
  })

  test('visites : comptées par page, appareil et langue ; robots et espace mairie ignorés', async () => {
    assert.equal((await send('/api/metrics/view', { path: '/', lang: 'fr', entry: true })).statusCode, 204)
    await send('/api/metrics/view', { path: '/suivi/OUK-2026-00001', lang: 'fr' })
    await send('/api/metrics/view', { path: '/suivi/OUK-2026-00002', lang: 'wo' }, DESKTOP_UA)
    await send('/api/metrics/view', { path: '/', lang: 'wo', entry: true }, DESKTOP_UA)
    await send('/api/metrics/view', { path: '/' }, 'Googlebot/2.1')
    await send('/api/metrics/view', { path: '/admin' })
    await send('/api/metrics/view', { path: 42 })

    const { visits } = await overview()
    assert.equal(visits.today.views, 4)
    assert.equal(visits.today.visits, 2)
    assert.deepEqual(
      visits.pages.map((p: { key: string; views: number }) => [p.key, p.views]),
      [
        ['/', 2],
        ['/suivi/…', 2],
      ],
    )
    assert.equal(visits.devices.find((d: { key: string }) => d.key === 'mobile').views, 2)
    assert.equal(visits.langs.find((d: { key: string }) => d.key === 'wo').views, 2)
    const stored = await db.query(`SELECT * FROM page_views`)
    assert.ok(stored.every((r) => !JSON.stringify(r).includes('10.9.0.')), 'aucune adresse IP en base')
  })

  test('erreurs : regroupées, comptées, puis marquées comme réglées', async () => {
    for (let i = 0; i < 3; i++) await send('/api/metrics/error', { message: 'x is undefined', path: '/suivi/OUK-2026-00009', detail: 'at Suivi.tsx' })
    await recordError(db, 'server', 'connexion perdue', 'GET /api/reports')
    const { errors } = await overview()
    const client = errors.find((e: { source: string }) => e.source === 'client')
    assert.equal(client.count, 3)
    assert.equal(client.place, '/suivi/…')
    assert.match(client.detail, /téléphone/)
    assert.ok(errors.some((e: { source: string; place: string }) => e.source === 'server' && e.place === 'GET /api/reports'))

    const del = await app.inject({ method: 'DELETE', url: `/api/admin/system/errors/${client.id}`, headers: { cookie: superCookie } })
    assert.equal(del.statusCode, 200)
    assert.equal((await overview()).errors.length, 1)
    assert.equal((await app.inject({ method: 'DELETE', url: '/api/admin/system/errors', headers: { cookie: superCookie } })).statusCode, 200)
    assert.equal((await overview()).errors.length, 0)
  })

  test('santé et agents : place utilisée, dernière connexion', async () => {
    await login(DEMO_STAFF.phone, DEMO_STAFF.password)
    const { health, agents } = await overview()
    assert.ok(health.schemaVersion >= 12)
    assert.equal(typeof health.files.count, 'number')
    assert.ok(health.dbLimitBytes > 0)
    const demo = agents.find((a: { name: string }) => a.name === DEMO_STAFF.name)
    assert.ok(demo.lastLogin, 'la connexion est vue')
  })

  test('accès : sans connexion, refusé', async () => {
    assert.equal((await app.inject({ method: 'GET', url: '/api/admin/system' })).statusCode, 401)
  })
})
