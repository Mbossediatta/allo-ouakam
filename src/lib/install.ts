/**
 * Installation de l'application sur l'écran d'accueil (PWA).
 * L'invitation du navigateur (Chrome, Edge, Android) n'arrive qu'une fois, au chargement :
 * on la garde dès le démarrage pour pouvoir la proposer plus tard, depuis un bouton.
 */
import { useSyncExternalStore } from 'react'

interface InstallPromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

let deferred: InstallPromptEvent | null = null
const listeners = new Set<() => void>()
const emit = () => listeners.forEach((l) => l())

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault()
    deferred = e as InstallPromptEvent
    emit()
  })
  window.addEventListener('appinstalled', () => {
    deferred = null
    emit()
  })
}

const standalone = () =>
  window.matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true
const isIos = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)

/**
 * 'installed' : déjà ouverte comme application ; 'prompt' : le navigateur sait installer (bouton) ;
 * 'ios' : iPhone et iPad, installation à la main par Partager ; 'unavailable' : navigateur qui ne le propose pas.
 */
export function useInstall() {
  const ready = useSyncExternalStore(
    (cb) => {
      listeners.add(cb)
      return () => listeners.delete(cb)
    },
    () => deferred,
    () => null,
  )
  const state: 'installed' | 'prompt' | 'ios' | 'unavailable' = standalone() ? 'installed' : ready ? 'prompt' : isIos() ? 'ios' : 'unavailable'
  const install = async () => {
    if (!deferred) return false
    await deferred.prompt()
    const { outcome } = await deferred.userChoice
    deferred = null
    emit()
    return outcome === 'accepted'
  }
  return { state, install }
}
