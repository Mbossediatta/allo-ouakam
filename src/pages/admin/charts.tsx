/**
 * Graphiques de l'espace mairie — SVG fait main, sans bibliothèque.
 * Règles : traits fins (2 px), une seule échelle, grille discrète, survol avec info-bulle,
 * l'identité d'une série n'est jamais portée par la couleur seule (légende + étiquette en bout).
 * Couleurs : rouge mairie (reçus) et bleu info (réglés) — paire validée daltonisme.
 */
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { motion } from 'motion/react'
import { EASE } from '@/components/motion'

const RED = '#c8102e'
const BLUE = '#1f5fad'

function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null)
  const [w, setW] = useState(0)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const ro = new ResizeObserver(([e]) => setW(e.contentRect.width))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  return [ref, w] as const
}

/** Pas d'axe « joli » : 1, 2, 5 × 10^n. */
function niceMax(v: number, ticks = 4) {
  if (v <= ticks) return ticks
  const raw = v / ticks
  const p = 10 ** Math.floor(Math.log10(raw))
  const step = [1, 2, 5, 10].find((m) => m * p >= raw)! * p
  return step * ticks
}

export type TrendPoint = { date: Date; received: number; resolved: number }

const dayFmt = new Intl.DateTimeFormat('fr', { day: 'numeric', month: 'short' })
const longFmt = new Intl.DateTimeFormat('fr', { weekday: 'long', day: 'numeric', month: 'long' })

