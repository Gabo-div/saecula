'use client'

import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { mdiFire } from '@mdi/js'
import { monthGrid, todayLocalISO, weekdayInitials } from '@saecula/shared/src/lib/dates'
import { capitalize } from '@saecula/shared/src/lib/text'
import { Icon, Stepper } from '@/components/ui'
import { MONTH_AND_YEAR, showDate, stepMonth } from '@/lib/dates'
import { useLoad } from '@/lib/hooks'
import { LOCALES } from '@/lib/i18n'
import { useSettings } from '@/lib/settings'
import { fetchActiveDays, useStreak } from '@/lib/streak'

export default function Streak() {
  const { t } = useTranslation()
  const language = useSettings((s) => s.language)
  const { current, best, doneOn } = useStreak()
  const today = todayLocalISO()
  const [month, setMonth] = useState(today.slice(0, 7))
  const [y, m] = month.split('-').map(Number)
  const grid = monthGrid(y, m - 1)
  const { data: active } = useLoad(
    () => fetchActiveDays(`${month}-01`, `${month}-${Math.max(...grid.map((n) => n ?? 0))}`),
    [month, doneOn],
  )

  return (
    <main className="wide streak">
      <section>
        <p className="flame">
          <Icon path={mdiFire} size={120} />
          <b>{current ?? 0}</b>
        </p>
        <h1>{capitalize(t('streak.current'))}</h1>
        <p>
          {capitalize(t('streak.best'))}: <strong>{best}</strong>
        </p>
        <p>{t(doneOn === today ? 'web.streak.dayDone' : 'streak.tagline')}</p>
      </section>
      <section>
        <Stepper
          label={showDate(`${month}-01`, language, MONTH_AND_YEAR)}
          previous={t('web.calendar.previousMonth')}
          next={t('web.calendar.nextMonth')}
          onStep={(by) => setMonth(stepMonth(month, by))}
        />
        <ol className="grid">
          {weekdayInitials(LOCALES[language]).map((name, i) => (
            <li key={`name-${i}`} aria-hidden="true">
              {name}
            </li>
          ))}
          {grid.map((n, i) => {
            if (n === null) return <li key={i} aria-hidden="true" />
            const iso = `${month}-${String(n).padStart(2, '0')}`
            const done = active?.has(iso)
            return (
              <li key={i} className={[done && 'done', iso === today && 'today-cell'].filter(Boolean).join(' ')}>
                {done && <Icon path={mdiFire} size={30} />}
                <span>{n}</span>
              </li>
            )
          })}
        </ol>
      </section>
    </main>
  )
}
