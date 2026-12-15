/** Réglages lus dans l'environnement (fichier server/.env en local). */
const env = process.env

export const config = {
  port: Number(env.PORT ?? 8787),
  production: env.NODE_ENV === 'production',
  /** Sans DATABASE_URL : PGlite (PostgreSQL embarqué) dans server/.data. */
  databaseUrl: env.DATABASE_URL || undefined,
  pgliteDir: env.PGLITE_DIR ?? '.data/pglite',
  /** Ancien dossier des fichiers (avant la migration 9) : seulement relu au démarrage pour les copier dans la base. */
  uploadDir: env.UPLOAD_DIR ?? '.data/uploads',
  webOrigin: env.WEB_ORIGIN,
  seedDemo: env.SEED_DEMO === '1' && env.NODE_ENV !== 'production',
  /** Durée d'une session d'agent. */
  sessionHours: 12,
}
