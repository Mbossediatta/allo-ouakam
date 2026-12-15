import Lenis from 'lenis'

/**
 * Défilement doux (bibliothèque Lenis), uniquement sur ordinateur (souris ou pavé tactile) :
 * sur téléphone, le défilement natif d'Android et d'iOS est déjà fluide et doit rester tel quel.
 * Désactivé si l'utilisateur demande de réduire les animations.
 */
let lenis: Lenis | null = null

export function startSmoothScroll() {
  if (lenis || typeof window === 'undefined') return
  const fine = window.matchMedia('(pointer: fine)').matches
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  if (!fine || reduced) return
  // Réglage court et réactif : la page suit la molette sans effet « flottant »
  lenis = new Lenis({ lerp: 0.16, wheelMultiplier: 1, smoothWheel: true })
  const raf = (time: number) => {
    lenis?.raf(time)
    requestAnimationFrame(raf)
  }
  requestAnimationFrame(raf)
}

/** Retour en haut de page au changement d'écran (immédiat, sans animation). */
export function scrollToTop() {
  if (lenis) lenis.scrollTo(0, { immediate: true })
  else window.scrollTo({ top: 0 })
}
