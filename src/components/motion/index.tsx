/**
 * Briques d'animation communes (bibliothèque Motion).
 * Mêmes courbes et durées partout pour que l'ensemble paraisse cohérent :
 * apparition 0,45 s, courbe « ease-out » douce, décalage de 60 ms entre éléments d'une liste.
 * Tout est coupé si le téléphone demande de réduire les animations (MotionConfig dans main.tsx).
 */
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { animate, motion, useInView, type Variants } from 'motion/react'

export const EASE = [0.22, 1, 0.36, 1] as const

/** Apparition douce (fondu + légère montée) quand le bloc entre à l'écran. Une seule fois. */
export function Reveal({
  children,
  delay = 0,
  className,
  y = 20,
}: {
  children: ReactNode
  delay?: number
  className?: string
  y?: number
}) {
  return (
    <motion.div
      className={className}
      initial={{ opacity: 0, y }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: '0px 0px -48px 0px' }}
      transition={{ duration: 0.45, ease: EASE, delay }}
    >
      {children}
    </motion.div>
  )
}

const listVariants: Variants = {
  hidden: {},
  show: { transition: { staggerChildren: 0.06 } },
}
const itemVariants: Variants = {
  hidden: { opacity: 0, y: 12 },
  show: { opacity: 1, y: 0, transition: { duration: 0.35, ease: EASE } },
}

/** Liste dont les éléments apparaissent l'un après l'autre. */
export function StaggerList({ children, className, as = 'ul' }: { children: ReactNode; className?: string; as?: 'ul' | 'ol' | 'div' }) {
  const Tag = motion[as]
  return (
    <Tag className={className} variants={listVariants} initial="hidden" whileInView="show" viewport={{ once: true, margin: '0px 0px -32px 0px' }}>
      {children}
    </Tag>
  )
}

export function StaggerItem({ children, className, as = 'li' }: { children: ReactNode; className?: string; as?: 'li' | 'div' }) {
  const Tag = motion[as]
  return (
    <Tag className={className} variants={itemVariants}>
      {children}
    </Tag>
  )
}

/** Nombre qui compte de 0 à sa valeur quand il apparaît (chiffres clés). */
export function CountUp({ value, format = (n) => String(Math.round(n)), className }: { value: number; format?: (n: number) => string; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null)
  const inView = useInView(ref, { once: true })
  const [shown, setShown] = useState(0)
  useEffect(() => {
    if (!inView) return
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return setShown(value)
    const controls = animate(0, value, { duration: 1.1, ease: EASE, onUpdate: setShown })
    return () => controls.stop()
  }, [inView, value])
  return (
    <span ref={ref} className={className}>
      {/* Les lecteurs d'écran lisent directement la valeur finale */}
      <span aria-hidden>{format(shown)}</span>
      <span className="sr-only">{format(value)}</span>
    </span>
  )
}
