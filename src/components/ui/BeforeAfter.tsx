import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import type { Realisation } from '@/data/types'
import { Photo } from './Photo'

/** Comparaison avant / après par curseur (accessible au clavier via le champ range). */
export function BeforeAfter({
  category,
  title,
  before,
  after,
}: {
  category: Realisation['category']
  title: string
  before?: string
  after?: string
}) {
  const { t } = useTranslation()
  const [pos, setPos] = useState(50)
  return (
    <figure className="flex flex-col gap-2">
      <div className="relative overflow-hidden rounded-card">
        <Photo category={category} src={after} variant="after" alt={`${t('real.after')} — ${title}`} />
        <div className="absolute inset-0" style={{ clipPath: `inset(0 ${100 - pos}% 0 0)` }}>
          <Photo category={category} src={before} variant="before" alt={`${t('real.before')} — ${title}`} />
        </div>
        <span className="absolute top-3 left-3 rounded-[4px] bg-ink/80 px-2 py-0.5 text-[0.8125rem] font-semibold text-white">
          {t('real.before')}
        </span>
        <span className="absolute top-3 right-3 rounded-[4px] bg-ink/80 px-2 py-0.5 text-[0.8125rem] font-semibold text-white">
          {t('real.after')}
        </span>
        <div className="pointer-events-none absolute inset-y-0 w-0.5 bg-white" style={{ left: `${pos}%` }} aria-hidden>
          <span className="absolute top-1/2 left-1/2 grid size-11 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-white text-ink ring-1 ring-line">
            <ChevronLeft className="-mr-1 size-4" />
            <ChevronRight className="-ml-1 size-4" />
          </span>
        </div>
        <input
          type="range"
          min={0}
          max={100}
          value={pos}
          onChange={(e) => setPos(Number(e.target.value))}
          aria-label={t('real.compareHint')}
          className="absolute inset-0 size-full cursor-ew-resize opacity-0"
        />
      </div>
      <figcaption className="caption">{t('real.compareHint')}</figcaption>
    </figure>
  )
}
