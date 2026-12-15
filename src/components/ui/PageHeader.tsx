import type { ReactNode } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { ArrowLeft, ChevronRight } from 'lucide-react'
import { motion } from 'motion/react'
import type { PhotoInfo } from '@/data/photos'
import { ListenButton } from './AudioPlayer'
import { PlacePhoto } from './Photo'
import { cn } from './cn'

const EASE = [0.22, 1, 0.36, 1] as const

/**
 * Bandeau de titre de page : fond sable sur toute la largeur, fil d'Ariane,
 * grand titre, introduction et, si fournie, une photo de Ouakam à droite.
 */
export function PageHeader({
  title,
  intro,
  back,
  listen,
  photo,
  kicker,
  children,
}: {
  title: string
  intro?: string
  back?: boolean
  listen?: boolean
  /** Conservé pour compatibilité : le titre est désormais toujours affiché. */
  titleOnMobile?: boolean
  /** Photo de lieu affichée à droite du titre (avec son crédit). */
  photo?: PhotoInfo
  /** Petit sur-titre rouge au-dessus du titre. */
  kicker?: string
  children?: ReactNode
}) {
  const navigate = useNavigate()
  const { t } = useTranslation()
  return (
    <header className="page-hero relative -mx-4 w-[calc(100%+2rem)] max-w-none bg-sand md:-mx-6 md:w-[calc(100%+3rem)] xl:-mx-8 xl:w-[calc(100%+4rem)]">
      <div className={cn('container-page grid gap-6 py-6 lg:py-10', photo && 'md:grid-cols-[1.3fr_1fr] md:items-center lg:gap-12')}>
        <motion.div
          className="flex flex-col gap-3"
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, ease: EASE }}
        >
          <nav aria-label={t('common.breadcrumb')} className="flex items-center gap-2 text-sm text-ink-soft">
            {back ? (
              <button
                type="button"
                onClick={() => (history.length > 1 ? navigate(-1) : navigate('/'))}
                className="hidden items-center gap-1 font-medium hover:text-ink md:inline-flex"
              >
                <ArrowLeft className="size-4" aria-hidden />
                {t('common.back')}
              </button>
            ) : null}
            {back && <span className="hidden text-ink-soft/40 md:inline">|</span>}
            <Link to="/" className="hover:text-ink hover:underline">
              {t('nav.home')}
            </Link>
            <ChevronRight className="size-3.5" aria-hidden />
            <span className="truncate font-medium text-ink">{title}</span>
          </nav>
          {kicker && <p className="kicker">{kicker}</p>}
          <div className="flex flex-wrap items-start justify-between gap-4">
            <h1 className="page-title max-w-3xl">{title}</h1>
            {listen && <ListenButton />}
          </div>
          {intro && <p className="max-w-2xl text-base leading-7 text-ink-soft">{intro}</p>}
          {children}
        </motion.div>
        {photo && (
          <motion.div
            initial={{ opacity: 0, scale: 0.97 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.6, delay: 0.1, ease: EASE }}
          >
            <PlacePhoto photo={photo} eager className="hidden h-44 rounded-card shadow-card md:block lg:h-56" />
          </motion.div>
        )}
      </div>
    </header>
  )
}
