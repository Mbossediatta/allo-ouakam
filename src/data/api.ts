/**
 * Couche d'accès aux données. Aujourd'hui : données fictives + stockage local.
 * Demain : remplacer le corps de chaque fonction par un appel fetch vers l'API,
 * sans toucher aux écrans (ils n'utilisent que les hooks de queries.ts).
 */
import {
  ANNOUNCEMENTS,
  ARTISANS,
  BUDGET_CAMPAIGNS,
  BUDGET_PROJECTS,
  CONSULTATION_RESULTS,
  FACILITIES,
  JOBS,
  KEY_FIGURES,
  MAYOR_SLOTS_DAYS,
  PRIORITIES,
  QUARTIERS,
  QUARTIER_STATS,
  REALISATIONS,
  SEED_APPOINTMENTS,
  SEED_REPORTS,
  VOICE_JOURNAL,
} from './mock'
import type { Announcement, Appointment, AppointmentStatus, BudgetCampaign, BudgetProject, JobOffer, ProjectStatus, Quartier, QuartierImportResult, QuartierInput, Realisation, Report, ReportType, Slot, StaffAccountDraft } from './types'
import { getSession } from '@/lib/staffAuth'
import { isValidPhone, normalizePhone } from '@/lib/format'

const LATENCY = 450
const wait = <T,>(value: T, ms = LATENCY) =>
  new Promise<T>((resolve) => setTimeout(() => resolve(structuredClone(value)), ms))

const store = {
  get<T>(key: string, fallback: T): T {
    try {
      const raw = localStorage.getItem(`ouakam:${key}`)
      return raw ? (JSON.parse(raw) as T) : fallback
    } catch {
      return fallback
    }
  },
  set(key: string, value: unknown) {
    localStorage.setItem(`ouakam:${key}`, JSON.stringify(value))
  },
}

/** Données de démonstration de l'espace mairie, posées une seule fois dans le stockage local. */
function ensureSeed() {
  if (store.get('seed-v2', false)) return
  const mine = store.get<Report[]>('reports', [])
  const ids = new Set(mine.map((r) => r.trackingId))
  store.set('reports', [...mine, ...SEED_REPORTS.filter((r) => !ids.has(r.trackingId))])
  const seedRefs = new Set(SEED_APPOINTMENTS.map((x) => x.reference))
  store.set('appointments', [...store.get<Appointment[]>('appointments', []).filter((x) => !seedRefs.has(x.reference)), ...SEED_APPOINTMENTS])
  store.set('seed-v2', true)
}

const updateReport = (id: string, fn: (r: Report) => Report) => {
  const all = store.get<Report[]>('reports', [])
  const i = all.findIndex((r) => r.trackingId === id)
  if (i < 0) throw new Error('not-found')
  all[i] = fn(all[i])
  store.set('reports', all)
  return all[i]
}
const setStep = (r: Report, step: Report['steps'][number]['step'], date?: string) => ({
  ...r,
  steps: r.steps.map((s) => (s.step === step ? { ...s, date } : s)),
})

// Contenus modifiés depuis l'espace mairie (ajouts, statuts, retraits)
const allRealisations = (): Realisation[] => {
  const status = store.get<Record<string, ProjectStatus>>('real-status', {})
  return [...store.get<Realisation[]>('real-extra', []), ...REALISATIONS].map((r) => (status[r.id] ? { ...r, status: status[r.id] } : r))
}
const allJobs = (): JobOffer[] => {
  const removed = new Set(store.get<string[]>('jobs-removed', []))
  return [...store.get<JobOffer[]>('jobs-extra', []), ...JOBS].filter((j) => !removed.has(j.id))
}
const allBudgetProjects = (): BudgetProject[] => {
  const votes = store.get<Record<string, number>>('budget-extra', {})
  return store.get<BudgetProject[]>('budget-projects', BUDGET_PROJECTS).map((p) => ({
    ...p,
    votes: p.votes + (votes[p.id] ?? 0),
  }))
}
export const normalizeQuartierName = (name: string) =>
  name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLocaleLowerCase('fr')
