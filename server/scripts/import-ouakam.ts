/**
 * Import de données publiques sur Ouakam, pour démarrer avec un portail qui ne soit pas vide.
 * Uniquement des informations vérifiables, avec leur source :
 * - Équipements : OpenStreetMap (© contributeurs OpenStreetMap, licence ODbL), établissements situés
 *   dans la limite « Commune de Ouakam » (relation 12988610), relevés le 15/12/2026.
 * - Actualités : publications de la commune (pavage de la Cité Avion, mai 2026 ; page Facebook, septembre 2026)
 *   et communiqué du FONGIP (avril 2025).
 * - Chantier : pavage des alentours de la mosquée de la Cité Avion, lancé le 23 mai 2026 (statut à mettre à jour par la mairie).
 * Rien n'est inventé : ni chef de quartier, ni artisan, ni chiffre. Le rattachement des équipements
 * à un quartier est laissé à la mairie (les limites des quartiers ne sont pas publiées).
 *
 * Relancer le script ne crée pas de doublons.
 *   npm run import:ouakam
 */
import { config } from '../src/config.js'
import { pgliteDb, postgresDb } from '../src/db.js'
import { migrate } from '../src/migrate.js'

type Kind = 'ecole' | 'sante' | 'marche'
const FACILITIES: { kind: Kind; name: string; lat: number; lng: number }[] = [
  // Écoles
  { kind: 'ecole', name: 'Lycée de Ouakam', lat: 14.72912, lng: -17.49372 },
  { kind: 'ecole', name: 'CEM Ouakam 2', lat: 14.72675, lng: -17.48598 },
  { kind: 'ecole', name: 'CEM El Hadj Mamadou Ndiaye', lat: 14.71909, lng: -17.49092 },
  { kind: 'ecole', name: 'École élémentaire El Hadji Mbaye Diop', lat: 14.7193, lng: -17.49044 },
  { kind: 'ecole', name: 'École 6 Ouakam', lat: 14.72716, lng: -17.48562 },
  { kind: 'ecole', name: 'École Terme-Sud', lat: 14.72962, lng: -17.48548 },
  { kind: 'ecole', name: 'Case des Tout-Petits de Comico', lat: 14.727, lng: -17.48353 },
  { kind: 'ecole', name: 'École maternelle Les Bien Guidés', lat: 14.71859, lng: -17.48884 },
  { kind: 'ecole', name: 'École Le Phare', lat: 14.72615, lng: -17.4826 },
  { kind: 'ecole', name: 'École Sakku Xam Xam', lat: 14.72681, lng: -17.48255 },
  { kind: 'ecole', name: 'École Mouhamed Sent Bi', lat: 14.71995, lng: -17.48572 },
  { kind: 'ecole', name: 'Cours privé Les Mamelles', lat: 14.72166, lng: -17.48726 },
  { kind: 'ecole', name: 'Cours privé Ya Ndjira', lat: 14.72759, lng: -17.48724 },
  { kind: 'ecole', name: 'École Stella Maris', lat: 14.71595, lng: -17.48382 },
  { kind: 'ecole', name: 'Les Petits Flamboyants', lat: 14.70961, lng: -17.48608 },
  { kind: 'ecole', name: 'Bethel Academy', lat: 14.73153, lng: -17.49677 },
  { kind: 'ecole', name: 'Lycée français Jean Mermoz', lat: 14.71781, lng: -17.4846 },
  // Santé
  { kind: 'sante', name: 'Hôpital militaire de Ouakam', lat: 14.71504, lng: -17.48145 },
  { kind: 'sante', name: 'Poste de santé Annette Mbaye de Ouakam', lat: 14.72733, lng: -17.48617 },
  { kind: 'sante', name: 'Structure sanitaire de Terme-Sud', lat: 14.7304, lng: -17.48353 },
  { kind: 'sante', name: 'Clinique Medic’Kane', lat: 14.71935, lng: -17.47179 },
  { kind: 'sante', name: 'Plateau médical', lat: 14.71809, lng: -17.48661 },
  { kind: 'sante', name: 'Cabinet médical Marose', lat: 14.71884, lng: -17.48749 },
  // Marchés
  { kind: 'marche', name: 'Marché de Ouakam', lat: 14.72363, lng: -17.48748 },
  { kind: 'marche', name: 'Marché Salagne Salagne', lat: 14.7287, lng: -17.49116 },
  { kind: 'marche', name: 'Marché de l’occasion (vêtements)', lat: 14.72901, lng: -17.49007 },
]

