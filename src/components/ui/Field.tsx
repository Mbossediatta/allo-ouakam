import { forwardRef, useId, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react'
import { CircleAlert } from 'lucide-react'
import { cn } from './cn'

interface FieldShell {
  label: string
  help?: ReactNode
  error?: string
  optionalLabel?: string
}

const control =
  'w-full rounded-control border bg-surface px-4 text-base text-ink placeholder:text-ink-soft/80 transition-colors duration-200 focus:border-info focus:outline-none focus-visible:outline-3 focus-visible:outline-info'

function Shell({
  id,
  label,
  help,
  error,
  optionalLabel,
  children,
}: FieldShell & { id: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={id} className="font-medium">
        {label}
        {optionalLabel && <span className="ml-1 font-normal text-ink-soft">({optionalLabel})</span>}
      </label>
      {children}
      {help && !error && (
        <p id={`${id}-help`} className="caption">
          {help}
        </p>
      )}
      {error && (
        <p id={`${id}-error`} role="alert" className="flex items-start gap-2 text-sm font-medium text-primary">
          <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
          {error}
        </p>
      )}
    </div>
  )
}

const describedBy = (id: string, help?: ReactNode, error?: string) =>
  error ? `${id}-error` : help ? `${id}-help` : undefined

export const TextField = forwardRef<HTMLInputElement, FieldShell & InputHTMLAttributes<HTMLInputElement>>(
  function TextField({ label, help, error, optionalLabel, className, id: idProp, ...rest }, ref) {
    const auto = useId()
    const id = idProp ?? auto
    return (
      <Shell id={id} label={label} help={help} error={error} optionalLabel={optionalLabel}>
        <input
          ref={ref}
          id={id}
          className={cn(control, 'h-12', error ? 'border-primary' : 'border-line', className)}
          aria-invalid={!!error || undefined}
          aria-describedby={describedBy(id, help, error)}
          {...rest}
        />
      </Shell>
    )
  },
)

export const TextArea = forwardRef<HTMLTextAreaElement, FieldShell & TextareaHTMLAttributes<HTMLTextAreaElement>>(
  function TextArea({ label, help, error, optionalLabel, className, id: idProp, ...rest }, ref) {
    const auto = useId()
    const id = idProp ?? auto
    return (
      <Shell id={id} label={label} help={help} error={error} optionalLabel={optionalLabel}>
        <textarea
          ref={ref}
          id={id}
          rows={3}
          className={cn(control, 'py-3', error ? 'border-primary' : 'border-line', className)}
          aria-invalid={!!error || undefined}
          aria-describedby={describedBy(id, help, error)}
          {...rest}
        />
      </Shell>
    )
  },
)

export const SelectField = forwardRef<HTMLSelectElement, FieldShell & SelectHTMLAttributes<HTMLSelectElement>>(
  function SelectField({ label, help, error, optionalLabel, className, id: idProp, children, ...rest }, ref) {
    const auto = useId()
    const id = idProp ?? auto
    return (
      <Shell id={id} label={label} help={help} error={error} optionalLabel={optionalLabel}>
        <select
          ref={ref}
          id={id}
          className={cn(control, 'h-12 appearance-none bg-[length:20px] bg-[right_12px_center] bg-no-repeat pr-10', error ? 'border-primary' : 'border-line', className)}
          style={{
            backgroundImage:
              "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%235C5F66' stroke-width='2'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E\")",
          }}
          aria-invalid={!!error || undefined}
          aria-describedby={describedBy(id, help, error)}
          {...rest}
        >
          {children}
        </select>
      </Shell>
    )
  },
)

export const Checkbox = forwardRef<HTMLInputElement, { label: ReactNode; error?: string } & InputHTMLAttributes<HTMLInputElement>>(
  function Checkbox({ label, error, id: idProp, ...rest }, ref) {
    const auto = useId()
    const id = idProp ?? auto
    return (
      <div className="flex flex-col gap-2">
        <label htmlFor={id} className="flex min-h-12 cursor-pointer items-start gap-3 py-2">
          <input
            ref={ref}
            id={id}
            type="checkbox"
            className="mt-0.5 size-6 shrink-0 cursor-pointer accent-primary"
            aria-invalid={!!error || undefined}
            aria-describedby={error ? `${id}-error` : undefined}
            {...rest}
          />
          <span>{label}</span>
        </label>
        {error && (
          <p id={`${id}-error`} role="alert" className="flex items-start gap-2 text-sm font-medium text-primary">
            <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
            {error}
          </p>
        )}
      </div>
    )
  },
)
