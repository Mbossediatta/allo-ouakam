/**
 * Couche d’accès aux données. Les écrans n’utilisent que les hooks de queries.ts.
 *
 * - Tout passe par le serveur (dossier server/) : signalements, rendez-vous, agenda, budget, consultation,
 *   actualités, chantiers, emploi, quartiers, équipements, artisans, journal vocal, agents, journal d'activité.
 * - mock.ts ne garde que des références fixes : centre de la carte, liste des priorités.
 * - La vérification par SMS est encore simulée (code 1234) : aucun fournisseur SMS n’est branché.
 */
import { PRIORITIES } from './mock'
import type {
  AidCategory,
  AidProgram,
  AidRequest,
  AidStatus,
  PortalAlert,
  SystemOverview,
  StaffAidProgram,
  StaffAidRequest,
  Announcement,
  Appointment,
  Artisan,
  Facility,
  QuartierStats,
  VoiceJournal,
  AppointmentStatus,
  BudgetCampaign,
  BudgetProject,
  ConsultationResult,
  JobOffer,
  ProjectStatus,
  Quartier,
  QuartierImportResult,
  QuartierInput,
  Realisation,
  Report,
  RelayRound,
  RelayStats,
  ReportType,
  Slot,
  StaffAccount,
  StaffRole,
} from './types'
import { http, uploadFile } from './http'
import { shrinkPhoto } from '@/lib/image'

/** Signalement tel que le remplit l'habitant ; photo et message vocal sont envoyés à part. */
export interface ReportInput {
  type: ReportType
  message: string
  photo?: Blob
  voice?: Blob
  position?: { lat: number; lng: number }
  phone: string
  relayFor?: string
}

/** Dossier d'aide tel que le remplit l'habitant ; photos des papiers et message vocal sont envoyés à part. */
export interface AidRequestInput {
  /** Aide publiée par la mairie ; absent : demande libre de financement. */
  programId?: string
  category?: AidCategory
  projectTitle?: string
  amount?: number
  name: string
  phone: string
  quartierId: string
  message: string
  photos: Blob[]
  voice?: Blob
  relay?: boolean
}

/** Aide publiée ou modifiée par la mairie. */
export type AidProgramInput = Pick<AidProgram, 'kind' | 'title' | 'description' | 'documents' | 'deadline'> & { amount: number | null }

const wait = <T,>(value: T, ms = 300) => new Promise<T>((resolve) => setTimeout(() => resolve(structuredClone(value)), ms))

/** Préférences et historique propres à ce téléphone (pas des données de la mairie). */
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

/** Même règle que le serveur pour repérer deux noms de quartier identiques (accents et casse ignorés). */
export const normalizeQuartierName = (name: string) =>
  name.normalize('NFD').replace(/[̀-ͯ]/g, '').trim().toLocaleLowerCase('fr')

/** Journal d'activité : qui a fait quoi, quand. */
export interface AuditEntry {
  at: string
  who: string
  action: string
  target: string
}

const id = (s: string) => encodeURIComponent(s)

