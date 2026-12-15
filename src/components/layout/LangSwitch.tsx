import { useTranslation } from 'react-i18next'
import { cn } from '@/components/ui'

/** Choix FR / WO, toujours visible dans l'en-tête ; mémorisé par i18next. */
export function LangSwitch({ tone = 'light' }: { tone?: 'light' | 'dark' }) {
  const { t, i18n } = useTranslation()
  const current = i18n.resolvedLanguage
  const dark = tone === 'dark'
  return (
    <div role="group" aria-label={t('common.language')} className={cn('flex rounded-full p-0.5', dark ? 'bg-white/10' : 'bg-surface-alt ring-1 ring-line')}>
      {(['fr', 'wo'] as const).map((lng) => (
        <button
          key={lng}
          type="button"
          lang={lng}
          aria-pressed={current === lng}
          aria-label={lng === 'fr' ? 'Français' : 'Wolof'}
          onClick={() => void i18n.changeLanguage(lng)}
          className={cn(
            'min-h-7 min-w-9 rounded-full px-2 text-xs font-bold transition-colors duration-150',
            current === lng
              ? dark
                ? 'bg-white text-night'
                : 'bg-night text-white'
              : dark
                ? 'text-white/90 hover:text-white'
                : 'text-ink-soft hover:text-ink',
          )}
        >
          {lng.toUpperCase()}
        </button>
      ))}
    </div>
  )
}
