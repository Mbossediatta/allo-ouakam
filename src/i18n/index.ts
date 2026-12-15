import i18n, { type BackendModule } from 'i18next'
import { initReactI18next } from 'react-i18next'
import fr from './locales/fr.json'

const KEY = 'ouakam:lang'
const saved = localStorage.getItem(KEY)

// Le français est livré avec l'appli ; le wolof n'est téléchargé que s'il est choisi.
const lazyLocales: BackendModule = {
  type: 'backend',
  init() {},
  read(lng, _ns, callback) {
    if (lng !== 'wo') return callback(null, {})
    import('./locales/wo.json').then(
      (m) => callback(null, m.default),
      (e: Error) => callback(e, null),
    )
  },
}

void i18n
  .use(lazyLocales)
  .use(initReactI18next)
  .init({
    resources: { fr: { translation: fr } },
    partialBundledLanguages: true,
    lng: saved === 'wo' ? 'wo' : 'fr',
    fallbackLng: 'fr',
    supportedLngs: ['fr', 'wo'],
    interpolation: { escapeValue: false },
    react: { useSuspense: true },
  })

// Le choix de langue est mémorisé et appliqué à <html lang>
const apply = (lng: string) => {
  localStorage.setItem(KEY, lng)
  document.documentElement.lang = lng
}
apply(i18n.language)
i18n.on('languageChanged', apply)

export default i18n
