import { StrictMode, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import '@fontsource/inter/latin-400.css'
import '@fontsource/inter/latin-ext-400.css'
import '@fontsource/inter/latin-500.css'
import '@fontsource/inter/latin-ext-500.css'
import '@fontsource/inter/latin-600.css'
import '@fontsource/poppins/latin-600.css'
import '@fontsource/poppins/latin-ext-600.css'
import '@fontsource/poppins/latin-700.css'
import '@fontsource/poppins/latin-800.css'
import '@fontsource/poppins/latin-ext-700.css'
import './index.css'
import './i18n'
import App from './App'
import { MotionConfig } from 'motion/react'
import { PrefsProvider } from './lib/prefs'
import { startSmoothScroll } from './lib/smoothScroll'
import './lib/install'
import './lib/staleChunks'
import { installErrorReporting } from './lib/metrics'

startSmoothScroll()
installErrorReporting()

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 5 * 60 * 1000,
      gcTime: 24 * 60 * 60 * 1000,
      retry: 1,
      refetchOnWindowFocus: false,
      // Les données déjà chargées restent affichées hors connexion
      networkMode: 'offlineFirst',
    },
    mutations: { networkMode: 'offlineFirst' },
  },
})

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <MotionConfig reducedMotion="user">
        <PrefsProvider>
          <Suspense>
            <App />
          </Suspense>
        </PrefsProvider>
      </MotionConfig>
    </QueryClientProvider>
  </StrictMode>,
)
