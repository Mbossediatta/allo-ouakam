import { useMemo, useState, type ChangeEvent } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { AnimatePresence } from 'motion/react'
import { Download, MapPin, Pencil, Plus, Upload } from 'lucide-react'
import { adminApi, normalizeQuartierName } from '@/data/api'
import { useQuartiers } from '@/data/queries'
import type { Quartier, QuartierInput } from '@/data/types'
import { parseQuartierCsv, type QuartierCsvRow } from '@/lib/quartierCsv'
import { Button, ErrorState, Skeleton, TextField } from '@/components/ui'
import { AdminTitle, MutationFeedback } from './shared'
import { SlidePanel } from './SlidePanel'

const latitudeSchema = z.string().trim().refine(
  (value) => !value || (Number.isFinite(Number(value)) && Number(value) >= -90 && Number(value) <= 90),
  'Latitude entre -90 et 90.',
)
const longitudeSchema = z.string().trim().refine(
  (value) => !value || (Number.isFinite(Number(value)) && Number(value) >= -180 && Number(value) <= 180),
  'Longitude entre -180 et 180.',
)
const quartierSchema = z
  .object({
    name: z.string().trim().min(2, 'Saisissez le nom du quartier.').max(80, '80 caractères maximum.'),
    chiefName: z.string().trim().min(2, 'Saisissez le nom du chef de quartier.').max(80, '80 caractères maximum.'),
    lat: latitudeSchema,
    lng: longitudeSchema,
    population: z.string().trim().refine((v) => !v || /^\d{1,8}$/.test(v), 'Nombre d’habitants entier.'),
  })
  .refine((values) => Boolean(values.lat) === Boolean(values.lng), {
    message: 'Renseignez les deux coordonnées ou laissez-les vides.',
    path: ['lng'],
  })
type QuartierValues = z.infer<typeof quartierSchema>
type ImportRequest = {
  rows: QuartierInput[]
  duplicateCount: number
  invalidCount: number
}

const plural = (count: number, singular: string, pluralForm: string) =>
  `${count} ${count === 1 ? singular : pluralForm}`