/** Courbe d'activité quotidienne : signalements reçus (aire) et réglés (ligne). */
export function TrendChart({ data, height = 200 }: { data: TrendPoint[]; height?: number }) {
  const [ref, width] = useWidth<HTMLDivElement>()
  const [hover, setHover] = useState<number | null>(null)
  const m = { top: 12, right: 64, bottom: 28, left: 28 }
  const iw = Math.max(0, width - m.left - m.right)
  const ih = height - m.top - m.bottom
  const yMax = niceMax(Math.max(1, ...data.map((d) => Math.max(d.received, d.resolved))))
  const x = (i: number) => m.left + (data.length > 1 ? (i / (data.length - 1)) * iw : iw / 2)
  const y = (v: number) => m.top + ih - (v / yMax) * ih
  const line = (k: 'received' | 'resolved') => data.map((d, i) => `${i ? 'L' : 'M'}${x(i)},${y(d[k])}`).join('')
  const area = `${line('received')}L${x(data.length - 1)},${y(0)}L${x(0)},${y(0)}Z`
  const ticks = [0, 1, 2, 3, 4].map((t) => (yMax / 4) * t)
  const labelEvery = Math.ceil(data.length / Math.max(2, Math.floor(iw / 70)))
  const last = data.at(-1)

  const onMove = (e: React.PointerEvent<SVGRectElement>) => {
    const box = e.currentTarget.getBoundingClientRect()
    const rel = (e.clientX - box.left) / box.width
    setHover(Math.round(rel * (data.length - 1)))
  }

  // Étiquettes de fin : on écarte si elles se chevauchent
  let ly1 = last ? y(last.received) : 0
  let ly2 = last ? y(last.resolved) : 0
  if (Math.abs(ly1 - ly2) < 16) {
    const mid = (ly1 + ly2) / 2
    ;[ly1, ly2] = ly1 <= ly2 ? [mid - 8, mid + 8] : [mid + 8, mid - 8]
  }

  const h = hover !== null ? data[hover] : null

  return (
    <figure className="flex flex-col gap-3">
      <figcaption className="flex flex-wrap items-center gap-x-5 gap-y-1 text-xs text-ink-soft">
        <span className="inline-flex items-center gap-2"><span className="h-2.5 w-4 rounded-sm" style={{ background: RED }} aria-hidden />Reçus</span>
        <span className="inline-flex items-center gap-2"><span className="h-0.5 w-4 rounded-full" style={{ background: BLUE }} aria-hidden />Réglés</span>
      </figcaption>
      <div ref={ref} className="relative" style={{ height }}>
        {width > 0 && (
          <svg width={width} height={height} role="img" aria-label="Signalements reçus et réglés par jour" className="overflow-visible">
            {ticks.map((t) => (
              <g key={t}>
                <line x1={m.left} x2={m.left + iw} y1={y(t)} y2={y(t)} className="stroke-line" strokeDasharray={t ? '2 4' : undefined} />
                <text x={m.left - 8} y={y(t)} dy="0.32em" textAnchor="end" className="fill-ink-soft text-[11px] tabular-nums">{t}</text>
              </g>
            ))}
            {data.map((d, i) =>
              (data.length - 1 - i) % labelEvery === 0 ? (
                <text key={i} x={x(i)} y={height - 8} textAnchor="middle" className="fill-ink-soft text-[11px]">{dayFmt.format(d.date)}</text>
              ) : null,
            )}
            <motion.path d={area} fill={RED} initial={{ opacity: 0 }} animate={{ opacity: 0.08 }} transition={{ duration: 0.6 }} />
            <motion.path d={line('received')} fill="none" stroke={RED} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round"
              initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.9, ease: EASE }} />
            <motion.path d={line('resolved')} fill="none" stroke={BLUE} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round"
              initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.9, ease: EASE, delay: 0.15 }} />
            {last && (
              <>
                <text x={m.left + iw + 10} y={ly1} dy="0.32em" className="fill-ink text-[11px] font-semibold">Reçus</text>
                <text x={m.left + iw + 10} y={ly2} dy="0.32em" className="fill-ink text-[11px] font-semibold">Réglés</text>
              </>
            )}
            {h && hover !== null && (
              <g pointerEvents="none">
                <line x1={x(hover)} x2={x(hover)} y1={m.top} y2={m.top + ih} className="stroke-ink-soft/40" />
                <circle cx={x(hover)} cy={y(h.received)} r={4.5} fill={RED} stroke="white" strokeWidth={2} />
                <circle cx={x(hover)} cy={y(h.resolved)} r={4.5} fill={BLUE} stroke="white" strokeWidth={2} />
              </g>
            )}
            <rect x={m.left} y={m.top} width={iw} height={ih} fill="transparent" onPointerMove={onMove} onPointerLeave={() => setHover(null)} />
          </svg>
        )}
        {h && hover !== null && (
          <div
            className="pointer-events-none absolute top-0 z-10 w-44 rounded-xl bg-white p-3 text-xs shadow-float ring-1 ring-line"
            style={{ left: Math.min(Math.max(0, x(hover) - 88), width - 176) }}
          >
            <p className="mb-2 font-semibold text-ink first-letter:uppercase">{longFmt.format(h.date)}</p>
            <p className="flex items-center justify-between gap-2 text-ink-soft"><span className="inline-flex items-center gap-1.5"><span className="size-2 rounded-full" style={{ background: RED }} />Reçus</span><b className="text-ink tabular-nums">{h.received}</b></p>
            <p className="mt-1 flex items-center justify-between gap-2 text-ink-soft"><span className="inline-flex items-center gap-1.5"><span className="size-2 rounded-full" style={{ background: BLUE }} />Réglés</span><b className="text-ink tabular-nums">{h.resolved}</b></p>
          </div>
        )}
      </div>
      <table className="sr-only">
        <caption>Signalements par jour</caption>
        <thead><tr><th scope="col">Jour</th><th scope="col">Reçus</th><th scope="col">Réglés</th></tr></thead>
        <tbody>{data.map((d) => <tr key={d.date.toISOString()}><th scope="row">{longFmt.format(d.date)}</th><td>{d.received}</td><td>{d.resolved}</td></tr>)}</tbody>
      </table>
    </figure>
  )
}

/** Mini-courbe pour les tuiles (une série, pas d'axe). */
export function Sparkline({ values, color = RED, className }: { values: number[]; color?: string; className?: string }) {
  const W = 96
  const H = 28
  const max = Math.max(1, ...values)
  const pts = values.map((v, i) => [(i / Math.max(1, values.length - 1)) * (W - 4) + 2, H - 3 - (v / max) * (H - 6)] as const)
  const d = pts.map(([px, py], i) => `${i ? 'L' : 'M'}${px},${py}`).join('')
  const [lx, ly] = pts.at(-1) ?? [0, 0]
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} className={className} aria-hidden>
      <path d={`${d}L${lx},${H}L2,${H}Z`} fill={color} opacity={0.08} />
      <motion.path d={d} fill="none" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"
        initial={{ pathLength: 0 }} whileInView={{ pathLength: 1 }} viewport={{ once: true }} transition={{ duration: 0.8, ease: EASE }} />
      <circle cx={lx} cy={ly} r={2.5} fill={color} />
    </svg>
  )
}

export type Segment = { key: string; label: string; value: number; color: string; icon?: ReactNode }

