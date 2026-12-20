/** Aides et financements : la mairie publie, l'habitant dépose son dossier, la mairie répond. */
import { after, before, describe, test } from 'node:test'
import assert from 'node:assert/strict'
import type { FastifyInstance } from 'fastify'
import { pgliteDb, type Db } from '../src/db.js'
import { migrate } from '../src/migrate.js'
import { DEMO_STAFF, seed } from '../src/seed.js'
import { buildApp } from '../src/app.js'
import { removeOrphans } from '../src/files.js'

let db: Db
let app: FastifyInstance
let cookie: string
let quartierId: string

const JPEG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(60)])
const MP3 = Buffer.concat([Buffer.from('ID3\x04', 'latin1'), Buffer.alloc(60)])
const inAMonth = new Date(Date.now() + 30 * 86_400_000).toISOString().slice(0, 10)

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
  // Une adresse par appel : la limite de dépôts par heure s'applique même quand les tests coupent la limite globale.
  app.inject({ method, url, payload: payload as object, headers: auth ? { cookie } : {}, remoteAddress: `10.9.${++ip >> 8}.${ip & 255}` })
let ip = 0
const upload = async (body: Buffer, type: string) =>
  (await app.inject({ method: 'POST', url: '/api/uploads', payload: body, headers: { 'content-type': type } })).json().id as string

const tabaski = {
  kind: 'aide',
  title: { fr: 'Aide Tabaski 2027', wo: 'Ndimbalu Tabaski 2027' },
  description: { fr: 'Un mouton pour les familles dans le besoin.' },
  documents: { fr: 'Carte d’identité, certificat de résidence' },
  deadline: inAMonth,
}

describe('aides publiées par la mairie', () => {
  test('publication, dépôt d’un dossier, un seul dossier par numéro, réponse lue dans Mon espace', async () => {
    const created = await call('POST', '/api/admin/aids/programs', tabaski)
    assert.equal(created.statusCode, 201)
    const programId = created.json().id

    const open = (await call('GET', '/api/aids', undefined, false)).json()
    assert.equal(open.length, 1)
    assert.equal(open[0].title.fr, 'Aide Tabaski 2027')
    assert.equal(open[0].documents.fr, 'Carte d’identité, certificat de résidence')

    const photo = await upload(JPEG, 'image/jpeg')
    const voice = await upload(MP3, 'audio/mpeg')
    const dossier = { programId, name: 'Awa Diop', phone: '77 111 22 33', quartierId, message: 'Veuve, quatre enfants.', photoIds: [photo], voiceId: voice }
    const res = await call('POST', '/api/aids/requests', dossier, false)
    assert.equal(res.statusCode, 201)
    const { reference, status } = res.json()
    assert.match(reference, /^AIDE-\d{4}-\d{5}$/)
    assert.equal(status, 'received')
    assert.equal(res.json().message, undefined, 'le message ne repart pas')

    // Même numéro écrit autrement : c'est le même habitant.
    assert.equal((await call('POST', '/api/aids/requests', { ...dossier, phone: '+221 771112233', photoIds: [], voiceId: undefined }, false)).json().error, 'already-applied')

    // La mairie voit tout le dossier, pièces jointes comprises.
    const [staffView] = (await call('GET', '/api/admin/aids/requests')).json()
    assert.equal(staffView.name, 'Awa Diop')
    assert.equal(staffView.message, 'Veuve, quatre enfants.')
    assert.equal(staffView.photoUrls.length, 1)
    assert.ok(staffView.voiceUrl)
    assert.equal((await call('GET', staffView.photoUrls[0])).statusCode, 200, 'un agent du module lit la photo')
    assert.equal((await call('GET', staffView.photoUrls[0], undefined, false)).statusCode, 404, 'personne d’autre')
    const programs = (await call('GET', '/api/admin/aids/programs')).json()
    assert.deepEqual(programs[0].counts, { total: 1, pending: 1, accepted: 0 })

    const answered = await call('POST', `/api/admin/aids/requests/${reference}/status`, { status: 'accepted', answer: 'Retrait à la mairie le 10 juin avec votre carte.' })
    assert.equal(answered.statusCode, 200)
    assert.ok(answered.json().decidedAt)

    const mine = (await call('POST', '/api/aids/mine', { phone: '771112233' }, false)).json()
    assert.equal(mine.length, 1)
    assert.equal(mine[0].status, 'accepted')
    assert.equal(mine[0].answer, 'Retrait à la mairie le 10 juin avec votre carte.')
    assert.equal(mine[0].programTitle.fr, 'Aide Tabaski 2027')
    assert.equal(mine[0].message, undefined)
    assert.equal(mine[0].phone, undefined)

    // Une aide qui a reçu des dossiers ne se supprime pas : on la ferme.
    assert.equal((await call('DELETE', `/api/admin/aids/programs/${programId}`)).statusCode, 409)
    assert.equal((await call('POST', `/api/admin/aids/programs/${programId}/closed`, { closed: true })).statusCode, 200)
    assert.equal((await call('GET', '/api/aids', undefined, false)).json().length, 0)
    const late = await call('POST', '/api/aids/requests', { ...dossier, phone: '77 999 88 77', photoIds: [], voiceId: undefined }, false)
    assert.equal(late.json().error, 'program-closed')
  })

  test('date limite passée : l’aide n’est plus proposée et refuse les dossiers', async () => {
    const id = (await call('POST', '/api/admin/aids/programs', { ...tabaski, deadline: '2020-01-01' })).json().id
    assert.ok(!(await call('GET', '/api/aids', undefined, false)).json().some((p: { id: string }) => p.id === id))
    const res = await call('POST', '/api/aids/requests', { programId: id, name: 'Moussa Fall', phone: '78 000 11 22', quartierId }, false)
    assert.equal(res.statusCode, 409)
    assert.equal((await call('DELETE', `/api/admin/aids/programs/${id}`)).statusCode, 200, 'sans dossier, elle se retire')
  })
})

