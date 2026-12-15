/** Démarrage : base, migrations, données de départ, puis écoute. */
import { config } from './config.js'
import { pgliteDb, postgresDb } from './db.js'
import { migrate } from './migrate.js'
import { seed } from './seed.js'
import { buildApp } from './app.js'
import { removeOrphans } from './files.js'

const db = config.databaseUrl ? postgresDb(config.databaseUrl) : await pgliteDb(config.pgliteDir)
await migrate(db)
await seed(db, { demo: config.seedDemo })

const app = await buildApp(db, { logger: true })
await app.listen({ port: config.port, host: config.production ? '0.0.0.0' : '127.0.0.1' })
app.log.info(`Base : ${config.databaseUrl ? 'PostgreSQL' : `PGlite (${config.pgliteDir})`}${config.seedDemo ? ' · compte de développement (77 000 00 00)' : ''}`)

// Ménage des pièces jointes abandonnées : au démarrage, puis toutes les heures.
const cleanup = () =>
  removeOrphans(db, config.uploadDir)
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
