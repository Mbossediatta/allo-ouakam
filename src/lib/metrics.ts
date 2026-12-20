/**
 * Mesure d'audience et remontée des erreurs, pour la page « Supervision » du super-admin.
 * Aucun cookie, aucun identifiant : on envoie seulement la page vue et la langue.
 * Le serveur retire lui-même des adresses tout ce qui pourrait identifier quelqu'un.
 */
const BASE = import.meta.env.VITE_API_URL ?? ''
const ENTRY_KEY = 'ao-visit'

function post(path: string, body: object) {
  if (import.meta.env.DEV && !import.meta.env.VITE_METRICS_IN_DEV) return
  try {
    const data = JSON.stringify(body)
    // sendBeacon survit à la fermeture de la page ; sinon, fetch « keepalive ».
    const blob = new Blob([data], { type: 'application/json' })
    if (!BASE && navigator.sendBeacon?.(path, blob)) return
    void fetch(BASE + path, { method: 'POST', body: data, headers: { 'Content-Type': 'application/json' }, keepalive: true }).catch(() => {})
  } catch {
    /* la mesure ne doit jamais gêner l'habitant */
  }
}

/** Une page vue ; la première de l'onglet compte aussi comme une visite. */
export function trackView(path: string, lang: string) {
  if (navigator.doNotTrack === '1') return
  let entry = false
  try {
    entry = !sessionStorage.getItem(ENTRY_KEY)
    sessionStorage.setItem(ENTRY_KEY, '1')
  } catch {
    /* navigation privée stricte */
  }
  post('/api/metrics/view', { path, lang, entry })
}

let sent = 0
const seen = new Set<string>()

/** Envoie une erreur du navigateur (au plus 5 par page, sans doublon). */
export function reportError(message: string, detail?: string) {
  const key = message.slice(0, 200)
  if (!message || seen.has(key) || sent >= 5) return
  seen.add(key)
  sent++
  post('/api/metrics/error', { message: message.slice(0, 2000), path: location.pathname, detail: detail?.slice(0, 10000) })
}

/** À appeler une fois au démarrage. */
export function installErrorReporting() {
  window.addEventListener('error', (e) => {
    // Erreurs d'extensions ou de scripts d'autres sites : sans intérêt pour nous.
    if (e.filename && !e.filename.startsWith(location.origin)) return
    reportError(e.message || 'Erreur JavaScript', e.error instanceof Error ? e.error.stack : `${e.filename}:${e.lineno}:${e.colno}`)
  })
  window.addEventListener('unhandledrejection', (e) => {
    const r: unknown = e.reason
    // Réseau coupé : déjà géré à l'écran (mode hors connexion), ce n'est pas un bug.
    if (r instanceof TypeError && /fetch|network|load failed/i.test(r.message)) return
    if (r && typeof r === 'object' && 'status' in r) return
    reportError(r instanceof Error ? r.message : String(r), r instanceof Error ? r.stack : undefined)
  })
}
