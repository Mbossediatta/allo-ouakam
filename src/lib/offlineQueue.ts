/**
 * Signalements faits sans réseau : gardés sur le téléphone, envoyés au retour
 * de la connexion (cahier des charges, « Performance »).
 * Le texte va dans localStorage ; la photo et le message vocal dans IndexedDB.
 */
import { api, store, type ReportInput } from '@/data/api'
import { blobStore } from './blobStore'

type PendingReport = Omit<ReportInput, 'photo' | 'voice'> & {
  queuedAt: string
  /** Clés des fichiers gardés dans IndexedDB. */
  photoKey?: string
  voiceKey?: string
}

const KEY = 'pending-reports'

/** Envoi en cours : un second appel attend le même envoi au lieu de renvoyer les mêmes signalements. */
let flushing: Promise<number> | null = null

/** Prévient les écrans (tableau de bord de l'agent relais) que la file a changé. */
export const PENDING_EVENT = 'pending-reports-changed'
const changed = () => window.dispatchEvent(new Event(PENDING_EVENT))

export const offlineQueue = {
  list: () => store.get<PendingReport[]>(KEY, []),
  async add({ photo, voice, ...report }: ReportInput) {
    const queuedAt = new Date().toISOString()
    const keep = async (blob: Blob | undefined, name: string) => {
      if (!blob) return undefined
      const key = `${queuedAt}-${name}`
      try {
        await blobStore.put(key, blob)
        return key
      } catch {
        return undefined // Navigation privée sans IndexedDB : le texte part quand même.
      }
    }
    const pending: PendingReport = { ...report, queuedAt, photoKey: await keep(photo, 'photo'), voiceKey: await keep(voice, 'voice') }
    store.set(KEY, [...this.list(), pending])
    changed()
  },
  flush(): Promise<number> {
    flushing ??= this.send().finally(() => (flushing = null))
    return flushing
  },
  async send(): Promise<number> {
    const pending = this.list()
    if (!pending.length || !navigator.onLine) return 0
    let sent = 0
    const remaining: PendingReport[] = []
    for (const p of pending) {
      const { queuedAt: _q, photoKey, voiceKey, ...input } = p
      try {
        const photo = photoKey ? await blobStore.get(photoKey) : undefined
        const voice = voiceKey ? await blobStore.get(voiceKey) : undefined
        await api.submitReport({ ...input, photo, voice })
        await Promise.all([photoKey, voiceKey].filter(Boolean).map((k) => blobStore.remove(k!).catch(() => undefined)))
        sent++
      } catch {
        remaining.push(p)
      }
    }
    // Ce qui a été mis en attente pendant l'envoi reste dans la file.
    const added = this.list().filter((x) => !pending.some((p) => p.queuedAt === x.queuedAt))
    store.set(KEY, [...remaining, ...added])
    if (sent) changed()
    return sent
  },
}
