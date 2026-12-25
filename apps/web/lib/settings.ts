'use client'

import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { LanguageCode, UserPreferences } from '@saecula/contracts'
import type { AccentKey, ThemeMode } from '@saecula/shared/src/theme/colors'
import { api } from './api'
import { useAuth } from './auth-store'
import { SETTINGS_KEY } from './settings-key'

export const FONT_STEPS = [0.88, 1, 1.14, 1.32]

interface Choices {
  language: LanguageCode
  // The Bible edition; empty lets the backend pick the one of the language.
  translationId: string
  fontScale: number
  mode: ThemeMode
  accent: AccentKey
}

interface Settings extends Choices {
  // Where the Bible was left open. It stays in this browser.
  book: string
  chapter: number
  // change sets some choices and keeps them in the account.
  change: (choices: Partial<Choices>) => void
}

export const useSettings = create<Settings>()(
  persist(
    (set, get) => ({
      language: 'es',
      translationId: '',
      fontScale: 1,
      mode: 'dark',
      accent: 'gold',
      book: 'JHN',
      chapter: 1,
      change: (choices) => {
        set(choices)
        if (!useAuth.getState().token) return
        const { language, translationId, fontScale, mode, accent } = get()
        // The account keeps each group whole.
        const patch: UserPreferences = {
          ...('language' in choices && { language: { code: language } }),
          ...(('translationId' in choices || 'fontScale' in choices) && { reader: { fontScale, translationId } }),
          ...(('mode' in choices || 'accent' in choices) && { theme: { mode, accent } }),
        }
        // It already shows here; the account catches up with the next change.
        api.patch('/api/preferences', patch).catch(() => {})
      },
    }),
    // The server paints the first screen without them, so the browser reads them
    // once that screen is there.
    { name: SETTINGS_KEY, skipHydration: true },
  ),
)

// loadPreferences brings the choices made on the phone or in another browser.
export async function loadPreferences(): Promise<void> {
  const { data } = await api.get<UserPreferences>('/api/preferences')
  useSettings.setState({ ...data.theme, ...data.reader, ...(data.language && { language: data.language.code }) })
}
