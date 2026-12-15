import { useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import { KeyRound } from 'lucide-react'
import { Button, TextField } from '@/components/ui'
import { changePassword, type StaffSession } from '@/lib/staffAuth'
import { MutationFeedback } from './shared'
import { SlidePanel } from './SlidePanel'

const MESSAGES: Record<string, string> = {
  'bad-credentials': 'Le mot de passe actuel est incorrect.',
  'weak-password': 'Le nouveau mot de passe doit faire au moins 10 caractères.',
  'same-password': 'Choisissez un mot de passe différent de l’actuel.',
}

function PasswordForm({ id, onDone }: { id: string; onDone: (s: StaffSession | null) => void }) {
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [confirm, setConfirm] = useState('')
  const [error, setError] = useState('')
  const save = useMutation({
    mutationFn: () => changePassword(current, next),
    onSuccess: onDone,
    onError: (e) => setError(MESSAGES[(e as { code?: string }).code ?? ''] ?? ''),
  })
  return (
    <form
      id={id}
      noValidate
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault()
        if (next.length < 10) return setError(MESSAGES['weak-password']!)
        if (next !== confirm) return setError('Les deux nouveaux mots de passe ne sont pas identiques.')
        setError('')
        save.mutate()
      }}
    >
      {error ? (
        <p role="alert" className="rounded-xl border border-primary/15 bg-primary-soft px-4 py-3 text-sm font-medium text-primary-dark">
          {error}
        </p>
      ) : (
        <MutationFeedback error={save.error} />
      )}
      <TextField label="Mot de passe actuel" type="password" autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} />
      <TextField
        label="Nouveau mot de passe"
        type="password"
        autoComplete="new-password"
        help="10 caractères au moins. Une petite phrase se retient facilement, par exemple : « le phare des Mamelles »."
        value={next}
        onChange={(e) => setNext(e.target.value)}
      />
      <TextField label="Confirmer le nouveau mot de passe" type="password" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} />
      <Button type="submit" loading={save.isPending} className="w-full" icon={<KeyRound className="size-4" aria-hidden />}>
        Enregistrer le mot de passe
      </Button>
    </form>
  )
}

/** Première connexion avec un mot de passe provisoire : écran obligatoire avant l'espace mairie. */
export function ForcedPasswordChange({ name, onDone, onSignOut }: { name: string; onDone: (s: StaffSession | null) => void; onSignOut: () => void }) {
  return (
    <div className="grid min-h-dvh place-items-center bg-[#f5f6f8] px-4 py-10">
      <div className="w-full max-w-md rounded-card bg-white p-6 shadow-sm ring-1 ring-line">
        <span className="grid size-11 place-items-center rounded-xl bg-primary-soft text-primary">
          <KeyRound className="size-5" aria-hidden />
        </span>
        <h1 className="mt-4 font-display text-xl font-bold">Choisissez votre mot de passe</h1>
        <p className="mt-1 mb-5 text-sm leading-6 text-ink-soft">
          Bienvenue {name}. Le mot de passe qui vous a été remis est provisoire : remplacez-le par un mot de passe connu de vous seul.
        </p>
        <PasswordForm id="forced-password" onDone={onDone} />
        <button type="button" onClick={onSignOut} className="mt-4 w-full text-center text-sm text-ink-soft underline underline-offset-4">
          Se déconnecter
        </button>
      </div>
    </div>
  )
}

/** Changement volontaire, depuis le menu. */
export function PasswordPanel({ onClose }: { onClose: () => void }) {
  const [done, setDone] = useState(false)
  return (
    <SlidePanel title="Changer mon mot de passe" onClose={onClose}>
      {done ? (
        <MutationFeedback success="Mot de passe changé. Vos autres sessions ouvertes ont été fermées." />
      ) : (
        <PasswordForm id="change-password" onDone={() => setDone(true)} />
      )}
    </SlidePanel>
  )
}
