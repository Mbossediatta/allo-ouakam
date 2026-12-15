import { useQuery } from '@tanstack/react-query'
import { adminApi, api } from './api'

export const useKeyFigures = () => useQuery({ queryKey: ['keyFigures'], queryFn: api.keyFigures })
export const useQuartiers = () => useQuery({ queryKey: ['quartiers'], queryFn: api.quartiers, staleTime: Infinity })
export const useRealisations = () => useQuery({ queryKey: ['realisations'], queryFn: api.realisations })
export const useRealisation = (id: string) =>
  useQuery({ queryKey: ['realisation', id], queryFn: () => api.realisation(id), retry: false })
export const useFacilities = () => useQuery({ queryKey: ['facilities'], queryFn: api.facilities })
export const useQuartierStats = () => useQuery({ queryKey: ['quartierStats'], queryFn: api.quartierStats })
export const useAnnouncements = () => useQuery({ queryKey: ['announcements'], queryFn: api.announcements })
export const useVoiceJournal = () => useQuery({ queryKey: ['voiceJournal'], queryFn: api.voiceJournal })
export const useJobs = () => useQuery({ queryKey: ['jobs'], queryFn: api.jobs })
export const useArtisans = () => useQuery({ queryKey: ['artisans'], queryFn: api.artisans })
export const usePriorities = () => useQuery({ queryKey: ['priorities'], queryFn: api.priorities, staleTime: Infinity })
export const useReport = (id: string) =>
  useQuery({ queryKey: ['report', id], queryFn: () => api.report(id), enabled: !!id, retry: false })
export const useMyReports = (phone: string) =>
  useQuery({ queryKey: ['myReports', phone], queryFn: () => api.myReports(phone), enabled: !!phone })
export const useMyVotes = (phone: string) =>
  useQuery({ queryKey: ['myVotes', phone], queryFn: () => api.myVotes(phone), enabled: !!phone })
export const useMayorSlots = () => useQuery({ queryKey: ['mayorSlots'], queryFn: api.mayorSlots })
export const useBudget = (quartierId: string) =>
  useQuery({ queryKey: ['budget', quartierId], queryFn: () => api.budget(quartierId), enabled: !!quartierId })
export const useConsultationResults = (quartierId: string) =>
  useQuery({
    queryKey: ['consultation', quartierId],
    queryFn: () => api.consultationResults(quartierId),
    enabled: !!quartierId,
  })

// ---------- Espace mairie ----------
export const useAdminReports = () => useQuery({ queryKey: ['admin', 'reports'], queryFn: adminApi.reports })
export const useAppointments = () => useQuery({ queryKey: ['admin', 'appointments'], queryFn: adminApi.appointments })
export const useAdminBudget = () => useQuery({ queryKey: ['admin', 'budget'], queryFn: adminApi.budget })
export const useStaffAccountDrafts = () => useQuery({ queryKey: ['admin', 'staffAccountDrafts'], queryFn: adminApi.staffAccountDrafts })
export const useAdminRealisations = () => useQuery({ queryKey: ['admin', 'realisations'], queryFn: adminApi.realisations })
export const useAdminJobs = () => useQuery({ queryKey: ['admin', 'jobs'], queryFn: adminApi.jobs })
export const useAdminSlots = () => useQuery({ queryKey: ['admin', 'slots'], queryFn: adminApi.slots })
export const useAdminConsultation = () => useQuery({ queryKey: ['admin', 'consultation'], queryFn: adminApi.consultation })
export const useAudit = () => useQuery({ queryKey: ['admin', 'audit'], queryFn: adminApi.audit })
