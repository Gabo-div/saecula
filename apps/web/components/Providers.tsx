'use client'

import { useEffect, type ReactNode } from 'react'
import i18n from '@/lib/i18n'
import { useSettings } from '@/lib/settings'
import { SETTINGS_KEY } from '@/lib/settings-key'

// Providers puts the choices of whoever is here in the page: its language and colours.
export function Providers({ children }: { children: ReactNode }) {
  useEffect(() => {
    const apply = ({ language, mode, accent }: ReturnType<typeof useSettings.getState>) => {
      const page = document.documentElement
      page.lang = language
      page.dataset.mode = mode
      page.dataset.accent = accent
      if (i18n.language !== language) void i18n.changeLanguage(language)
    }
    const stop = useSettings.subscribe(apply)
    const chosen = localStorage.getItem(SETTINGS_KEY) !== null
    void useSettings.persist.rehydrate()
    if (!chosen && !navigator.language.startsWith('es')) useSettings.setState({ language: 'en' })
    return stop
  }, [])
  return children
}
