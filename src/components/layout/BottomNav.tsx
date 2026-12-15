import { NavLink } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { motion } from 'motion/react'
import { cn } from '@/components/ui'
import { NAV_ITEMS } from './navItems'

/**
 * Barre fixe en bas (mobile), à plat comme dans les applis de mobile money :
 * cinq entrées de même poids, l'onglet actif est marqué par un trait rouge en haut.
 */
export function BottomNav() {
  const { t } = useTranslation()
  return (
    <nav
      aria-label={t('nav.label')}
      className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface lg:hidden"
      style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
    >
      <ul className="grid grid-cols-5">
        {NAV_ITEMS.map(({ to, key, icon: Icon, ...rest }) => (
          <li key={to}>
            <NavLink
              to={to}
              end={'end' in rest}
              className={({ isActive }) =>
                cn(
                  'relative flex min-h-16 w-full flex-col items-center justify-center gap-1 text-[0.6875rem] leading-4 font-medium tracking-tight transition-colors duration-150 active:bg-surface-alt',
                  isActive ? 'text-primary' : 'text-ink-soft',
                )
              }
            >
              {({ isActive }) => (
                <>
                  {isActive && (
                    <motion.span
                      layoutId="bottomnav-indicator"
                      className="absolute inset-x-4 top-0 h-[3px] rounded-b bg-primary"
                      transition={{ type: 'spring', stiffness: 500, damping: 38 }}
                      aria-hidden
                    />
                  )}
                  <motion.span whileTap={{ scale: 0.88 }} className="grid place-items-center">
                  <Icon className="size-6" strokeWidth={isActive ? 2.25 : 1.75} aria-hidden />
                  </motion.span>
                  <span className={cn('max-w-full truncate px-0.5', isActive && 'font-semibold')}>{t(`nav.${key}`)}</span>
                </>
              )}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  )
}
