import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ShieldCheck } from 'lucide-react'
import { api } from '@/data/api'
import { isValidPhone, normalizePhone } from '@/lib/format'
import { usePrefs } from '@/lib/prefs'
import { Button } from './Button'
import { TextField } from './Field'

/**
 * Vérification du numéro par code (pas de compte, pas de mot de passe).
 * Code de démonstration : 1234 — l'envoi réel du SMS viendra avec le backend.
 */
export function PhoneVerify({ onVerified }: { onVerified?: (phone: string) => void }) {
  const { t } = useTranslation()
  const { setVerifiedPhone } = usePrefs()
  const [phone, setPhone] = useState('')
  const [code, setCode] = useState('')
  const [step, setStep] = useState<'phone' | 'code'>('phone')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const sendCode = async () => {
    if (!isValidPhone(phone)) return setError(t('errors.phone'))
    setError('')
    setBusy(true)
    await api.sendCode(normalizePhone(phone))
    setBusy(false)
    setStep('code')
  }

  const verify = async () => {
    setBusy(true)
    try {
      await api.verifyCode(normalizePhone(phone), code)
      const p = normalizePhone(phone)
      setVerifiedPhone(p)
      onVerified?.(p)
    } catch {
      setError(t('verify.badCode'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault()
        void (step === 'phone' ? sendCode() : verify())
      }}
      noValidate
    >
      {step === 'phone' ? (
        <TextField
          label={t('verify.phone')}
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          placeholder="77 123 45 67"
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          help={t('verify.phoneHelp')}
          error={error}
        />
      ) : (
        <TextField
          label={t('verify.code')}
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={4}
          value={code}
          onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
          help={t('verify.codeHelp')}
          error={error}
          autoFocus
        />
      )}
      <Button type="submit" block loading={busy} icon={<ShieldCheck className="size-5" aria-hidden />}>
        {step === 'phone' ? t('verify.sendCode') : t('verify.verify')}
      </Button>
      {step === 'code' && (
        <button
          type="button"
          className="min-h-12 text-ink-soft underline underline-offset-4"
          onClick={() => {
            setStep('phone')
            setCode('')
            setError('')
          }}
        >
          {t('verify.changeNumber')}
        </button>
      )}
    </form>
  )
}
