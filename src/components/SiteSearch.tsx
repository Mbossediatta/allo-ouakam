import { useId, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { AnimatePresence, motion } from 'motion/react'
import { ArrowRight, Search } from 'lucide-react'
import { cn } from '@/components/ui'

interface Entry {
  to: string
  label: string
  hint: string
  words: string
}

/** Retire accents et majuscules : « éclairage » se trouve en tapant « eclairage ». */
const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()

/**
 * Barre de recherche de l'accueil (« Que cherchez-vous ? »).
 * Recherche locale, instantanée et hors connexion, sur les démarches et les pages du site.
 */
export function SiteSearch() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const id = useId()
  const [q, setQ] = useState('')
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const input = useRef<HTMLInputElement>(null)

  const entries: Entry[] = useMemo(
    () => [
      { to: '/signaler?type=eclairage', label: t('home.frequent.eclairage'), hint: t('nav.reportCta'), words: 'lampadaire lumiere eclairage panne noir nuit poteau' },
      { to: '/signaler?type=dechets', label: t('home.frequent.dechets'), hint: t('nav.reportCta'), words: 'ordures dechets poubelle sale salete tas ramassage' },
      { to: '/signaler?type=route', label: t('home.frequent.route'), hint: t('nav.reportCta'), words: 'route trou nid de poule rue pave trottoir voirie' },
      { to: '/signaler?type=eau', label: t('home.frequent.eau'), hint: t('nav.reportCta'), words: 'caniveau eau usee egout odeur bouche assainissement' },
      { to: '/signaler?type=inondation', label: t('report.types.inondation'), hint: t('nav.reportCta'), words: 'inondation pluie hivernage eau maison' },
      { to: '/suivi', label: t('services.track.title'), hint: t('services.track.desc'), words: 'suivi suivre numero ouk demande dossier' },
      { to: '/services/rendez-vous', label: t('services.rdv.title'), hint: t('services.rdv.desc'), words: 'rendez vous maire audience rencontrer cabinet' },
      { to: '/services/aides', label: t('services.aids.title'), hint: t('services.aids.desc'), words: 'aide aides financement financer tabaski mouton subvention projet argent soutien social bourse korite rentree' },
      { to: '/services/budget', label: t('services.budget.title'), hint: t('services.budget.desc'), words: 'budget vote voter projet quartier participatif' },
      { to: '/services/consultation', label: t('services.consult.title'), hint: t('services.consult.desc'), words: 'avis consultation priorite quartier sondage' },
      { to: '/services/emploi', label: t('services.jobs.short'), hint: t('services.jobs.desc'), words: 'emploi travail stage formation jeunes artisan metier job' },
      { to: '/realisations', label: t('real.titleShort'), hint: t('real.intro'), words: 'realisations travaux chantier projet bilan ecole sante route' },
      { to: '/actualites', label: t('news.title'), hint: t('news.intro'), words: 'actualites actualite nouvelles infos communique evenement sport' },
      { to: '/ouakam-en-chiffres', label: t('services.figures.title'), hint: t('services.figures.desc'), words: 'chiffres carte ecole sante marche population statistiques' },
      { to: '/contact', label: t('pages.contact.title'), hint: t('services.contact.desc'), words: 'contact horaires adresse telephone mairie ouvert' },
      { to: '/aide', label: t('pages.help.title'), hint: t('pages.help.intro'), words: 'aide question comment compte installer' },
    ],
    [t],
  )

  const results = useMemo(() => {
    const words = norm(q).split(/\s+/).filter(Boolean)
    if (!words.length) return []
    return entries.filter((e) => words.every((w) => norm(`${e.label} ${e.hint} ${e.words}`).includes(w))).slice(0, 6)
  }, [q, entries])

  const go = (to: string) => {
    setOpen(false)
    navigate(to)
  }
  const showList = open && q.trim().length > 0

  return (
    <div className="relative w-full max-w-2xl">
      <form
        role="search"
        onSubmit={(e) => {
          e.preventDefault()
          if (results[active]) go(results[active].to)
        }}
        className="flex items-center gap-2 rounded-full bg-white p-1.5 pl-5 shadow-float ring-1 ring-black/5 focus-within:ring-4 focus-within:ring-white/40"
      >
        <Search className="size-5 shrink-0 text-ink-soft" aria-hidden />
        <label htmlFor={id} className="sr-only">
          {t('home.search.label')}
        </label>
        <input
          ref={input}
          id={id}
          type="search"
          value={q}
          autoComplete="off"
          placeholder={t('home.search.placeholder')}
          role="combobox"
          aria-expanded={showList}
          aria-controls={`${id}-list`}
          aria-activedescendant={showList && results[active] ? `${id}-${active}` : undefined}
          onChange={(e) => {
            setQ(e.target.value)
            setActive(0)
            setOpen(true)
          }}
          onFocus={() => setOpen(true)}
          onBlur={() => setTimeout(() => setOpen(false), 150)}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') setActive((a) => Math.min(a + 1, results.length - 1))
            if (e.key === 'ArrowUp') setActive((a) => Math.max(a - 1, 0))
            if (e.key === 'Escape') setOpen(false)
          }}
          className="min-h-12 min-w-0 flex-1 bg-transparent text-base text-ink placeholder:text-ink-soft/70 focus:outline-none [&::-webkit-search-cancel-button]:hidden"
        />
        <button
          type="submit"
          className="inline-flex min-h-12 shrink-0 items-center gap-2 rounded-full bg-primary px-5 font-semibold text-white transition-colors duration-150 hover:bg-primary-dark active:scale-[0.97]"
        >
          <span className="hidden sm:inline">{t('home.search.submit')}</span>
          <ArrowRight className="size-5 sm:hidden" aria-hidden />
          <span className="sr-only sm:hidden">{t('home.search.submit')}</span>
        </button>
      </form>

      <AnimatePresence>
        {showList && (
          <motion.ul
            id={`${id}-list`}
            role="listbox"
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.15 }}
            className="absolute inset-x-0 top-full z-20 mt-2 overflow-hidden rounded-card bg-white text-ink shadow-float ring-1 ring-black/5"
          >
            {results.length === 0 ? (
              <li className="p-4 text-sm text-ink-soft">{t('home.search.empty')}</li>
            ) : (
              results.map((r, i) => (
                <li
                  key={r.to}
                  id={`${id}-${i}`}
                  role="option"
                  aria-selected={i === active}
                  onMouseDown={(e) => e.preventDefault()}
                  onMouseEnter={() => setActive(i)}
                  onClick={() => go(r.to)}
                  className={cn('flex cursor-pointer items-center gap-4 px-5 py-3', i === active && 'bg-sand')}
                >
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="font-semibold">{r.label}</span>
                    <span className="truncate text-sm text-ink-soft">{r.hint}</span>
                  </span>
                  <ArrowRight className={cn('size-4 shrink-0 transition-colors', i === active ? 'text-primary' : 'text-ink-soft/40')} aria-hidden />
                </li>
              ))
            )}
          </motion.ul>
        )}
      </AnimatePresence>
    </div>
  )
}