export default function QuartiersAdmin() {
  const quartiers = useQuartiers()
  const queryClient = useQueryClient()
  const [adding, setAdding] = useState(false)
  const [editing, setEditing] = useState<Quartier | null>(null)
  const [importing, setImporting] = useState(false)
  const [success, setSuccess] = useState('')

  const save = useMutation({
    mutationFn: (input: QuartierValues & { id?: string }) => {
      const quartier = {
        name: input.name,
        chiefName: input.chiefName,
        lat: input.lat ? Number(input.lat) : undefined,
        lng: input.lng ? Number(input.lng) : undefined,
        population: input.population ? Number(input.population) : undefined,
      }
      return input.id
        ? adminApi.updateQuartier({ ...quartier, id: input.id })
        : adminApi.addQuartier(quartier)
    },
    onMutate: () => setSuccess(''),
    onSuccess: async (_result, input) => {
      await queryClient.invalidateQueries()
      setSuccess(input.id ? 'Les informations du quartier ont été mises à jour.' : 'Le quartier a été ajouté.')
      setAdding(false)
      setEditing(null)
    },
  })

  const importCsv = useMutation({
    mutationFn: (request: ImportRequest) => adminApi.importQuartiers(request.rows),
    onMutate: () => setSuccess(''),
    onSuccess: async (result, request) => {
      await queryClient.invalidateQueries()
      const duplicates = request.duplicateCount + result.duplicates.length
      const parts = [
        plural(result.imported.length, 'quartier ajouté', 'quartiers ajoutés'),
        plural(duplicates, 'doublon ignoré', 'doublons ignorés'),
      ]
      if (request.invalidCount > 0) {
        parts.push(plural(request.invalidCount, 'ligne invalide laissée de côté', 'lignes invalides laissées de côté'))
      }
      setSuccess(`Import terminé : ${parts.join(' · ')}.`)
      setImporting(false)
    },
  })

  if (quartiers.isError) return <ErrorState onRetry={() => void quartiers.refetch()} />

  return (
    <div className="flex flex-col gap-4">
      <AdminTitle
        title="Quartiers et chefs de quartier"
        intro="Gérez les quartiers et leurs responsables. Les quartiers enregistrés alimentent les sélecteurs du portail et de l’espace mairie."
      >
        <Button
          variant="secondary"
          onClick={() => {
            setSuccess('')
            setImporting(true)
          }}
          icon={<Upload className="size-4" aria-hidden />}
          className="min-h-10 px-4 text-sm"
        >
          Importer un CSV
        </Button>
        <Button
          onClick={() => {
            setSuccess('')
            setAdding(true)
          }}
          icon={<Plus className="size-4" aria-hidden />}
          className="min-h-10 px-4 text-sm"
        >
          Ajouter un quartier
        </Button>
      </AdminTitle>

      <MutationFeedback error={save.error} success={success} />

      {quartiers.isPending ? (
        <Skeleton className="h-80 rounded-2xl" />
      ) : (
        <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {quartiers.data.map((quartier) => (
            <li key={quartier.id} className="flex min-w-0 items-start gap-3 rounded-2xl bg-white p-4 ring-1 ring-line/80 shadow-sm">
              <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary-soft text-primary">
                <MapPin className="size-5" aria-hidden />
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold">{quartier.name}</p>
                <p className="mt-1 truncate text-sm text-ink-soft">
                  Chef de quartier : {quartier.chiefName || 'à renseigner'}
                </p>
                <p className="mt-1 text-xs text-ink-soft">
                  {quartier.lat !== undefined && quartier.lng !== undefined
                    ? `Coordonnées : ${quartier.lat.toFixed(4)}, ${quartier.lng.toFixed(4)}`
                    : 'Coordonnées cartographiques non renseignées'}
                </p>
                <p className="mt-1 text-xs text-ink-soft">
                  {quartier.population !== undefined
                    ? `${quartier.population.toLocaleString('fr-FR')} habitants`
                    : 'Population non renseignée'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setSuccess('')
                  setEditing(quartier)
                }}
                className="grid size-9 shrink-0 place-items-center rounded-xl text-ink-soft transition-colors hover:bg-primary-soft hover:text-primary"
                aria-label={`Modifier le quartier ${quartier.name}`}
              >
                <Pencil className="size-4" aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      )}

      <p className="rounded-2xl border border-info/15 bg-info/5 p-4 text-sm leading-6 text-ink">
        Les coordonnées sont facultatives. Elles permettent de placer le quartier sur les cartes et d’associer les signalements géolocalisés.
        Sans coordonnées, le quartier reste disponible dans les formulaires.
      </p>

      <AnimatePresence>
        {importing && (
          <QuartierImportPanel
            key="import"
            existingQuartiers={quartiers.data ?? []}
            pending={importCsv.isPending}
            error={importCsv.error}
            onClose={() => setImporting(false)}
            onImport={(request) => importCsv.mutate(request)}
          />
        )}
        {(adding || editing) && (
          <QuartierPanel
            key={editing?.id ?? 'new'}
            quartier={editing}
            existingQuartiers={quartiers.data ?? []}
            pending={save.isPending}
            error={save.error}
            onClose={() => {
              setAdding(false)
              setEditing(null)
            }}
            onSubmit={(values) => save.mutate({ ...values, id: editing?.id })}
          />
        )}
      </AnimatePresence>
    </div>
  )
}

type ImportPreviewRow = QuartierInput & {
  line: number
  status: 'ready' | 'duplicate' | 'invalid'
  issue?: string
}

function parseCsvCoordinate(value: string) {
  const normalized = value.replace(',', '.')
  if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(normalized)) return Number.NaN
  return Number(normalized)
}

function validateCsvRows(rows: QuartierCsvRow[], existingQuartiers: Quartier[]): ImportPreviewRow[] {
  const seen = new Set(existingQuartiers.map((quartier) => normalizeQuartierName(quartier.name)))

  return rows.map((row) => {
    const name = row.name.trim()
    const chiefName = row.chiefName.trim()
    const errors: string[] = []
    let lat: number | undefined
    let lng: number | undefined

    if (name.length < 2) errors.push('Nom du quartier manquant ou trop court.')
    else if (name.length > 80) errors.push('Nom du quartier : 80 caractères maximum.')
    if (chiefName.length < 2) errors.push('Nom du chef manquant ou trop court.')
    else if (chiefName.length > 80) errors.push('Nom du chef : 80 caractères maximum.')

    const hasLatitude = Boolean(row.latitude)
    const hasLongitude = Boolean(row.longitude)
    if (hasLatitude !== hasLongitude) {
      errors.push('Renseignez les deux coordonnées ou laissez-les vides.')
    } else if (hasLatitude && hasLongitude) {
      lat = parseCsvCoordinate(row.latitude)
      lng = parseCsvCoordinate(row.longitude)
      if (!Number.isFinite(lat) || lat < -90 || lat > 90) errors.push('Latitude invalide (−90 à 90).')
      if (!Number.isFinite(lng) || lng < -180 || lng > 180) errors.push('Longitude invalide (−180 à 180).')
    }

    if (errors.length > 0) {
      return { line: row.line, name, chiefName, lat, lng, status: 'invalid', issue: errors.join(' ') }
    }

    const normalizedName = normalizeQuartierName(name)
    if (seen.has(normalizedName)) {
      return { line: row.line, name, chiefName, lat, lng, status: 'duplicate', issue: 'Quartier déjà présent ; ligne ignorée.' }
    }

    seen.add(normalizedName)
    return { line: row.line, name, chiefName, lat, lng, status: 'ready' }
  })
}

function downloadQuartierCsvTemplate() {
  const blob = new Blob(['\uFEFFquartier;chef;latitude;longitude\r\n'], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = 'modele-quartiers.csv'
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 0)
}

function QuartierImportPanel({
  existingQuartiers,
  pending,
  error,
  onClose,
  onImport,
}: {
  existingQuartiers: Quartier[]
  pending: boolean
  error: unknown
  onClose: () => void
  onImport: (request: ImportRequest) => void
}) {
  const [fileName, setFileName] = useState('')
  const [csvRows, setCsvRows] = useState<QuartierCsvRow[] | null>(null)
  const [readError, setReadError] = useState('')
  const [reading, setReading] = useState(false)
  const preview = useMemo(
    () => (csvRows ? validateCsvRows(csvRows, existingQuartiers) : []),
    [csvRows, existingQuartiers],
  )
  const readyRows = preview.filter((row) => row.status === 'ready')
  const duplicateCount = preview.filter((row) => row.status === 'duplicate').length
  const invalidCount = preview.filter((row) => row.status === 'invalid').length

  const handleFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return

    setCsvRows(null)
    setReadError('')
    setFileName(file.name)
    if (!file.name.toLocaleLowerCase('fr').endsWith('.csv')) {
      setReadError('Sélectionnez un fichier .csv.')
      return
    }
    if (file.size > 2 * 1024 * 1024) {
      setReadError('Le fichier dépasse la limite de 2 Mo.')
      return
    }

    setReading(true)
    try {
      setCsvRows(parseQuartierCsv(await file.text()))
    } catch (caught) {
      setReadError(caught instanceof Error ? caught.message : 'Impossible de lire ce fichier CSV.')
    } finally {
      setReading(false)
    }
  }

  const submit = () => {
    onImport({
      rows: readyRows.map(({ line: _line, status: _status, issue: _issue, ...quartier }) => quartier),
      duplicateCount,
      invalidCount,
    })
  }

  return (
    <SlidePanel
      title="Importer des quartiers CSV"
      onClose={onClose}
      footer={
        <Button
          onClick={submit}
          loading={pending}
          disabled={reading || readyRows.length === 0}
          className="w-full"
        >
          Importer {plural(readyRows.length, 'quartier', 'quartiers')}
        </Button>
      }
    >
      <div className="flex flex-col gap-4">
        <p className="text-sm leading-6 text-ink-soft">
          Importez un fichier CSV encodé en UTF-8. Les séparateurs virgule et point-virgule sont acceptés.
          Le fichier est lu dans ce navigateur et n’est pas envoyé.
        </p>
        <Button
          type="button"
          variant="secondary"
          onClick={downloadQuartierCsvTemplate}
          icon={<Download className="size-4" aria-hidden />}
          className="min-h-10 self-start px-4 text-sm"
        >
          Télécharger le modèle CSV
        </Button>
        <p className="rounded-xl bg-surface-alt p-3 text-xs leading-5 text-ink-soft">
          Colonnes : <strong>quartier</strong>, <strong>chef</strong>, <strong>latitude</strong> et <strong>longitude</strong>
          {' '}(coordonnées facultatives, mais à fournir ensemble). Exemple : <code>Nouveau quartier;Nom du chef;14.72;-17.49</code>.
        </p>
        <label htmlFor="quartier-csv-file" className="text-sm font-semibold text-ink">
          Fichier CSV
        </label>
        <input
          id="quartier-csv-file"
          type="file"
          accept=".csv,text/csv"
          onChange={handleFileChange}
          className="block w-full rounded-xl border border-line bg-white p-3 text-sm text-ink file:mr-3 file:rounded-lg file:border-0 file:bg-primary-soft file:px-3 file:py-2 file:font-semibold file:text-primary"
        />
        {fileName && <p className="break-all text-xs text-ink-soft">{fileName}</p>}
        {reading && <p role="status" className="text-sm text-ink-soft">Lecture du fichier…</p>}
        {readError && <p role="alert" className="rounded-xl bg-danger/5 p-3 text-sm text-danger">{readError}</p>}
        <MutationFeedback error={error} />

        {csvRows && (
          <>
            <p className="text-sm font-semibold text-ink" role="status">
              {plural(readyRows.length, 'quartier prêt', 'quartiers prêts')} ·{' '}
              {plural(duplicateCount, 'doublon ignoré', 'doublons ignorés')} ·{' '}
              {plural(invalidCount, 'ligne invalide', 'lignes invalides')}
            </p>
            <div className="overflow-x-auto rounded-xl border border-line">
              <table className="w-full min-w-[30rem] text-left text-xs">
                <thead className="bg-surface-alt text-ink-soft">
                  <tr>
                    <th scope="col" className="px-3 py-2">Ligne</th>
                    <th scope="col" className="px-3 py-2">Quartier / chef</th>
                    <th scope="col" className="px-3 py-2">Résultat</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {preview.slice(0, 30).map((row) => (
                    <tr key={row.line}>
                      <td className="px-3 py-2 align-top">{row.line}</td>
                      <td className="max-w-40 break-words px-3 py-2 align-top">
                        <span className="font-semibold">{row.name || '—'}</span>
                        <span className="block text-ink-soft">{row.chiefName || '—'}</span>
                      </td>
                      <td className={`max-w-56 break-words px-3 py-2 align-top ${
                        row.status === 'ready' ? 'text-success' : row.status === 'duplicate' ? 'text-warning' : 'text-danger'
                      }`}>
                        {row.issue ?? 'Prêt à importer'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {preview.length > 30 && (
              <p className="text-xs text-ink-soft">Aperçu des 30 premières lignes sur {preview.length}. Toutes les lignes valides seront traitées.</p>
            )}
          </>
        )}
      </div>
    </SlidePanel>
  )
}

function QuartierPanel({
  quartier,
  existingQuartiers,
  pending,
  error,
  onClose,
  onSubmit,
}: {
  quartier: Quartier | null
  existingQuartiers: Quartier[]
  pending: boolean
  error: unknown
  onClose: () => void
  onSubmit: (values: QuartierValues) => void
}) {
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<QuartierValues>({
    resolver: zodResolver(quartierSchema),
    defaultValues: {
      name: quartier?.name ?? '',
      chiefName: quartier?.chiefName ?? '',
      lat: quartier?.lat === undefined ? '' : String(quartier.lat),
      lng: quartier?.lng === undefined ? '' : String(quartier.lng),
      population: quartier?.population === undefined ? '' : String(quartier.population),
    },
  })

  const submit = (values: QuartierValues) => {
    const normalized = normalizeQuartierName(values.name)
    if (existingQuartiers.some((item) => item.id !== quartier?.id && normalizeQuartierName(item.name) === normalized)) {
      setError('name', { type: 'validate', message: 'Un quartier porte déjà ce nom.' })
      return
    }
    onSubmit(values)
  }

  return (
    <SlidePanel
      title={quartier ? 'Modifier le quartier' : 'Ajouter un quartier'}
      onClose={onClose}
      footer={
        <Button form="quartier-form" type="submit" loading={pending} className="w-full">
          {quartier ? 'Enregistrer les modifications' : 'Ajouter le quartier'}
        </Button>
      }
    >
      <form id="quartier-form" noValidate onSubmit={handleSubmit(submit)} className="flex flex-col gap-4">
        <MutationFeedback error={error} />
        <TextField label="Nom du quartier" autoComplete="off" error={errors.name?.message} {...register('name')} />
        <TextField label="Nom complet du chef de quartier" autoComplete="name" error={errors.chiefName?.message} {...register('chiefName')} />
        <TextField
          label="Nombre d’habitants"
          type="number"
          inputMode="numeric"
          min={0}
          placeholder="Ex. : 11800"
          optionalLabel="facultatif"
          error={errors.population?.message}
          {...register('population')}
        />
        <div className="grid grid-cols-2 gap-3">
          <TextField
            label="Latitude"
            type="number"
            inputMode="decimal"
            step="any"
            placeholder="14.7225"
            optionalLabel="facultative"
            error={errors.lat?.message}
            {...register('lat')}
          />
          <TextField
            label="Longitude"
            type="number"
            inputMode="decimal"
            step="any"
            placeholder="-17.4915"
            optionalLabel="facultative"
            error={errors.lng?.message}
            {...register('lng')}
          />
        </div>
        <p className="rounded-xl bg-surface-alt p-3 text-sm leading-6 text-ink-soft">
          Les coordonnées servent aux cartes et au rapprochement avec les signalements géolocalisés. Laissez les deux champs vides si elles ne sont pas disponibles.
        </p>
      </form>
    </SlidePanel>
  )
}
