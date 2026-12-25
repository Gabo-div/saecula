'use client'

import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { PRAYERS } from '@saecula/contracts/src/prayers'
import { mysterySetFor } from '@saecula/shared/src/data/guided'
import { pick } from '@saecula/shared/src/lib/guidedSteps'
import { useSettings } from '@/lib/settings'

const BEADS = 10
const HAIL_MARY = PRAYERS.find((p) => p.id === 'hail-mary')!
const GLORY_BE = PRAYERS.find((p) => p.id === 'glory-be')!

// One decade of the Rosary, with the mystery of the day.
export function Decade({ today }: { today: string | null }) {
  const { t } = useTranslation()
  const language = useSettings((s) => s.language)
  const [bead, setBead] = useState(1)
  const finished = bead > BEADS
  const set = today && mysterySetFor(new Date(`${today}T12:00:00`))
  return (
    <div className="decade">
      <h3>{set && pick(set.mysteries[0].title, language)}</h3>
      <p className="quiet">{set && pick(set.name, language)}</p>
      <div className="beads" aria-hidden="true">
        {Array.from({ length: BEADS }, (_, i) => (
          <i key={i} className={i < bead ? 'on' : undefined} />
        ))}
      </div>
      <p className="serif" lang={language} aria-live="polite">
        {pick((finished ? GLORY_BE : HAIL_MARY).text, language)}
      </p>
      <button type="button" className="pill main" onClick={() => setBead(finished ? 1 : bead + 1)}>
        {finished ? t('prayers.again') : t('web.landing.nextBead')}
      </button>
    </div>
  )
}
