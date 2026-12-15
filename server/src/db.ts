/**
 * Accès à la base. Même interface pour PostgreSQL (production) et PGlite
 * (PostgreSQL embarqué, pour le développement et les tests) : les requêtes SQL sont identiques.
 */
import pg from 'pg'
import { PGlite } from '@electric-sql/pglite'
import { mkdirSync } from 'node:fs'

export interface Db {
  query<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T[]>
  /** Exécute plusieurs requêtes dans une transaction. */
  transaction<T>(fn: (tx: Pick<Db, 'query'>) => Promise<T>): Promise<T>
  close(): Promise<void>
}

export function postgresDb(url: string): Db {
  const pool = new pg.Pool({ connectionString: url, max: 10 })
  return {
    async query(sql, params) {
      return (await pool.query(sql, params)).rows
    },
    async transaction(fn) {
      const client = await pool.connect()
      try {
        await client.query('BEGIN')
        const result = await fn({ query: async (sql, params) => (await client.query(sql, params)).rows })
        await client.query('COMMIT')
        return result
      } catch (err) {
        await client.query('ROLLBACK')
        throw err
      } finally {
        client.release()
      }
    },
    close: () => pool.end(),
  }
}

/** dir absent : base en mémoire (tests). */
export async function pgliteDb(dir?: string): Promise<Db> {
  if (dir) mkdirSync(dir, { recursive: true })
  const lite = await PGlite.create(dir)
  const query: Db['query'] = async (sql, params) => (await lite.query<never>(sql, params)).rows
  return {
    query,
    transaction: (fn) => lite.transaction((tx) => fn({ query: async (sql, params) => (await tx.query<never>(sql, params)).rows })),
    close: () => lite.close(),
  }
}
