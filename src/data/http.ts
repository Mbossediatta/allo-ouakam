/**
 * Appels au serveur Allô Ouakam (dossier server/).
 * En développement, Vite relaie /api vers le serveur ; VITE_API_URL sert si l'API est sur un autre domaine.
 */
const BASE = import.meta.env.VITE_API_URL ?? ''

/** Émis quand la session d'agent a expiré : l'espace mairie réaffiche la connexion. */
export const UNAUTHENTICATED_EVENT = 'staff:unauthenticated'

export class HttpError extends Error {
  constructor(
    public status: number,
    public code: string,
  ) {
    super(code)
  }
}

export async function http<T>(method: 'GET' | 'POST' | 'PUT' | 'DELETE', path: string, body?: unknown): Promise<T> {
  const res = await fetch(BASE + path, {
    method,
    credentials: 'include',
    headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  if (!res.ok) {
    const code = await res
      .json()
      .then((b: { error?: string }) => b.error ?? 'error')
      .catch(() => 'error')
    if (res.status === 401 && path.startsWith('/api/admin')) window.dispatchEvent(new Event(UNAUTHENTICATED_EVENT))
    // Même code d'erreur que la version de démonstration, pour que les écrans réagissent pareil.
    throw new HttpError(res.status, res.status === 404 ? 'not-found' : code)
  }
  return res.json() as Promise<T>
}

/** Envoie un fichier brut (photo, son) ; le serveur en vérifie lui-même le format. */
export async function uploadFile<T>(path: string, file: Blob): Promise<T> {
  // Le type annoncé ne sert qu'à l'acheminement ; « audio/webm;codecs=opus » est accepté tel quel.
  const type = file.type || 'application/octet-stream'
  const res = await fetch(BASE + path, { method: 'POST', credentials: 'include', headers: { 'Content-Type': type }, body: file })
  if (!res.ok) {
    const code = await res
      .json()
      .then((b: { error?: string }) => b.error ?? 'error')
      .catch(() => 'error')
    if (res.status === 401 && path.startsWith('/api/admin')) window.dispatchEvent(new Event(UNAUTHENTICATED_EVENT))
    throw new HttpError(res.status, code)
  }
  return res.json() as Promise<T>
}

/** Adresse d'un fichier servi par l'API (/api/files/…), y compris quand l'API est sur un autre domaine. */
export const fileUrl = (url: string | undefined) => (url?.startsWith('/api/') ? BASE + url : url)

/**
 * Lien à partager sur WhatsApp ou Facebook : il passe par une page du serveur qui donne l'aperçu
 * (titre, texte, photo), puis renvoie vers la page du site.
 */
export const shareUrl = (kind: 'actualites' | 'realisations', id: string) =>
  `${BASE || location.origin}/api/partage/${kind}/${encodeURIComponent(id)}`
