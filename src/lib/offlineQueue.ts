/**
 * Signalements faits sans réseau : gardés sur le téléphone, envoyés au retour
 * de la connexion (cahier des charges, « Performance »).
 */
import { api, store } from '@/data/api'

type PendingReport = Parameters<typeof api.submitReport>[0] & { queuedAt: string }

const KEY = 'pending-reports'

export const offlineQueue = {
  list: () => store.get<PendingReport[]>(KEY, []),
  add(report: Parameters<typeof api.submitReport>[0]) {
    store.set(KEY, [...this.list(), { ...report, queuedAt: new Date().toISOString() }])
  },
  async flush(): Promise<number> {
    const pending = this.list()
    if (!pending.length || !navigator.onLine) return 0
    let sent = 0
    const remaining: PendingReport[] = []
    for (const p of pending) {
      try {
        const { queuedAt: _q, ...input } = p
        await api.submitReport(input)
        sent++
      } catch {
        remaining.push(p)
      }
    }
    store.set(KEY, remaining)
    return sent
  },
}
