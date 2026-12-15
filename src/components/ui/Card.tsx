import type { HTMLAttributes } from 'react'
import { cn } from './cn'

export function Card({
  interactive,
  highlight,
  className,
  ...rest
}: HTMLAttributes<HTMLDivElement> & { interactive?: boolean; highlight?: boolean }) {
  return (
    <div
      className={cn(
        'overflow-hidden rounded-card border border-line',
        highlight ? 'bg-primary-soft border-transparent' : 'bg-surface',
        interactive && 'transition-colors duration-150 hover:border-ink-soft/40',
        className,
      )}
      {...rest}
    />
  )
}
