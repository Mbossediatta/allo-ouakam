/**
 * DONNÉES FICTIVES — à remplacer par l'API quand le backend sera prêt.
 * Les quartiers, réalisations, coûts et dates ci-dessous sont des exemples :
 * la liste officielle des quartiers et 3 à 5 réalisations réelles sont à obtenir
 * auprès de la mairie (voir cahier des charges, « Informations à obtenir »).
 * Les textes wolof sont des propositions à faire relire par la mairie.
 */
import type {
  Announcement,
  Artisan,
  BudgetCampaign,
  BudgetProject,
  ConsultationResult,
  Facility,
  JobOffer,
  KeyFigure,
  Priority,
  Quartier,
  Realisation,
  VoiceJournal,
} from './types'

type SeedQuartier = Quartier & { lat: number; lng: number }

export const QUARTIERS: SeedQuartier[] = [
  { id: 'mbenguene', name: 'Mbenguène', lat: 14.7262, lng: -17.4951 },
  { id: 'taglou', name: 'Taglou', lat: 14.7231, lng: -17.4978 },
  { id: 'gouye-sor', name: 'Gouye Sor', lat: 14.7205, lng: -17.4932 },
  { id: 'cite-avion', name: 'Cité Avion', lat: 14.7279, lng: -17.4876 },
  { id: 'cite-mamelles', name: 'Cité Mamelles', lat: 14.7188, lng: -17.4882 },
  { id: 'cite-comico', name: 'Cité Comico', lat: 14.7154, lng: -17.4921 },
]

export const OUAKAM_CENTER: [number, number] = [14.7225, -17.4915]

export const KEY_FIGURES: KeyFigure[] = [
  { id: 'population', value: 48500, icon: 'users', label: { fr: 'Habitants', wo: 'Dëkkandoo' } },
  { id: 'projects', value: 75, suffix: ' %', icon: 'check', label: { fr: 'Projets réalisés', wo: 'Projet yu jeex' } },
  { id: 'mandat', value: 0, text: '2024–2026', icon: 'calendar', label: { fr: 'Mandat', wo: 'Mandat' } },
]

export const REALISATIONS: Realisation[] = [
  {
    id: 'pavage-mbenguene',
    title: { fr: 'Pavage de la rue de la mosquée', wo: 'Pave mbedd jumaa ji' },
    summary: {
      fr: '850 m de pavés et deux caniveaux pour mettre fin aux flaques en hivernage.',
      wo: '850 m pave ak ñaari kanaal ngir taxawal ndox mi ci nawet.',
    },
    quartierId: 'mbenguene',
    status: 'done',
    date: '2026-10-12',
    cost: 148_000_000,
    partners: ['Mairie de Ouakam', 'AGEROUTE'],
    category: 'route',
    lat: 14.7266,
    lng: -17.4958,
  },
  {
    id: 'eclairage-corniche',
    title: { fr: 'Éclairage solaire de la corniche', wo: 'Lamp solaire ci corniche bi' },
    summary: {
      fr: '120 lampadaires solaires pour sécuriser la marche le soir.',
      wo: '120 lamp solaire ngir dox ci guddi te am kaaraange.',
    },
    quartierId: 'cite-mamelles',
    status: 'done',
    date: '2026-08-28',
    cost: 96_500_000,
    partners: ['Mairie de Ouakam', 'Partenaire privé'],
    category: 'eclairage',
    lat: 14.7181,
    lng: -17.4869,
  },
  {
    id: 'ecole-taglou',
    title: { fr: 'Réhabilitation de l’école Taglou 1', wo: 'Defaraat lekool Taglou 1' },
    summary: {
      fr: 'Six classes rénovées, toilettes neuves et cour ombragée.',
      wo: 'Juróom-benn kalaas yu ñu defaraat, wanag yu bees ak lal bu am keppaar.',
    },
    quartierId: 'taglou',
    status: 'ongoing',
    date: '2027-01-30',
    cost: 72_000_000,
    partners: ['Mairie de Ouakam', 'Ministère de l’Éducation'],
    category: 'ecole',
    lat: 14.7228,
    lng: -17.4983,
  },
  {
    id: 'poste-sante-gouye-sor',
    title: { fr: 'Extension du poste de santé', wo: 'Yokk poste de santé bi' },
    summary: {
      fr: 'Nouvelle salle d’accouchement et maternité de quatre lits.',
      wo: 'Néeg bu bees ngir wasin ak ñeenti lal.',
    },
    quartierId: 'gouye-sor',
    status: 'ongoing',
    date: '2027-03-15',
    cost: 110_000_000,
    partners: ['Mairie de Ouakam', 'District sanitaire'],
    category: 'sante',
    lat: 14.7209,
    lng: -17.4926,
  },
  {
    id: 'terrain-cite-avion',
    title: { fr: 'Terrain de sport de proximité', wo: 'Terrain bu jege ngir jëf' },
    summary: {
      fr: 'Terrain multisport éclairé, ouvert aux jeunes et aux navétanes.',
      wo: 'Terrain bu am leer, ubbéeku ndaw ñi ak navétane yi.',
    },
    quartierId: 'cite-avion',
    status: 'planned',
    date: '2027-06-01',
    cost: 58_000_000,
    partners: ['Mairie de Ouakam'],
    category: 'sport',
    lat: 14.7283,
    lng: -17.4871,
  },
  {
    id: 'assainissement-comico',
    title: { fr: 'Réseau d’assainissement Cité Comico', wo: 'Kanaal yu Cité Comico' },
    summary: {
      fr: '1,2 km de canalisations pour évacuer les eaux de pluie.',
      wo: '1,2 km kanaal ngir génne ndoxu taw.',
    },
    quartierId: 'cite-comico',
    status: 'planned',
    date: '2027-09-01',
    cost: 185_000_000,
    partners: ['Mairie de Ouakam', 'ONAS'],
    category: 'assainissement',
    lat: 14.7151,
    lng: -17.4915,
  },
]

