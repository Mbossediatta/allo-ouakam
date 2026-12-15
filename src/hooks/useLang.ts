import { useTranslation } from 'react-i18next'
import type { Lang, Localized } from '@/data/types'

/** Langue courante + helper pour les contenus bilingues venant des données. */
export function useLang() {
  const { i18n } = useTranslation()
  const lang = (i18n.resolvedLanguage === 'wo' ? 'wo' : 'fr') as Lang
  const l = (v: Localized) => v[lang] || v.fr
  return { lang, l }
}
