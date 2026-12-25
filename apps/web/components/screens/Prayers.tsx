'use client'

import Link from 'next/link'
import { useTranslation } from 'react-i18next'
import { PRAYERS } from '@saecula/contracts/src/prayers'
import { GUIDED } from '@saecula/shared/src/data/guided'
import { pick } from '@saecula/shared/src/lib/guidedSteps'
import { PRAYER_ART } from '@/lib/art'
import { useSettings } from '@/lib/settings'

export default function Prayers() {
  const { t } = useTranslation()
  const language = useSettings((s) => s.language)
  return (
    <main className="wide prayers">
      <h1>{t('home.prayers')}</h1>
      <nav className="polyptych" aria-label={t('prayers.guided')}>
        {GUIDED.map((g) => (
          <Link key={g.id} href={`/oracion/${g.id}`}>
            <img src={PRAYER_ART[g.id]} alt="" />
            <span>
              <strong>{pick(g.title, language)}</strong>
              {pick(g.subtitle, language)}
            </span>
          </Link>
        ))}
      </nav>
      <h2>{t('prayers.individual')}</h2>
      <ul className="columns">
        {PRAYERS.map((p) => (
          <li key={p.id}>
            <Link href={`/oracion/${p.id}`} prefetch={false}>
              {p.title[language]}
              {language !== 'la' && <i lang="la">{p.title.la}</i>}
            </Link>
          </li>
        ))}
      </ul>
    </main>
  )
}