export const FACILITIES: Facility[] = [
  { id: 'f1', kind: 'ecole', name: 'École Taglou 1', lat: 14.7228, lng: -17.4983 },
  { id: 'f2', kind: 'ecole', name: 'École Cité Avion', lat: 14.7291, lng: -17.4862 },
  { id: 'f3', kind: 'ecole', name: 'Lycée de Ouakam', lat: 14.7213, lng: -17.4897 },
  { id: 'f4', kind: 'sante', name: 'Poste de santé Gouye Sor', lat: 14.7209, lng: -17.4926 },
  { id: 'f5', kind: 'sante', name: 'Centre de santé de Ouakam', lat: 14.7244, lng: -17.4912 },
  { id: 'f6', kind: 'marche', name: 'Marché de Ouakam', lat: 14.7252, lng: -17.4935 },
  { id: 'f7', kind: 'marche', name: 'Marché Cité Mamelles', lat: 14.7179, lng: -17.4891 },
  { id: 'f8', kind: 'chantier', name: 'Chantier école Taglou 1', lat: 14.7231, lng: -17.4988 },
  { id: 'f9', kind: 'chantier', name: 'Chantier poste de santé', lat: 14.7203, lng: -17.4921 },
]

export const QUARTIER_STATS: Record<string, { population: number; ecoles: number; sante: number }> = {
  mbenguene: { population: 14200, ecoles: 3, sante: 1 },
  taglou: { population: 11800, ecoles: 2, sante: 0 },
  'gouye-sor': { population: 9600, ecoles: 2, sante: 1 },
  'cite-avion': { population: 8300, ecoles: 2, sante: 0 },
  'cite-mamelles': { population: 7100, ecoles: 1, sante: 1 },
  'cite-comico': { population: 6400, ecoles: 1, sante: 0 },
}

export const BUDGET_CAMPAIGNS: BudgetCampaign[] = QUARTIERS.map((q, i) => ({
  quartierId: q.id,
  envelope: [40, 35, 30, 30, 25, 25][i] * 1_000_000,
  endsAt: '2027-01-31',
}))

