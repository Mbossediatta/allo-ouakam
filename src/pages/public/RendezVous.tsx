import { useMemo, useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { useTranslation } from 'react-i18next'
import { useMutation } from '@tanstack/react-query'
import { CalendarCheck, CircleAlert } from 'lucide-react'
import { Button, ButtonLink, Checkbox, EmptyState, ErrorState, PageHeader, Skeleton, TextArea, TextField, cn } from '@/components/ui'
import { api } from '@/data/api'
import { useMayorSlots } from '@/data/queries'
import { useLang } from '@/hooks/useLang'
import { formatDate, isValidPhone, normalizePhone } from '@/lib/format'
import { usePrefs } from '@/lib/prefs'
import { useRelayMode } from '@/lib/relay'
import { PageAside } from '@/components/ui/PageAside'

const schema = z.object({
  subject: z.string().trim().min(5, 'errors.min'),
  name: z.string().trim().min(2, 'errors.required'),
  phone: z.string().refine(isValidPhone, 'errors.phone'),
  slotId: z.string().min(1, 'errors.slot'),
  consent: z.boolean().refine((v) => v, 'errors.consent'),
})
type Values = z.infer<typeof schema>

export default function RendezVous() {
  // Mode agent relais : on attend que le serveur confirme la session d'agent avant d'ouvrir le formulaire.
  const { relayMode, ready } = useRelayMode()
  if (!ready) return <Skeleton className="container-page my-6 h-96 rounded-card" />
  return <RendezVousForm relayMode={relayMode} />
}

function RendezVousForm({ relayMode }: { relayMode: boolean }) {
  const { t } = useTranslation()
  const { lang } = useLang()
  const { verifiedPhone } = usePrefs()
  const slots = useMayorSlots()
  const [day, setDay] = useState('')
  const mutation = useMutation({ mutationFn: api.requestAppointment })
  const {
    register,
    handleSubmit,
    setValue,
    watch,
    formState: { errors },
  } = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { subject: '', name: '', phone: relayMode ? '' : verifiedPhone, slotId: '', consent: false },
  })
  const slotId = watch('slotId')

  const days = useMemo(() => {
    const map = new Map<string, NonNullable<typeof slots.data>>()
    for (const s of slots.data ?? []) {
      const k = s.start.slice(0, 10)
      map.set(k, [...(map.get(k) ?? []), s])
    }
    return [...map.entries()].slice(0, 8)
  }, [slots.data])
  const activeDay = day || days[0]?.[0] || ''

  if (mutation.isSuccess)
    return (
      <div className="container-page max-w-xl">
        <EmptyState
          icon={<CalendarCheck className="size-9" />}
          title={t('rdv.successTitle')}
          text={t('rdv.successText', {
            ref: mutation.data.reference,
            date: formatDate(mutation.data.slotId, lang, { dateStyle: 'full', timeStyle: 'short' }),
          })}
          action={relayMode ? <ButtonLink to="/admin">{t('common.relayDashboard')}</ButtonLink> : <ButtonLink to="/">{t('common.backHome')}</ButtonLink>}
        />
      </div>
    )

  return (
    <div className="container-page flex flex-col gap-8">
      <PageHeader title={t('rdv.title')} intro={t('rdv.intro')} back />
      <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_19rem] lg:gap-14">
      <div className="flex min-w-0 max-w-3xl flex-col gap-8">
      <form
        noValidate
        className="flex flex-col gap-5"
        onSubmit={handleSubmit((v) =>
          mutation.mutate({ subject: v.subject, name: v.name, phone: normalizePhone(v.phone), slotId: v.slotId, relay: relayMode || undefined }),
        )}
      >
        <TextArea label={t('rdv.subject')} placeholder={t('rdv.subjectPh')} error={errors.subject?.message && t(errors.subject.message)} {...register('subject')} />
        <TextField
          label={relayMode ? t('report.relayFor') : t('rdv.name')}
          autoComplete={relayMode ? 'off' : 'name'}
          error={errors.name?.message && t(errors.name.message)} {...register('name')} />
        <TextField
          label={relayMode ? t('report.phoneRelay') : t('report.phone')}
          type="tel"
          inputMode="tel"
          autoComplete={relayMode ? 'off' : 'tel'}
          placeholder="77 123 45 67"
          error={errors.phone?.message && t(errors.phone.message)}
          {...register('phone')}
        />

        <fieldset className="flex flex-col gap-3">
          <legend className="mb-2 font-medium">{t('rdv.slot')}</legend>
          {slots.isPending ? (
            <Skeleton className="h-40 rounded-card" />
          ) : slots.isError ? (
            <ErrorState onRetry={() => void slots.refetch()} />
          ) : days.length === 0 ? (
            <p className="text-ink-soft">{t('rdv.noSlots')}</p>
          ) : (
            <>
              <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 md:mx-0 md:px-0" role="group" aria-label={t('rdv.day')}>
                {days.map(([d]) => (
                  <button
                    key={d}
                    type="button"
                    aria-pressed={activeDay === d}
                    onClick={() => setDay(d)}
                    className={cn(
                      'flex min-h-16 min-w-20 shrink-0 flex-col items-center justify-center rounded-control border px-3 transition-colors duration-200',
                      activeDay === d ? 'border-primary bg-primary-soft text-primary-dark' : 'border-line bg-surface',
                    )}
                  >
                    <span className="text-[0.8125rem] capitalize">{formatDate(d, lang, { weekday: 'short' })}</span>
                    <span className="font-display text-lg font-bold">{formatDate(d, lang, { day: 'numeric', month: 'short' })}</span>
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
                {days
                  .find(([d]) => d === activeDay)?.[1]
                  .map((s) => (
                    <label
                      key={s.id}
                      className={cn(
                        'flex min-h-12 cursor-pointer items-center justify-center rounded-control border font-semibold transition-colors duration-200 has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-info',
                        !s.available && 'cursor-not-allowed border-line bg-surface-alt text-ink-soft line-through',
                        s.available && slotId === s.id && 'border-primary bg-primary text-white',
                        s.available && slotId !== s.id && 'border-line bg-surface hover:border-primary',
                      )}
                    >
                      <input
                        type="radio"
                        className="sr-only"
                        value={s.id}
                        disabled={!s.available}
                        checked={slotId === s.id}
                        onChange={() => setValue('slotId', s.id, { shouldValidate: true })}
                      />
                      {formatDate(s.start, lang, { hour: '2-digit', minute: '2-digit' })}
                      {!s.available && <span className="sr-only"> — {t('rdv.taken')}</span>}
                    </label>
                  ))}
              </div>
            </>
          )}
          {errors.slotId?.message && (
            <p role="alert" className="flex items-start gap-2 text-sm font-medium text-primary">
              <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
              {t(errors.slotId.message)}
            </p>
          )}
        </fieldset>

        <Checkbox label={t('report.consent')} error={errors.consent?.message && t(errors.consent.message)} {...register('consent')} />
        <Button type="submit" block loading={mutation.isPending}>
          {t('rdv.submit')}
        </Button>
      </form>
      </div>
      <PageAside topic="rdv" />
      </div>
    </div>
  )
}
