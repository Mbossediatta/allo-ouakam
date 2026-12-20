import { lazy } from 'react'
import { createBrowserRouter, RouterProvider } from 'react-router-dom'
import { PublicLayout } from '@/components/layout/PublicLayout'
import Home from '@/pages/public/Home'
import { RouteError } from '@/components/RouteError'

// Chaque écran est chargé à la demande : la page d'accueil reste légère en 3G.
const Realisations = lazy(() => import('@/pages/public/Realisations'))
const RealisationDetail = lazy(() => import('@/pages/public/RealisationDetail'))
const Actualites = lazy(() => import('@/pages/public/Actualites'))
const ActualiteDetail = lazy(() => import('@/pages/public/ActualiteDetail'))
const Chiffres = lazy(() => import('@/pages/public/Chiffres'))
const Signaler = lazy(() => import('@/pages/public/Signaler'))
const Suivi = lazy(() => import('@/pages/public/Suivi'))
const Services = lazy(() => import('@/pages/public/Services'))
const RendezVous = lazy(() => import('@/pages/public/RendezVous'))
const Budget = lazy(() => import('@/pages/public/Budget'))
const Consultation = lazy(() => import('@/pages/public/Consultation'))
const Emploi = lazy(() => import('@/pages/public/Emploi'))
const Aides = lazy(() => import('@/pages/public/Aides'))
const DemandeAide = lazy(() => import('@/pages/public/DemandeAide'))
const MonEspace = lazy(() => import('@/pages/public/MonEspace'))
const InfoPage = lazy(() => import('@/pages/public/InfoPage'))
const NotFound = lazy(() => import('@/pages/public/NotFound'))
const StaffLogin = lazy(() => import('@/pages/admin/StaffLogin'))
const AdminRoot = lazy(() => import('@/pages/admin/AdminLayout'))
const AdminDashboard = lazy(() => import('@/pages/admin/Dashboard'))
const AdminReports = lazy(() => import('@/pages/admin/Reports'))
const AdminAppointments = lazy(() => import('@/pages/admin/Appointments'))
const AdminBudget = lazy(() => import('@/pages/admin/BudgetAdmin'))
const AdminNews = lazy(() => import('@/pages/admin/NewsAdmin'))
const AdminRealisations = lazy(() => import('@/pages/admin/RealisationsAdmin'))
const AdminJobs = lazy(() => import('@/pages/admin/JobsAdmin'))
const AdminAids = lazy(() => import('@/pages/admin/AidsAdmin'))
const AdminAgenda = lazy(() => import('@/pages/admin/Agenda'))
const AdminConsultation = lazy(() => import('@/pages/admin/ConsultationAdmin'))
const AdminJournal = lazy(() => import('@/pages/admin/Journal'))
const AdminAgents = lazy(() => import('@/pages/admin/Agents'))
const AdminQuartiers = lazy(() => import('@/pages/admin/QuartiersAdmin'))
const AdminFacilities = lazy(() => import('@/pages/admin/FacilitiesAdmin'))
const AdminArtisans = lazy(() => import('@/pages/admin/ArtisansAdmin'))
const AdminAlerts = lazy(() => import('@/pages/admin/AlertsAdmin'))
const AdminSystem = lazy(() => import('@/pages/admin/SystemAdmin'))
const AdminVoiceJournal = lazy(() => import('@/pages/admin/VoiceJournalAdmin'))

