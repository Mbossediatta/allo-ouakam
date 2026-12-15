import { useTranslation } from 'react-i18next'
import type { ProjectStatus } from '@/data/types'
import { cn } from './cn'

const soft: Record<ProjectStatus, string> = {
  done: 'bg-success/10 text-success',
  ongoing: 'bg-warning/10 text-warning',
  planned: 'bg-info/10 text-info',
}
// Version pleine, posée sur les photos (texte blanc, contraste AA)
const solidStyle: Record<ProjectStatus, string> = {
  done: 'bg-success text-white',
  ongoing: 'bg-warning text-white',
  planned: 'bg-info text-white',
}

/** Le statut est toujours écrit en toutes lettres, jamais indiqué par la couleur seule. */
export function StatusBadge({ status, solid, className }: { status: ProjectStatus; solid?: boolean; className?: string }) {
  const { t } = useTranslation()
  return (
    <span
      className={cn(
        'inline-flex w-fit items-center gap-2 text-[0.8125rem] font-semibold',
        solid ? `${solidStyle[status]} rounded-full px-3 py-1 shadow-card` : `${soft[status]} rounded-full px-2.5 py-0.5`,
        className,
      )}
    >
      {!solid && <span className="size-2 rounded-full bg-current" aria-hidden />}
      {t(`status.${status}`)}
    </span>
  )
}

export function Badge({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <span className={cn('inline-flex items-center rounded-[4px] bg-primary-soft px-2 py-0.5 text-[0.8125rem] font-semibold text-primary-dark', className)}>
      {children}
    </span>
  )
}
