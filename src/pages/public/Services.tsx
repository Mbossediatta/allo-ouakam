import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { ArrowRight, Briefcase, CalendarDays, ChartColumn, HandCoins, MessageSquareWarning, Phone, Search, UsersRound, Vote } from 'lucide-react'
import { PageHeader } from '@/components/ui'
import { Reveal, StaggerItem, StaggerList } from '@/components/motion'
import { PHOTOS } from '@/data/photos'

/** Services rangés par intention, en cartes illustrées d'une icône. */
const GROUPS = [
  {
    key: 'do',
    items: [
      { to: '/signaler', key: 'report', icon: MessageSquareWarning },
      { to: '/suivi', key: 'track', icon: Search },
      { to: '/services/rendez-vous', key: 'rdv', icon: CalendarDays },
      { to: '/services/aides', key: 'aids', icon: HandCoins },
    ],
  },
  {
    key: 'voice',
    items: [
      { to: '/services/budget', key: 'budget', icon: Vote },
      { to: '/services/consultation', key: 'consult', icon: UsersRound },
    ],
  },
  {
    key: 'info',
    items: [
      { to: '/services/emploi', key: 'jobs', icon: Briefcase },
      { to: '/ouakam-en-chiffres', key: 'figures', icon: ChartColumn },
      { to: '/contact', key: 'contact', icon: Phone },
    ],
  },
] as const

export default function Services() {
  const { t } = useTranslation()
  return (
    <div className="container-page flex flex-col gap-12">
      <PageHeader title={t('services.title')} intro={t('services.intro')} kicker={t('services.kicker')} listen photo={PHOTOS.mosquee} />

      {GROUPS.map((g, gi) => (
        <section key={g.key} aria-labelledby={`grp-${g.key}`} className="flex flex-col gap-6">
          <Reveal className="flex items-baseline gap-4">
            <span className="font-display text-sm font-bold text-primary tabular-nums">0{gi + 1}</span>
            <h2 id={`grp-${g.key}`} className="section-title">
              {t(`services.groups.${g.key}`)}
            </h2>
          </Reveal>
          <StaggerList className="grid gap-3 md:grid-cols-2 lg:grid-cols-3 lg:gap-4">
            {g.items.map(({ to, key, icon: Icon }) => (
              <StaggerItem key={to}>
                <Link
                  to={to}
                  className="group flex h-full items-start gap-4 rounded-card bg-white p-4 ring-1 ring-line transition-all duration-300 hover:-translate-y-0.5 hover:shadow-card lg:p-5"
                >
                  <span className="grid size-11 shrink-0 place-items-center rounded-lg bg-primary-soft text-primary transition-all duration-300 group-hover:bg-primary group-hover:text-white">
                    <Icon className="size-5" strokeWidth={1.75} aria-hidden />
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <span className="font-display text-[0.9375rem] font-bold">{t(`services.${key}.title`)}</span>
                    <span className="text-sm text-ink-soft">{t(`services.${key}.desc`)}</span>
                  </span>
                  <ArrowRight className="mt-1 size-4 shrink-0 text-ink-soft/50 transition-all duration-300 group-hover:translate-x-1 group-hover:text-primary" aria-hidden />
                </Link>
              </StaggerItem>
            ))}
          </StaggerList>
        </section>
      ))}

      <Reveal>
        <aside className="grid items-center gap-5 overflow-hidden rounded-2xl bg-night p-6 text-white lg:grid-cols-[1fr_auto] lg:p-8">
          <div>
            <p className="font-display text-xl font-bold">{t('services.desk.title')}</p>
            <p className="mt-2 max-w-2xl text-white/75">{t('services.desk.text')}</p>
          </div>
          <Link
            to="/contact"
            className="inline-flex min-h-12 w-fit items-center gap-2 rounded-full bg-white px-6 font-bold text-night transition-colors hover:bg-primary hover:text-white"
          >
            {t('home.practical.contact')}
            <ArrowRight className="size-4" aria-hidden />
          </Link>
        </aside>
      </Reveal>
    </div>
  )
}
