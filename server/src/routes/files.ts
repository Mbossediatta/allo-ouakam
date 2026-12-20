/**
 * Envoi et lecture des fichiers.
 * - POST /api/uploads : un habitant joint une photo ou un message vocal à son signalement ou à son dossier d'aide.
 *   Le fichier est privé : seuls les agents du module concerné peuvent le lire, une fois rattaché.
 * - POST /api/admin/uploads : un agent publie un média (journal vocal…). Le fichier est public.
 * - GET /api/files/:id : lecture, avec prise en charge des plages (Safari en a besoin pour lire un son ou une vidéo).
 * Les octets sont dans la base (voir files.ts).
 * Le corps de la requête est le fichier brut (Content-Type image/… ou audio/…), sans formulaire multipart.
 */
import type { FastifyInstance, FastifyReply } from 'fastify'
import type { Db } from '../db.js'
import { audit, COOKIE, requireStaff, staffFromToken } from '../auth.js'
import { fileUrl, readBytes, saveFile, sniff, type FileKind } from '../files.js'
import { accessFor } from '../permissions.js'

const MB = 1024 * 1024
/** Plafonds : une photo déjà réduite par le site pèse moins de 1 Mo ; 5 min de voix en Opus, moins de 3 Mo. */
const LIMITS = { image: 8 * MB, audio: 6 * MB }
const ADMIN_LIMIT = 40 * MB

type FileRow = {
  id: string
  kind: FileKind
  mime: string
  size: number
  public: boolean
  report_id: string | null
  aid_request_id: string | null
  stored: boolean
}

export async function filesRoutes(app: FastifyInstance, { db }: { db: Db }) {
  // Le fichier arrive tel quel ; ce lecteur ne vaut que pour les routes de ce module.
  app.addContentTypeParser(/^(image|audio)\//, { parseAs: 'buffer' }, (_req, body, done) => done(null, body))

  const check = (body: unknown, reply: FastifyReply, max: number) => {
    if (!Buffer.isBuffer(body) || body.length === 0) return void reply.code(415).send({ error: 'unsupported-file' })
    const format = sniff(body)
    if (!format) return void reply.code(415).send({ error: 'unsupported-file' })
    if (body.length > max) return void reply.code(413).send({ error: 'file-too-large' })
    return format
  }

  app.post(
    '/api/uploads',
    { bodyLimit: Math.max(LIMITS.image, LIMITS.audio), config: { rateLimit: { max: 20, timeWindow: '1 hour' } } },
    async (req, reply) => {
      const format = check(req.body, reply, Infinity)
      if (!format) return
      if ((req.body as Buffer).length > LIMITS[format.kind]) return reply.code(413).send({ error: 'file-too-large' })
      const id = await saveFile(db, req.body as Buffer, { ...format, public: false })
      return reply.code(201).send({ id, kind: format.kind })
    },
  )

  await app.register(async (admin) => {
    admin.addHook('preHandler', requireStaff(db))
    admin.post('/api/admin/uploads', { bodyLimit: ADMIN_LIMIT }, async (req, reply) => {
      const format = check(req.body, reply, ADMIN_LIMIT)
      if (!format) return
      const id = await saveFile(db, req.body as Buffer, { ...format, public: true, staffId: req.staff!.id })
      await audit(db, req.staff!, format.kind === 'audio' ? 'Fichier audio envoyé' : 'Image envoyée', `${Math.ceil((req.body as Buffer).length / 1024)} Ko`)
      return reply.code(201).send({ id, kind: format.kind, url: fileUrl(id) })
    })
  })

  app.get<{ Params: { id: string } }>('/api/files/:id', async (req, reply) => {
    const [file] = /^[A-Za-z0-9_-]{24}$/.test(req.params.id)
      ? await db.query<FileRow>(
          `SELECT id, kind, mime, size, public, report_id, aid_request_id, data IS NOT NULL AS stored FROM files WHERE id = $1`,
          [req.params.id],
        )
      : []
    // Fichier d'un signalement ou d'un dossier d'aide : réservé aux agents du module, et seulement une fois rattaché.
    // Même réponse qu'un fichier inexistant, pour ne rien révéler.
    const mayReadPrivate = async (f: FileRow) => {
      const module = f.report_id ? 'reports' : f.aid_request_id ? 'aids' : null
      if (!module) return false
      const staff = await staffFromToken(db, req.cookies[COOKIE])
      return !!staff && accessFor(staff.role)[module] !== 'none'
    }
    if (!file || (!file.public && !(await mayReadPrivate(file)))) return reply.code(404).send({ error: 'not-found' })

    // Fiche sans octets : fichier d'avant la migration 9 pas encore repris (voir moveDiskFilesToDb).
    if (!file.stored) return reply.code(404).send({ error: 'not-found' })
    const size = file.size

    reply
      .header('Content-Type', file.mime)
      .header('Content-Disposition', 'inline')
      .header('Accept-Ranges', 'bytes')
      // Un fichier ne peut jamais s'exécuter comme une page.
      .header('Content-Security-Policy', "default-src 'none'; sandbox")
      .header('Cache-Control', file.public ? 'public, max-age=31536000, immutable' : 'private, no-store')
      // Le relais de Vercel garde une seule réponse par adresse, sans tenir compte du morceau demandé :
      // il servait à tout le monde les 2 octets que le téléphone demande d'abord (« bytes=0-1 »),
      // et l'audio comme la vidéo ne se lisaient plus. Seul le navigateur garde le fichier.
      .header('CDN-Cache-Control', 'no-store')
      .header('Vercel-CDN-Cache-Control', 'no-store')

    const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range ?? '')
    if (range && (range[1] || range[2])) {
      let start = range[1] ? Number(range[1]) : size - Number(range[2])
      let end = range[1] && range[2] ? Number(range[2]) : size - 1
      start = Math.max(0, start)
      end = Math.min(end, size - 1)
      if (start > end) return reply.code(416).header('Content-Range', `bytes */${size}`).send()
      return reply
        .code(206)
        .header('Content-Range', `bytes ${start}-${end}/${size}`)
        .header('Content-Length', end - start + 1)
        .send(await readBytes(db, file.id, { start, length: end - start + 1 }))
    }
    return reply.header('Content-Length', size).send(await readBytes(db, file.id))
  })
}
