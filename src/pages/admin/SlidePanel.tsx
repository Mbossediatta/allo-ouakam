import { useEffect, type ReactNode } from 'react'
import { motion } from 'motion/react'
import { X } from 'lucide-react'
import { EASE } from '@/components/motion'

/** Panneau latéral (formulaires de l'espace mairie). À placer dans un <AnimatePresence>. */
export function SlidePanel({ title, onClose, children, footer }: { title: string; onClose: () => void; children: ReactNode; footer?: ReactNode }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])
  return (
    <>
      <motion.div className="fixed inset-0 z-40 bg-night/40 backdrop-blur-[2px]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.18 }} onClick={onClose} />
      <motion.aside
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="fixed inset-y-0 right-0 z-50 flex w-full max-w-lg flex-col bg-white shadow-float"
        initial={{ x: '100%' }}
        animate={{ x: 0 }}
        exit={{ x: '100%' }}
        transition={{ duration: 0.2, ease: EASE }}
      >
        <header className="flex items-center justify-between border-b border-line/80 px-5 py-3">
          <h2 className="font-display text-lg font-bold">{title}</h2>
          <button type="button" onClick={onClose} className="grid size-10 place-items-center rounded-xl text-ink-soft transition-colors duration-150 hover:bg-surface-alt hover:text-ink" aria-label="Fermer">
            <X className="size-5" aria-hidden />
          </button>
        </header>
        <div className="flex flex-1 flex-col gap-4 overflow-y-auto px-5 py-4">{children}</div>
        {footer && <footer className="border-t border-line/80 bg-surface-alt/70 px-5 py-3">{footer}</footer>}
      </motion.aside>
    </>
  )
}
