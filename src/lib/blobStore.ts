/**
 * Petit magasin de fichiers dans IndexedDB : photos et messages vocaux des signalements
 * faits sans réseau (localStorage ne sait pas garder un fichier).
 */
const DB = 'allo-ouakam'
const STORE = 'pending-files'

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1)
    req.onupgradeneeded = () => req.result.createObjectStore(STORE)
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}

async function run<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open()
  try {
    return await new Promise<T>((resolve, reject) => {
      const req = fn(db.transaction(STORE, mode).objectStore(STORE))
      req.onsuccess = () => resolve(req.result)
      req.onerror = () => reject(req.error)
    })
  } finally {
    db.close()
  }
}

export const blobStore = {
  put: (key: string, blob: Blob) => run('readwrite', (s) => s.put(blob, key)),
  get: (key: string) => run<Blob | undefined>('readonly', (s) => s.get(key) as IDBRequest<Blob | undefined>),
  remove: (key: string) => run('readwrite', (s) => s.delete(key)),
}