/** Barre segmentée (une seule ligne) + légende chiffrée : répartition d'un tout. */
export function SegmentBar({ segments, unit }: { segments: Segment[]; unit: string }) {
  const total = segments.reduce((s, x) => s + x.value, 0) || 1
  const [hover, setHover] = useState<string | null>(null)
  return (
    <figure className="flex flex-col gap-4">
      <div className="flex h-3.5 gap-0.5 overflow-hidden rounded-full bg-surface-alt" role="img" aria-label={segments.map((s) => `${s.label} : ${s.value}`).join(', ')}>
        {segments.filter((s) => s.value > 0).map((s, i) => (
          <motion.span
            key={s.key}
            className="h-full first:rounded-l-full last:rounded-r-full transition-opacity"
            style={{ background: s.color, opacity: hover && hover !== s.key ? 0.35 : 1 }}
            initial={{ flexGrow: 0 }}
            animate={{ flexGrow: s.value }}
            transition={{ duration: 0.7, ease: EASE, delay: i * 0.08 }}
            title={`${s.label} : ${s.value} ${unit} (${Math.round((s.value / total) * 100)} %)`}
            onPointerEnter={() => setHover(s.key)}
            onPointerLeave={() => setHover(null)}
          />
        ))}
      </div>
      <ul className="grid grid-cols-3 gap-2">
        {segments.map((s) => (
          <li
            key={s.key}
            onPointerEnter={() => setHover(s.key)}
            onPointerLeave={() => setHover(null)}
            className={`flex flex-col gap-1 rounded-xl p-2.5 transition-colors ${hover === s.key ? 'bg-surface-alt' : ''}`}
          >
            <span className="flex items-center gap-1.5 text-xs text-ink-soft">
              <span className="size-2 shrink-0 rounded-full" style={{ background: s.color }} aria-hidden />
              {s.icon}
              <span className="leading-4">{s.label}</span>
            </span>
            <span className="flex items-baseline gap-1.5">
              <span className="font-display text-xl font-bold tabular-nums text-ink">{s.value}</span>
              <span className="text-xs tabular-nums text-ink-soft">{Math.round((s.value / total) * 100)} %</span>
            </span>
          </li>
        ))}
      </ul>
    </figure>
  )
}

/** Anneau de progression pour un taux (0–1), le chiffre au centre. */
export function Ring({
  value,
  size = 112,
  color = BLUE,
  label,
  onDark,
}: {
  value: number
  size?: number
  color?: string
  label: string
  /** Sur fond sombre : piste et chiffre clairs. */
  onDark?: boolean
}) {
  const r = size / 2 - 8
  const c = 2 * Math.PI * r
  const pct = Math.round(Math.min(1, Math.max(0, value)) * 100)
  return (
    <div className="relative grid shrink-0 place-items-center" style={{ width: size, height: size }} role="img" aria-label={`${label} : ${pct} %`}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" className={onDark ? 'stroke-white/15' : 'stroke-surface-alt'} strokeWidth={10} />
        <motion.circle
          cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth={10} strokeLinecap="round"
          strokeDasharray={c}
          initial={{ strokeDashoffset: c }}
          whileInView={{ strokeDashoffset: c * (1 - pct / 100) }}
          viewport={{ once: true }}
          transition={{ duration: 1, ease: EASE }}
        />
      </svg>
      <span className={`absolute font-display text-2xl font-bold tabular-nums ${onDark ? 'text-white' : 'text-ink'}`}>
        {pct}
        <span className={`text-sm font-semibold ${onDark ? 'text-white/70' : 'text-ink-soft'}`}> %</span>
      </span>
    </div>
  )
}

/** Petite jauge horizontale pour un indicateur (0–1). */
export function Meter({ value, color = RED }: { value: number; color?: string }) {
  return (
    <span className="relative block h-1.5 w-full overflow-hidden rounded-full bg-surface-alt" aria-hidden>
      <motion.span
        className="absolute inset-y-0 left-0 rounded-full"
        style={{ background: color }}
        initial={{ width: 0 }}
        whileInView={{ width: `${Math.round(Math.min(1, value) * 100)}%` }}
        viewport={{ once: true }}
        transition={{ duration: 0.8, ease: EASE }}
      />
    </span>
  )
}

export type DayBar = { date: Date; value: number; extra?: number }

