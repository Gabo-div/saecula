import i18n from 'i18next'
import { initReactI18next } from 'react-i18next'
import type { LanguageCode } from '@saecula/contracts'
import en from '@saecula/shared/src/i18n/en'
import es from '@saecula/shared/src/i18n/es'
import la from '@saecula/shared/src/i18n/la'
import { WEB_TEXTS } from './texts'

export const LANGUAGES: { code: LanguageCode; name: string }[] = [
  { code: 'es', name: 'Español' },
  { code: 'en', name: 'English' },
  { code: 'la', name: 'Latina' },
]

export const LOCALES: Record<LanguageCode, string> = { en: 'en-US', es: 'es-ES', la: 'la' }

void i18n.use(initReactI18next).init({
  resources: {
    es: { translation: { ...es, web: WEB_TEXTS.es } },
    en: { translation: { ...en, web: WEB_TEXTS.en } },
    la: { translation: { ...la, web: WEB_TEXTS.la } },
  },
  // The language of the first screen, which comes from the server.
  lng: 'es',
  fallbackLng: 'en',
  // React already escapes what it shows.
  interpolation: { escapeValue: false },
})

export default i18n
