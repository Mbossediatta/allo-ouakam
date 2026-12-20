/**
 * Fichiers envoyés : reconnaissance du format, stockage dans la base, ménage.
 * Le format est lu dans les premiers octets du fichier : un fichier dont le contenu
 * n'est pas une image ou un son connus est refusé, quel que soit son nom ou l'en-tête envoyé.
 * Les octets sont dans la base (files.data), avec la fiche : une sauvegarde de la base suffit,
 * et un hébergement dont le disque s'efface (Render sans disque) ne perd rien.
 */
import { randomBytes } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { Db } from './db.js'

/** video : seulement déposée par l'import (scripts/media/), jamais par envoi : sniff ne la reconnaît pas. */
export type FileKind = 'image' | 'audio' | 'video'

/** Format reconnu d'après la signature du fichier ; null si inconnu. */
export function sniff(buf: Buffer): { kind: Exclude<FileKind, 'video'>; mime: string } | null {
  const at = (offset: number, ascii: string) => buf.length >= offset + ascii.length && buf.toString('latin1', offset, offset + ascii.length) === ascii
  if (buf.length < 12) return null
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return { kind: 'image', mime: 'image/jpeg' }
  if (at(0, '\x89PNG\r\n\x1a\n')) return { kind: 'image', mime: 'image/png' }
  if (at(0, 'RIFF') && at(8, 'WEBP')) return { kind: 'image', mime: 'image/webp' }
  // Chrome et Firefox enregistrent en WebM/Opus, Safari en MP4/AAC.
  if (buf[0] === 0x1a && buf[1] === 0x45 && buf[2] === 0xdf && buf[3] === 0xa3) return { kind: 'audio', mime: 'audio/webm' }
  if (at(0, 'OggS')) return { kind: 'audio', mime: 'audio/ogg' }
  // Conteneur MP4 : on écarte les images HEIC/AVIF, qui partagent la même enveloppe.
  if (at(4, 'ftyp')) return ['heic', 'heix', 'mif1', 'msf1', 'avif'].some((b) => at(8, b)) ? null : { kind: 'audio', mime: 'audio/mp4' }
  if (at(0, 'ID3') || (buf[0] === 0xff && (buf[1]! & 0xe0) === 0xe0)) return { kind: 'audio', mime: 'audio/mpeg' }
  if (at(0, 'RIFF') && at(8, 'WAVE')) return { kind: 'audio', mime: 'audio/wav' }
  return null
}

/** Identifiant tiré au hasard : impossible à deviner. */
const newId = () => randomBytes(18).toString('base64url')

export const fileUrl = (id: string) => `/api/files/${id}`
/** Reconnaît une adresse de fichier servie par ce serveur. */
export const FILE_URL = /^\/api\/files\/[A-Za-z0-9_-]{24}$/

/** PostgreSQL rend un Buffer, PGlite un Uint8Array. */
export const toBuffer = (v: unknown) => (Buffer.isBuffer(v) ? v : Buffer.from(v as Uint8Array))

export async function saveFile(db: Pick<Db, 'query'>, buf: Buffer, meta: { kind: FileKind; mime: string; public: boolean; staffId?: number }) {
  const id = newId()
  await db.query(`INSERT INTO files (id, kind, mime, size, public, staff_id, data) VALUES ($1, $2, $3, $4, $5, $6, $7)`, [
    id,
    meta.kind,
    meta.mime,
    buf.length,
    meta.public,
    meta.staffId ?? null,
    buf,
  ])
  return id
}

/** Octets d'un fichier : en entier, ou un morceau (start compté à partir de 0). null si absent. */
export async function readBytes(db: Pick<Db, 'query'>, id: string, range?: { start: number; length: number }) {
  const [row] = range
    ? await db.query<{ chunk: unknown }>(`SELECT substring(data FROM $2 FOR $3) AS chunk FROM files WHERE id = $1 AND data IS NOT NULL`, [
        id,
        range.start + 1,
        range.length,
      ])
    : await db.query<{ chunk: unknown }>(`SELECT data AS chunk FROM files WHERE id = $1 AND data IS NOT NULL`, [id])
  return row ? toBuffer(row.chunk) : null
}

/**
 * Ménage : les photos et messages vocaux envoyés mais jamais rattachés à un signalement ni à un dossier d'aide
 * (formulaire abandonné) sont effacés après 24 h.
 */
export async function removeOrphans(db: Db) {
  const rows = await db.query<{ id: string }>(
    `DELETE FROM files WHERE report_id IS NULL AND aid_request_id IS NULL AND NOT public
       AND created_at < now() - interval '24 hours' RETURNING id`,
  )
  return rows.length
}

/**
 * Reprise des fichiers envoyés avant la migration 9, quand les octets étaient sur disque (UPLOAD_DIR) :
 * ils sont copiés dans la base. Les fichiers du disque ne sont pas effacés. Sans effet une fois tout repris.
 */
export async function moveDiskFilesToDb(db: Db, dir: string) {
  const pending = await db.query<{ id: string }>(`SELECT id FROM files WHERE data IS NULL`)
  let moved = 0
  const missing: string[] = []
  for (const { id } of pending) {
    const buf = await readFile(join(dir, id)).catch(() => null)
    if (!buf) {
      missing.push(id)
      continue
    }
    await db.query(`UPDATE files SET data = $2, size = $3 WHERE id = $1 AND data IS NULL`, [id, buf, buf.length])
    moved++
  }
  return { moved, missing }
}
