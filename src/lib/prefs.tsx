import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { store } from '@/data/api'

/**
 * Préférences de l'appareil : mode « agent relais » et numéro vérifié de l'habitant.
 * La langue est gérée par i18next (mémorisée elle aussi).
 */
interface Prefs {
  relayMode: boolean
  setRelayMode: (v: boolean) => void
  verifiedPhone: string
  setVerifiedPhone: (p: string) => void
}

const PrefsContext = createContext<Prefs | null>(null)

export function PrefsProvider({ children }: { children: ReactNode }) {
  const [relayMode, setRelay] = useState(() => store.get('relay-mode', false))
  const [verifiedPhone, setPhone] = useState(() => store.get('verified-phone', ''))

  useEffect(() => {
    const q = new URLSearchParams(location.search)
    if (q.get('relais') === '1') setRelay(true)
  }, [])
  useEffect(() => store.set('relay-mode', relayMode), [relayMode])
  useEffect(() => store.set('verified-phone', verifiedPhone), [verifiedPhone])

  const setRelayMode = useCallback((v: boolean) => setRelay(v), [])
  const setVerifiedPhone = useCallback((p: string) => setPhone(p), [])
  const value = useMemo(
    () => ({ relayMode, setRelayMode, verifiedPhone, setVerifiedPhone }),
    [relayMode, setRelayMode, verifiedPhone, setVerifiedPhone],
  )
  return <PrefsContext.Provider value={value}>{children}</PrefsContext.Provider>
}

export function usePrefs() {
  const ctx = useContext(PrefsContext)
  if (!ctx) throw new Error('usePrefs hors de PrefsProvider')
  return ctx
}
