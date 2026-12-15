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
  },
  async flush(): Promise<number> {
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
    store.set(KEY, remaining)
    return sent
  },
}
