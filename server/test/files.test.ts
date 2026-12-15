/** Pièces jointes et médias : format vérifié, accès réservé, rattachement unique, ménage. */
import { after, before, describe, test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { FastifyInstance } from 'fastify'
import { pgliteDb, type Db } from '../src/db.js'
import { migrate } from '../src/migrate.js'
import { DEMO_STAFF, seed } from '../src/seed.js'
import { buildApp } from '../src/app.js'
import { moveDiskFilesToDb, removeOrphans, sniff } from '../src/files.js'

let db: Db
let app: FastifyInstance
let cookie: string
let dir: string

// Débuts de fichiers réels, complétés pour dépasser la taille minimale.
const pad = (head: number[] | string, size = 64) => {
  const b = Buffer.alloc(size)
  ;(typeof head === 'string' ? Buffer.from(head, 'latin1') : Buffer.from(head)).copy(b)
  return b
}
const JPEG = pad([0xff, 0xd8, 0xff, 0xe0])
const WEBM = pad([0x1a, 0x45, 0xdf, 0xa3])
const MP3 = pad('ID3\x04')
const HTML = pad('<html><script>alert(1)</script>')

before(async () => {
  dir = await mkdtemp(join(tmpdir(), 'ao-files-'))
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
  await rm(dir, { recursive: true, force: true })
})

const upload = (body: Buffer, type: string, admin = false) =>
  app.inject({ method: 'POST', url: admin ? '/api/admin/uploads' : '/api/uploads', payload: body, headers: { 'content-type': type, ...(admin ? { cookie } : {}) } })
const get = (url: string, auth: boolean, headers: Record<string, string> = {}) =>
  app.inject({ method: 'GET', url, headers: { ...(auth ? { cookie } : {}), ...headers } })
const report = (extra: object) =>
  app.inject({ method: 'POST', url: '/api/reports', payload: { type: 'route', message: '', phone: '77 123 45 67', ...extra } })

describe('reconnaissance du format', () => {
  test('d’après le contenu, pas d’après l’en-tête', () => {
    assert.deepEqual(sniff(JPEG), { kind: 'image', mime: 'image/jpeg' })
    assert.deepEqual(sniff(WEBM), { kind: 'audio', mime: 'audio/webm' })
    assert.deepEqual(sniff(MP3), { kind: 'audio', mime: 'audio/mpeg' })
    assert.equal(sniff(HTML), null)
    assert.equal(sniff(pad('\0\0\0\x18ftypheic')), null, 'HEIC refusé')
  })

  test('un faux fichier image est refusé', async () => {
    assert.equal((await upload(HTML, 'image/jpeg')).statusCode, 415)
    assert.equal((await upload(JPEG, 'application/json')).statusCode, 400, 'pas de corps JSON')
  })
})

describe('pièces jointes d’un signalement', () => {
  test('envoi, rattachement, lecture réservée aux agents', async () => {
    const photo = await upload(JPEG, 'image/jpeg')
    assert.equal(photo.statusCode, 201)
    const voice = await upload(WEBM, 'audio/webm;codecs=opus')
    assert.equal(voice.statusCode, 201)
    const photoId = photo.json().id
    const voiceId = voice.json().id

    // Pas encore rattachée : personne ne la lit, pas même un agent.
    assert.equal((await get(`/api/files/${photoId}`, true)).statusCode, 404)

    // Une photo ne passe pas pour un message vocal.
    assert.equal((await report({ voiceId: photoId })).statusCode, 400)

    const res = await report({ photoId, voiceId })
    assert.equal(res.statusCode, 201)
    const trackingId = res.json().trackingId

    // Rattachée une seule fois.
    assert.equal((await report({ photoId })).statusCode, 400)

    // Le suivi public ne montre rien ; l'habitant sans session ne lit pas le fichier.
    assert.equal(res.json().hasPhoto, false)
    assert.equal((await get(`/api/files/${photoId}`, false)).statusCode, 404)

    const staffView = (await get('/api/admin/reports', true)).json().find((r: { trackingId: string }) => r.trackingId === trackingId)
    assert.equal(staffView.hasPhoto, true)
    assert.equal(staffView.hasVoice, true)
    assert.equal(staffView.photoUrl, `/api/files/${photoId}`)
    assert.equal(staffView.voiceUrl, `/api/files/${voiceId}`)

    const file = await get(staffView.photoUrl, true)
    assert.equal(file.statusCode, 200)
    assert.equal(file.headers['content-type'], 'image/jpeg')
    assert.equal(file.headers['cache-control'], 'private, no-store')
    assert.match(String(file.headers['content-security-policy']), /sandbox/)
    assert.deepEqual(file.rawPayload, JPEG)

    // Traiter le signalement garde les pièces jointes dans la réponse.
    const forwarded = await app.inject({ method: 'POST', url: `/api/admin/reports/${trackingId}/forward`, payload: { service: 'Voirie' }, headers: { cookie } })
    assert.equal(forwarded.json().photoUrl, staffView.photoUrl)
  })

  test('les pièces jointes abandonnées sont effacées après 24 h', async () => {
    const id = (await upload(JPEG, 'image/jpeg')).json().id
    assert.equal(await removeOrphans(db), 0, 'trop récent')
    await db.query(`UPDATE files SET created_at = now() - interval '25 hours' WHERE id = $1`, [id])
    assert.equal(await removeOrphans(db), 1)
    assert.equal((await db.query(`SELECT 1 FROM files WHERE id = $1`, [id])).length, 0)
    // Les fichiers rattachés restent.
    assert.ok((await db.query(`SELECT 1 FROM files WHERE report_id IS NOT NULL`)).length >= 2)
  })
})

describe('médias publiés par la mairie', () => {
  test('envoi réservé aux agents ; lecture publique, mise en cache, par plages', async () => {
    assert.equal((await upload(MP3, 'audio/mpeg')).statusCode, 201, 'un habitant peut envoyer un son…')
    const anonymous = await app.inject({ method: 'POST', url: '/api/admin/uploads', payload: MP3, headers: { 'content-type': 'audio/mpeg' } })
    assert.equal(anonymous.statusCode, 401, '…mais pas publier')

    const res = await upload(MP3, 'audio/mpeg', true)
    assert.equal(res.statusCode, 201)
    const { url } = res.json()

    const full = await get(url, false)
    assert.equal(full.statusCode, 200)
    assert.equal(full.headers['content-type'], 'audio/mpeg')
    assert.match(String(full.headers['cache-control']), /immutable/)

    const part = await get(url, false, { range: 'bytes=0-9' })
    assert.equal(part.statusCode, 206)
    assert.equal(part.headers['content-range'], `bytes 0-9/${MP3.length}`)
    assert.equal(part.rawPayload.length, 10)
    assert.equal((await get(url, false, { range: 'bytes=999-' })).statusCode, 416)

    // Le journal vocal accepte ce fichier.
    const journal = await app.inject({
      method: 'POST',
      url: '/api/admin/voice-journals',
      payload: { week: '2026-12-14', title: { fr: 'Semaine 51' }, durationSec: 120, audioUrl: url },
      headers: { cookie },
    })
    assert.equal(journal.statusCode, 201)
  })

  test('identifiant inconnu ou mal formé', async () => {
    assert.equal((await get('/api/files/../../etc/passwd', false)).statusCode, 404)
    assert.equal((await get('/api/files/AAAAAAAAAAAAAAAAAAAAAAAA', false)).statusCode, 404)
  })
})

describe('fichiers dans la base', () => {
  test('les fichiers d’avant la migration 9 sont repris depuis le disque, une seule fois', async () => {
    // Fiche publique sans octets, comme avant : le fichier est sur disque.
    const id = 'Ancien_fichier_disque_01'
    await db.query(`INSERT INTO files (id, kind, mime, size, public) VALUES ($1, 'image', 'image/jpeg', 0, true)`, [id])
    await db.query(`INSERT INTO files (id, kind, mime, size, public) VALUES ('Fichier_perdu_du_disque', 'image', 'image/jpeg', 0, true)`)
    assert.equal((await get(`/api/files/${id}`, false)).statusCode, 404, 'pas encore repris')
    await writeFile(join(dir, id), JPEG)

    const first = await moveDiskFilesToDb(db, dir)
    assert.equal(first.moved, 1)
    assert.deepEqual(first.missing, ['Fichier_perdu_du_disque'])
    const file = await get(`/api/files/${id}`, false)
    assert.equal(file.statusCode, 200)
    assert.equal(file.headers['content-length'], String(JPEG.length))
    assert.deepEqual(file.rawPayload, JPEG)
    // Le disque peut maintenant disparaître : le fichier reste lisible.
    await rm(join(dir, id))
    assert.equal((await get(`/api/files/${id}`, false, { range: 'bytes=0-3' })).rawPayload.length, 4)
    assert.equal((await moveDiskFilesToDb(db, dir)).moved, 0, 'rien à refaire')
    await db.query(`DELETE FROM files WHERE id = 'Fichier_perdu_du_disque'`)
  })
})
