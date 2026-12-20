import { useEffect } from 'react'
import { useRouteError } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { RotateCcw, WifiOff } from 'lucide-react'
import { Button, EmptyState } from '@/components/ui'
import { isStaleChunkError, reloadForNewVersion } from '@/lib/staleChunks'
import { reportError } from '@/lib/metrics'

/** Ce qui s'affiche quand une page plante, à la place de l'erreur technique brute. */
export function RouteError() {
  const error = useRouteError()
  const { t } = useTranslation()
  const stale = isStaleChunkError(error)

  // Ancienne version du site encore ouverte : on prend la nouvelle sans rien demander.
  useEffect(() => {
    if (stale) reloadForNewVersion()
    // Page qui plante : signalée à la supervision (une ancienne version, elle, se recharge simplement).
    else if (error instanceof Error) reportError(error.message, error.stack)
    else if (error) reportError(String((error as { statusText?: string }).statusText ?? error))
  }, [stale, error])

  if (import.meta.env.DEV) console.error(error)

  return (
    <div className="container-page py-10">
      <EmptyState
        icon={<WifiOff className="size-6" strokeWidth={1.75} />}
        title={t('states.errorTitle')}
        text={t('states.errorText')}
        action={
          <Button variant="secondary" onClick={() => window.location.reload()} icon={<RotateCcw className="size-5" aria-hidden />}>
            {t('common.retry')}
          </Button>
        }
      />
    </div>
  )
}
