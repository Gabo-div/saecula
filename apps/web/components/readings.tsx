'use client'

import { Fragment } from 'react'
import { useTranslation } from 'react-i18next'
import type { Reading } from '@saecula/contracts'
import { follows } from '@saecula/shared/src/lib/verseRange'
import { verseLines } from '@saecula/shared/src/lib/verseText'

export function useReadingName() {
  const { t } = useTranslation()
  return (r: Reading) => {
    const name = t(`calendar.readingTypes.${r.type}` as never, { defaultValue: r.type.replace(/_/g, ' ') }) as string
    return r.alternative ? `${t('calendar.alternative')}: ${name}` : name
  }
}

const labelOf = (v: Reading['verses'][number]) => v.label ?? String(v.number)

export function Readings({ readings }: { readings: Reading[] }) {
  const name = useReadingName()
  return readings.map((r, i) => (
    <section className="reading" key={i}>
      <header>
        <h3>{r.reference}</h3>
        <span>{name(r)}</span>
      </header>
      {r.verses.map((v, n) => {
        const before = r.verses[n - 1]
        const skipped = before?.chapter === v.chapter && !follows(labelOf(before), labelOf(v))
        return (
          <Fragment key={v.entity_id}>
            {skipped && <p className="quiet">(…)</p>}
            <p className="serif">{v.text ? verseLines(v.text) : '—'}</p>
          </Fragment>
        )
      })}
    </section>
  ))
}
