import { useTranslation } from 'react-i18next'
import { Phone } from 'lucide-react'

/** Encadré latéral : déroulé de la démarche + recours téléphonique. */
export function PageAside({ topic }: { topic: 'report' | 'budget' | 'consult' | 'rdv' | 'aids' }) {
  const { t } = useTranslation()
  const steps = t(`aside.${topic}.steps`, { returnObjects: true }) as string[]
  const id = `aside-${topic}`
  return (
    <aside aria-labelledby={id} className="flex flex-col gap-4 self-start lg:sticky lg:top-24">
      <div className="rounded-card bg-sand p-5">
        <h2 id={id} className="font-display text-base font-bold">{t(`aside.${topic}.title`)}</h2>
        <ol className="mt-4 flex flex-col gap-4">
          {steps.map((label, i) => (
            <li key={i} className="flex gap-3 text-sm leading-5">
              <span className="grid size-6 shrink-0 place-items-center rounded-full bg-night text-xs font-bold text-white tabular-nums">{i + 1}</span>
              <span>{label}</span>
            </li>
          ))}
        </ol>
      </div>
      <div className="flex items-start gap-3 rounded-card bg-night p-5 text-white">
        <span className="grid size-9 shrink-0 place-items-center rounded-full bg-primary"><Phone className="size-4" aria-hidden /></span>
        <div>
          <p className="text-sm text-white/75">{t('aside.phoneLabel')}</p>
          <a href={`tel:${t('pages.contact.phoneTel')}`} className="mt-0.5 inline-flex font-display text-lg font-bold hover:underline">
            {t('pages.contact.phone')}
          </a>
          <p className="mt-0.5 text-xs text-white/60">{t('aside.phoneHours')}</p>
        </div>
      </div>
    </aside>
  )
}
