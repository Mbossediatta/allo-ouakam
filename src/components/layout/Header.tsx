import { useEffect, useState } from 'react'
import { Link, NavLink, useMatches, useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { ArrowLeft, Phone } from 'lucide-react'
import { motion } from 'motion/react'
import { cn } from '@/components/ui'
import { officeState } from '@/lib/hours'
import { LangSwitch } from './LangSwitch'
import { NAV_ITEMS } from './navItems'

export interface RouteHandle {
  title?: string
  back?: boolean
}

/** Emblème provisoire (bâtiment de la mairie) : à remplacer par le logo officiel de la commune. */
export function Emblem({ className, inverted }: { className?: string; inverted?: boolean }) {
  return (
    <svg viewBox="0 0 64 64" className={cn('shrink-0 rounded-[10px]', inverted ? 'bg-primary' : 'bg-white', className)} aria-hidden>
      <path d="M32 12 14 26v4h36v-4L32 12Zm-14 20v16h-4v4h36v-4h-4V32h-6v16h-5V32h-6v16h-5V32h-6Z" fill={inverted ? '#FFFFFF' : '#C8102E'} />
    </svg>
  )
}

export function Logo() {
  const { t } = useTranslation()
  return (
    <Link to="/" className="flex min-h-12 items-center gap-2.5 rounded-control" aria-label={t('common.homeLink')}>
      <Emblem inverted className="size-10" />
      <span className="flex flex-col leading-tight">
        <span className="font-display text-lg font-bold tracking-tight text-ink">{t('common.appName')}</span>
        <span className="text-[0.6875rem] font-medium tracking-wide text-ink-soft uppercase">{t('common.mairie')}</span>
      </span>
    </Link>
  )
}

/** État d'ouverture de la mairie, en direct. */
function OfficeStatus() {
  const { t } = useTranslation()
  const [open, setOpen] = useState(() => officeState().kind === 'open')
  useEffect(() => {
    const id = window.setInterval(() => setOpen(officeState().kind === 'open'), 60_000)
    return () => window.clearInterval(id)
  }, [])
  return (
    <p className="flex items-center gap-2 text-xs font-medium text-ink-soft">
      <span className="relative flex size-2" aria-hidden>
        {open && <span className="absolute inset-0 animate-ping rounded-full bg-success/60" />}
        <span className={cn('relative size-2 rounded-full', open ? 'bg-success' : 'bg-ink-soft/40')} />
      </span>
      {open ? t('header.openShort') : t('header.closedShort')}
    </p>
  )
}

export function Header() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const matches = useMatches()
  const handle = (matches.at(-1)?.handle ?? {}) as RouteHandle
  const inner = !!handle.title
  // Ombre légère dès qu'on défile : l'en-tête se détache du contenu
  const [scrolled, setScrolled] = useState(false)
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  return (
    <header
      className={cn(
        'sticky top-0 z-30 border-t-[3px] border-primary bg-white/95 backdrop-blur-md transition-shadow duration-300',
        scrolled ? 'shadow-[0_1px_0_var(--color-line),0_8px_24px_-12px_rgb(21_23_28/0.18)]' : 'shadow-[0_1px_0_var(--color-line)]',
      )}
      style={{ paddingTop: 'env(safe-area-inset-top)' }}
    >
      <div className="container-page flex h-16 items-center justify-between gap-4 lg:h-[4.5rem]">
        {/* Mobile : flèche retour sur les pages intérieures */}
        <div className="flex min-w-0 items-center gap-1">
          {inner && handle.back && (
            <button
              type="button"
              onClick={() => (history.length > 1 ? navigate(-1) : navigate('/'))}
              className="-ml-2 grid size-11 shrink-0 place-items-center rounded-full text-ink active:bg-surface-alt md:hidden"
              aria-label={t('common.back')}
            >
              <ArrowLeft className="size-5" aria-hidden />
            </button>
          )}
          <Logo />
        </div>

        <nav aria-label={t('nav.label')} className="hidden h-full lg:block">
          <ul className="flex h-full items-center gap-1">
            {NAV_ITEMS.filter((i) => i.key !== 'report').map(({ to, key, ...rest }) => (
              <li key={to} className="h-full">
                <NavLink
                  to={to}
                  end={'end' in rest}
                  className={({ isActive }) =>
                    cn(
                      'relative flex h-full items-center px-3 text-[0.9375rem] font-semibold transition-colors duration-150',
                      isActive ? 'text-ink' : 'text-ink-soft hover:text-ink',
                    )
                  }
                >
                  {({ isActive }) => (
                    <>
                      {t(`nav.${key}`)}
                      {isActive && (
                        <motion.span
                          layoutId="header-indicator"
                          className="absolute inset-x-3 bottom-0 h-[3px] rounded-t bg-primary"
                          transition={{ type: 'spring', stiffness: 500, damping: 40 }}
                          aria-hidden
                        />
                      )}
                    </>
                  )}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>

        <div className="flex items-center gap-3 lg:gap-4">
          <div className="hidden flex-col items-end gap-0.5 xl:flex">
            <OfficeStatus />
            <a href={`tel:${t('pages.contact.phoneTel')}`} className="flex items-center gap-1.5 text-xs font-semibold text-ink hover:text-primary">
              <Phone className="size-3.5" aria-hidden />
              {t('pages.contact.phone')}
            </a>
          </div>
          <LangSwitch />
          {/* Action principale toujours visible sur ordinateur */}
          <Link
            to="/signaler"
            className="hidden min-h-11 items-center rounded-full bg-primary px-5 text-[0.9375rem] font-bold text-white transition-[background-color,transform] duration-150 hover:bg-primary-dark active:scale-[0.97] lg:inline-flex"
          >
            {t('nav.reportCta')}
          </Link>
        </div>
      </div>
    </header>
  )
}
