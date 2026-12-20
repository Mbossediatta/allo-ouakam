import { useMemo, useState } from 'react'
import { Download, History, Search, X } from 'lucide-react'
import { useAudit } from '@/data/queries'
import { formatDate } from '@/lib/format'
import { Button, EmptyState, ErrorState, Skeleton } from '@/components/ui'
import { AdminTitle } from './shared'

const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLocaleLowerCase('fr')
const localDay = (iso: string) => {
  const d = new Date(iso)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/**
 * Journal d'activité : en lecture seule. On peut chercher, filtrer et exporter,
 * mais jamais modifier ni effacer une ligne : c'est la preuve de qui a fait quoi.
 */
export default function Journal() {
  const { data, isPending, isError, refetch } = useAudit()
  const [q, setQ] = useState('')
  const [who, setWho] = useState('')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')

  const agents = useMemo(() => [...new Set((data ?? []).map((e) => e.who))].sort((a, b) => a.localeCompare(b, 'fr')), [data])
  const filtered = useMemo(() => {
    const needle = norm(q.trim())
    return (data ?? []).filter((e) => {
      const day = localDay(e.at)
      if (who && e.who !== who) return false
      if (from && day < from) return false
      if (to && day > to) return false
      return !needle || norm(`${e.action} ${e.target} ${e.who}`).includes(needle)
    })
  }, [data, q, who, from, to])
  const active = Boolean(q || who || from || to)

  const days = new Map<string, typeof filtered>()
  for (const e of filtered) days.set(localDay(e.at), [...(days.get(localDay(e.at)) ?? []), e])

  const exportCsv = () => {
    const cell = (v: string) => (/[";\r\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v)
    const rows = [
      ['Date', 'Heure', 'Agent', 'Action', 'Élément concerné'],
      ...filtered.map((e) => [
        formatDate(e.at, 'fr', { day: '2-digit', month: '2-digit', year: 'numeric' }),
        formatDate(e.at, 'fr', { hour: '2-digit', minute: '2-digit' }),
        e.who,
        e.action,
        e.target,
      ]),
    ]
    const csv = '﻿' + rows.map((r) => r.map(cell).join(';')).join('\r\n')
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
    a.download = `journal-activite-${localDay(new Date().toISOString())}.csv`
    a.click()
    URL.revokeObjectURL(a.href)
  }

  const field = 'h-10 rounded-full border border-line bg-white px-3.5 text-sm focus-visible:outline-2 focus-visible:outline-primary'

  return (
    <div className="flex flex-col gap-4">
      <AdminTitle title="Journal d’activité" intro="Chaque action faite dans l’espace mairie est enregistrée : qui, quoi, quand. Le journal ne peut être ni modifié ni effacé.">
        {Boolean(data?.length) && (
          <Button variant="secondary" onClick={exportCsv} disabled={filtered.length === 0} icon={<Download className="size-4" aria-hidden />} className="min-h-10 px-4 text-sm">
            Exporter ({filtered.length})
          </Button>
        )}
      </AdminTitle>

      {Boolean(data?.length) && (
        <div className="flex flex-wrap items-end gap-2 rounded-2xl bg-white p-3 shadow-sm ring-1 ring-line">
          <label className="relative min-w-52 flex-1">
            <span className="sr-only">Chercher dans le journal</span>
            <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-ink-soft" aria-hidden />
            <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Chercher : action, référence, agent…" className={`${field} w-full pl-10`} />
          </label>
          <label className="flex flex-col gap-1 text-xs font-medium text-ink-soft">
            Agent
            <select value={who} onChange={(e) => setWho(e.target.value)} className={field}>
              <option value="">Tous les agents</option>
              {agents.map((a) => (
                <option key={a}>{a}</option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-xs font-medium text-ink-soft">
            Du
            <input type="date" value={from} max={to || undefined} onChange={(e) => setFrom(e.target.value)} className={field} />
          </label>
          <label className="flex flex-col gap-1 text-xs font-medium text-ink-soft">
            Au
            <input type="date" value={to} min={from || undefined} onChange={(e) => setTo(e.target.value)} className={field} />
          </label>
          {active && (
            <Button
              variant="ghost"
              className="min-h-10 px-3 text-sm"
              icon={<X className="size-4" aria-hidden />}
              onClick={() => {
                setQ('')
                setWho('')
                setFrom('')
                setTo('')
              }}
            >
              Effacer les filtres
            </Button>
          )}
        </div>
      )}

      {isError ? (
        <ErrorState onRetry={() => void refetch()} />
      ) : isPending ? (
        <Skeleton className="h-64 rounded-card" />
      ) : data.length === 0 ? (
        <EmptyState
          icon={<History className="size-6" aria-hidden />}
          title="Aucune action pour l’instant"
          text="Les actions sur les signalements, rendez-vous, chantiers et contenus apparaîtront ici."
        />
      ) : filtered.length === 0 ? (
        <EmptyState icon={<Search className="size-6" aria-hidden />} title="Aucune action trouvée" text="Essayez un autre mot ou élargissez les dates." />
      ) : (
        <div className="flex flex-col gap-5">
          {active && (
            <p className="text-sm text-ink-soft" aria-live="polite">
              {filtered.length} action{filtered.length > 1 ? 's' : ''} sur {data.length}
            </p>
          )}
          {[...days].map(([day, entries]) => (
            <section key={day}>
              <h2 className="eyebrow mb-2 capitalize">{formatDate(day, 'fr', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</h2>
              <ol className="overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-line">
                {entries.map((e, i) => (
                  <li key={i} className="grid grid-cols-[3.5rem_1fr] gap-x-3 border-b border-line px-4 py-2.5 text-sm last:border-0 sm:grid-cols-[3.5rem_1fr_auto]">
                    <time dateTime={e.at} className="text-ink-soft tabular-nums">
                      {formatDate(e.at, 'fr', { hour: '2-digit', minute: '2-digit' })}
                    </time>
                    <p className="min-w-0">
                      <span className="font-medium">{e.action}</span>
                      <span className="text-ink-soft"> · {e.target}</span>
                    </p>
                    <button
                      type="button"
                      onClick={() => setWho(e.who)}
                      title={`Voir seulement les actions de ${e.who}`}
                      className="col-start-2 justify-self-start text-left text-xs text-ink-soft hover:text-ink hover:underline sm:col-start-3 sm:text-sm"
                    >
                      {e.who}
                    </button>
                  </li>
                ))}
              </ol>
            </section>
          ))}
        </div>
      )}
    </div>
  )
}
