import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { EmptyState, ErrorState, NewsPhoto, PageHeader, Skeleton } from '@/components/ui'
import { useAnnouncements } from '@/data/queries'
import { useLang } from '@/hooks/useLang'
import { formatDate } from '@/lib/format'

/** Toutes les actualités de la commune, de la plus récente à la plus ancienne. */
export default function Actualites() {
  const { t } = useTranslation()
  const { lang, l } = useLang()
  const news = useAnnouncements()

  return (
    <div className="container-page flex flex-col gap-8">
      <PageHeader title={t('news.title')} intro={t('news.intro')} />
      {news.isPending ? (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3" role="status" aria-label={t('states.loading')}>
          {[0, 1, 2].map((n) => (
            <Skeleton key={n} className="h-80 rounded-card" />
          ))}
        </div>
      ) : news.isError ? (
        <ErrorState onRetry={() => void news.refetch()} />
      ) : !news.data.length ? (
        <EmptyState title={t('news.empty')} />
      ) : (
        <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {news.data.map((n) => (
            <li key={n.id}>
              <article className="group relative flex h-full flex-col overflow-hidden rounded-card bg-white ring-1 ring-line transition-shadow duration-300 hover:shadow-float">
                <div className="overflow-hidden">
                  {/* Sans photo : un fond aux couleurs de la commune, pour garder des cartes de même hauteur. */}
                  <div className="relative aspect-video bg-gradient-to-br from-primary to-night transition-transform duration-700 ease-out group-hover:scale-105">
                    {/* L'emblème de la mairie (celui du logo), sous la photo s'il y en a une. */}
                    <svg viewBox="0 0 64 64" className="absolute inset-0 m-auto size-16 text-white/25" aria-hidden>
                      <path d="M32 12 14 26v4h36v-4L32 12Zm-14 20v16h-4v4h36v-4h-4V32h-6v16h-5V32h-6v16h-5V32h-6Z" fill="currentColor" />
                    </svg>
                    <NewsPhoto photo={n.photo} alt="" className="relative size-full" />
                  </div>
                </div>
                <div className="flex flex-1 flex-col gap-1.5 p-4 lg:p-5">
                  <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-semibold tracking-[0.06em] uppercase">
                    {n.tag && <span className="text-primary">{l(n.tag)}</span>}
                    <time dateTime={n.date} className="text-ink-soft">
                      {formatDate(n.date, lang, { day: 'numeric', month: 'long', year: 'numeric' })}
                    </time>
                  </p>
                  <h2 className="font-display text-lg leading-6 font-bold tracking-tight">
                    <Link
                      to={`/actualites/${n.id}`}
                      className="after:absolute after:inset-0 after:content-[''] focus-visible:outline-none focus-visible:after:rounded-card focus-visible:after:ring-2 focus-visible:after:ring-primary"
                    >
                      {l(n.title)}
                    </Link>
                  </h2>
                  <p className="line-clamp-3 text-sm text-ink-soft">{l(n.body)}</p>
                </div>
              </article>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
