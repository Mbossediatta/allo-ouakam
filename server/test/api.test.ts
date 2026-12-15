/** Tests de l'API sur une base PGlite en mémoire (aucune installation nécessaire). */
import { after, before, describe, test } from 'node:test'
import assert from 'node:assert/strict'
import type { FastifyInstance } from 'fastify'
import { pgliteDb, type Db } from '../src/db.js'
import { migrate } from '../src/migrate.js'
import { DEMO_STAFF, seed } from '../src/seed.js'
import { buildApp } from '../src/app.js'

let db: Db
let app: FastifyInstance

before(async () => {
  db = await pgliteDb()
  await migrate(db)
  await migrate(db) // relancer les migrations ne doit rien casser
  await seed(db, { demo: true })
  app = await buildApp(db, { rateLimit: false })
})
after(async () => {
  await app.close()
  await db.close()
})

const login = async (password = DEMO_STAFF.password) => {
  const res = await app.inject({ method: 'POST', url: '/api/auth/login', payload: { identifier: '+221 77 000 00 00', password } })
  const cookie = res.cookies.find((c) => c.name === 'ao_session')
  return { res, cookie: cookie ? `ao_session=${cookie.value}` : undefined, setCookie: cookie }
}

const validReport = { type: 'route', message: 'Trou dans la chaussée', hasVoice: false, hasPhoto: true, position: { lat: 14.72, lng: -17.49 }, phone: '77 123 45 67' }
/** Les signalements partent vides : chaque test crée les siens. */
const createReport = async () => (await app.inject({ method: 'POST', url: '/api/reports', payload: validReport })).json().trackingId as string

describe('signalements publics', () => {
  test('un habitant envoie un signalement et reçoit un numéro de suivi', async () => {
    const res = await app.inject({ method: 'POST', url: '/api/reports', payload: validReport })
    assert.equal(res.statusCode, 201)
    const body = res.json()
    assert.match(body.trackingId, /^OUK-\d{4}-\d{5}$/)
    assert.equal(body.steps[0].step, 'received')
    assert.ok(body.steps[0].date)
  })

  test('le suivi public ne dévoile ni message, ni téléphone, ni position', async () => {
    const id = await createReport()
    const res = await app.inject({ method: 'GET', url: '/api/reports/' + id.toLowerCase() })
    assert.equal(res.statusCode, 200)
    const body = res.json()
    assert.equal(body.trackingId, id)
    assert.equal(body.message, '')
    assert.equal(body.phone, '')
    assert.equal(body.position, undefined)
  })

  test('numéro inconnu : 404', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/reports/OUK-2026-00000' })
    assert.equal(res.statusCode, 404)
  })

  test('signalements invalides refusés', async () => {
    for (const payload of [
      { ...validReport, phone: '12345' },
      { ...validReport, type: 'inconnu' },
      { ...validReport, message: '', hasVoice: false },
      { ...validReport, message: 'x'.repeat(501) },
      { ...validReport, position: { lat: 200, lng: 0 } },
    ]) {
      const res = await app.inject({ method: 'POST', url: '/api/reports', payload })
      assert.equal(res.statusCode, 400, JSON.stringify(payload).slice(0, 80))
    }
  })

  test('les quartiers sont servis', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/quartiers' })
    assert.equal(res.json().length, 6)
  })
})

describe('connexion des agents', () => {
  test('mauvais mot de passe : refusé, sans cookie', async () => {
    const { res, cookie } = await login('mauvais')
    assert.equal(res.statusCode, 401)
    assert.equal(cookie, undefined)
  })

  test('bon mot de passe : cookie httpOnly, strict, limité à /api', async () => {
    const { res, setCookie } = await login()
    assert.equal(res.statusCode, 200)
    assert.equal(res.json().name, DEMO_STAFF.name)
    assert.ok(setCookie?.httpOnly)
    assert.equal(setCookie?.sameSite, 'Strict')
    assert.equal(setCookie?.path, '/api')
  })

  test('déconnexion : la session ne marche plus', async () => {
    const { cookie } = await login()
    assert.equal((await app.inject({ method: 'GET', url: '/api/auth/me', headers: { cookie } })).statusCode, 200)
    await app.inject({ method: 'POST', url: '/api/auth/logout', headers: { cookie } })
    assert.equal((await app.inject({ method: 'GET', url: '/api/auth/me', headers: { cookie } })).statusCode, 401)
  })

  test('le mot de passe n’est jamais stocké en clair', async () => {
    const [row] = await db.query<{ password_hash: string }>(`SELECT password_hash FROM staff WHERE phone = $1`, [DEMO_STAFF.phone])
    assert.ok(row?.password_hash.startsWith('scrypt$'))
    assert.ok(!row?.password_hash.includes(DEMO_STAFF.password))
  })
})

