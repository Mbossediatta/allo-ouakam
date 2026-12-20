import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { CircleCheck, HandHelping, Info, Siren, WifiOff, X } from 'lucide-react'
import { useAlerts } from '@/data/queries'
import { useOnline } from '@/hooks/useOnline'
import { offlineQueue } from '@/lib/offlineQueue'
import { useRelayMode } from '@/lib/relay'

/** Bandeau hors connexion + envoi automatique des signalements en attente. */
export function OfflineBanner() {
  const { t } = useTranslation()
  const online = useOnline()
  const [sent, setSent] = useState(0)

  useEffect(() => {
    if (!online) return
    void offlineQueue.flush().then((n) => n && setSent(n))
  }, [online])

  if (!online)
    return (
      <div role="status" className="bg-ink text-white">
        <p className="container-page flex items-center gap-3 py-3 text-sm">
          <WifiOff className="size-5 shrink-0" aria-hidden />
          {t('common.offline')}
        </p>
      </div>
    )
  if (sent)
    return (
      <div role="status" className="bg-success text-white">
        <p className="container-page flex items-center gap-3 py-3 text-sm">
          <CircleCheck className="size-5 shrink-0" aria-hidden />
          <span className="flex-1">{t('common.pendingSent', { count: sent })}</span>
          <button type="button" onClick={() => setSent(0)} className="grid size-10 place-items-center" aria-label={t('common.close')}>
            <X className="size-5" aria-hidden />
          </button>
        </p>
      </div>
    )
  return null
}

/** Rappel permanent du mode « saisie pour un habitant ». */
export function RelayBanner() {
  const { t } = useTranslation()
  const { relayMode, setRelayMode } = useRelayMode()
  if (!relayMode) return null
  return (
    <div className="bg-primary-soft">
      <p className="container-page flex items-center gap-3 py-2 text-sm font-medium text-primary-dark">
        <HandHelping className="size-5 shrink-0" aria-hidden />
        <span className="flex-1">{t('common.relayBanner')}</span>
        <Link to="/admin" className="min-h-10 content-center rounded-control px-3 underline underline-offset-4">
          {t('common.relayDashboard')}
        </Link>
        <button type="button" onClick={() => setRelayMode(false)} className="min-h-10 rounded-control px-3 underline underline-offset-4">
          {t('common.relayExit')}
        </button>
      </p>
    </div>
  )
}

const DISMISSED_KEY = 'ao-alerts-dismissed'
const readDismissed = (): string[] => {
  try {
    return JSON.parse(sessionStorage.getItem(DISMISSED_KEY) ?? '[]') as string[]
  } catch {
    return []
  }
}

/** Alertes publiées par la mairie (coupure d'eau, fortes pluies…), en haut de toutes les pages. */
export function AlertBanner() {
  const { t, i18n } = useTranslation()
  const { data } = useAlerts()
  const [dismissed, setDismissed] = useState<string[]>(readDismissed)
  const visible = (data ?? []).filter((a) => !dismissed.includes(a.id))
  if (visible.length === 0) return null
  const hide = (id: string) => {
    const next = [...dismissed, id]
    setDismissed(next)
    try {
      sessionStorage.setItem(DISMISSED_KEY, JSON.stringify(next))
    } catch {
      /* navigation privée : l'alerte reviendra au prochain chargement */
    }
  }
  return (
    <div>
      {visible.map((a) => {
        const urgent = a.level === 'urgent'
        const Icon = urgent ? Siren : Info
        const text = (i18n.language.startsWith('wo') && a.message.wo) || a.message.fr
        return (
          <div key={a.id} role={urgent ? 'alert' : 'status'} className={urgent ? 'bg-primary text-white' : 'bg-sand text-ink'}>
            <p className="container-page flex items-center gap-3 py-2.5 text-sm">
              <Icon className="size-5 shrink-0" aria-hidden />
              <span className="flex-1">
                <strong className="font-semibold">{t(urgent ? 'alerts.urgent' : 'alerts.info')} : </strong>
                {text}
              </span>
              <button
                type="button"
                onClick={() => hide(a.id)}
                className={`grid size-10 shrink-0 place-items-center rounded-full ${urgent ? 'hover:bg-white/15' : 'hover:bg-ink/5'}`}
                aria-label={t('alerts.hide')}
              >
                <X className="size-5" aria-hidden />
              </button>
            </p>
          </div>
        )
      })}
    </div>
  )
}
