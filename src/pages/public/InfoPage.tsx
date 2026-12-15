import { useTranslation } from 'react-i18next'
import { PageHeader } from '@/components/ui'
import { CATEGORY_PHOTOS, PHOTOS } from '@/data/photos'

type Kind = 'contact' | 'help' | 'privacy' | 'legal'

/** Pages générales : contact et horaires, aide, confidentialité, mentions légales. */
export default function InfoPage({ kind }: { kind: Kind }) {
  const { t } = useTranslation()
  const sections = t(`pages.${kind}.sections`, { returnObjects: true }) as { h: string; p: string }[]

  return (
    <div className="container-page flex flex-col gap-8 [&>*:not(.page-hero)]:max-w-3xl">
      <PageHeader title={t(`pages.${kind}.title`)} intro={t(`pages.${kind}.intro`)} back listen={kind !== 'legal'} />
      {kind === 'contact' && (
        <dl className="row-list">
          {[
            [t('pages.contact.addressLabel'), t('pages.contact.address'), t('pages.contact.mapUrl')],
            [t('pages.contact.hoursLabel'), t('pages.contact.hours'), undefined],
            [t('pages.contact.phoneLabel'), t('pages.contact.phone'), `tel:${t('pages.contact.phoneTel')}`],
            [t('pages.contact.emailLabel'), 'contact@commune-ouakam.com', 'mailto:contact@commune-ouakam.com'],
          ].map(([label, value, href]) => (
            <div key={label} className="grid gap-1 py-4 md:grid-cols-[10rem_1fr] md:gap-4">
              <dt className="text-ink-soft">{label}</dt>
              <dd className="font-semibold">
                {href ? (
                  <a
                    href={href}
                    {...(href.startsWith('http') && { target: '_blank', rel: 'noopener noreferrer' })}
                    className="text-primary underline underline-offset-4"
                  >
                    {value}
                  </a>
                ) : (
                  value
                )}
              </dd>
            </div>
          ))}
        </dl>
      )}
      {Array.isArray(sections) &&
        sections.map((s) => (
          <section key={s.h} className="flex flex-col gap-2">
            <h2 className="section-title">{s.h}</h2>
            <p className="max-w-prose">{s.p}</p>
          </section>
        ))}
      {kind === 'legal' && (
        <section className="flex flex-col gap-2">
          <h2 className="section-title">{t('pages.legal.photosTitle')}</h2>
          <p className="max-w-prose text-ink-soft">{t('pages.legal.photosText')}</p>
          <ul className="row-list">
            {[...Object.values(PHOTOS), ...Object.values(CATEGORY_PHOTOS)].map((p) => (
              <li key={p.src} className="flex flex-col py-3">
                <span className="font-medium">{p.alt}</span>
                <a href={p.page} target="_blank" rel="noopener noreferrer" className="caption underline underline-offset-4">
                  {p.credit} · {p.license} · Wikimedia Commons
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}