const allQuartiers = (): Quartier[] => {
  const overrides = store.get<Record<string, Partial<Quartier>>>('quartier-overrides', {})
  const extra = store.get<Quartier[]>('quartier-extra', [])
  return [...QUARTIERS, ...extra].map((quartier) => ({ ...quartier, ...overrides[quartier.id] }))
}
function validateQuartierInput(input: { name: string; chiefName?: string; lat?: number; lng?: number }) {
  if (typeof input.name !== 'string' || typeof input.chiefName !== 'string') throw new Error('invalid-quartier')
  const name = input.name.trim()
  const chiefName = input.chiefName.trim()
  if (name.length < 2 || name.length > 80 || chiefName.length < 2 || chiefName.length > 80) {
    throw new Error('invalid-quartier')
  }
  if ((input.lat === undefined) !== (input.lng === undefined)) throw new Error('invalid-coordinates')
  if (
    (input.lat !== undefined && (!Number.isFinite(input.lat) || input.lat < -90 || input.lat > 90)) ||
    (input.lng !== undefined && (!Number.isFinite(input.lng) || input.lng < -180 || input.lng > 180))
  ) {
    throw new Error('invalid-coordinates')
  }
  return { name, chiefName }
}
function createQuartierId(name: string, ids: Set<string>) {
  const baseId = name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '') || 'quartier'
  let id = baseId
  let suffix = 2
  while (ids.has(id)) id = `${baseId}-${suffix++}`
  ids.add(id)
  return id
}
const allBudgetCampaignsForQuartiers = (): BudgetCampaign[] => {
  const campaigns = store.get<BudgetCampaign[]>('budget-campaigns', BUDGET_CAMPAIGNS)
  const existing = new Set(campaigns.map((campaign) => campaign.quartierId))
  return [
    ...campaigns,
    ...allQuartiers()
      .filter((quartier) => !existing.has(quartier.id))
      .map((quartier) => ({ quartierId: quartier.id, envelope: 0, endsAt: '' })),
  ]
}

/** Journal d'activité : qui a fait quoi, quand. */
export interface AuditEntry {
  at: string
  who: string
  action: string
  target: string
}
function audit(action: string, target: string) {
  const who = getSession()?.name ?? 'Inconnu'
  store.set('audit', [{ at: new Date().toISOString(), who, action, target }, ...store.get<AuditEntry[]>('audit', [])].slice(0, 300))
}

type LegacyStaffAccountDraft = Omit<StaffAccountDraft, 'phone'> & { email: string }

function readStaffAccountDrafts(): StaffAccountDraft[] {
  const stored = store.get<Array<StaffAccountDraft | LegacyStaffAccountDraft>>('staff-account-drafts', [])
  return stored.map((draft) => ('phone' in draft ? draft : { ...draft, phone: '' }))
}

