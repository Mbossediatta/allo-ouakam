import { useEffect, useMemo, useState } from 'react'
import { useCanEdit } from '@/lib/permissions'
import { useSearchParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { AnimatePresence, motion } from 'motion/react'
import { Camera, ChevronRight, MapPin, MessageCircle, Mic, Phone, Search, UserRound, X } from 'lucide-react'
import { fileUrl } from '@/data/http'
import { adminApi } from '@/data/api'
import { useAdminReports, useQuartiers } from '@/data/queries'
import type { Quartier, Report, ReportType } from '@/data/types'
import { formatDate, maskPhone } from '@/lib/format'
import { reportWaLink } from '@/lib/whatsapp'
import { Button, cn, EmptyState, ErrorState, Skeleton } from '@/components/ui'
import { EASE } from '@/components/motion'
import { AdminTitle, ago, ConfirmDelete, DEFAULT_SERVICE, MutationFeedback, quartierName, reportState, SERVICES, STATE_LABEL, StatePill, type ReportState } from './shared'

const TYPES: ReportType[] = ['route', 'eclairage', 'dechets', 'eau', 'inondation', 'securite', 'bruit', 'autre']
const STATES: (ReportState | 'all')[] = ['all', 'todo', 'service', 'done']
const select = 'h-10 rounded-control border border-line bg-white px-3 text-sm focus-visible:outline-3 focus-visible:outline-info'

export default function Reports() {
  const { t } = useTranslation()
  const { data, isPending, isError, refetch } = useAdminReports()
  const quartiers = useQuartiers().data ?? []
  const [params, setParams] = useSearchParams()
  const state = (params.get('etat') as ReportState | null) ?? 'all'
  const selectedId = params.get('id')
  const [q, setQ] = useState('')
  const [type, setType] = useState('')
  const [quartier, setQuartier] = useState('')

  const setParam = (k: string, v: string | null) =>
    setParams((p) => {
      const n = new URLSearchParams(p)
      if (v) n.set(k, v)
      else n.delete(k)
      return n
    }, { replace: true })

  const counts = useMemo(() => {
    const c = { all: 0, todo: 0, service: 0, done: 0 }
    for (const r of data ?? []) {
      c.all++
      c[reportState(r)]++
    }
    return c
  }, [data])

  const rows = useMemo(() => {
    const needle = q.trim().toLowerCase()
    return (data ?? []).filter(
      (r) =>
        (state === 'all' || reportState(r) === state) &&
        (!type || r.type === type) &&
        (!quartier || quartierName(r, quartiers) === quartier) &&
        (!needle || r.trackingId.toLowerCase().includes(needle) || r.message.toLowerCase().includes(needle)),
    )
  }, [data, state, type, quartier, q, quartiers])

  const selected = data?.find((r) => r.trackingId === selectedId) ?? null

  return (
    <div className="flex flex-col gap-4">
      <AdminTitle title="Signalements" intro="Transmettez chaque demande au service concerné, puis clôturez-la une fois réglée. L’habitant est prévenu à chaque étape." />

      {/* Filtres : une seule rangée */}
      <div className="flex flex-col gap-3 rounded-2xl bg-white shadow-sm p-3 ring-1 ring-line">
        <div role="tablist" aria-label="Statut" className="flex gap-1 overflow-x-auto no-scrollbar">
          {STATES.map((s) => (
            <button
              key={s}
              role="tab"
              aria-selected={state === s}
              onClick={() => setParam('etat', s === 'all' ? null : s)}
              className={cn(
                'flex min-h-9 shrink-0 items-center gap-2 rounded-full px-3.5 text-sm font-medium transition-colors',
                state === s ? 'bg-night text-white' : 'text-ink-soft hover:bg-surface-alt hover:text-ink',
              )}
            >
              {s === 'all' ? 'Tous' : STATE_LABEL[s]}
              <span className={cn('rounded-full px-1.5 text-xs tabular-nums', state === s ? 'bg-white/15' : 'bg-surface-alt')}>{counts[s]}</span>
            </button>
          ))}
        </div>
        <div className="grid gap-2 sm:grid-cols-[1fr_auto_auto]">
          <label className="relative">
            <span className="sr-only">Rechercher</span>
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-soft" aria-hidden />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="N° de suivi ou mot du message" className={cn(select, 'w-full pl-9')} />
          </label>
          <select aria-label="Type" value={type} onChange={(e) => setType(e.target.value)} className={select}>
            <option value="">Tous les types</option>
            {TYPES.map((ty) => (
              <option key={ty} value={ty}>{t(`report.types.${ty}`)}</option>
            ))}
          </select>
          <select aria-label="Quartier" value={quartier} onChange={(e) => setQuartier(e.target.value)} className={select}>
            <option value="">Tous les quartiers</option>
            {quartiers.map((x) => (
              <option key={x.id} value={x.name}>{x.name}</option>
            ))}
          </select>
        </div>
      </div>

      {isError ? (
        <ErrorState onRetry={() => void refetch()} />
      ) : isPending ? (
        <Skeleton className="h-80 rounded-card" />
      ) : rows.length === 0 ? (
        <EmptyState title="Aucun signalement" text="Aucun signalement ne correspond à ces filtres." />
      ) : (
        <div className="overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-line">
          <table className="w-full table-fixed text-left text-sm md:table-auto">
            <thead className="hidden border-b border-line bg-surface-alt text-xs text-ink-soft md:table-header-group">
              <tr>
                <th className="px-4 py-2.5 font-semibold">N° de suivi</th>
                <th className="px-4 py-2.5 font-semibold">Type</th>
                <th className="px-4 py-2.5 font-semibold">Quartier</th>
                <th className="px-4 py-2.5 font-semibold">Reçu</th>
                <th className="px-4 py-2.5 font-semibold">Statut</th>
                <th className="w-8" />
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {rows.map((r) => (
                <tr
                  key={r.trackingId}
                  onClick={() => setParam('id', r.trackingId)}
                  className={cn('cursor-pointer transition-colors hover:bg-surface-alt', selectedId === r.trackingId && 'bg-primary-soft/60')}
                >
                  {/* Mobile : une cellule résumée */}
                  <td className="px-4 py-3 md:hidden" colSpan={6}>
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="font-semibold">{t(`report.types.${r.type}`)} · <span className="font-normal text-ink-soft">{quartierName(r, quartiers)}</span></p>
                        <p className="truncate text-ink-soft">{r.message || 'Message vocal'}</p>
                        <p className="mt-1 font-mono text-xs text-ink-soft">{r.trackingId} · {ago(r.createdAt)}</p>
                      </div>
                      <StatePill state={reportState(r)} />
                    </div>
                  </td>
                  <td className="hidden px-4 py-3 font-mono text-xs md:table-cell">
                    <button type="button" className="font-semibold text-ink hover:underline" onClick={() => setParam('id', r.trackingId)}>
                      {r.trackingId}
                    </button>
                  </td>
                  <td className="hidden px-4 py-3 md:table-cell">
                    <span className="flex items-center gap-1.5 font-medium">
                      {t(`report.types.${r.type}`)}
                      {r.hasPhoto && <Camera className="size-3.5 text-ink-soft" aria-label="Avec photo" />}
                      {r.hasVoice && <Mic className="size-3.5 text-ink-soft" aria-label="Avec message vocal" />}
                    </span>
                    <span className="block max-w-64 truncate text-xs text-ink-soft">{r.message}</span>
                  </td>
                  <td className="hidden px-4 py-3 md:table-cell">{quartierName(r, quartiers)}</td>
                  <td className="hidden px-4 py-3 whitespace-nowrap text-ink-soft md:table-cell">{ago(r.createdAt)}</td>
                  <td className="hidden px-4 py-3 md:table-cell"><StatePill state={reportState(r)} /></td>
                  <td className="hidden pr-3 md:table-cell"><ChevronRight className="size-4 text-ink-soft" aria-hidden /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <AnimatePresence>
        {selected && <ReportPanel key={selected.trackingId} report={selected} quartiers={quartiers} onClose={() => setParam('id', null)} />}
      </AnimatePresence>
    </div>
  )
}

function ReportPanel({ report: r, quartiers, onClose }: { report: Report; quartiers: Quartier[]; onClose: () => void }) {
  const { t } = useTranslation()
  const qc = useQueryClient()
  const state = reportState(r)
  const [service, setService] = useState<string>(r.service ?? DEFAULT_SERVICE[r.type])
  const [note, setNote] = useState('')
  const done = () => void qc.invalidateQueries()
  const canEdit = useCanEdit('reports')
  const forward = useMutation({ mutationFn: () => adminApi.forward(r.trackingId, service), onSuccess: done })
  const resolve = useMutation({ mutationFn: () => adminApi.resolve(r.trackingId, note), onSuccess: done })
  const reopen = useMutation({ mutationFn: () => adminApi.reopen(r.trackingId), onSuccess: done })
  const remove = useMutation({
    mutationFn: () => adminApi.removeReport(r.trackingId),
    onSuccess: () => {
      onClose()
      done()
    },
  })

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  return (
    <>
      <motion.div className="fixed inset-0 z-40 bg-night/40" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose} />
      <motion.aside
        role="dialog"
        aria-modal="true"
        aria-labelledby="panel-title"
        className="fixed inset-y-0 right-0 z-50 flex w-full max-w-md flex-col bg-white shadow-float"
        initial={{ x: '100%' }}
        animate={{ x: 0 }}
        exit={{ x: '100%' }}
        transition={{ duration: 0.3, ease: EASE }}
      >
        <header className="flex items-start justify-between gap-3 border-b border-line px-5 py-4">
          <div>
            <p className="font-mono text-xs text-ink-soft">{r.trackingId}</p>
            <h2 id="panel-title" className="font-display text-lg font-bold">{t(`report.types.${r.type}`)} · {quartierName(r, quartiers)}</h2>
            <StatePill state={state} className="mt-1.5" />
          </div>
          <button type="button" onClick={onClose} className="grid size-9 place-items-center rounded-full hover:bg-surface-alt" aria-label="Fermer">
            <X className="size-5" aria-hidden />
          </button>
        </header>

        <div className="flex flex-1 flex-col gap-5 overflow-y-auto px-5 py-5">
          <section>
            <h3 className="eyebrow mb-1.5">Message de l’habitant</h3>
            <p className="rounded-control bg-surface-alt p-3 text-sm">{r.message || 'Aucun texte écrit.'}</p>
            {r.photoUrl && (
              <a href={fileUrl(r.photoUrl)} target="_blank" rel="noopener noreferrer" className="mt-2 block overflow-hidden rounded-control ring-1 ring-line" title="Ouvrir la photo en grand">
                <img src={fileUrl(r.photoUrl)} alt="Photo jointe par l’habitant" loading="lazy" className="max-h-72 w-full bg-surface-alt object-contain" />
              </a>
            )}
            {r.voiceUrl && (
              <audio controls preload="metadata" src={fileUrl(r.voiceUrl)} className="mt-2 w-full">
                <a href={fileUrl(r.voiceUrl)}>Écouter le message vocal</a>
              </audio>
            )}
            <div className="mt-2 flex flex-wrap gap-2 text-xs text-ink-soft">
              {r.hasPhoto && <span className="inline-flex items-center gap-1 rounded-full bg-surface-alt px-2 py-0.5"><Camera className="size-3.5" aria-hidden /> Photo jointe</span>}
              {r.hasVoice && <span className="inline-flex items-center gap-1 rounded-full bg-surface-alt px-2 py-0.5"><Mic className="size-3.5" aria-hidden /> Message vocal</span>}
              {r.position && (
                <a
                  className="inline-flex items-center gap-1 rounded-full bg-surface-alt px-2 py-0.5 hover:text-ink"
                  href={`https://www.openstreetmap.org/?mlat=${r.position.lat}&mlon=${r.position.lng}#map=18/${r.position.lat}/${r.position.lng}`}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <MapPin className="size-3.5" aria-hidden /> Voir sur la carte
                </a>
              )}
            </div>
          </section>

          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
            <dt className="text-ink-soft">Reçu le</dt>
            <dd>{formatDate(r.createdAt, 'fr', { dateStyle: 'medium', timeStyle: 'short' })}</dd>
            <dt className="text-ink-soft">Téléphone</dt>
            <dd className="flex items-center gap-1.5"><Phone className="size-3.5 text-ink-soft" aria-hidden />{maskPhone(r.phone)}</dd>
            {r.relayFor && (
              <>
                <dt className="text-ink-soft">Pour le compte de</dt>
                <dd className="flex items-center gap-1.5"><UserRound className="size-3.5 text-ink-soft" aria-hidden />{r.relayFor}</dd>
              </>
            )}
            {r.service && (
              <>
                <dt className="text-ink-soft">Service</dt>
                <dd className="font-medium">{r.service}</dd>
              </>
            )}
            {r.agentNote && (
              <>
                <dt className="text-ink-soft">Note</dt>
                <dd>{r.agentNote}</dd>
              </>
            )}
          </dl>

          <section>
            <h3 className="eyebrow mb-2">Historique</h3>
            <ol className="flex flex-col gap-3 border-l-2 border-line pl-4">
              {r.steps.map((s) => (
                <li key={s.step} className="relative text-sm">
                  <span className={cn('absolute top-1.5 -left-[1.3rem] size-2.5 rounded-full ring-2 ring-white', s.date ? 'bg-success' : 'bg-line')} aria-hidden />
                  <span className={cn('font-semibold', !s.date && 'text-ink-soft')}>{t(`steps.${s.step}`)}</span>
                  <span className="block text-xs text-ink-soft">{s.date ? formatDate(s.date, 'fr', { dateStyle: 'medium', timeStyle: 'short' }) : 'En attente'}</span>
                </li>
              ))}
            </ol>
          </section>

          {canEdit && (
            <section className="mt-auto border-t border-line pt-4">
              <p className="mb-2 text-xs text-ink-soft">Doublon, message vide ou erreur ? Vous pouvez retirer ce signalement. La suppression reste inscrite au journal d’activité.</p>
              <ConfirmDelete label="Supprimer ce signalement" text="Supprimer ce signalement" pending={remove.isPending} onConfirm={() => remove.mutate()} />
            </section>
          )}
        </div>

        {/* Action principale selon l'étape */}
        <footer className="border-t border-line bg-surface-alt px-5 py-4">
          <MutationFeedback
            error={forward.error ?? resolve.error ?? reopen.error ?? remove.error}
            success={
              reopen.isSuccess && state === 'service'
                ? 'Signalement rouvert.'
                : resolve.isSuccess && state === 'done'
                  ? 'Signalement marqué comme réglé.'
                  : forward.isSuccess && state === 'service'
                    ? 'Signalement transmis au service.'
                    : undefined
            }
          />
          {!canEdit && <p className="text-sm text-ink-soft">Consultation seulement : le traitement est fait par les services habilités.</p>}
          {canEdit && state === 'todo' && (
            <div className="flex flex-col gap-3">
              <label className="flex flex-col gap-1.5 text-sm font-medium">
                Service à saisir
                <select value={service} onChange={(e) => setService(e.target.value)} className={select}>
                  {SERVICES.map((s) => <option key={s}>{s}</option>)}
                </select>
              </label>
              <Button onClick={() => forward.mutate()} loading={forward.isPending} className="w-full">Transmettre au service</Button>
            </div>
          )}
          {canEdit && state === 'service' && (
            <div className="flex flex-col gap-3">
              <label className="flex flex-col gap-1.5 text-sm font-medium">
                Note de clôture <span className="font-normal text-ink-soft">(facultatif, reprise dans le message WhatsApp à l’habitant)</span>
                <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={2} className="rounded-control border border-line bg-white px-3 py-2 text-sm" placeholder="Ex. : lampadaire remplacé le 14 décembre" />
              </label>
              <Button onClick={() => resolve.mutate()} loading={resolve.isPending} variant="whatsapp" className="w-full">Marquer comme réglé</Button>
            </div>
          )}
          {canEdit && state === 'done' && (
            <div className="flex items-center justify-between gap-3">
              <p className="text-sm text-ink-soft">Demande clôturée.</p>
              <Button variant="secondary" onClick={() => reopen.mutate()} loading={reopen.isPending} className="min-h-10">Rouvrir</Button>
            </div>
          )}
          {/* WhatsApp : message déjà écrit (français et wolof) pour l'étape actuelle ; l'agent n'a plus qu'à l'envoyer. */}
          {canEdit && (
            <a
              href={reportWaLink(r)}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-3 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-control border-2 border-success bg-white px-4 text-sm font-semibold text-success transition-colors duration-150 hover:bg-success/5"
            >
              <MessageCircle className="size-4 shrink-0" aria-hidden />
              {state === 'done' ? 'Annoncer la résolution sur WhatsApp' : state === 'service' ? 'Prévenir l’habitant sur WhatsApp' : 'Confirmer la réception sur WhatsApp'}
            </a>
          )}
        </footer>
      </motion.aside>
    </>
  )
}