export const BUDGET_PROJECTS: BudgetProject[] = QUARTIERS.flatMap((q, i) => [
  {
    id: `${q.id}-bancs`,
    quartierId: q.id,
    title: { fr: 'Place ombragée avec bancs', wo: 'Béréb bu am keppaar ak bank' },
    description: { fr: 'Arbres, bancs et point d’eau.', wo: 'Garab, bank ak ndox.' },
    cost: 12_000_000,
    votes: 120 + i * 17,
  },
  {
    id: `${q.id}-eclairage`,
    quartierId: q.id,
    title: { fr: 'Éclairage des ruelles', wo: 'Leer ci mbedd yu ndaw yi' },
    description: { fr: '30 lampadaires solaires.', wo: '30 lamp solaire.' },
    cost: 15_000_000,
    votes: 160 + i * 11,
  },
  {
    id: `${q.id}-poubelles`,
    quartierId: q.id,
    title: { fr: 'Bacs à ordures et compostage', wo: 'Pubel ak def ab tos' },
    description: { fr: '20 bacs et un point de compost.', wo: '20 pubel ak bérébu tos.' },
    cost: 8_000_000,
    votes: 90 + i * 23,
  },
])

export const PRIORITIES: Priority[] = [
  { id: 'proprete', label: { fr: 'Propreté', wo: 'Set' }, icon: 'Trash2' },
  { id: 'eclairage', label: { fr: 'Éclairage', wo: 'Leer' }, icon: 'Lightbulb' },
  { id: 'routes', label: { fr: 'Routes', wo: 'Yoon' }, icon: 'Construction' },
  { id: 'eau', label: { fr: 'Eau et inondations', wo: 'Ndox ak mbënn' }, icon: 'Droplets' },
  { id: 'sante', label: { fr: 'Santé', wo: 'Wér-gi-yaram' }, icon: 'HeartPulse' },
  { id: 'ecoles', label: { fr: 'Écoles', wo: 'Lekool' }, icon: 'School' },
  { id: 'emploi', label: { fr: 'Emploi des jeunes', wo: 'Liggéeyu ndaw ñi' }, icon: 'Briefcase' },
  { id: 'securite', label: { fr: 'Sécurité', wo: 'Kaaraange' }, icon: 'ShieldCheck' },
  { id: 'sport', label: { fr: 'Sport et culture', wo: 'Po ak aada' }, icon: 'Trophy' },
]

export const CONSULTATION_RESULTS: ConsultationResult[] = QUARTIERS.map((q, i) => ({
  quartierId: q.id,
  totals: {
    proprete: 210 - i * 12,
    eclairage: 150 + i * 9,
    routes: 130 + (i % 3) * 20,
    eau: 120 + (i === 5 ? 120 : i * 5),
    sante: 95 + i * 4,
    ecoles: 80 + (i % 2) * 30,
    emploi: 170 - i * 6,
    securite: 70 + i * 8,
    sport: 60 + (i % 4) * 15,
  },
}))

export const JOBS: JobOffer[] = [
  {
    id: 'j1',
    kind: 'emploi',
    title: 'Agent d’entretien des espaces verts',
    organisation: 'Mairie de Ouakam',
    quartierId: 'cite-mamelles',
    deadline: '2027-01-15',
    contact: 'emploi@mairie-ouakam.sn',
  },
  {
    id: 'j2',
    kind: 'stage',
    title: 'Stage en communication digitale (3 mois)',
    organisation: 'Mairie de Ouakam',
    quartierId: 'mbenguene',
    deadline: '2027-01-08',
    contact: 'stage@mairie-ouakam.sn',
  },
  {
    id: 'j3',
    kind: 'formation',
    title: 'Formation gratuite en électricité bâtiment',
    organisation: 'Centre de formation de Ouakam',
    quartierId: 'taglou',
    deadline: '2027-02-01',
    contact: '33 800 00 00',
  },
  {
    id: 'j4',
    kind: 'emploi',
    title: 'Vendeur·se en boulangerie',
    organisation: 'Boulangerie du marché',
    quartierId: 'gouye-sor',
    deadline: '2026-12-31',
    contact: '77 000 00 00',
  },
]

