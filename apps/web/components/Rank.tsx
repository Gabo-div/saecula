'use client'

import { useTranslation } from 'react-i18next'
import type { Celebration } from '@saecula/contracts'
import { capitalize } from '@saecula/shared/src/lib/text'
import { liturgicalColor } from '@saecula/shared/src/theme/liturgical'

export function ColorDot({ code }: { code: string | undefined }) {
  return <i className="dot" style={{ background: liturgicalColor(code) }} />
}

// Rank says how a celebration is kept: "Solemnidad, fiesta de precepto".
export function Rank({ celebration: c }: { celebration: Celebration }) {
  const { t } = useTranslation()
  const words = [
    c.rank_name,
    c.optional && t('calendar.optional'),
    c.holy_day && t('calendar.holyDay').toLowerCase(),
  ]
  return (
    <p className="rank">
      <ColorDot code={c.colors[0]} />
      {capitalize(words.filter(Boolean).join(', '))}
    </p>
  )
}
