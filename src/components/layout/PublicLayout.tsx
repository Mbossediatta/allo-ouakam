import { Suspense, useEffect } from 'react'
import { Outlet, useLocation } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { motion } from 'motion/react'
import { EASE } from '@/components/motion'
import { scrollToTop } from '@/lib/smoothScroll'
import { PageSkeleton } from '@/components/ui'
import { BottomNav } from './BottomNav'
import { Footer } from './Footer'
import { Header } from './Header'
import { AlertBanner, OfflineBanner, RelayBanner } from './Banners'
import { InstallInvite } from '@/components/InstallInvite'
import { trackView } from '@/lib/metrics'

export function PublicLayout() {
  const { t, i18n } = useTranslation()
  const location = useLocation()

  useEffect(() => {
    scrollToTop()
  }, [location.pathname])

  // Mesure d'audience anonyme (une page vue), pour la supervision.
  useEffect(() => {
    trackView(location.pathname, i18n.resolvedLanguage ?? 'fr')
    // eslint-disable-next-line react-hooks/exhaustive-deps -- une mesure par page, pas par changement de langue
  }, [location.pathname])

  return (
    <div className="flex min-h-dvh flex-col">
      <a
        href="#contenu"
        className="sr-only z-50 bg-surface p-3 font-semibold text-primary focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:rounded-control"
      >
        {t('common.skip')}
      </a>
      <Header />
      <AlertBanner />
      <OfflineBanner />
      <RelayBanner />
      <main id="contenu" className="flex-1 pb-8">
        <motion.div
          key={location.pathname}
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, ease: EASE }}
        >
            <Suspense fallback={<PageSkeleton />}>
              <Outlet />
            </Suspense>
        </motion.div>
      </main>
      {location.pathname === '/' && <InstallInvite variant="banner" />}
      <Footer />
      <BottomNav />
    </div>
  )
}