describe('demande libre de financement', () => {
  test('projet, montant et explication obligatoires', async () => {
    const base = { name: 'Fatou Sow', phone: '76 555 44 33', quartierId }
    assert.equal((await call('POST', '/api/aids/requests', { ...base, message: 'Bonjour' }, false)).statusCode, 400, 'sans projet')
    assert.equal(
      (await call('POST', '/api/aids/requests', { ...base, category: 'projet', projectTitle: 'Atelier de couture', amount: 750000 }, false)).statusCode,
      400,
      'sans explication',
    )
    const ok = await call(
      'POST',
      '/api/aids/requests',
      { ...base, category: 'projet', projectTitle: 'Atelier de couture', amount: 750000, message: 'Achat de deux machines.' },
      false,
    )
    assert.equal(ok.statusCode, 201)
    // Plusieurs demandes libres restent possibles (projets différents).
    const voice = await upload(MP3, 'audio/mpeg')
    assert.equal(
      (await call('POST', '/api/aids/requests', { ...base, category: 'association', projectTitle: 'Tournoi de navétanes', amount: 300000, voiceId: voice }, false)).statusCode,
      201,
      'un message vocal suffit',
    )
    const staff = (await call('GET', '/api/admin/aids/requests')).json().filter((r: { name: string }) => r.name === 'Fatou Sow')
    assert.equal(staff.length, 2)
    assert.ok(staff.some((r: { amount: number; projectTitle: string }) => r.amount === 750000 && r.projectTitle === 'Atelier de couture'))
  })

  test('pièces jointes : rattachées une seule fois, jamais celles d’un signalement, gardées par le ménage', async () => {
    const photo = await upload(JPEG, 'image/jpeg')
    const base = { name: 'Ibrahima Ndiaye', phone: '70 123 45 67', quartierId, category: 'social', projectTitle: 'Frais de scolarité', amount: 50000, message: 'Rentrée.' }
    assert.equal((await call('POST', '/api/aids/requests', { ...base, photoIds: [photo] }, false)).statusCode, 201)
    assert.equal((await call('POST', '/api/aids/requests', { ...base, photoIds: [photo] }, false)).json().error, 'invalid-attachment', 'déjà rattachée')
    const voiceAsPhoto = await upload(MP3, 'audio/mpeg')
    assert.equal((await call('POST', '/api/aids/requests', { ...base, photoIds: [voiceAsPhoto] }, false)).json().error, 'invalid-attachment', 'mauvais type')

    await db.query(`UPDATE files SET created_at = now() - interval '2 days'`)
    await removeOrphans(db)
    const [{ n }] = (await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM files WHERE id = $1`, [photo])) as [{ n: number }]
    assert.equal(n, 1, 'la photo d’un dossier n’est pas un orphelin')
  })

  test('dépôt pour un habitant : réservé aux agents connectés', async () => {
    const payload = { name: 'Mame Diarra', phone: '77 444 55 66', quartierId, category: 'autre', projectTitle: 'Réparation toiture', amount: 100000, message: 'Pluies.', relay: true }
    assert.equal((await call('POST', '/api/aids/requests', payload, false)).statusCode, 403)
    assert.equal((await call('POST', '/api/aids/requests', payload)).statusCode, 201)
    const [row] = (await call('GET', '/api/admin/aids/requests')).json().filter((r: { name: string }) => r.name === 'Mame Diarra')
    assert.equal(row.relay, true)
  })
})
