import { useState } from 'react'
import { useLocation } from 'react-router-dom'
import { ArrowRightLeft, CircleAlert, CircleCheck, Inbox, Pencil, Trash2, type LucideIcon } from 'lucide-react'
import { NAV } from './nav'
import type { Quartier, Report, ReportType } from '@/data/types'
import { cn } from '@/components/ui'

export type ReportState = 'todo' | 'service' | 'done'

export const reportState = (r: Report): ReportState =>
  r.steps.find((s) => s.step === 'resolved')?.date ? 'done' : r.steps.find((s) => s.step === 'forwarded')?.date ? 'service' : 'todo'

export const STATE_LABEL: Record<ReportState, string> = { todo: 'À traiter', service: 'Au service', done: 'Réglé' }

const STATE_STYLE: Record<ReportState, string> = {
  todo: 'bg-warning/10 text-warning',
  service: 'bg-info/10 text-info',
  done: 'bg-success/10 text-success',
}
const STATE_ICON = { todo: Inbox, service: ArrowRightLeft, done: CircleCheck }

/** Statut toujours écrit + icône : jamais la couleur seule. */
export function StatePill({ state, className }: { state: ReportState; className?: string }) {
  const Icon = STATE_ICON[state]
  return (
    <span className={cn('inline-flex w-fit items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold whitespace-nowrap ring-1 ring-inset ring-current/10', STATE_STYLE[state], className)}>
      <Icon className="size-3.5" aria-hidden />
      {STATE_LABEL[state]}
    </span>
  )
}

export const SERVICES = [
  'Voirie',
  'Éclairage public',
  'Propreté',
  'Assainissement',
  'Protection civile',
  'Police municipale',
  'Cabinet du maire',
] as const

export const DEFAULT_SERVICE: Record<ReportType, (typeof SERVICES)[number]> = {
  route: 'Voirie',
  eclairage: 'Éclairage public',
  dechets: 'Propreté',
  eau: 'Assainissement',
  inondation: 'Assainissement',
  securite: 'Protection civile',
  bruit: 'Police municipale',
  autre: 'Cabinet du maire',
}

/** Quartier renseigné, sinon le plus proche de la position GPS connue. */
export function quartierName(r: Report, quartiers: Quartier[]): string {
  if (r.quartierId) return quartiers.find((q) => q.id === r.quartierId)?.name ?? '—'
  if (!r.position) return 'Position non donnée'
  const { lat, lng } = r.position
  let best: Quartier | undefined
  let d = Infinity
  for (const q of quartiers) {
    if (q.lat === undefined || q.lng === undefined) continue
    const dq = (q.lat - lat) ** 2 + (q.lng - lng) ** 2
    if (dq < d) [best, d] = [q, dq]
  }
  return best?.name ?? 'Position non classée'
}

const rtf = new Intl.RelativeTimeFormat('fr', { numeric: 'auto' })
export function ago(iso: string): string {
  const min = Math.round((Date.now() - new Date(iso).getTime()) / 60000)
  if (min < 60) return rtf.format(-Math.max(min, 1), 'minute')
  const h = Math.round(min / 60)
  if (h < 24) return rtf.format(-h, 'hour')
  return rtf.format(-Math.round(h / 24), 'day')
}

/** Titre de page de l'espace mairie : bandeau sombre, icône et rubrique tirées du menu. */
export function AdminTitle({ title, intro, children, icon }: { title: string; intro?: string; children?: React.ReactNode; icon?: LucideIcon }) {
  const { pathname } = useLocation()
  const item = NAV.flatMap(({ group, items }) => items.map((i) => ({ ...i, group }))).find((i) => i.to === pathname)
  const Icon = icon ?? item?.icon
  return (
    <header className="relative isolate overflow-hidden rounded-3xl bg-night px-5 py-4 text-white shadow-card sm:px-6 sm:py-5">
      <div aria-hidden className="absolute -top-24 -right-16 -z-10 size-72 rounded-full bg-primary/30 blur-3xl" />
      <div aria-hidden className="absolute -bottom-32 left-1/4 -z-10 size-72 rounded-full bg-info/15 blur-3xl" />
      <div
        aria-hidden
        className="absolute inset-0 -z-10 opacity-[0.06]"
        style={{ backgroundImage: 'radial-gradient(circle at 1px 1px, white 1px, transparent 0)', backgroundSize: '22px 22px' }}
      />
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex min-w-0 items-start gap-4">
          {Icon && (
            <span className="hidden size-10 shrink-0 place-items-center rounded-xl bg-white/10 ring-1 ring-white/15 sm:grid">
              <Icon className="size-5" aria-hidden />
            </span>
          )}
          <div className="min-w-0">
            {item?.group && <p className="mb-1 text-[0.6875rem] font-bold tracking-[0.12em] text-white/50 uppercase">{item.group}</p>}
            <h1 className="font-display text-xl leading-tight font-bold tracking-tight sm:text-2xl">{title}</h1>
            {intro && <p className="mt-1.5 max-w-3xl text-sm leading-6 text-white/70">{intro}</p>}
          </div>
        </div>
        {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
      </div>
    </header>
  )
}

/** Petit bouton rond (modifier, retirer…) avec son libellé pour les lecteurs d'écran. */
export function RoundButton({ label, onClick, disabled, children }: { label: string; onClick: () => void; disabled?: boolean; children: React.ReactNode }) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      aria-label={label}
      title={label}
      className="grid size-9 shrink-0 place-items-center rounded-full text-ink-soft transition-colors hover:bg-primary-soft hover:text-primary disabled:opacity-50"
    >
      {children}
    </button>
  )
}