describe('espace mairie', () => {
  test('sans session : tout est refusé', async () => {
    for (const [method, url] of [['GET', '/api/admin/reports'], ['GET', '/api/admin/audit'], ['POST', '/api/admin/reports/OUK-2026-12345/resolve']] as const) {
      assert.equal((await app.inject({ method, url, payload: method === 'POST' ? {} : undefined })).statusCode, 401, url)
    }
    assert.equal((await app.inject({ method: 'GET', url: '/api/admin/reports', headers: { cookie: 'ao_session=faux' } })).statusCode, 401)
  })

  test('un agent transmet, règle puis rouvre un signalement ; tout est au journal', async () => {
    const { cookie } = await login()
    const id = await createReport()
    const list = (await app.inject({ method: 'GET', url: '/api/admin/reports', headers: { cookie } })).json()
    assert.ok(list.some((r: { trackingId: string }) => r.trackingId === id))
    assert.ok(list[0].phone, 'la mairie voit le téléphone')

    let res = await app.inject({ method: 'POST', url: `/api/admin/reports/${id}/forward`, headers: { cookie }, payload: { service: 'Éclairage public' } })
    assert.equal(res.statusCode, 200)
    assert.equal(res.json().service, 'Éclairage public')
    assert.ok(res.json().steps[1].date)

    res = await app.inject({ method: 'POST', url: `/api/admin/reports/${id}/resolve`, headers: { cookie }, payload: { note: 'Ampoules changées' } })
    assert.equal(res.json().agentNote, 'Ampoules changées')
    assert.ok(res.json().steps[2].date)

    res = await app.inject({ method: 'POST', url: `/api/admin/reports/${id}/reopen`, headers: { cookie } })
    assert.equal(res.json().steps[2].date, undefined)

    const journal = (await app.inject({ method: 'GET', url: '/api/admin/audit', headers: { cookie } })).json()
    const actions = journal.filter((e: { target: string }) => e.target === id).map((e: { action: string }) => e.action)
    assert.deepEqual(actions, ['Signalement rouvert', 'Signalement marqué réglé', 'Signalement transmis à « Éclairage public »'])
    assert.equal(journal[0].who, DEMO_STAFF.name)
  })

  test('service inconnu ou signalement inexistant refusés', async () => {
    const { cookie } = await login()
    assert.equal((await app.inject({ method: 'POST', url: '/api/admin/reports/' + (await createReport()) + '/forward', headers: { cookie }, payload: { service: 'Pirates' } })).statusCode, 400)
    assert.equal((await app.inject({ method: 'POST', url: '/api/admin/reports/OUK-0000-0/forward', headers: { cookie }, payload: { service: 'Voirie' } })).statusCode, 404)
  })
})

describe('partage des actualités', () => {
  test('une actualité se lit seule ; sa page de partage donne un aperçu sûr et renvoie vers le site', async () => {
    const [a] = await db.query<{ id: number }>(
      `INSERT INTO announcements (title, body, tag, photo) VALUES ($1, $2, $3, $4) RETURNING id`,
      [{ fr: 'Victoire <script>alert(1)</script> "pirogues"', wo: '' }, { fr: 'Bravo & merci', wo: '' }, null, '/api/files/abcdefghijklmnopqrstuvwx'],
    )
    assert.equal((await app.inject({ method: 'GET', url: `/api/announcements/${a!.id}` })).json().body.fr, 'Bravo & merci')
    assert.equal((await app.inject({ method: 'GET', url: '/api/announcements/999999' })).statusCode, 404)

    const res = await app.inject({ method: 'GET', url: `/api/partage/actualites/${a!.id}`, headers: { host: 'ouakam.test' } })
    assert.equal(res.statusCode, 200)
    assert.match(res.headers['content-type'] as string, /^text\/html/)
    assert.ok(!res.body.includes('<script>'), 'le titre est échappé')
    assert.ok(res.body.includes('Victoire &lt;script&gt;alert(1)&lt;/script&gt; &quot;pirogues&quot;'))
    assert.ok(res.body.includes(`url=http://ouakam.test/actualites/${a!.id}`))
    assert.ok(res.body.includes('content="http://ouakam.test/api/files/abcdefghijklmnopqrstuvwx"'))

    const unknown = await app.inject({ method: 'GET', url: '/api/partage/actualites/abc' })
    assert.equal(unknown.statusCode, 302)
  })
})

