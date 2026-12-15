import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { Clock, MapPin, Phone } from 'lucide-react'

/** Pied de page sombre, en colonnes, comme sur les sites des grandes villes. */
export function Footer() {
  const { t } = useTranslation()
  const cols = [
    {
      title: t('footer.colServices'),
      links: [
        ['/signaler', t('nav.reportCta')],
        ['/suivi', t('services.track.title')],
        ['/services/rendez-vous', t('services.rdv.title')],
        ['/services/emploi', t('services.jobs.short')],
      ],
    },
    {
      title: t('footer.colCommune'),
      links: [
        ['/realisations', t('real.titleShort')],
        ['/actualites', t('news.title')],
        ['/services/budget', t('services.budget.title')],
        ['/services/consultation', t('services.consult.title')],
        ['/ouakam-en-chiffres', t('services.figures.title')],
      ],
    },
    {
      title: t('footer.colInfo'),
      links: [
        ['/contact', t('pages.contact.title')],
        ['/aide', t('pages.help.title')],
        ['/confidentialite', t('pages.privacy.title')],
        ['/mentions-legales', t('pages.legal.title')],
      ],
    },
  ]
  return (
    <footer className="mt-24 bg-night pb-24 text-white/75 md:pb-0">
      <div className="h-1.5 bg-primary" />
      <div className="container-page grid gap-10 py-10 lg:grid-cols-[1.3fr_2fr] lg:py-12">
        <div className="flex flex-col gap-6">
          <div>
            <p className="font-display text-xl font-bold text-white">{t('common.appName')}</p>
            <p className="text-sm">{t('common.mairie')} · {t('common.place')}</p>
          </div>
          <ul className="flex flex-col gap-3 text-[0.9375rem]">
            <li className="flex gap-3">
              <MapPin className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
              {t('pages.contact.address')}
            </li>
            <li className="flex gap-3">
              <Clock className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
              {t('pages.contact.hours')}
            </li>
            <li className="flex gap-3">
              <Phone className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
              <a href={`tel:${t('pages.contact.phoneTel')}`} className="font-semibold text-white hover:underline">
                {t('pages.contact.phone')}
              </a>
            </li>
          </ul>
          <p className="max-w-sm rounded-card bg-night-soft p-4 text-sm">{t('footer.noSmartphone')}</p>
        </div>
        <div className="grid grid-cols-2 gap-8 md:grid-cols-3">
          {cols.map((c) => (
            <nav key={c.title} aria-label={c.title}>
              <p className="mb-4 font-display text-sm font-bold tracking-[0.08em] text-white uppercase">{c.title}</p>
              <ul className="flex flex-col gap-1">
                {c.links.map(([to, label]) => (
                  <li key={to}>
                    <Link to={to} className="inline-flex min-h-10 items-center text-[0.9375rem] transition-colors duration-150 hover:text-white">
                      {label}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          ))}
        </div>
      </div>
      <div className="border-t border-white/10">
        <p className="container-page py-6 text-xs text-white/50">{t('footer.credit')}</p>
      </div>
    </footer>
  )
}
