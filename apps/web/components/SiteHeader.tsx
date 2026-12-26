'use client'

import Link from 'next/link'
import { useTranslation } from 'react-i18next'
import { LANGUAGES } from '@/lib/i18n'
import { useSettings } from '@/lib/settings'
import type { LanguageCode } from '@saecula/contracts'
import { PhoenixAvatar } from './Phoenix'

// The top of the pages that are open to everyone.
export function SiteHeader({ children }: { children?: React.ReactNode }) {
  const { t } = useTranslation()
  const { language, change } = useSettings()
  return (
    <header className="site">
      <Link className="name" href="/">
        <PhoenixAvatar size={40} />
        Saecula
      </Link>
      {children}
      <select
        aria-label={t('settings.language')}
        value={language}
        onChange={(e) => change({ language: e.target.value as LanguageCode })}
      >
        {LANGUAGES.map((l) => (
          <option key={l.code} value={l.code}>
            {l.name}
          </option>
        ))}
      </select>
    </header>
  )
}