const router = createBrowserRouter([
  {
    element: <PublicLayout />,
    errorElement: <RouteError />,
    children: [
      { index: true, element: <Home /> },
      { path: 'realisations', element: <Realisations />, handle: { title: 'real.titleShort' } },
      { path: 'realisations/:id', element: <RealisationDetail />, handle: { title: 'real.detail', back: true } },
      { path: 'actualites', element: <Actualites />, handle: { title: 'news.title', back: true } },
      { path: 'actualites/:id', element: <ActualiteDetail />, handle: { title: 'news.detail', back: true } },
      { path: 'ouakam-en-chiffres', element: <Chiffres />, handle: { title: 'figures.title', back: true } },
      { path: 'signaler', element: <Signaler />, handle: { title: 'nav.report' } },
      { path: 'suivi/:id?', element: <Suivi />, handle: { title: 'track.titleShort', back: true } },
      { path: 'services', element: <Services />, handle: { title: 'services.title' } },
      { path: 'services/rendez-vous', element: <RendezVous />, handle: { title: 'services.rdv.short', back: true } },
      { path: 'services/budget', element: <Budget />, handle: { title: 'budget.title', back: true } },
      { path: 'services/consultation', element: <Consultation />, handle: { title: 'consult.title', back: true } },
      { path: 'services/emploi', element: <Emploi />, handle: { title: 'jobs.title', back: true } },
      { path: 'services/aides', element: <Aides />, handle: { title: 'aids.title', back: true } },
      { path: 'services/aides/demande/:programId?', element: <DemandeAide />, handle: { title: 'aids.form.short', back: true } },
      { path: 'mon-espace', element: <MonEspace />, handle: { title: 'me.title' } },
      { path: 'contact', element: <InfoPage kind="contact" />, handle: { title: 'pages.contact.title', back: true } },
      { path: 'aide', element: <InfoPage kind="help" />, handle: { title: 'pages.help.title', back: true } },
      { path: 'confidentialite', element: <InfoPage kind="privacy" />, handle: { title: 'pages.privacy.title', back: true } },
      { path: 'mentions-legales', element: <InfoPage kind="legal" />, handle: { title: 'pages.legal.title', back: true } },
      { path: '*', element: <NotFound /> },
    ],
  },
  // Espaces réservés, séparés du portail public
  {
    path: 'admin',
    element: <AdminRoot />,
    errorElement: <RouteError />,
    children: [
      { index: true, element: <AdminDashboard /> },
      { path: 'signalements', element: <AdminReports /> },
      { path: 'rendez-vous', element: <AdminAppointments /> },
      { path: 'aides', element: <AdminAids /> },
      { path: 'budget', element: <AdminBudget /> },
      { path: 'actualites', element: <AdminNews /> },
      { path: 'chantiers', element: <AdminRealisations /> },
      { path: 'emploi', element: <AdminJobs /> },
      { path: 'artisans', element: <AdminArtisans /> },
      { path: 'alertes', element: <AdminAlerts /> },
      { path: 'supervision', element: <AdminSystem /> },
      { path: 'equipements', element: <AdminFacilities /> },
      { path: 'journal-vocal', element: <AdminVoiceJournal /> },
      { path: 'agenda', element: <AdminAgenda /> },
      { path: 'consultation', element: <AdminConsultation /> },
      { path: 'journal', element: <AdminJournal /> },
      { path: 'agents', element: <AdminAgents /> },
      { path: 'quartiers', element: <AdminQuartiers /> },
      { path: '*', element: <AdminDashboard /> },
    ],
  },
  { path: 'equipe/*', element: <StaffLogin space="equipe" /> },
])

// Une fois l'accueil affiché, on charge en arrière-plan les écrans les plus utilisés :
// le toucher suivant ouvre la page sans attente, même en 3G.
const PRELOAD = [
  () => import('@/pages/public/Signaler'),
  () => import('@/pages/public/Realisations'),
  () => import('@/pages/public/Services'),
  () => import('@/pages/public/Suivi'),
  () => import('@/pages/public/RealisationDetail'),
  () => import('@/pages/public/MonEspace'),
  () => import('@/pages/public/Actualites'),
  () => import('@/pages/public/ActualiteDetail'),
]
if (typeof window !== 'undefined') {
  const idle = window.requestIdleCallback ?? ((cb: () => void) => window.setTimeout(cb, 1500))
  window.addEventListener('load', () => idle(() => PRELOAD.forEach((load) => void load())), { once: true })
}

export default function App() {
  return <RouterProvider router={router} />
}