export function EditButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <RoundButton label={label} onClick={onClick}>
      <Pencil className="size-4" aria-hidden />
    </RoundButton>
  )
}

/**
 * Suppression en deux temps, sans fenêtre du navigateur : la corbeille demande confirmation sur place.
 * text : bouton écrit (« Supprimer ») au lieu de l'icône seule.
 */
export function ConfirmDelete({ label, onConfirm, pending, text }: { label: string; onConfirm: () => void; pending?: boolean; text?: string }) {
  const [asking, setAsking] = useState(false)
  if (!asking)
    return text ? (
      <button
        type="button"
        onClick={() => setAsking(true)}
        className="inline-flex min-h-9 items-center gap-1.5 rounded-full px-3 text-sm font-semibold text-primary transition-colors hover:bg-primary-soft"
      >
        <Trash2 className="size-4" aria-hidden />
        {text}
      </button>
    ) : (
      <RoundButton label={label} onClick={() => setAsking(true)}>
        <Trash2 className="size-4" aria-hidden />
      </RoundButton>
    )
  return (
    <span role="group" aria-label={label} className="inline-flex flex-wrap items-center gap-1.5 rounded-full bg-primary-soft py-1 pr-1 pl-3">
      <span className="text-xs font-semibold text-primary-dark">Supprimer définitivement ?</span>
      <button
        type="button"
        disabled={pending}
        onClick={onConfirm}
        className="min-h-8 rounded-full bg-primary px-3 text-xs font-bold text-white hover:bg-primary-dark disabled:opacity-60"
      >
        {pending ? '…' : 'Oui'}
      </button>
      <button type="button" onClick={() => setAsking(false)} className="min-h-8 rounded-full px-3 text-xs font-semibold text-ink hover:bg-white">
        Annuler
      </button>
    </span>
  )
}

export function MutationFeedback({ error, success }: { error?: unknown; success?: string }) {
  if (error)
    return (
      <p role="alert" className="flex items-start gap-2.5 rounded-xl border border-primary/15 bg-primary-soft px-4 py-3 text-sm font-medium text-primary-dark shadow-sm">
        <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
        L’action n’a pas pu être effectuée. Vérifiez la connexion, puis réessayez.
      </p>
    )
  if (success)
    return (
      <p role="status" className="flex items-start gap-2.5 rounded-xl border border-success/15 bg-success/10 px-4 py-3 text-sm font-medium text-success shadow-sm">
        <CircleCheck className="mt-0.5 size-4 shrink-0" aria-hidden />
        {success}
      </p>
    )
  return null
}

/** Barres horizontales à une seule série : valeur écrite au bout, survol mis en avant. */
export function HBars({ rows, unit, label }: { rows: { key: string; label: string; value: number }[]; unit: string; label: string }) {
  const max = Math.max(1, ...rows.map((r) => r.value))
  return (
    <figure>
      <ul className="flex flex-col gap-2.5" aria-label={label}>
        {rows.map((r) => (
          <li key={r.key} className="group grid grid-cols-[8rem_minmax(0,1fr)] items-center gap-3 text-sm sm:grid-cols-[9.5rem_minmax(0,1fr)]" title={`${r.label} : ${r.value} ${unit}`}>
            <span className="truncate text-ink-soft group-hover:text-ink">{r.label}</span>
            <span className="flex items-center gap-2">
              <span className="relative h-2.5 min-w-0 flex-1 overflow-hidden rounded-full bg-surface-alt">
                <span
                  className="absolute inset-y-0 left-0 rounded-full bg-primary transition-[width] duration-200 ease-out"
                  style={{ width: `${(r.value / max) * 100}%`, minWidth: r.value ? 4 : 0 }}
                />
              </span>
              <span className="font-semibold tabular-nums">{r.value}</span>
            </span>
          </li>
        ))}
      </ul>
    </figure>
  )
}
