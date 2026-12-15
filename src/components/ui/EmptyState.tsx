import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { RotateCcw, SearchX, WifiOff } from 'lucide-react'
import { Button } from './Button'

/**
 * Message vide ou d'erreur : aligné à gauche comme le reste du texte, une phrase
 * qui dit ce qui se passe, une autre qui dit quoi faire, et l'action pour en sortir.
 */
export function EmptyState({
  icon,
  title,
  text,
  action,
}: {
  icon?: ReactNode
  title: string
  text?: string
  action?: ReactNode
}) {
  return (
    <div className="flex flex-col items-start gap-4 rounded-card border border-line bg-surface-alt p-6">
      <div className="flex gap-4">
        <span className="mt-0.5 shrink-0 text-ink-soft" aria-hidden>
          {icon ?? <SearchX className="size-6" strokeWidth={1.75} />}
        </span>
        <div className="flex max-w-prose flex-col gap-1">
          <p className="font-semibold">{title}</p>
          {text && <p className="text-ink-soft">{text}</p>}
        </div>
      </div>
      {action && <div className="pl-10">{action}</div>}
    </div>
  )
}

export function ErrorState({ onRetry }: { onRetry: () => void }) {
  const { t } = useTranslation()
  return (
    <EmptyState
      icon={<WifiOff className="size-6" strokeWidth={1.75} />}
      title={t('states.errorTitle')}
      text={t('states.errorText')}
      action={
        <Button variant="secondary" onClick={onRetry} icon={<RotateCcw className="size-5" aria-hidden />}>
          {t('common.retry')}
        </Button>
      }
    />
  )
}
