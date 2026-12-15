/**
 * Import de données publiques sur Ouakam, pour démarrer avec un portail qui ne soit pas vide.
 * Uniquement des informations vérifiables, avec leur source :
 * - Équipements : OpenStreetMap (© contributeurs OpenStreetMap, licence ODbL), établissements situés
 *   dans la limite « Commune de Ouakam » (relation 12988610), relevés le 15/12/2026.
 * - Actualités : publications de la commune (pavage de la Cité Avion, mai 2026 ; page Facebook, septembre 2026),
 *   publications de l’US Ouakam sur l’inauguration du stade Fadiouf Ndiaye (novembre 2026),
 *   communiqué du FONGIP (avril 2025) et victoire au concours de courses de pirogues, transmise par la
 *   mairie avec sa photo (scripts/photos/).
 * - Stade municipal Fadiouf Ndiaye, 343 rue OKM 286 : adresse donnée par la mairie,
 *   position OpenStreetMap, quartier Cité Asecna.
 * - Chantier : pavage des alentours de la mosquée de la Cité Avion (projet « Ouakam Sans Sable »), lancé le
 *   23 mai 2026 et ouvert fin juillet 2026.
 * Rien n'est inventé : ni chef de quartier, ni artisan, ni chiffre. Le rattachement des équipements
 * à un quartier est laissé à la mairie (les limites des quartiers ne sont pas publiées).
 *
 * Relancer le script ne crée pas de doublons.
 *   npm run import:ouakam
 */
import { readFile } from 'node:fs/promises'
import { config } from '../src/config.js'
import { fileUrl, saveFile, sniff } from '../src/files.js'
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
/**
 * photo : une des clés de PHOTOS (src/data/photos.ts), ou null si aucune image ne correspond au sujet.
 * photoFile : une vraie photo de l'événement (dans scripts/photos/), enregistrée comme une photo envoyée par la mairie.
 */
const NEWS: { date: string; tag: string; photo: string | null; photoFile?: string; title: string; body: string }[] = [
  {
    date: '2026-12-15T10:00:00Z',
    tag: 'Sport',
    photo: null,
    photoFile: 'regate-pirogue-ouakam.jpg',
    title: 'Courses de pirogues : Ouakam remporte les deux catégories',
    body: 'Les rameurs de Ouakam ont remporté les deux catégories du concours de courses de pirogues. Bravo à nos équipages, qui ramènent le trophée à Ouakam !',
  },
  {
    date: '2026-11-14T18:00:00Z',
    tag: 'Sport',
    photo: 'terrain',
    title: 'Le stade municipal Fadiouf Ndiaye inauguré',
    body: 'Le samedi 14 novembre 2026, le maire Abdou Aziz Guèye a inauguré le stade municipal de Ouakam, baptisé du nom de Fadiouf Ndiaye, ancien capitaine de l’US Ouakam. Pelouse synthétique et gradins accueillent l’USO et la jeunesse.',
  },
  {
    date: '2026-09-19T18:00:00Z',
    tag: 'Sport',
    photo: 'phare',
    title: 'La flamme olympique Dakar 2026 a traversé Ouakam',
    body: 'Partie du Croisement Ouakam, la flamme des JOJ Dakar 2026 est passée par l’Hôtel de Ville avant d’être posée au pied du Monument de la Renaissance africaine, portée notamment par Anta Ndiaye et Alseyni Ndiaye.',
  },
  {
    date: '2026-09-15T12:00:00Z',
    tag: 'Travaux',
    photo: 'terrain',
    title: 'Stade Fadiouf Ndiaye : le lancement du gazon synthétique bloqué',
    body: 'L’adjoint au maire Samba Kandji dénonce des actes de sabotage sur le terrain du stade Fadiouf Ndiaye, qui bloquent le lancement des travaux de pose du gazon synthétique.',
  },
  {
    date: '2026-09-13T12:00:00Z',
    tag: 'Sport',
    photo: null,
    title: 'Saly Sarr remporte le World Ultimate Jump à Budapest',
    body: 'La commune félicite Saly Sarr, victorieuse du World Ultimate Jump à Budapest avec un bond de 15,06 mètres.',
  },
  {
    date: '2026-05-23T12:00:00Z',
    tag: 'Travaux',
    photo: null,
    title: 'Lancement du pavage autour de la mosquée de la Cité Avion',
    body: 'La commune a lancé le samedi 23 mai les travaux de pavage des alentours de la mosquée de la Cité Avion.',
  },
  {
    date: '2025-04-01T12:00:00Z',
    tag: 'Mairie',
    photo: null,
    title: 'Le maire Abdou Aziz Guèye présente les projets de la commune au FONGIP',
    body: 'Accompagné de son adjointe Seynabou Ndiaye, le maire a présenté au FONGIP les projets de Ouakam : infrastructures, modernisation du marché, accompagnement des femmes et des jeunes entrepreneurs.',
  },
]

