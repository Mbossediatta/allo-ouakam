/**
 * Photos de Ouakam sous licence libre (Wikimedia Commons), en attendant les photos
 * officielles de la mairie. Chaque photo DOIT rester affichée avec son crédit
 * (auteur + licence) : c'est une condition des licences CC BY et CC BY-SA.
 *
 * Pour remplacer une photo : déposer le fichier dans /public/photos/ (WebP, 1600 px),
 * mettre `src: '/photos/nom.webp'` et le crédit « Mairie de Ouakam ».
 */
export interface PhotoInfo {
  src: string
  alt: string
  credit: string
  license: string
  page: string
}

const commons = (file: string, width = 1600) =>
  `https://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(file)}?width=${width}`
const page = (file: string) => `https://commons.wikimedia.org/wiki/File:${encodeURIComponent(file.replace(/ /g, '_'))}`

const make = (file: string, alt: string, credit: string, license: string, width?: number): PhotoInfo => ({
  src: commons(file, width),
  alt,
  credit,
  license,
  page: page(file),
})

export const PHOTOS = {
  pirogues: make(
    'Hundreds of Senegalese traditional canoes ("pirogues") at Ouakam beach.jpg',
    'Les pirogues sur la plage de Ouakam, devant la mosquée de la Divinité',
    'Ruth Zurielly Jennings',
    'CC BY-SA 4.0',
  ),
  pecheurs: make(
    'Fishermen leaving Ouakam beach.jpg',
    'Deux pêcheurs quittent la plage de Ouakam',
    'Ruth Zurielly Jennings',
    'CC BY-SA 4.0',
  ),
  canoes: make(
    'Senegalese colourful canoes.jpg',
    'Pirogues peintes posées sur le sable à Ouakam',
    'Ruth Zurielly Jennings',
    'CC BY-SA 4.0',
  ),
  citeAssemblee: make(
    'Ouakam-Cité Assemblée (2).jpg',
    'Vue aérienne du quartier Cité Assemblée, à Ouakam',
    'Jeff Attaway',
    'CC BY 2.0',
  ),
  terrain: make(
    'Terrain de foot à Ouakam (Dakar).jpg',
    'Terrain de football de quartier à Ouakam',
    'XDurang',
    'CC BY-SA 4.0',
  ),
  phare: make(
    'Mamelles lighthouse - Dakar.jpg',
    'Le phare des Mamelles, au-dessus de Ouakam',
    'Jeff Attaway',
    'CC BY 2.0',
  ),
  mosquee: make(
    'Prise panoramique coucher de soleil Mosquée de la divinité.jpg',
    'La mosquée de la Divinité au coucher du soleil',
    'Noreyni 109',
    'CC BY-SA 4.0',
    2000,
  ),
} satisfies Record<string, PhotoInfo>

export type PhotoKey = keyof typeof PHOTOS

/**
 * Illustrations par domaine de travaux, utilisées tant que la mairie n'a pas fourni
 * la photo réelle du chantier. Toujours signalées « Illustration » à l'écran.
 */
export const CATEGORY_PHOTOS: Record<import('./types').Realisation['category'], PhotoInfo> = {
  route: make("Autoroute A1 - en direction de l'aéroport - 1.jpg", 'Illustration : une route goudronnée à Dakar', 'XDurang', 'CC BY-SA 4.0', 1280),
  ecole: make('Dakar - Ecole Donald.JPG', 'Illustration : bâtiment d’une école à Dakar', 'HaguardDuNord', 'CC BY-SA 3.0', 1280),
  sante: make('Hôpital Principal de Dakar.jpg', 'Illustration : bâtiment de l’Hôpital Principal de Dakar', 'Benj90', 'CC BY-SA 4.0', 1280),
  eclairage: make('SL 5452.jpg', 'Illustration : lampadaire de rue au Sénégal', 'GuillaumeG', 'CC BY-SA 4.0', 1280),
  assainissement: make('Rue inondée à Hann Maristes.jpg', 'Illustration : rue inondée à Dakar pendant l’hivernage', 'Zythème', 'CC0', 1280),
  sport: make('Dakar Arena, Senegal.jpg', 'Illustration : équipement sportif de la région de Dakar', 'Isabelle Lemelin', 'CC BY-SA 4.0', 1280),
  marche: make('Le marché de Dakar (Sénégal) - btv1b10124381t.jpg', 'Illustration : le marché de Dakar', 'BnF / Gallica', 'Domaine public', 1280),
}
