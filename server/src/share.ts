/**
 * Pages de partage : WhatsApp, Facebook et les autres ne lancent pas le JavaScript du site.
 * Pour qu'un lien partagé affiche un aperçu (titre, texte, photo), on leur sert une petite page
 * qui porte ces informations, puis renvoie aussitôt le visiteur vers la vraie page du site.
 */
import type { FastifyReply, FastifyRequest } from 'fastify'
import { config } from './config.js'

const escapeHtml = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)

/** Adresse publique du site : WEB_ORIGIN en production, sinon celle par laquelle la demande est arrivée. */
export const siteOrigin = (req: FastifyRequest) => config.webOrigin ?? `${req.protocol}://${req.host}`

const shorten = (s: string, max = 200) => (s.length <= max ? s : `${s.slice(0, max - 1).trimEnd()}…`)

export function sendSharePage(
  req: FastifyRequest,
  reply: FastifyReply,
  page: { path: string; title: string; description: string; photo?: string | null },
) {
  const origin = siteOrigin(req)
  const url = origin + page.path
  // Seules les photos envoyées à la mairie ont une adresse sûre à donner ; sinon, le logo du site.
  const image = page.photo?.startsWith('/api/files/') ? origin + page.photo : `${origin}/pwa-512x512.png`
  const title = escapeHtml(`${page.title} · Allô Ouakam`)
  const description = escapeHtml(shorten(page.description))
  const html = `<!doctype html>
<html lang="fr">
<head>
<meta charset="utf-8">
<title>${title}</title>
<meta name="description" content="${description}">
<meta property="og:type" content="article">
<meta property="og:site_name" content="Allô Ouakam · Mairie de Ouakam">
<meta property="og:locale" content="fr_FR">
<meta property="og:title" content="${title}">
<meta property="og:description" content="${description}">
<meta property="og:url" content="${escapeHtml(url)}">
<meta property="og:image" content="${escapeHtml(image)}">
<meta name="twitter:card" content="summary_large_image">
<link rel="canonical" href="${escapeHtml(url)}">
<meta http-equiv="refresh" content="0; url=${escapeHtml(url)}">
</head>
<body><p><a href="${escapeHtml(url)}">${title}</a></p></body>
</html>`
  return reply
    .type('text/html; charset=utf-8')
    .header('Content-Security-Policy', "default-src 'none'")
    .header('Cache-Control', 'public, max-age=300')
    .send(html)
}
