import { useTranslation } from 'react-i18next'
import { useAnnouncements } from '@/data/queries'
import { useLang } from '@/hooks/useLang'
import { formatDate } from '@/lib/format'

/**
 * Bandeau « Communiqués » qui défile, comme sur les sites d'information sénégalais.
 * S'arrête au survol, au toucher et au focus ; immobile (et défilable au doigt)
 * si le téléphone demande de réduire les animations. Le texte complet est plus bas.
 */
export function NewsTicker() {
  const { t } = useTranslation()
  const { lang, l } = useLang()
  const { data } = useAnnouncements()
  if (!data?.length) return null

  const items = data.map((n) => (
    <span key={n.id} className="flex shrink-0 items-center gap-2 pr-12">
      <span className="font-semibold text-primary-dark tabular-nums">{formatDate(n.date, lang, { day: 'numeric', month: 'short' })}</span>
      <span className="font-medium">{l(n.title)}</span>
      <span className="text-ink-soft">{l(n.body)}</span>
    </span>
  ))

  return (
    <a href="#notices-title" className="group flex min-h-10 items-stretch border-b border-line bg-surface text-sm" aria-label={t('home.notices.title')}>
      <span className="flex shrink-0 items-center bg-primary px-3 text-xs font-semibold tracking-[0.06em] text-white uppercase">
        {t('home.ticker')}
      </span>
      <span className="no-scrollbar relative flex flex-1 items-center overflow-hidden motion-reduce:overflow-x-auto" aria-hidden>
        <span className="animate-ticker flex w-max pl-4 group-hover:[animation-play-state:paused] group-focus:[animation-play-state:paused] group-active:[animation-play-state:paused]">
          {items}
          {/* Deuxième copie pour une boucle sans saut */}
          <span className="flex motion-reduce:hidden">{items}</span>
        </span>
      </span>
    </a>
  )
}
