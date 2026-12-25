'use client'

import Link from 'next/link'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { mdiChevronLeft } from '@mdi/js'
import type { LanguageCode } from '@saecula/contracts'
import { PRAYERS } from '@saecula/contracts/src/prayers'
import { Icon, Segmented } from '@/components/ui'
import { LANGUAGES } from '@/lib/i18n'
import { useSettings } from '@/lib/settings'

export default function PrayerText({ id }: { id: string }) {
  const { t } = useTranslation()
  const language = useSettings((s) => s.language)
  const [chosen, setLang] = useState<LanguageCode | null>(null)
  const lang = chosen ?? language
  const prayer = PRAYERS.find((p) => p.id === id)!
  return (
    <main className="wide prayer">
      <Link className="back" href="/oracion">
        <Icon path={mdiChevronLeft} />
        {t('home.prayers')}
      </Link>
      <h1>{prayer.title[lang]}</h1>
      <Segmented
        label={t('prayers.language')}
        options={LANGUAGES.map((l) => ({ value: l.code, label: l.name }))}
        value={lang}
        onChange={setLang}
      />
      <p className="serif" lang={lang}>
        {prayer.text[lang]}
      </p>
    </main>
  )
}