export const ARTISANS: Artisan[] = [
  { id: 'a1', name: 'Atelier Ndiaye Couture', trade: { fr: 'Couturier', wo: 'Tëgg-mbubb' }, quartierId: 'mbenguene', phone: '770000001' },
  { id: 'a2', name: 'Menuiserie Diop', trade: { fr: 'Menuisier', wo: 'Minise' }, quartierId: 'taglou', phone: '770000002' },
  { id: 'a3', name: 'Électricité Faye', trade: { fr: 'Électricien', wo: 'Elektrisiyeŋ' }, quartierId: 'cite-avion', phone: '770000003' },
  { id: 'a4', name: 'Poissonnerie Sène', trade: { fr: 'Mareyeur', wo: 'Jaaykatu jën' }, quartierId: 'gouye-sor', phone: '770000004' },
  { id: 'a5', name: 'Garage Gueye', trade: { fr: 'Mécanicien', wo: 'Mekanisiyeŋ' }, quartierId: 'cite-comico', phone: '770000005' },
]

export const ANNOUNCEMENTS: Announcement[] = [
  {
    id: 'n1',
    photo: 'canoes',
    tag: { fr: 'Propreté', wo: 'Set' },
    title: { fr: 'Journée de nettoyage samedi', wo: 'Set-setal gaawu' },
    body: {
      fr: 'Rendez-vous samedi à 8 h devant la mairie. Gants et sacs fournis.',
      wo: 'Gaawu 8 waxtu ci kanam méeri bi. Gant ak saaku am na.',
    },
    date: '2026-12-12',
  },
  {
    id: 'n2',
    photo: 'terrain',
    tag: { fr: 'Participation', wo: 'Bokk' },
    title: { fr: 'Vote du budget participatif ouvert', wo: 'Wote budget bi ubbi na' },
    body: {
      fr: 'Choisissez le projet de votre quartier avant le 31 janvier.',
      wo: 'Tannal projet bu sa gox balaa 31 samwiyee.',
    },
    date: '2026-12-08',
  },
  {
    id: 'n3',
    photo: 'pecheurs',
    tag: { fr: 'Emploi', wo: 'Liggéey' },
    title: { fr: 'Formation gratuite en électricité', wo: 'Jàng elektrisite ci dara' },
    body: {
      fr: 'Inscriptions ouvertes au centre de formation de Taglou jusqu’au 1er février.',
      wo: 'Bindu mi ubbi na ci sàntar bu Taglou ba 1 féewaryee.',
    },
    date: '2026-12-02',
  },
]

export const VOICE_JOURNAL: VoiceJournal = {
  id: 'vj-50',
  week: '2026-12-08',
  title: { fr: 'Les nouvelles de Ouakam — semaine 50', wo: 'Xibaaru Ouakam — ayu-bés 50' },
  durationSec: 184,
  // audioUrl : fichier wolof à téléverser par la mairie (espace mairie > journal vocal)
}

export const MAYOR_SLOTS_DAYS = 10

// ---------- Espace mairie : données de démonstration ----------
const H = 3_600_000
const ago = (hours: number) => new Date(Date.now() - hours * H).toISOString()
/** Créneau à venir : n jours ouvrés plus tard, à l'heure donnée. */
const slot = (workdays: number, hour: number) => {
  const d = new Date()
  d.setHours(hour, 0, 0, 0)
  while (workdays > 0) {
    d.setDate(d.getDate() + 1)
    if (d.getDay() !== 0 && d.getDay() !== 6) workdays--
  }
  return d.toISOString()
}

