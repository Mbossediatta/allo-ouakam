import { useQuery } from '@tanstack/react-query'
import { adminApi, api } from './api'
import { http } from './http'
import type { AccessMap, Module } from '@/lib/permissions'

export const useQuartiers = () => useQuery({ queryKey: ['quartiers'], queryFn: api.quartiers, staleTime: Infinity })
export const useRealisations = () => useQuery({ queryKey: ['realisations'], queryFn: api.realisations })
export const useRealisation = (id: string) =>
  useQuery({ queryKey: ['realisation', id], queryFn: () => api.realisation(id), retry: false })
export const useFacilities = () => useQuery({ queryKey: ['facilities'], queryFn: api.facilities })
export const useQuartierStats = () => useQuery({ queryKey: ['quartierStats'], queryFn: api.quartierStats })
export const useAnnouncements = () => useQuery({ queryKey: ['announcements'], queryFn: api.announcements })
export const useAnnouncement = (id: string) =>
  useQuery({ queryKey: ['announcement', id], queryFn: () => api.announcement(id), retry: false })
export const useVoiceJournal = () => useQuery({ queryKey: ['voiceJournal'], queryFn: api.voiceJournal })
export const useJobs = () => useQuery({ queryKey: ['jobs'], queryFn: api.jobs })
export const useAids = () => useQuery({ queryKey: ['aids'], queryFn: api.aids })
export const useAlerts = () => useQuery({ queryKey: ['alerts'], queryFn: api.alerts, staleTime: 60_000 })
export const useMyAidRequests = (phone: string) =>
  useQuery({ queryKey: ['myAidRequests', phone], queryFn: () => api.myAidRequests(phone), enabled: !!phone })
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
// enabled : faux quand le rôle de l'agent n'a pas accès au module (évite des refus inutiles).
export const useAdminReports = (enabled = true) => useQuery({ queryKey: ['admin', 'reports'], queryFn: adminApi.reports, enabled })
export const useAppointments = (enabled = true) => useQuery({ queryKey: ['admin', 'appointments'], queryFn: adminApi.appointments, enabled })
export const useAdminBudget = (enabled = true) => useQuery({ queryKey: ['admin', 'budget'], queryFn: adminApi.budget, enabled })
export const useRelayReports = () => useQuery({ queryKey: ['admin', 'relayReports'], queryFn: adminApi.relayReports, staleTime: 0 })
export const useRelayAppointments = () => useQuery({ queryKey: ['admin', 'relayAppointments'], queryFn: adminApi.relayAppointments, staleTime: 0 })
export const useRelayRound = () => useQuery({ queryKey: ['admin', 'relayRound'], queryFn: adminApi.relayRound })
export const useRelayStats = (enabled = true) => useQuery({ queryKey: ['admin', 'relayStats'], queryFn: adminApi.relayStats, enabled })
export const useStaff = () => useQuery({ queryKey: ['admin', 'staff'], queryFn: adminApi.staff })
export const useAdminRealisations = () => useQuery({ queryKey: ['admin', 'realisations'], queryFn: adminApi.realisations })
export const useAdminJobs = () => useQuery({ queryKey: ['admin', 'jobs'], queryFn: adminApi.jobs })
export const useSystem = () => useQuery({ queryKey: ['admin', 'system'], queryFn: adminApi.system, refetchInterval: 60_000, staleTime: 30_000 })
export const useAdminAlerts = () => useQuery({ queryKey: ['admin', 'alerts'], queryFn: adminApi.adminAlerts })
export const useAdminAidPrograms = () => useQuery({ queryKey: ['admin', 'aidPrograms'], queryFn: adminApi.aidPrograms })
export const useAdminAidRequests = (enabled = true) => useQuery({ queryKey: ['admin', 'aidRequests'], queryFn: adminApi.aidRequests, enabled })
export const useAdminSlots = () => useQuery({ queryKey: ['admin', 'slots'], queryFn: adminApi.slots })
export const useAdminConsultation = () => useQuery({ queryKey: ['admin', 'consultation'], queryFn: adminApi.consultation })
export const useAdminVoiceJournals = () => useQuery({ queryKey: ['admin', 'voiceJournals'], queryFn: api.voiceJournals })
export const useRoleMatrix = () =>
  useQuery({
    queryKey: ['admin', 'roles'],
    queryFn: () => http<{ modules: Module[]; roles: Record<string, AccessMap> }>('GET', '/api/auth/roles'),
    staleTime: Infinity,
  })
export const useAudit = () => useQuery({ queryKey: ['admin', 'audit'], queryFn: adminApi.audit })