// ---------- Portail habitants ----------
export const api = {
  /** Liste de référence des priorités de la consultation (mêmes identifiants côté serveur). */
  priorities: () => wait(PRIORITIES, 0),

  // Territoire
  facilities: () => http<Facility[]>('GET', '/api/facilities'),
  artisans: () => http<Artisan[]>('GET', '/api/artisans'),
  quartierStats: () => http<Record<string, QuartierStats>>('GET', '/api/quartier-stats'),
  voiceJournals: () => http<VoiceJournal[]>('GET', '/api/voice-journals'),
  /** Dernier numéro du journal vocal, ou null s'il n'y en a pas encore. */
  voiceJournal: async () => (await api.voiceJournals())[0] ?? null,

  // Contenus publiés par la mairie
  quartiers: () => http<Quartier[]>('GET', '/api/quartiers'),
  realisations: () => http<Realisation[]>('GET', '/api/realisations'),
  realisation: (rid: string) => http<Realisation>('GET', `/api/realisations/${id(rid)}`),
  announcements: () => http<Announcement[]>('GET', '/api/announcements'),
  announcement: (aid: string) => http<Announcement>('GET', `/api/announcements/${id(aid)}`),
  jobs: () => http<JobOffer[]>('GET', '/api/jobs'),
  /** Alertes en cours, affichées en haut du portail. */
  alerts: () => http<PortalAlert[]>('GET', '/api/alerts'),

  // ---------- Signalements ----------
  async submitReport({ photo, voice, ...input }: ReportInput): Promise<Report> {
    // Pièces jointes d'abord : le signalement ne part qu'avec des fichiers bien reçus.
    const photoId = photo ? (await uploadFile<{ id: string }>('/api/uploads', await shrinkPhoto(photo))).id : undefined
    const voiceId = voice ? (await uploadFile<{ id: string }>('/api/uploads', voice)).id : undefined
    const created = await http<Report>('POST', '/api/reports', { ...input, photoId, voiceId })
    // Rien n’est gardé sur le téléphone : « Mon espace » relit les demandes dans la base de la mairie.
    return { ...created, ...input, hasPhoto: !!photo, hasVoice: !!voice }
  },
  report: (trackingId: string) => http<Report>('GET', `/api/reports/${id(trackingId.trim())}`),
  /** Demandes d’un numéro, lues dans la base (état à jour). Le numéro part dans le corps, jamais dans l’adresse. */
  myReports: (phone: string) => http<Report[]>('POST', '/api/reports/mine', { phone }),

  // ---------- Vérification par code (simulée : pas encore de fournisseur SMS) ----------
  sendCode: (_phone: string) => wait(true, 600),
  verifyCode: async (_phone: string, code: string) => {
    await wait(null, 500)
    if (code !== '1234') throw new Error('bad-code')
    return true
  },

  // ---------- Rendez-vous ----------
  mayorSlots: () => http<Slot[]>('GET', '/api/slots'),
  /** relay : rendez-vous pris par un agent relais pour un habitant. */
  requestAppointment: (input: { subject: string; name: string; phone: string; slotId: string; relay?: boolean }) =>
    http<Appointment>('POST', '/api/appointments', input),

  // ---------- Budget participatif ----------
  budget: (quartierId: string) => http<{ campaign: BudgetCampaign; projects: BudgetProject[] }>('GET', `/api/budget/${id(quartierId)}`),
  vote: (phone: string, projectId: string) => http<{ ok: true }>('POST', '/api/budget/votes', { phone, projectId }).then(() => true),
  // Le numéro part dans le corps de la demande, jamais dans l'adresse.
  myVotes: (phone: string) => http<BudgetProject[]>('POST', '/api/budget/my-votes', { phone }),

  // ---------- Aides et financements ----------
  aids: () => http<AidProgram[]>('GET', '/api/aids'),
  async submitAidRequest({ photos, voice, ...input }: AidRequestInput): Promise<AidRequest> {
    // Pièces jointes d'abord : le dossier ne part qu'avec des fichiers bien reçus.
    const photoIds: string[] = []
    for (const photo of photos) photoIds.push((await uploadFile<{ id: string }>('/api/uploads', await shrinkPhoto(photo))).id)
    const voiceId = voice ? (await uploadFile<{ id: string }>('/api/uploads', voice)).id : undefined
    return http<AidRequest>('POST', '/api/aids/requests', { ...input, photoIds, voiceId })
  },
  /** Dossiers d'un numéro, lus dans la base. Le numéro part dans le corps, jamais dans l'adresse. */
  myAidRequests: (phone: string) => http<AidRequest[]>('POST', '/api/aids/mine', { phone }),

  // ---------- Consultation ----------
  consultationResults: (quartierId: string) => http<ConsultationResult>('GET', `/api/consultation/${id(quartierId)}`),
  sendPriorities: (quartierId: string, ids: string[]) =>
    http<{ ok: true }>('POST', '/api/consultation', { quartierId, priorities: ids }).then(() => true),
}

