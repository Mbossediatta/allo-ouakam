/**
 * Références fixes du site (pas des données de la mairie) :
 * centre de la carte et liste des priorités de la consultation (mêmes identifiants côté serveur).
 * Tous les contenus viennent du serveur : voir server/.
 * Les textes wolof sont des propositions à faire relire par la mairie.
 */
import type { Priority } from './types'

/** Centre des cartes : la mairie de Ouakam (avenue Cheikh Anta Diop). */
export const OUAKAM_CENTER: [number, number] = [14.72151, -17.49166]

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