/** Barres quotidiennes (une série) : survol = jour, valeur et détail. */
export function DailyBars({
  data,
  height = 200,
  unit,
  extraLabel,
  label,
}: {
  data: DayBar[]
  height?: number
  unit: string
  /** Seconde valeur montrée seulement au survol (ex. pages vues). */
  extraLabel?: string
  label: string
}) {
  const [ref, width] = useWidth<HTMLDivElement>()
  const [hover, setHover] = useState<number | null>(null)
  const m = { top: 12, right: 8, bottom: 28, left: 32 }
  const iw = Math.max(0, width - m.left - m.right)
  const ih = height - m.top - m.bottom
  const yMax = niceMax(Math.max(1, ...data.map((d) => d.value)))
  const step = data.length ? iw / data.length : 0
  const bw = Math.max(2, step - 2)
  const y = (v: number) => m.top + ih - (v / yMax) * ih
  const ticks = [0, 1, 2, 3, 4].map((t) => (yMax / 4) * t)
  const labelEvery = Math.ceil(data.length / Math.max(2, Math.floor(iw / 70)))
  const h = hover !== null ? data[hover] : null
  const r = Math.min(4, bw / 2)

  return (
    <figure>
      <div ref={ref} className="relative" style={{ height }}>
        {width > 0 && (
          <svg width={width} height={height} role="img" aria-label={label} className="overflow-visible">
            {ticks.map((t) => (
              <g key={t}>
                <line x1={m.left} x2={m.left + iw} y1={y(t)} y2={y(t)} className="stroke-line" strokeDasharray={t ? '2 4' : undefined} />
                <text x={m.left - 8} y={y(t)} dy="0.32em" textAnchor="end" className="fill-ink-soft text-[11px] tabular-nums">{t}</text>
              </g>
            ))}
            {data.map((d, i) => {
              const x0 = m.left + i * step + 1
              const top = y(d.value)
              const hgt = m.top + ih - top
              return (
                <g key={i}>
                  {d.value > 0 && (
                    <motion.path
                      // Haut arrondi, base droite posée sur l'axe.
                      d={`M${x0},${m.top + ih}V${top + Math.min(r, hgt)}q0,-${Math.min(r, hgt)} ${Math.min(r, hgt)},-${Math.min(r, hgt)}H${x0 + bw - Math.min(r, hgt)}q${Math.min(r, hgt)},0 ${Math.min(r, hgt)},${Math.min(r, hgt)}V${m.top + ih}Z`}
                      fill={RED}
                      opacity={hover === null || hover === i ? 1 : 0.45}
                      initial={{ opacity: 0 }}
                      animate={{ opacity: hover === null || hover === i ? 1 : 0.45 }}
                      transition={{ duration: 0.3 }}
                    />
                  )}
                  {(data.length - 1 - i) % labelEvery === 0 && (
                    <text x={x0 + bw / 2} y={height - 8} textAnchor="middle" className="fill-ink-soft text-[11px]">{dayFmt.format(d.date)}</text>
                  )}
                  <rect x={m.left + i * step} y={m.top} width={step} height={ih} fill="transparent" onPointerEnter={() => setHover(i)} onPointerLeave={() => setHover(null)} />
                </g>
              )
            })}
          </svg>
        )}
        {h && hover !== null && (
          <div
            className="pointer-events-none absolute top-0 z-10 w-44 rounded-xl bg-white p-3 text-xs shadow-float ring-1 ring-line"
            style={{ left: Math.min(Math.max(0, m.left + hover * step + step / 2 - 88), width - 176) }}
          >
            <p className="mb-2 font-semibold text-ink first-letter:uppercase">{longFmt.format(h.date)}</p>
            <p className="flex items-center justify-between gap-2 text-ink-soft"><span className="inline-flex items-center gap-1.5"><span className="size-2 rounded-full" style={{ background: RED }} />{unit}</span><b className="text-ink tabular-nums">{h.value}</b></p>
            {extraLabel && h.extra !== undefined && (
              <p className="mt-1 flex items-center justify-between gap-2 text-ink-soft"><span>{extraLabel}</span><b className="text-ink tabular-nums">{h.extra}</b></p>
            )}
          </div>
        )}
      </div>
      <table className="sr-only">
        <caption>{label}</caption>
        <thead><tr><th scope="col">Jour</th><th scope="col">{unit}</th>{extraLabel && <th scope="col">{extraLabel}</th>}</tr></thead>
        <tbody>{data.map((d) => <tr key={d.date.toISOString()}><th scope="row">{longFmt.format(d.date)}</th><td>{d.value}</td>{extraLabel && <td>{d.extra}</td>}</tr>)}</tbody>
      </table>
    </figure>
  )
}