// ---------- Espace mairie (session d'agent obligatoire) ----------
export const adminApi = {
  /** Agent relais : les signalements qu'il a faits pour des habitants. */
  relayReports: () => http<Report[]>('GET', '/api/relay/reports'),
  relayAppointments: () => http<Appointment[]>('GET', '/api/relay/appointments'),
  relayNotified: (trackingId: string) => http<{ ok: true }>('POST', `/api/relay/reports/${id(trackingId)}/notified`),
  relayRound: () => http<RelayRound>('GET', '/api/relay/round'),
  setRelayRound: (quartierId: string) => http<RelayRound>('PUT', '/api/relay/round', { quartierId }),
  /** Pour le maire : le travail des agents relais. */
  relayStats: () => http<RelayStats>('GET', '/api/admin/relay-stats'),
  // Quartiers
  addQuartier: (input: QuartierInput) => http<Quartier>('POST', '/api/admin/quartiers', input),
  importQuartiers: (inputs: QuartierInput[]) => http<QuartierImportResult>('POST', '/api/admin/quartiers/import', inputs),
  updateQuartier: ({ id: qid, ...input }: Quartier) => http<Quartier>('PUT', `/api/admin/quartiers/${id(qid)}`, input),

  // Agents
  staff: () => http<StaffAccount[]>('GET', '/api/admin/staff'),
  addStaff: (input: { name: string; phone: string; role: StaffRole }) =>
    http<{ staff: StaffAccount; temporaryPassword: string }>('POST', '/api/admin/staff', input),
  deactivateStaff: (sid: string) => http<StaffAccount>('POST', `/api/admin/staff/${id(sid)}/deactivate`),

  // Signalements
  reports: () => http<Report[]>('GET', '/api/admin/reports'),
  forward: (rid: string, service: string) => http<Report>('POST', `/api/admin/reports/${id(rid)}/forward`, { service }),
  resolve: (rid: string, note: string) => http<Report>('POST', `/api/admin/reports/${id(rid)}/resolve`, { note }),
  reopen: (rid: string) => http<Report>('POST', `/api/admin/reports/${id(rid)}/reopen`),
  removeReport: (rid: string) => http('DELETE', `/api/admin/reports/${id(rid)}`).then(() => true),

  // Rendez-vous et agenda
  appointments: () => http<Appointment[]>('GET', '/api/admin/appointments'),
  removeAppointment: (reference: string) => http('DELETE', `/api/admin/appointments/${id(reference)}`).then(() => true),
  setAppointment: (reference: string, status: AppointmentStatus) =>
    http<Appointment>('POST', `/api/admin/appointments/${id(reference)}/status`, { status }).then(() => true),
  slots: () => http<(Slot & { blocked: boolean; booked: boolean })[]>('GET', '/api/admin/slots'),
  toggleSlot: (sid: string) => http<{ blocked: boolean }>('POST', '/api/admin/slots/toggle', { id: sid }).then(() => true),

  // Budget participatif
  budget: () => http<{ campaigns: BudgetCampaign[]; projects: BudgetProject[] }>('GET', '/api/admin/budget'),
  setBudgetCampaign: (input: BudgetCampaign) => http('PUT', '/api/admin/budget/campaigns', input).then(() => true),
  addBudgetProject: (input: Omit<BudgetProject, 'id' | 'votes'>) => http('POST', '/api/admin/budget/projects', input).then(() => true),
  updateBudgetProject: (pid: string, input: Pick<BudgetProject, 'title' | 'description' | 'cost'>) =>
    http('PUT', `/api/admin/budget/projects/${id(pid)}`, input).then(() => true),
  removeBudgetProject: (pid: string) => http('DELETE', `/api/admin/budget/projects/${id(pid)}`).then(() => true),

  // Consultation
  consultation: () => http<ConsultationResult[]>('GET', '/api/admin/consultation'),

  // Aides et financements
  aidPrograms: () => http<StaffAidProgram[]>('GET', '/api/admin/aids/programs'),
  addAidProgram: (input: AidProgramInput) => http<StaffAidProgram>('POST', '/api/admin/aids/programs', input),
  updateAidProgram: (pid: string, input: AidProgramInput) => http<StaffAidProgram>('PUT', `/api/admin/aids/programs/${id(pid)}`, input),
  setAidProgramClosed: (pid: string, closed: boolean) => http('POST', `/api/admin/aids/programs/${id(pid)}/closed`, { closed }).then(() => true),
  removeAidProgram: (pid: string) => http('DELETE', `/api/admin/aids/programs/${id(pid)}`).then(() => true),
  aidRequests: () => http<StaffAidRequest[]>('GET', '/api/admin/aids/requests'),
  removeAidRequest: (reference: string) => http('DELETE', `/api/admin/aids/requests/${id(reference)}`).then(() => true),
  setAidRequest: (reference: string, status: AidStatus, answer?: string) =>
    http<StaffAidRequest>('POST', `/api/admin/aids/requests/${id(reference)}/status`, { status, answer }),

  // Actualités
  publish: (input: Omit<Announcement, 'id' | 'date'>) => http<Announcement>('POST', '/api/admin/announcements', input),
  unpublish: (aid: string) => http('DELETE', `/api/admin/announcements/${id(aid)}`).then(() => true),
  updateAnnouncement: (aid: string, input: Omit<Announcement, 'id' | 'date'>) => http<Announcement>('PUT', `/api/admin/announcements/${id(aid)}`, input),

  // Supervision (super-admin)
  system: () => http<SystemOverview>('GET', '/api/admin/system'),
  resolveError: (eid: string) => http('DELETE', `/api/admin/system/errors/${id(eid)}`).then(() => true),
  clearErrors: () => http('DELETE', '/api/admin/system/errors').then(() => true),
  // Alertes aux habitants
  adminAlerts: () => http<PortalAlert[]>('GET', '/api/admin/alerts'),
  addAlert: (input: Pick<PortalAlert, 'level' | 'message' | 'endsOn'>) => http<PortalAlert>('POST', '/api/admin/alerts', input),
  updateAlert: (aid: string, input: Pick<PortalAlert, 'level' | 'message' | 'endsOn'>) => http<PortalAlert>('PUT', `/api/admin/alerts/${id(aid)}`, input),
  removeAlert: (aid: string) => http('DELETE', `/api/admin/alerts/${id(aid)}`).then(() => true),

  // Chantiers et réalisations
  realisations: () => http<Realisation[]>('GET', '/api/admin/realisations'),
  setRealisationStatus: (rid: string, status: ProjectStatus) =>
    http('POST', `/api/admin/realisations/${id(rid)}/status`, { status }).then(() => true),
  addRealisation: (input: Omit<Realisation, 'id' | 'lat' | 'lng' | 'partners'> & { partners?: string[] }) =>
    http<Realisation>('POST', '/api/admin/realisations', input),
  updateRealisation: (rid: string, input: Omit<Realisation, 'id' | 'lat' | 'lng' | 'partners'> & { partners?: string[] }) =>
    http<Realisation>('PUT', `/api/admin/realisations/${id(rid)}`, input),
  removeRealisation: (rid: string) => http('DELETE', `/api/admin/realisations/${id(rid)}`).then(() => true),

  // Emploi et formations
  jobs: () => http<JobOffer[]>('GET', '/api/admin/jobs'),
  addJob: (input: Omit<JobOffer, 'id'>) => http<JobOffer>('POST', '/api/admin/jobs', input),
  updateJob: (jid: string, input: Omit<JobOffer, 'id'>) => http<JobOffer>('PUT', `/api/admin/jobs/${id(jid)}`, input),
  removeJob: (jid: string) => http('DELETE', `/api/admin/jobs/${id(jid)}`).then(() => true),

  // Équipements de la carte, annuaire des artisans, journal vocal
  addFacility: (input: Omit<Facility, 'id'>) => http<Facility>('POST', '/api/admin/facilities', input),
  updateFacility: (fid: string, input: Omit<Facility, 'id'>) => http<Facility>('PUT', `/api/admin/facilities/${id(fid)}`, input),
  removeFacility: (fid: string) => http('DELETE', `/api/admin/facilities/${id(fid)}`).then(() => true),
  addArtisan: (input: Omit<Artisan, 'id'>) => http<Artisan>('POST', '/api/admin/artisans', input),
  updateArtisan: (aid: string, input: Omit<Artisan, 'id'>) => http<Artisan>('PUT', `/api/admin/artisans/${id(aid)}`, input),
  removeArtisan: (aid: string) => http('DELETE', `/api/admin/artisans/${id(aid)}`).then(() => true),
  addVoiceJournal: (input: Omit<VoiceJournal, 'id' | 'publishedAt'> & { audioUrl: string }) =>
    http<VoiceJournal>('POST', '/api/admin/voice-journals', input),
  removeVoiceJournal: (jid: string) => http('DELETE', `/api/admin/voice-journals/${id(jid)}`).then(() => true),

  /** Publie un média (son du journal vocal…) ; renvoie son adresse publique. */
  upload: (file: Blob) => uploadFile<{ id: string; url: string }>('/api/admin/uploads', file),

  audit: () => http<AuditEntry[]>('GET', '/api/admin/audit'),
}

export { store }
