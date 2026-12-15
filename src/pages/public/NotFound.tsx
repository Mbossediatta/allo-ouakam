import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { ButtonLink, PlacePhoto } from '@/components/ui'
import { PHOTOS } from '@/data/photos'

export default function NotFound() {
  const { t } = useTranslation()
  return (
    <div className="container-page flex max-w-3xl flex-col gap-6 pt-8">
      <p className="eyebrow">{t('states.error404')}</p>
      <h1 className="page-title">{t('states.pageNotFound')}</h1>
      <p className="text-ink-soft">{t('states.pageNotFoundText')}</p>
      <div className="flex flex-col gap-2 md:flex-row md:items-center md:gap-6">
        <ButtonLink to="/" block>{t('common.backHome')}</ButtonLink>
        <Link to="/signaler" className="inline-flex min-h-12 items-center justify-center font-semibold text-primary underline underline-offset-4">
          {t('home.reportCta')}
        </Link>
      </div>
      <PlacePhoto photo={PHOTOS.canoes} className="mt-4 h-48 rounded-card md:h-64" />
    </div>
  )
}
