export type Lang = 'fr' | 'wo'
export type Localized = Record<Lang, string>

export type StaffRole =
  | 'Maire'
  | 'Cabinet du maire'
  | 'Relations avec les usagers'
  | 'Services techniques'
  | 'Communication'
  | 'Administrateur'

export interface StaffAccountDraft {
  id: string
  name: string
  phone: string
  role: StaffRole
  createdAt: string
}

export type ProjectStatus = 'done' | 'ongoing' | 'planned'

export interface Quartier {
  id: string
  name: string
  chiefName?: string
  lat?: number
  lng?: number
}

export interface QuartierInput {
  name: string
  chiefName: string
  lat?: number
  lng?: number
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
  lat?: number
  lng?: number
}

export interface KeyFigure {
  id: string
  value: number
  suffix?: string
  /** Texte affiché à la place du nombre (ex. « 2024–2026 »). */
  text?: string
  icon: 'users' | 'check' | 'calendar' | 'reports'
  label: Localized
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
  lat: number
  lng: number
}

export interface Announcement {
  id: string
  /** Photo d'illustration (voir data/photos.ts). */
  photo?: import('./photos').PhotoKey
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
}