type Seed = [id: string, type: import('./types').ReportType, quartierId: string, message: string, ageH: number, forwardedAfterH: number | null, resolvedAfterH: number | null, service?: string, photo?: boolean, voice?: boolean]
const SEEDS: Seed[] = [
  ['OUK-2026-1457', 'route', 'mbenguene', 'Nid-de-poule devant la pharmacie.', 30, 1, null, 'Voirie', true],
  ['OUK-2026-1462', 'eclairage', 'taglou', 'Trois lampadaires éteints sur la corniche depuis lundi.', 4, null, null, undefined, true],
  ['OUK-2026-1468', 'dechets', 'gouye-sor', 'Dépôt sauvage derrière le terrain de foot.', 7, null, null, undefined, true, true],
  ['OUK-2026-1471', 'eau', 'cite-avion', 'Caniveau bouché, odeur forte le soir.', 11, null, null, undefined, false, true],
  ['OUK-2026-1449', 'inondation', 'cite-comico', 'Eau stagnante devant l’école après la pluie.', 52, 3, null, 'Assainissement', true],
  ['OUK-2026-1440', 'securite', 'cite-mamelles', 'Câble électrique tombé au sol, rue 12.', 75, 0.5, 6, 'Protection civile', true],
  ['OUK-2026-1433', 'bruit', 'mbenguene', 'Chantier qui travaille la nuit.', 96, 5, null, 'Police municipale'],
  ['OUK-2026-1425', 'dechets', 'taglou', 'Ordures pas ramassées depuis une semaine.', 130, 2, 48, 'Propreté', true],
  ['OUK-2026-1418', 'eclairage', 'gouye-sor', 'Lampadaire qui clignote devant la mosquée.', 160, 4, 70, 'Éclairage public'],
  ['OUK-2026-1410', 'route', 'cite-avion', 'Pavés arrachés sur le trottoir.', 200, 6, 96, 'Voirie', true],
  ['OUK-2026-1403', 'eau', 'cite-comico', 'Fuite d’eau sur la conduite principale.', 260, 1, 30, 'Assainissement', false, true],
  ['OUK-2026-1398', 'autre', 'cite-mamelles', 'Panneau de signalisation tombé.', 300, 8, 120, 'Voirie'],
  ['OUK-2026-1474', 'route', 'gouye-sor', 'Trou profond au carrefour, dangereux pour les motos.', 2, null, null, undefined, true],
  ['OUK-2026-1455', 'dechets', 'cite-avion', 'Bac à ordures débordé près du marché.', 26, 2, null, 'Propreté', true],
]

export const SEED_REPORTS: import('./types').Report[] = SEEDS.map(([trackingId, type, quartierId, message, age, fwd, res, service, photo, voice]) => {
  const q = QUARTIERS.find((x) => x.id === quartierId)!
  return {
    trackingId,
    type,
    message,
    quartierId,
    service,
    hasPhoto: !!photo,
    hasVoice: !!voice,
    position: { lat: q.lat + ((trackingId.charCodeAt(12) % 7) - 3) * 0.0004, lng: q.lng + ((trackingId.charCodeAt(13) % 7) - 3) * 0.0004 },
    phone: '77' + trackingId.slice(-4) + '000',
    createdAt: ago(age),
    steps: [
      { step: 'received', date: ago(age) },
      { step: 'forwarded', date: fwd == null ? undefined : ago(age - fwd) },
      { step: 'resolved', date: res == null ? undefined : ago(age - res) },
    ],
  }
})

export const SEED_APPOINTMENTS: import('./types').Appointment[] = [
  { reference: 'RDV-2041', subject: 'Projet d’association de jeunes pour le nettoyage de la plage', name: 'Moussa Sarr', phone: '771112233', slotId: slot(1, 10), createdAt: ago(5), status: 'pending' },
  { reference: 'RDV-2039', subject: 'Demande de local pour un groupement de femmes transformatrices', name: 'Fatou Ndiaye', phone: '776667788', slotId: slot(2, 9), createdAt: ago(20), status: 'pending' },
  { reference: 'RDV-2036', subject: 'Litige foncier sur une parcelle à Cité Comico', name: 'Ibrahima Fall', phone: '784445566', slotId: slot(3, 11), createdAt: ago(31), status: 'confirmed' },
  { reference: 'RDV-2030', subject: 'Présentation d’un tournoi de navétanes', name: 'Cheikh Diallo', phone: '709998877', slotId: slot(4, 15), createdAt: ago(60), status: 'confirmed' },
  { reference: 'RDV-2027', subject: 'Demande de bourse scolaire', name: 'Aminata Ba', phone: '763332211', slotId: slot(1, 15), createdAt: ago(80), status: 'declined' },
]
