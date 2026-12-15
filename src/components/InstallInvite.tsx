import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Share, Smartphone, X } from 'lucide-react'
import { useInstall } from '@/lib/install'
import { useRelayMode } from '@/lib/relay'

const DISMISSED = 'ouakam:install-dismissed-public'

/**
 * Invitation à installer Allô Ouakam sur l'écran d'accueil.
 * « banner » : bandeau discret en bas de l'accueil, qu'on peut fermer pour de bon.
 * « row » : ligne des réglages de « Mon espace ».
 * Rien ne s'affiche si l'application est déjà installée ou si le navigateur ne sait pas l'installer.
 */
export function InstallInvite({ variant }: { variant: 'banner' | 'row' }) {
  const { t } = useTranslation()
  const { state, install } = useInstall()
  const { relayMode } = useRelayMode()
  const [dismissed, setDismissed] = useState(() => localStorage.getItem(DISMISSED) === '1')
  if (state === 'installed' || state === 'unavailable') return null
  const help = state === 'ios' ? (
    <>
      {t('install.iosBefore')} <Share className="inline size-4 align-[-2px]" aria-hidden /> {t('install.iosAfter')}
    </>
  ) : (
    t('install.text')
  )

  if (variant === 'row')
    return (
      <div className="flex flex-wrap items-center gap-3 p-4">
        <Smartphone className="size-6 shrink-0 text-primary" aria-hidden />
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="font-medium">{t('install.row')}</span>
          <span className="caption">{help}</span>
        </span>
        {state === 'prompt' && (
          <button type="button" onClick={() => void install()} className="min-h-12 rounded-control bg-primary px-4 font-semibold text-white hover:bg-primary-dark">
            {t('install.button')}
          </button>
        )}
      </div>
    )

  // L'agent relais a déjà son invitation dans l'espace mairie.
  if (dismissed || relayMode) return null
  const dismiss = () => {
    localStorage.setItem(DISMISSED, '1')
    setDismissed(true)
  }
  return (
    <aside aria-label={t('install.title')} className="container-page pb-8">
      <div className="flex flex-col gap-3 rounded-card bg-primary-soft p-4 md:flex-row md:items-center md:p-5">
        <div className="flex min-w-0 flex-1 items-start gap-3">
          <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-primary text-white">
            <Smartphone className="size-5" aria-hidden />
          </span>
          <div className="min-w-0 flex-1">
            <p className="font-display font-bold text-ink">{t('install.title')}</p>
            <p className="mt-0.5 text-[0.9375rem] text-ink-soft">{help}</p>
          </div>
          <button type="button" onClick={dismiss} className="grid size-10 shrink-0 place-items-center rounded-full text-ink-soft hover:bg-white md:hidden" aria-label={t('install.later')}>
            <X className="size-5" aria-hidden />
          </button>
        </div>
        <div className="flex gap-2">
          {state === 'prompt' && (
            <button type="button" onClick={() => void install()} className="min-h-12 flex-1 rounded-control bg-primary px-5 font-semibold text-white hover:bg-primary-dark md:flex-none">
              {t('install.button')}
            </button>
          )}
          <button type="button" onClick={dismiss} className="hidden min-h-12 rounded-control px-4 font-semibold text-primary-dark hover:bg-white md:block">
            {t('install.later')}
          </button>
        </div>
      </div>
    </aside>
  )
}
