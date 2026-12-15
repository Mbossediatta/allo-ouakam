/** Démarrage : base, migrations, données de départ, puis écoute. */
import { config } from './config.js'
import { pgliteDb, postgresDb } from './db.js'
import { migrate } from './migrate.js'
import { seed } from './seed.js'
import { buildApp } from './app.js'
import { moveDiskFilesToDb, removeOrphans } from './files.js'

// En production, la base embarquée (PGlite) serait sur le disque du serveur, effacé à chaque redémarrage chez la
// plupart des hébergeurs : on refuse de démarrer plutôt que de perdre les données.
if (config.production && !config.databaseUrl) {
  console.error('DATABASE_URL manquante : en production, une base PostgreSQL est obligatoire.')
  process.exit(1)
}
const db = config.databaseUrl ? postgresDb(config.databaseUrl) : await pgliteDb(config.pgliteDir)
await migrate(db)
await seed(db, { demo: config.seedDemo })
// Fichiers d'avant la migration 9 (octets sur disque) : copiés dans la base, une seule fois.
const reprise = await moveDiskFilesToDb(db, config.uploadDir)

const app = await buildApp(db, { logger: true })
await app.listen({ port: config.port, host: config.production ? '0.0.0.0' : '127.0.0.1' })
if (reprise.moved) app.log.info(`${reprise.moved} fichier(s) du disque copié(s) dans la base`)
if (reprise.missing.length) app.log.warn(`${reprise.missing.length} fichier(s) introuvable(s) sur le disque : ${reprise.missing.join(', ')}`)
app.log.info(`Base : ${config.databaseUrl ? 'PostgreSQL' : `PGlite (${config.pgliteDir})`}${config.seedDemo ? ' · compte de développement (77 000 00 00)' : ''}`)

// Ménage des pièces jointes abandonnées : au démarrage, puis toutes les heures.
const cleanup = () =>
  removeOrphans(db)
    .then((n) => n && app.log.info(`${n} pièce(s) jointe(s) abandonnée(s) effacée(s)`))
    .catch((err) => app.log.error(err))
void cleanup()
const cleanupTimer = setInterval(cleanup, 3_600_000)

const stop = async () => {
  clearInterval(cleanupTimer)
  await app.close()
  await db.close()
  process.exit(0)
}
process.on('SIGINT', stop)
process.on('SIGTERM', stop)
