import type { ButtonHTMLAttributes, ReactNode } from 'react'
import { cn } from './cn'

/** Puce de filtre (zone tactile 48 px). */
export function Chip({
  active,
  children,
  className,
  ...rest
}: { active?: boolean; children: ReactNode } & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      aria-pressed={active}
      className={cn(
        'inline-flex min-h-12 shrink-0 items-center gap-2 rounded-full border px-4 font-medium transition-colors duration-150',
        active ? 'border-primary bg-primary-soft text-primary-dark' : 'border-line bg-surface text-ink hover:bg-surface-alt',
        className,
      )}
      {...rest}
    >
      {children}
    </button>
  )
}

/** Bascule à deux ou trois options (liste / carte…). */
export function Segmented<T extends string>({
  value,
  options,
  onChange,
  label,
}: {
  value: T
  options: { value: T; label: string; icon?: ReactNode }[]
  onChange: (v: T) => void
  label: string
}) {
  return (
    <div role="group" aria-label={label} className="inline-flex rounded-full bg-sand p-1">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={value === o.value}
          onClick={() => onChange(o.value)}
          className={cn(
            'inline-flex min-h-10 items-center gap-2 rounded-full px-4 font-semibold transition-colors duration-150',
            value === o.value ? 'bg-night text-white' : 'text-ink-soft hover:text-ink',
          )}
        >
          {o.icon}
          {o.label}
        </button>
      ))}
    </div>
  )
}

/** Filtre en pastille déroulante (maquette : « Tous les quartiers », « Tous statuts »). */
export function PillSelect({
  label,
  icon,
  value,
  onChange,
  children,
}: {
  label: string
  icon: ReactNode
  value: string
  onChange: (v: string) => void
  children: ReactNode
}) {
  return (
    <label className="relative inline-flex min-h-12 min-w-0 flex-1 items-center gap-2 rounded-full border border-line bg-white pr-9 pl-4 shadow-card focus-within:outline-3 focus-within:outline-info md:flex-none">
      <span className="shrink-0 text-primary" aria-hidden>
        {icon}
      </span>
      <span className="sr-only">{label}</span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="min-w-0 flex-1 cursor-pointer appearance-none truncate bg-transparent py-3 text-[0.9375rem] font-medium focus:outline-none"
      >
        {children}
      </select>
      <svg viewBox="0 0 24 24" className="pointer-events-none absolute right-3 size-5 text-ink-soft" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
        <path d="m6 9 6 6 6-6" />
      </svg>
    </label>
  )
}