// ---------- Contenus publics ----------
export const api = {
  keyFigures: () => wait(KEY_FIGURES),
  quartiers: () => wait(allQuartiers(), 150),
  realisations: () => wait(allRealisations()),
  realisation: async (id: string) => {
    const r = allRealisations().find((x) => x.id === id)
    if (!r) throw new Error('not-found')
    return wait(r)
  },
  facilities: () => wait(FACILITIES),
  quartierStats: () => {
    const stats = Object.fromEntries(
      allQuartiers().map((quartier) => [
        quartier.id,
        QUARTIER_STATS[quartier.id] ?? { population: 0, ecoles: 0, sante: 0 },
      ]),
    )
    return wait(stats)
  },
  announcements: () => wait([...store.get<Announcement[]>('announcements', []), ...ANNOUNCEMENTS]),
  voiceJournal: () => wait(VOICE_JOURNAL),
  jobs: () => wait(allJobs()),
  artisans: () => wait(ARTISANS),
  priorities: () => wait(PRIORITIES, 150),

  // ---------- Signalements ----------
  async submitReport(input: {
    type: ReportType
    message: string
    hasVoice: boolean
    hasPhoto: boolean
    position?: { lat: number; lng: number }
    phone: string
    relayFor?: string
  }): Promise<Report> {
    const now = new Date().toISOString()
    const report: Report = {
      ...input,
      trackingId: `OUK-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`,
      createdAt: now,
      steps: [{ step: 'received', date: now }, { step: 'forwarded' }, { step: 'resolved' }],
    }
    const all = store.get<Report[]>('reports', [])
    store.set('reports', [report, ...all])
    return wait(report, 700)
  },
  async report(trackingId: string): Promise<Report> {
    ensureSeed()
    const id = trackingId.trim().toUpperCase()
    const found = store.get<Report[]>('reports', []).find((r) => r.trackingId === id)
    if (found) return wait(found)
    // Exemple de démonstration toujours disponible
    if (id === 'OUK-2026-1457') {
      return wait<Report>({
        trackingId: 'OUK-2026-1457',
        type: 'route',
        message: 'Nid-de-poule devant la pharmacie.',
        hasVoice: false,
        hasPhoto: true,
        phone: '770000000',
        createdAt: '2026-12-14T09:20:00Z',
        steps: [
          { step: 'received', date: '2026-12-14T09:20:00Z' },
          { step: 'forwarded', date: '2026-12-14T10:15:00Z' },
          { step: 'resolved' },
        ],
      })
    }
    await wait(null)
    throw new Error('not-found')
  },
  myReports: (phone: string) =>
    wait(store.get<Report[]>('reports', []).filter((r) => r.phone === phone)),

  // ---------- Vérification par code (simulée) ----------
  sendCode: (_phone: string) => wait(true, 600),
  verifyCode: async (_phone: string, code: string) => {
    await wait(null, 500)
    if (code !== '1234') throw new Error('bad-code')
    return true
  },

  // ---------- Rendez-vous ----------
  mayorSlots: (): Promise<Slot[]> => {
    const slots: Slot[] = []
    const blocked = new Set(store.get<string[]>('slots-blocked', []))
    const d = new Date()
    d.setHours(0, 0, 0, 0)
    for (let day = 1; slots.length < MAYOR_SLOTS_DAYS * 3 && day < 30; day++) {
      const date = new Date(d)
      date.setDate(d.getDate() + day)
      const dow = date.getDay()
      if (dow === 0 || dow === 6) continue
      for (const h of [9, 10, 11, 15]) {
        const s = new Date(date)
        s.setHours(h, 0, 0, 0)
        slots.push({ id: s.toISOString(), start: s.toISOString(), available: (day + h) % 3 !== 0 && !blocked.has(s.toISOString()) })
      }
    }
    return wait(slots)
  },
  requestAppointment: (input: { subject: string; name: string; phone: string; slotId: string }) => {
    ensureSeed()
    const appt: Appointment = {
      ...input,
      reference: `RDV-${Math.floor(1000 + Math.random() * 9000)}`,
      createdAt: new Date().toISOString(),
      status: 'pending',
    }
    store.set('appointments', [appt, ...store.get<Appointment[]>('appointments', [])])
    return wait(appt, 700)
  },

  // ---------- Budget participatif ----------
  budget: async (quartierId: string) => {
    const campaign = allBudgetCampaignsForQuartiers().find((c) => c.quartierId === quartierId)
    if (!campaign) throw new Error('not-found')
    return wait({
      campaign,
      projects: allBudgetProjects().filter((p) => p.quartierId === quartierId),
    })
  },
  async vote(phone: string, projectId: string) {
    const voters = store.get<Record<string, string>>('budget-voters', {})
    const project = allBudgetProjects().find((p) => p.id === projectId)
    if (!project) throw new Error('not-found')
    const quartierId = project.quartierId
    const key = `${phone}:${quartierId}`
    if (voters[key]) throw new Error('already-voted')
    voters[key] = projectId
    store.set('budget-voters', voters)
    const extra = store.get<Record<string, number>>('budget-extra', {})
    extra[projectId] = (extra[projectId] ?? 0) + 1
    store.set('budget-extra', extra)
    return wait(true, 600)
  },
  myVotes: (phone: string) => {
    const voters = store.get<Record<string, string>>('budget-voters', {})
    const ids = Object.entries(voters)
      .filter(([k]) => k.startsWith(`${phone}:`))
      .map(([, v]) => v)
    return wait(allBudgetProjects().filter((p) => ids.includes(p.id)))
  },

  // ---------- Consultation ----------
  consultationResults: async (quartierId: string) => {
    if (!allQuartiers().some((quartier) => quartier.id === quartierId)) throw new Error('not-found')
    const extra = store.get<Record<string, Record<string, number>>>('consultation-extra', {})
    const base = CONSULTATION_RESULTS.find((r) => r.quartierId === quartierId)
    const totals = { ...(base?.totals ?? {}) }
    for (const [k, v] of Object.entries(extra[quartierId] ?? {})) totals[k] = (totals[k] ?? 0) + v
    return wait({ quartierId, totals })
  },
  async sendPriorities(quartierId: string, ids: string[]) {
    const extra = store.get<Record<string, Record<string, number>>>('consultation-extra', {})
    extra[quartierId] ??= {}
    for (const id of ids) extra[quartierId][id] = (extra[quartierId][id] ?? 0) + 1
    store.set('consultation-extra', extra)
    return wait(true, 600)
  },
}

