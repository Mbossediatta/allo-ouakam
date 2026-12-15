import { Fragment } from 'react'
import { useTranslation } from 'react-i18next'
import { Check } from 'lucide-react'
import { motion } from 'motion/react'
import { cn } from './cn'

/** Étapes numérotées 1 — 2 — 3 (maquette validée). */
export function Stepper({ current, total }: { current: number; total: number }) {
  const { t } = useTranslation()
  return (
    <div className="flex flex-col gap-2">
      <p className="sr-only" aria-live="polite">
        {t('common.stepOf', { n: current, total })}
      </p>
      <div className="flex items-center" aria-hidden>
        {Array.from({ length: total }, (_, i) => {
          const n = i + 1
          return (
            <Fragment key={n}>
              {i > 0 && (
                <span className="relative h-0.5 flex-1 bg-line">
                  <motion.span
                    className="absolute inset-y-0 left-0 bg-primary"
                    initial={false}
                    animate={{ width: n <= current ? '100%' : '0%' }}
                    transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
                  />
                </span>
              )}
              <span
                className={cn(
                  'grid size-8 shrink-0 place-items-center rounded-full text-sm font-bold transition-colors duration-200',
                  n < current && 'bg-primary text-white',
                  n === current && 'bg-primary text-white ring-4 ring-primary-soft',
                  n > current && 'bg-surface-alt text-ink-soft',
                )}
              >
                {n < current ? <Check className="size-4" /> : n}
              </span>
            </Fragment>
          )
        })}
      </div>
    </div>
  )
}
