import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from 'react'
import { Link, type LinkProps } from 'react-router-dom'
import { LoaderCircle } from 'lucide-react'
import { cn } from './cn'

type Variant = 'primary' | 'secondary' | 'ghost' | 'whatsapp'

const base =
  'inline-flex min-h-12 items-center justify-center gap-2 rounded-full px-6 font-semibold transition-[background-color,color,transform] duration-150 select-none active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-60'
const variants: Record<Variant, string> = {
  primary: 'bg-primary text-white hover:bg-primary-dark active:bg-primary-dark',
  secondary: 'border-2 border-primary bg-surface text-primary hover:bg-primary-soft',
  ghost: 'text-ink hover:bg-surface-alt',
  // Vert WhatsApp foncé (contraste AA avec texte blanc)
  whatsapp: 'bg-success text-white hover:brightness-95',
}

interface Common {
  variant?: Variant
  /** Pleine largeur sur mobile, largeur naturelle à partir de la tablette. */
  block?: boolean
  icon?: ReactNode
  children: ReactNode
}

type ButtonProps = Common & ButtonHTMLAttributes<HTMLButtonElement> & { loading?: boolean }

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = 'primary', block, icon, loading, children, className, disabled, ...rest },
  ref,
) {
  return (
    <button
      ref={ref}
      className={cn(base, variants[variant], block && 'w-full md:w-auto', className)}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...rest}
    >
      {loading ? <LoaderCircle className="size-5 animate-spin" aria-hidden /> : icon}
      {children}
    </button>
  )
})

export function ButtonLink({
  variant = 'primary',
  block,
  icon,
  children,
  className,
  ...rest
}: Common & LinkProps) {
  return (
    <Link className={cn(base, variants[variant], block && 'w-full md:w-auto', className)} {...rest}>
      {icon}
      {children}
    </Link>
  )
}
