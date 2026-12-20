export type Lang = 'fr' | 'wo'
export type Localized = Record<Lang, string>

export type StaffRole =
  | 'Maire'
  | 'Cabinet du maire'
  | 'Relations avec les usagers'
  | 'Services techniques'
  | 'Communication'
  | 'Administrateur'
  | 'Agent relais'
  | 'Super-admin'

/** Compte d'agent de l'espace mairie (le mot de passe ne quitte jamais le serveur). */
export interface StaffAccount {
  id: string
  name: string
  phone: string
  role: StaffRole
  active: boolean
  createdAt: string
}

export type ProjectStatus = 'done' | 'ongoing' | 'planned'

export interface Quartier {
  id: string
  name: string
  chiefName?: string
  lat?: number
  lng?: number
  /** Nombre d'habitants (estimation de la mairie). */
  population?: number
}

export interface QuartierInput {
  name: string
  chiefName: string
  lat?: number
  lng?: number
  population?: number
}

/** Population saisie par la mairie ; écoles et structures de santé comptées sur la carte des équipements. */
export interface QuartierStats {
  population: number
  ecoles: number
  sante: number
}

export interface QuartierImportResult {
  imported: Quartier[]
  duplicates: string[]
}

export interface Realisation {
  id: string
  title: Localized
  summary: Localized
  quartierId: string
  status: ProjectStatus
  date: string // ISO
  /** Montant en FCFA : facultatif, visible uniquement dans l'espace mairie. */
  cost?: number
  partners: string[]
  category: 'route' | 'ecole' | 'sante' | 'eclairage' | 'assainissement' | 'sport' | 'marche'
  /** Photos fournies par la mairie (WebP 16:9), facultatives tant qu'elles ne sont pas livrées. */
  photo?: string
  photoBefore?: string
  /** Vidéo (/api/files/…, MP4 H.264) et son auteur, à afficher avec elle. */
  video?: string
  videoCredit?: string
  lat?: number
  lng?: number
}

export type ReportType =
  | 'dechets'
  | 'eclairage'
  | 'route'
  | 'eau'
  | 'inondation'
  | 'securite'
  | 'bruit'
  | 'autre'

export type ReportStep = 'received' | 'forwarded' | 'resolved'

export interface Report {
  trackingId: string
  type: ReportType
  message: string
  hasVoice: boolean
  hasPhoto: boolean
  position?: { lat: number; lng: number }
  phone: string
  relayFor?: string
  createdAt: string
  steps: { step: ReportStep; date?: string }[]
  /** Renseignés par la mairie */
  quartierId?: string
  service?: string
  agentNote?: string
  /** Pièces jointes, lisibles dans l'espace mairie seulement. */
  photoUrl?: string
  voiceUrl?: string
  /** Agent relais : date à laquelle il a prévenu l'habitant de la résolution. */
  relayNotifiedAt?: string
}

/** Tournée du jour de l'agent relais. */
export interface RelayRound {
  day: string
  quartierId: string | null
}

/** Travail des agents relais, pour le maire. */
export interface RelayStats {
  forgottenAfterDays: number
  totals: { residents: number; reports: number; resolved: number; avgDays: number | null; appointments: number }
  quartiers: { quartierId: string; name: string; roundDays: number; lastRound: string | null; reports: number; resolved: number; avgDays: number | null }[]
  agents: { id: string; name: string; active: boolean; reports: number; resolved: number; appointments: number; todayQuartierId: string | null }[]
}

export type AppointmentStatus = 'pending' | 'confirmed' | 'declined'

export interface Appointment {
  reference: string
  subject: string
  name: string
  phone: string
  slotId: string
  createdAt: string
  status: AppointmentStatus
}

export interface BudgetProject {
  id: string
  quartierId: string
  title: Localized
  description: Localized
  cost: number
  votes: number
}

export interface BudgetCampaign {
  quartierId: string
  envelope: number
  endsAt: string
}

export interface Priority {
  id: string
  label: Localized
  icon: string
}

export interface ConsultationResult {
  quartierId: string
  totals: Record<string, number>
}

export interface Slot {
  id: string
  start: string // ISO
  available: boolean
}

