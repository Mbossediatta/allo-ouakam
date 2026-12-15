/** Briques de validation partagées par les routes. */
import { z } from 'zod'
import type { FastifyReply } from 'fastify'

/** Texte bilingue : le français est obligatoire, le wolof peut attendre sa relecture. */
export const localized = (max: number) =>
  z.object({ fr: z.string().trim().min(1).max(max), wo: z.string().trim().max(max).default('') })

/** Date calendaire AAAA-MM-JJ. */
export const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/)

export const today = () => new Date().toISOString().slice(0, 10)

/** Valide le corps ; en cas d'échec répond 400 et renvoie undefined. */
export function parse<T>(schema: z.ZodType<T>, body: unknown, reply: FastifyReply, error = 'invalid-input'): T | undefined {
  const r = schema.safeParse(body)
  if (r.success) return r.data
  void reply.code(400).send({ error, issues: r.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`) })
  return undefined
}

export const iso = (d: Date | string) => new Date(d).toISOString()