/** Ancien titre → titre actuel. */
const RENAMED_NEWS: Record<string, string> = {
  'Terrain Bou Makk : le lancement du gazon synthétique bloqué': 'Stade Fadiouf Ndiaye : le lancement du gazon synthétique bloqué',
}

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
  // Titres corrigés à la demande de la mairie : on renomme l'actualité déjà importée au lieu d'en créer une seconde.
  for (const [old, title] of Object.entries(RENAMED_NEWS)) {
    const n = NEWS.find((x) => x.title === title)!
    await tx.query(`UPDATE announcements SET title = $2, body = $3 WHERE title->>'fr' = $1`, [old, fr(n.title), fr(n.body)])
  }
  // Première version : la course de pirogues était présentée à tort comme une épreuve des JOJ.
  const regatta = NEWS[0]!
  await tx.query(`UPDATE announcements SET body = $2 WHERE title->>'fr' = $1 AND body->>'fr' LIKE '%JOJ%'`, [regatta.title, fr(regatta.body)])
  let news = 0
  for (const n of NEWS) {
    const exists = await tx.query(`SELECT 1 FROM announcements WHERE title->>'fr' = $1`, [n.title])
    if (exists.length) {
      // Déjà importée sans photo : on lui donne l'illustration prévue, sans toucher à une photo choisie par la mairie.
      if (n.photo) await tx.query(`UPDATE announcements SET photo = $2 WHERE title->>'fr' = $1 AND photo IS NULL`, [n.title, n.photo])
      continue
    }
    let photo = n.photo
    if (n.photoFile) {
      const buf = await readFile(new URL(`./photos/${n.photoFile}`, import.meta.url))
      const format = sniff(buf)
      if (format?.kind !== 'image') throw new Error(`${n.photoFile} n'est pas une image reconnue`)
      photo = fileUrl(await saveFile(tx, config.uploadDir, buf, { ...format, public: true }))
    }
    await tx.query(`INSERT INTO announcements (title, body, tag, photo, published_at) VALUES ($1, $2, $3, $4, $5)`, [
      fr(n.title),
      fr(n.body),
      fr(n.tag),
      photo,
      n.date,
    ])
    news++
  }
  let works = 0
  const PAVING_SUMMARY =
    'Projet « Ouakam Sans Sable » : pavage des alentours de la mosquée et des voies d’accès de la Cité Avion, lancé le 23 mai 2026 et réalisé par l’entreprise RGS avec les services techniques municipaux et des jeunes du quartier. La route a été ouverte fin juillet 2026.'
  const paving = 'Pavage des alentours de la mosquée de la Cité Avion'
  const [avion] = await tx.query<{ lat: number | null; lng: number | null }>(`SELECT lat, lng FROM quartiers WHERE id = 'cite-avion'`)
  const pavingExists = await tx.query(`SELECT 1 FROM realisations WHERE title->>'fr' = $1`, [paving])
  if (avion && !pavingExists.length) {
    await tx.query(
      `INSERT INTO realisations (title, summary, quartier_id, status, date, partners, category, lat, lng)
       VALUES ($1, $2, 'cite-avion', 'done', '2026-07-29', $3, 'route', $4, $5)`,
      [fr(paving), fr(PAVING_SUMMARY), JSON.stringify(['Commune de Ouakam', 'RGS']), avion.lat, avion.lng],
    )
    works++
  }
  // Stade municipal Fadiouf Ndiaye, 343 rue OKM 286 : adresse donnée par la mairie,
  // position du « Stade Municipal de Ouakam » sur OpenStreetMap. Il se trouve à la Cité Asecna (indiqué par la mairie) :
  // le quartier est placé au 343 rue OKM 286, adresse donnée par la mairie (sans écraser une position saisie depuis).
  await tx.query(`INSERT INTO quartiers (id, name, lat, lng) VALUES ('cite-asecna', 'Cité Asecna', 14.72867, -17.49085) ON CONFLICT (id) DO NOTHING`)
  await tx.query(`UPDATE quartiers SET lat = 14.72867, lng = -17.49085 WHERE id = 'cite-asecna' AND lat IS NULL`)
  const stadium = 'Stade municipal Fadiouf Ndiaye'
  const STADIUM_SUMMARY =
    'Situé à la Cité Asecna (343 rue OKM 286), le stade municipal Fadiouf Ndiaye a été inauguré le 14 novembre 2026 par le maire Abdou Aziz Guèye : pelouse synthétique et gradins pour l’US Ouakam et la jeunesse. Il porte le nom de Fadiouf Ndiaye, ancien capitaine de l’USO.'
  const stadiumExists = await tx.query(`SELECT 1 FROM realisations WHERE title->>'fr' = $1`, [stadium])
  if (stadiumExists.length) {
    // Premières versions de l'import : stade rattaché par erreur à la Cité Avion, résumé parlant du « terrain Bou Makk ».
    await tx.query(`UPDATE realisations SET quartier_id = 'cite-asecna' WHERE title->>'fr' = $1 AND quartier_id = 'cite-avion'`, [stadium])
    await tx.query(`UPDATE realisations SET summary = $2 WHERE title->>'fr' = $1 AND summary->>'fr' LIKE '%Bou Makk%'`, [stadium, fr(STADIUM_SUMMARY)])
  } else {
    await tx.query(
      `INSERT INTO realisations (title, summary, quartier_id, status, date, partners, category, lat, lng)
       VALUES ($1, $2, 'cite-asecna', 'done', '2026-11-14', $3, 'sport', 14.72867, -17.49085)`,
      [fr(stadium), fr(STADIUM_SUMMARY), JSON.stringify(['Commune de Ouakam'])],
    )
    works++
  }
  // Vidéo de présentation du stade (TikTok de @le_modou_modou_diagne, transmise par la mairie), convertie pour le web
  // (H.264/AAC, lecture immédiate). Son image du terrain vide sert de photo du stade. Ajoutées une seule fois, sans
  // remplacer une photo ou une vidéo mise depuis par la mairie.
  const [stadiumRow] = await tx.query<{ photo: string | null; video: string | null }>(
    `SELECT photo, video FROM realisations WHERE title->>'fr' = $1`,
    [stadium],
  )
  if (stadiumRow && !stadiumRow.video) {
    const media = (name: string) => readFile(new URL(`./media/${name}`, import.meta.url))
    const video = fileUrl(await saveFile(tx, config.uploadDir, await media('stade-fadiouf-ndiaye.mp4'), { kind: 'video', mime: 'video/mp4', public: true }))
    const poster = stadiumRow.photo ?? fileUrl(await saveFile(tx, config.uploadDir, await media('stade-fadiouf-ndiaye.jpg'), { kind: 'image', mime: 'image/jpeg', public: true }))
    await tx.query(`UPDATE realisations SET video = $2, video_credit = $3, photo = $4 WHERE title->>'fr' = $1`, [
      stadium,
      video,
      'Vidéo : @le_modou_modou_diagne (TikTok)',
      poster,
    ])
  }
  if (facilities || news || works)
    await tx.query(`INSERT INTO audit (who, action, target) VALUES ($1, $2, $3)`, [
      'Import de données publiques',
      'Données de départ importées',
      `${facilities} équipements (OpenStreetMap) · ${news} actualités · ${works} réalisations`,
    ])
  return { facilities, news, works }
})

console.log(`Équipements ajoutés : ${counts.facilities} · actualités ajoutées : ${counts.news} · réalisations ajoutées : ${counts.works}`)
await db.close()