// ---------- Espace mairie ----------
export const adminApi = {
  addQuartier: (input: QuartierInput) => {
    const { name, chiefName } = validateQuartierInput(input)
    const quartiers = allQuartiers()
    if (quartiers.some((quartier) => normalizeQuartierName(quartier.name) === normalizeQuartierName(name))) {
      throw new Error('quartier-exists')
    }
    const ids = new Set(quartiers.map((quartier) => quartier.id))
    const id = createQuartierId(name, ids)
    const quartier: Quartier = { ...input, id, name, chiefName }
    store.set('quartier-extra', [...store.get<Quartier[]>('quartier-extra', []), quartier])
    audit('Quartier ajouté', `${name} · ${chiefName}`)
    return wait(quartier, 350)
  },
  importQuartiers: (inputs: QuartierInput[]): Promise<QuartierImportResult> => {
    const quartiers = allQuartiers()
    const names = new Set(quartiers.map((quartier) => normalizeQuartierName(quartier.name)))
    const ids = new Set(quartiers.map((quartier) => quartier.id))
    const imported: Quartier[] = []
    const duplicates: string[] = []

    for (const input of inputs) {
      const { name, chiefName } = validateQuartierInput(input)
      const normalizedName = normalizeQuartierName(name)
      if (names.has(normalizedName)) {
        duplicates.push(name)
        continue
      }
      names.add(normalizedName)
      imported.push({ ...input, id: createQuartierId(name, ids), name, chiefName })
    }

    if (imported.length > 0) {
      store.set('quartier-extra', [...store.get<Quartier[]>('quartier-extra', []), ...imported])
      audit('Quartiers importés', `${imported.length} ajoutés · ${duplicates.length} doublons ignorés`)
    }
    return wait({ imported, duplicates }, 350)
  },
  updateQuartier: (input: Quartier) => {
    const current = allQuartiers().find((quartier) => quartier.id === input.id)
    if (!current) throw new Error('not-found')
    const { name, chiefName } = validateQuartierInput(input)
    if (allQuartiers().some((quartier) => quartier.id !== input.id && normalizeQuartierName(quartier.name) === normalizeQuartierName(name))) {
      throw new Error('quartier-exists')
    }
    const updated = { ...current, name, chiefName, lat: input.lat, lng: input.lng }
    const overrides = store.get<Record<string, Partial<Quartier>>>('quartier-overrides', {})
    store.set('quartier-overrides', { ...overrides, [input.id]: updated })
    audit('Quartier modifié', `${name} · ${chiefName}`)
    return wait(updated, 350)
  },
  staffAccountDrafts: () => wait(readStaffAccountDrafts(), 250),
  addStaffAccountDraft: (input: Omit<StaffAccountDraft, 'id' | 'createdAt'>) => {
    const phone = input.phone.trim()
    if (!isValidPhone(phone)) throw new Error('invalid-phone')
    const normalizedPhone = normalizePhone(phone)
    const drafts = readStaffAccountDrafts()
    if (drafts.some((draft) => isValidPhone(draft.phone) && normalizePhone(draft.phone) === normalizedPhone)) {
      throw new Error('phone-exists')
    }
    const draft: StaffAccountDraft = {
      ...input,
      phone,
      id: `staff-draft-${Date.now()}`,
      createdAt: new Date().toISOString(),
    }
    store.set('staff-account-drafts', [draft, ...drafts])
    audit('Fiche d’accès de démonstration préparée', `${draft.name} · ${draft.role}`)
    return wait(draft, 350)
  },
  removeStaffAccountDraft: (id: string) => {
    const drafts = store.get<StaffAccountDraft[]>('staff-account-drafts', [])
    const draft = drafts.find((item) => item.id === id)
    if (!draft) throw new Error('not-found')
    store.set('staff-account-drafts', drafts.filter((item) => item.id !== id))
    audit('Fiche d’accès de démonstration retirée', `${draft.name} · ${draft.role}`)
    return wait(true, 300)
  },
  reports: () => {
    ensureSeed()
    const all = store.get<Report[]>('reports', [])
    return wait([...all].sort((a, b) => b.createdAt.localeCompare(a.createdAt)), 300)
  },
  forward: (id: string, service: string) => {
    audit(`Signalement transmis à « ${service} »`, id)
    return wait(updateReport(id, (r) => ({ ...setStep(r, 'forwarded', new Date().toISOString()), service })), 400)
  },
  resolve: (id: string, note: string) => {
    audit('Signalement marqué réglé', id)
    return wait(updateReport(id, (r) => ({ ...setStep(r, 'resolved', new Date().toISOString()), agentNote: note || undefined })), 400)
  },
  reopen: (id: string) => {
    audit('Signalement rouvert', id)
    return wait(updateReport(id, (r) => setStep(r, 'resolved', undefined)), 400)
  },

  appointments: () => {
    ensureSeed()
    return wait(store.get<Appointment[]>('appointments', []), 300)
  },
  setAppointment: (reference: string, status: AppointmentStatus) => {
    const all = store.get<Appointment[]>('appointments', []).map((a) => (a.reference === reference ? { ...a, status } : a))
    store.set('appointments', all)
    audit(status === 'confirmed' ? 'Rendez-vous confirmé' : status === 'declined' ? 'Rendez-vous refusé' : 'Rendez-vous remis en attente', reference)
    return wait(true, 400)
  },

  budget: () => {
    return wait({
      campaigns: allBudgetCampaignsForQuartiers(),
      projects: allBudgetProjects(),
    }, 300)
  },
  setBudgetCampaign: (input: BudgetCampaign) => {
    const campaigns = allBudgetCampaignsForQuartiers()
    if (!campaigns.some((c) => c.quartierId === input.quartierId)) throw new Error('not-found')
    store.set('budget-campaigns', campaigns.map((c) => (c.quartierId === input.quartierId ? input : c)))
    audit('Campagne de budget modifiée', input.quartierId)
    return wait(true, 350)
  },
  addBudgetProject: (input: Omit<BudgetProject, 'id' | 'votes'>) => {
    if (!allBudgetCampaignsForQuartiers().some((c) => c.quartierId === input.quartierId)) throw new Error('not-found')
    const project: BudgetProject = { ...input, id: `budget-${Date.now()}`, votes: 0 }
    const projects = store.get<BudgetProject[]>('budget-projects', BUDGET_PROJECTS)
    store.set('budget-projects', [project, ...projects])
    audit('Projet de budget ajouté', project.title.fr)
    return wait(true, 400)
  },
  updateBudgetProject: (id: string, input: Pick<BudgetProject, 'title' | 'description' | 'cost'>) => {
    const projects = store.get<BudgetProject[]>('budget-projects', BUDGET_PROJECTS)
    if (!projects.some((p) => p.id === id)) throw new Error('not-found')
    const updated = projects.map((p) => (p.id === id ? { ...p, ...input } : p))
    store.set('budget-projects', updated)
    audit('Projet de budget modifié', input.title.fr)
    return wait(true, 350)
  },
  removeBudgetProject: (id: string) => {
    const projects = store.get<BudgetProject[]>('budget-projects', BUDGET_PROJECTS)
    const project = projects.find((p) => p.id === id)
    if (!project) throw new Error('not-found')
    const projectWithVotes = allBudgetProjects().find((p) => p.id === id)
    if (!projectWithVotes) throw new Error('not-found')
    if (projectWithVotes.votes > 0) throw new Error('has-votes')
    store.set('budget-projects', projects.filter((p) => p.id !== id))
    audit('Projet de budget retiré', project.title.fr)
    return wait(true, 350)
  },

  publish: (input: Omit<Announcement, 'id' | 'date'>) => {
    const a: Announcement = { ...input, id: `pub-${Date.now()}`, date: new Date().toISOString() }
    store.set('announcements', [a, ...store.get<Announcement[]>('announcements', [])])
    audit('Communiqué publié', a.title.fr)
    return wait(a, 500)
  },
  unpublish: (id: string) => {
    audit('Communiqué retiré', store.get<Announcement[]>('announcements', []).find((a) => a.id === id)?.title.fr ?? id)
    store.set('announcements', store.get<Announcement[]>('announcements', []).filter((a) => a.id !== id))
    return wait(true, 300)
  },

  // Réalisations
  realisations: () => wait(allRealisations(), 300),
  setRealisationStatus: (id: string, status: ProjectStatus) => {
    store.set('real-status', { ...store.get<Record<string, ProjectStatus>>('real-status', {}), [id]: status })
    audit(`Chantier passé « ${{ done: 'Terminé', ongoing: 'En cours', planned: 'Prévu' }[status]} »`, allRealisations().find((r) => r.id === id)?.title.fr ?? id)
    return wait(true, 300)
  },
  addRealisation: (input: Omit<Realisation, 'id' | 'lat' | 'lng' | 'partners'> & { partners?: string[] }) => {
    const quartier = allQuartiers().find((item) => item.id === input.quartierId)
    if (!quartier) throw new Error('not-found')
    const real: Realisation = {
      partners: ['Mairie de Ouakam'],
      ...input,
      id: `real-${Date.now()}`,
      lat: quartier.lat,
      lng: quartier.lng,
    }
    store.set('real-extra', [real, ...store.get<Realisation[]>('real-extra', [])])
    audit('Chantier ajouté', real.title.fr)
    return wait(real, 500)
  },
  removeRealisation: (id: string) => {
    audit('Chantier retiré', allRealisations().find((r) => r.id === id)?.title.fr ?? id)
    store.set('real-extra', store.get<Realisation[]>('real-extra', []).filter((r) => r.id !== id))
    return wait(true, 300)
  },

  // Emploi et formations
  jobs: () => wait(allJobs(), 300),
  addJob: (input: Omit<JobOffer, 'id'>) => {
    const job: JobOffer = { ...input, id: `job-${Date.now()}` }
    store.set('jobs-extra', [job, ...store.get<JobOffer[]>('jobs-extra', [])])
    audit('Offre publiée', job.title)
    return wait(job, 500)
  },
  removeJob: (id: string) => {
    audit('Offre retirée', allJobs().find((j) => j.id === id)?.title ?? id)
    store.set('jobs-removed', [...store.get<string[]>('jobs-removed', []), id])
    return wait(true, 300)
  },

  // Agenda du maire
  slots: async () => {
    const blocked = new Set(store.get<string[]>('slots-blocked', []))
    const booked = new Set(store.get<Appointment[]>('appointments', []).filter((a) => a.status !== 'declined').map((a) => a.slotId))
    const all = await api.mayorSlots()
    return all.map((s) => ({ ...s, blocked: blocked.has(s.id), booked: booked.has(s.id) }))
  },
  toggleSlot: (id: string) => {
    const blocked = new Set(store.get<string[]>('slots-blocked', []))
    const block = !blocked.has(id)
    if (block) blocked.add(id)
    else blocked.delete(id)
    store.set('slots-blocked', [...blocked])
    audit(block ? 'Créneau bloqué' : 'Créneau rouvert', new Date(id).toLocaleString('fr', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Africa/Dakar' }))
    return wait(true, 250)
  },

  // Consultation
  consultation: () => {
    const extra = store.get<Record<string, Record<string, number>>>('consultation-extra', {})
    return wait(
      allQuartiers().map((quartier) => {
        const base = CONSULTATION_RESULTS.find((result) => result.quartierId === quartier.id)
        const totals = { ...(base?.totals ?? {}) }
        for (const [k, v] of Object.entries(extra[quartier.id] ?? {})) totals[k] = (totals[k] ?? 0) + v
        return { quartierId: quartier.id, totals }
      }),
      300,
    )
  },

  audit: () => wait(store.get<AuditEntry[]>('audit', []), 250),
}

export { store }
