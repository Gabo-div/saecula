import 'i18next'
import type { Translations } from '@saecula/shared/src/i18n/en'
import type { WebTexts } from '@/lib/texts'

declare module 'i18next' {
  interface CustomTypeOptions {
    defaultNS: 'translation'
    resources: { translation: Translations & { web: WebTexts } }
  }
}