const fr = (s: string) => ({ fr: s, wo: '' })
const NEWS: { date: string; tag: string; photo: string; title: string; body: string }[] = [
  {
    date: '2026-09-19T18:00:00Z',
    tag: 'Sport',
    photo: 'sport',
    title: 'La flamme olympique Dakar 2026 a traversé Ouakam',
    body: 'Partie du Croisement Ouakam, la flamme des JOJ Dakar 2026 est passée par l’Hôtel de Ville avant d’être posée au pied du Monument de la Renaissance africaine, portée notamment par Anta Ndiaye et Alseyni Ndiaye.',
  },
  {
    date: '2026-09-15T12:00:00Z',
    tag: 'Travaux',
    photo: 'terrain',
    title: 'Terrain Bou Makk : le lancement du gazon synthétique bloqué',
    body: 'L’adjoint au maire Samba Kandji dénonce des actes de sabotage sur le terrain Bou Makk, qui bloquent le lancement des travaux de pose du gazon synthétique.',
  },
  {
    date: '2026-09-13T12:00:00Z',
    tag: 'Sport',
    photo: 'sport',
    title: 'Saly Sarr remporte le World Ultimate Jump à Budapest',
    body: 'La commune félicite Saly Sarr, victorieuse du World Ultimate Jump à Budapest avec un bond de 15,06 mètres.',
  },
  {
    date: '2026-05-23T12:00:00Z',
    tag: 'Travaux',
    photo: 'route',
    title: 'Lancement du pavage autour de la mosquée de la Cité Avion',
    body: 'La commune a lancé le samedi 23 mai les travaux de pavage des alentours de la mosquée de la Cité Avion.',
  },
  {
    date: '2025-04-01T12:00:00Z',
    tag: 'Mairie',
    photo: 'marche',
    title: 'Le maire Abdou Aziz Guèye présente les projets de la commune au FONGIP',
    body: 'Accompagné de son adjointe Seynabou Ndiaye, le maire a présenté au FONGIP les projets de Ouakam : infrastructures, modernisation du marché, accompagnement des femmes et des jeunes entrepreneurs.',
  },
]

const db = config.databaseUrl ? postgresDb(config.databaseUrl) : await pgliteDb(config.pgliteDir)
await migrate(db)

const counts = await db.transaction(async (tx) => {
  let facilities = 0
  for (const f of FACILITIES) {
    const exists = await tx.query(`SELECT 1 FROM facilities WHERE lower(name) = lower($1)`, [f.name])
    if (exists.length) continue
    await tx.query(`INSERT INTO facilities (kind, name, lat, lng) VALUES ($1, $2, $3, $4)`, [f.kind, f.name, f.lat, f.lng])
    facilities++
  }
  let news = 0
  for (const n of NEWS) {
    const exists = await tx.query(`SELECT 1 FROM announcements WHERE title->>'fr' = $1`, [n.title])
    if (exists.length) continue
    await tx.query(`INSERT INTO announcements (title, body, tag, photo, published_at) VALUES ($1, $2, $3, $4, $5)`, [
      fr(n.title),
      fr(n.body),
      fr(n.tag),
      n.photo,
      n.date,
    ])
    news++
  }
  let works = 0
  const paving = 'Pavage des alentours de la mosquée de la Cité Avion'
  const [avion] = await tx.query<{ lat: number | null; lng: number | null }>(`SELECT lat, lng FROM quartiers WHERE id = 'cite-avion'`)
  const pavingExists = await tx.query(`SELECT 1 FROM realisations WHERE title->>'fr' = $1`, [paving])
  if (avion && !pavingExists.length) {
    await tx.query(
      `INSERT INTO realisations (title, summary, quartier_id, status, date, partners, category, lat, lng)
       VALUES ($1, $2, 'cite-avion', 'ongoing', '2026-05-23', $3, 'route', $4, $5)`,
      [fr(paving), fr('Travaux de pavage lancés par la commune le 23 mai 2026 autour de la mosquée de la Cité Avion.'), JSON.stringify(['Commune de Ouakam']), avion.lat, avion.lng],
    )
    works++
  }
  if (facilities || news || works)
    await tx.query(`INSERT INTO audit (who, action, target) VALUES ($1, $2, $3)`, [
      'Import de données publiques',
      'Données de départ importées',
      `${facilities} équipements (OpenStreetMap) · ${news} actualités · ${works} chantier`,
    ])
  return { facilities, news, works }
})

console.log(`Équipements ajoutés : ${counts.facilities} · actualités ajoutées : ${counts.news} · chantiers ajoutés : ${counts.works}`)
await db.close()
