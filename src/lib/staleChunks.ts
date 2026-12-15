/**
 * Après une mise en ligne, une page restée ouverte demande encore les anciens morceaux du site
 * (une page chargée à la demande), qui n'existent plus. On recharge alors une fois pour prendre
 * la nouvelle version, au lieu d'afficher une erreur. Garde-fou : pas plus d'un essai par minute.
 */
const KEY = 'ao-stale-reload'

export const isStaleChunkError = (e: unknown) =>
  /dynamically imported module|Importing a module script failed|error loading dynamically|Unable to preload|module script|MIME type|ChunkLoadError/i.test(
    e instanceof Error ? `${e.name} ${e.message}` : String(e),
  )

/** Recharge la page une fois ; renvoie false si on vient déjà d'essayer (l'erreur est alors affichée). */
export function reloadForNewVersion() {
  const last = Number(sessionStorage.getItem(KEY) ?? 0)
  if (Date.now() - last < 60_000) return false
  sessionStorage.setItem(KEY, String(Date.now()))
  window.location.reload()
  return true
}

if (typeof window !== 'undefined') {
  // Vite signale lui-même l'échec du chargement d'un morceau du site.
  window.addEventListener('vite:preloadError', (event) => {
    if (reloadForNewVersion()) event.preventDefault()
  })
}
