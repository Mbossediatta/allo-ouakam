/**
 * Droits de l'agent connecté, tels que le serveur les donne (GET /api/auth/me).
 * Le site s'en sert pour n'afficher que ce qui est permis ; le serveur, lui, refuse le reste.
 */
import { createContext, useContext } from 'react'

export const MODULES = ['reports', 'appointments', 'agenda', 'participation', 'contents', 'aids', 'admin', 'system'] as const
export type Module = (typeof MODULES)[number]
export type Access = 'none' | 'read' | 'full'
export type AccessMap = Record<Module, Access>

export const MODULE_LABEL: Record<Module, string> = {
  reports: 'Signalements',
  appointments: 'Rendez-vous',
  agenda: 'Agenda',
  participation: 'Participation',
  contents: 'Contenus',
  aids: 'Aides',
  admin: 'Administration',
  system: 'Supervision',
}

export const NO_ACCESS: AccessMap = {
  reports: 'none',
  appointments: 'none',
  agenda: 'none',
  participation: 'none',
  contents: 'none',
  aids: 'none',
  admin: 'none',
  system: 'none',
}

export const AccessContext = createContext<AccessMap>(NO_ACCESS)

/** Niveau d'accès de l'agent connecté à un module. */
export const useAccess = (module: Module) => useContext(AccessContext)[module]
/** Vrai si l'agent peut modifier ce module (sinon : boutons d'action masqués). */
export const useCanEdit = (module: Module) => useAccess(module) === 'full'
