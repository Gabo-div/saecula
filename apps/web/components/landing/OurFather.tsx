'use client'

import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { PARAGRAPHS, prayerLines, SUMMARIES } from '@/lib/our-father'
import { useSettings } from '@/lib/settings'

const DAILY_BREAD = 4

// What reading in Saecula is like, with a text everyone knows by heart.
export function OurFather() {
  const { t } = useTranslation()
  const language = useSettings((s) => s.language)
  const [open, setOpen] = useState(DAILY_BREAD)
  const { lines, amen } = prayerLines(language)
  return (
    <div className="prayer serif" lang={language}>
      <ul>
        {lines.map((line, i) => (
          <li key={i}>
            <button
              type="button"
              aria-expanded={i === open}
              onClick={({ currentTarget }) => {
                setOpen(i)
                // On a narrow page the answer that closes above pulls this line up.
                requestAnimationFrame(() => currentTarget.scrollIntoView({ block: 'nearest' }))
              }}
            >
              <span>{line}</span>
            </button>
            {i === open && (
              <div className="said">
                <p>{SUMMARIES[language][i]}</p>
                <p className="from">
                  <strong>CCC {PARAGRAPHS[i].number}</strong>
                  <span>
                    {t('web.landing.matthew')} {PARAGRAPHS[i].verse}
                  </span>
                </p>
              </div>
            )}
          </li>
        ))}
      </ul>
      <p>{amen}</p>
    </div>
  )
}
