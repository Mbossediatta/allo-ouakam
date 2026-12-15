/**
 * Mode « agent relais » : un agent de la mairie fait un signalement à la place d'un habitant.
 * Réservé aux agents connectés : le réglage n'agit que si le serveur reconnaît une session d'agent
 * (le serveur refuse de toute façon un signalement « pour un habitant » sans session).
 */
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from 'react-router-dom'
import { http } from '@/data/http'
import { usePrefs } from './prefs'

export const useStaffSession = () =>
  useQuery({
    queryKey: ['staff-session'],
    queryFn: () => http<{ name: string; role: string }>('GET', '/api/auth/me'),
    retry: false,
    staleTime: 5 * 60_000,
  })

/** Rôle dont l'espace mairie se résume au tableau de bord des signalements faits pour les habitants. */
export const RELAY_ROLE = 'Agent relais'

/** Ouvre un formulaire public (signalement, rendez-vous) en mode agent relais. */
export function useStartRelay() {
  const { setRelayMode } = usePrefs()
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  return (to: '/signaler' | '/services/rendez-vous' = '/signaler') => {
    setRelayMode(true)
    void queryClient.invalidateQueries({ queryKey: ['staff-session'] })
    navigate(to)
  }
}

export function useRelayMode() {
  const { relayMode, setRelayMode } = usePrefs()
  const session = useStaffSession()
  return {
    relayMode: relayMode && session.isSuccess,
    setRelayMode,
    agent: session.data,
    /** Faux tant que le serveur n'a pas répondu, si le mode a été demandé sur ce téléphone. */
    ready: !relayMode || !session.isPending,
  }
}