export interface JobOffer {
  id: string
  kind: 'emploi' | 'stage' | 'formation'
  title: string
  organisation: string
  quartierId: string
  deadline: string
  contact: string
}

export interface Artisan {
  id: string
  name: string
  trade: Localized
  quartierId: string
  phone: string
}

export interface Facility {
  id: string
  kind: 'ecole' | 'sante' | 'marche' | 'chantier'
  name: string
  /** Quartier de rattachement : sert aux statistiques par quartier. */
  quartierId?: string
  lat: number
  lng: number
}

export interface Announcement {
  id: string
  /** Photo intégrée au site (clé de data/photos.ts) ou photo envoyée par la mairie (/api/files/…). */
  photo?: string
  /** Rubrique affichée au-dessus du titre. */
  tag?: Localized
  title: Localized
  body: Localized
  date: string
  audioUrl?: string
}

export interface VoiceJournal {
  id: string
  week: string
  title: Localized
  durationSec: number
  audioUrl?: string
  publishedAt?: string
}

// ---------- Aides et financements ----------
export type AidProgramKind = 'aide' | 'financement'
export type AidCategory = 'projet' | 'association' | 'social' | 'autre'
/** delivered : aide remise au bénéficiaire, après acceptation. */
export type AidStatus = 'received' | 'review' | 'accepted' | 'refused' | 'delivered'

/** Alerte aux habitants (coupure d'eau, nettoyage…) affichée en haut du portail jusqu'à son dernier jour. */
/** Page « Supervision » du super-admin. */
export interface SystemOverview {
  visits: {
    days: { day: string; views: number; visits: number }[]
    today: { views: number; visits: number }
    last7: { views: number; visits: number }
    last30: { views: number; visits: number }
    previous30: { views: number; visits: number }
    pages: { key: string; views: number }[]
    devices: { key: string; views: number }[]
    langs: { key: string; views: number }[]
  }
  errors: { id: string; source: 'server' | 'client'; message: string; place: string; detail?: string; count: number; firstAt: string; lastAt: string }[]
  health: {
    database: string
    dbBytes: number | null
    dbLimitBytes: number
    files: { count: number; bytes: number }
    rows: { reports: number; aidRequests: number; appointments: number; audit: number; pageViews: number }
    schemaVersion: number
    commit: string | null
    node: string
    startedAt: string
    uptimeSeconds: number
    memoryMb: number
  }
  agents: { id: string; name: string; role: string; active: boolean; createdAt: string; lastLogin: string | null; lastAction: string | null; actions30: number }[]
}

export interface PortalAlert {
  id: string
  level: 'info' | 'urgent'
  message: Localized
  /** Dernier jour d'affichage (AAAA-MM-JJ). */
  endsOn: string
  createdAt: string
  active: boolean
}

/** Aide publiée par la mairie (aide Tabaski, fonds pour les jeunes…). */
export interface AidProgram {
  id: string
  kind: AidProgramKind
  title: Localized
  description: Localized
  /** Pièces à fournir ; vide si rien de particulier. */
  documents: Localized
  /** Montant par bénéficiaire, en FCFA, s'il est fixé. */
  amount?: number
  deadline: string
  open: boolean
}

/** Pour l'espace mairie : l'aide et le nombre de dossiers reçus. */
export interface StaffAidProgram extends AidProgram {
  closed: boolean
  createdAt: string
  counts: { total: number; pending: number; accepted: number }
}

/** Dossier tel que l'habitant le retrouve dans « Mon espace ». */
export interface AidRequest {
  reference: string
  /** Absent : demande libre de financement. */
  programId?: string
  programTitle?: Localized
  category?: AidCategory
  projectTitle?: string
  status: AidStatus
  /** Réponse de la mairie, lisible par l'habitant. */
  answer?: string
  createdAt: string
  decidedAt?: string
}

/** Dossier complet, pour les agents du module « aides ». */
export interface StaffAidRequest extends AidRequest {
  amount?: number
  name: string
  phone: string
  quartierId?: string
  message: string
  /** Déposé par un agent pour un habitant. */
  relay: boolean
  photoUrls: string[]
  voiceUrl?: string
}
