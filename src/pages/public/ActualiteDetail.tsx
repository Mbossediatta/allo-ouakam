import { useParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { Share2 } from 'lucide-react'
import { ButtonLink, EmptyState, ErrorState, NewsPhoto, PageHeader, Skeleton } from '@/components/ui'
import { useAnnouncement } from '@/data/queries'
import { shareUrl } from '@/data/http'
import { useLang } from '@/hooks/useLang'
import { formatDate } from '@/lib/format'

/** Une actualité seule : c'est la page qu'on partage sur WhatsApp. */
export default function ActualiteDetail() {
  const { id = '' } = useParams()
  const { t } = useTranslation()
  const { lang, l } = useLang()
  const { data: n, isPending, isError, error, refetch } = useAnnouncement(id)

  if (isPending)
    return (
      <div className="container-page flex flex-col gap-4 py-6" role="status" aria-label={t('states.loading')}>
        <Skeleton className="h-9 w-3/4" />
        <Skeleton className="aspect-video w-full rounded-card" />
        <Skeleton className="h-24 w-full rounded-card" />
      </div>
    )
  if (isError)
    return error.message === 'not-found' ? (
      <div className="container-page">
        <EmptyState title={t('states.notFound')} action={<ButtonLink to="/">{t('common.backHome')}</ButtonLink>} />
      </div>
    ) : (
      <ErrorState onRetry={() => void refetch()} />
    )

  const shareText = `${l(n.title)} — ${t('common.mairie')}\n${shareUrl('actualites', n.id)}`

  return (
    <article className="container-page flex max-w-3xl flex-col gap-6">
      <PageHeader title={l(n.title)} back listen titleOnMobile>
        <p className="flex flex-wrap items-center gap-x-3 text-xs font-semibold tracking-[0.06em] uppercase">
          {n.tag && <span className="text-primary">{l(n.tag)}</span>}
          <time dateTime={n.date} className="text-ink-soft">
            {formatDate(n.date, lang, { dateStyle: 'long' })}
          </time>
        </p>
      </PageHeader>

      <NewsPhoto photo={n.photo} alt={l(n.title)} className="aspect-video w-full rounded-card" />
      <p className="text-lg">{l(n.body)}</p>

      <a
        href={`https://wa.me/?text=${encodeURIComponent(shareText)}`}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-control border-2 border-success px-5 font-semibold text-success transition-colors duration-150 hover:bg-success/5 sm:w-fit"
      >
        <Share2 className="size-5" aria-hidden />
        {t('news.share')}
      </a>
    </article>
  )
}