describe('mes demandes', () => {
  test('lues dans la base par numéro, sans message, position ni téléphone ; état à jour', async () => {
    const phone = '78 555 44 33'
    const created = (await app.inject({ method: 'POST', url: '/api/reports', payload: { ...validReport, phone } })).json()
    const { cookie } = await login()
    await app.inject({ method: 'POST', url: `/api/admin/reports/${created.trackingId}/resolve`, payload: { note: '' }, headers: { cookie: cookie! } })

    const mine = (await app.inject({ method: 'POST', url: '/api/reports/mine', payload: { phone: '+221785554433' } })).json()
    assert.equal(mine.length, 1)
    assert.equal(mine[0].trackingId, created.trackingId)
    assert.equal(mine[0].message, '')
    assert.equal(mine[0].phone, '')
    assert.equal(mine[0].position, undefined)
    assert.ok(mine[0].steps.find((s: { step: string; date?: string }) => s.step === 'resolved')?.date, 'état réglé visible')

    assert.deepEqual((await app.inject({ method: 'POST', url: '/api/reports/mine', payload: { phone: '780000001' } })).json(), [])
    assert.equal((await app.inject({ method: 'POST', url: '/api/reports/mine', payload: { phone: 'abc' } })).statusCode, 400)
  })
})

describe('signalement pour un habitant (agent relais)', () => {
  test('réservé aux agents connectés, et inscrit au journal à leur nom', async () => {
    const payload = { ...validReport, relayFor: 'Awa Diop' }
    const anonymous = await app.inject({ remoteAddress: '10.0.0.9', method: 'POST', url: '/api/reports', payload })
    assert.equal(anonymous.statusCode, 403)
    assert.equal(anonymous.json().error, 'relay-staff-only')

    const { cookie } = await login()
    const res = await app.inject({ remoteAddress: '10.0.0.9', method: 'POST', url: '/api/reports', payload, headers: { cookie: cookie! } })
    assert.equal(res.statusCode, 201)
    const id = res.json().trackingId as string
    const [row] = await db.query<{ relay_for: string }>(`SELECT relay_for FROM reports WHERE tracking_id = $1`, [id])
    assert.equal(row!.relay_for, 'Awa Diop')
    const logged = await db.query(`SELECT 1 FROM audit WHERE action = 'Signalement fait pour un habitant' AND target = $1`, [`${id} · Awa Diop`])
    assert.equal(logged.length, 1)

    // Sans nom d'habitant, un signalement ordinaire reste ouvert à tous.
    assert.equal((await app.inject({ remoteAddress: '10.0.0.9', method: 'POST', url: '/api/reports', payload: { ...validReport, relayFor: '  ' } })).statusCode, 201)
  })
})

describe('santé du service (surveillance)', () => {
  test('200 quand la base répond, aussi en HEAD', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/health' })
    assert.equal(res.statusCode, 200)
    assert.equal(res.json().ok, true)
    assert.equal(res.json().db, 'ok')
    assert.equal(res.headers['cache-control'], 'no-store')
    assert.equal((await app.inject({ method: 'HEAD', url: '/api/health' })).statusCode, 200)
  })

  test('version légère, sans la base', async () => {
    const broken: Db = { ...db, query: async () => { throw new Error('connexion perdue') } }
    const down = await buildApp(broken, { rateLimit: false })
    assert.equal((await down.inject({ method: 'GET', url: '/api/health/live' })).statusCode, 200)
    await down.close()
  })

  test('503 quand la base ne répond plus', async () => {
    const broken: Db = { ...db, query: async () => { throw new Error('connexion perdue') } }
    const down = await buildApp(broken, { rateLimit: false })
    const res = await down.inject({ method: 'GET', url: '/api/health' })
    assert.equal(res.statusCode, 503)
    assert.deepEqual(res.json(), { ok: false, db: 'down' })
    await down.close()
  })
})
