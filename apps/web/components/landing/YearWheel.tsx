'use client'

import { useTranslation } from 'react-i18next'
import { liturgicalColor } from '@saecula/shared/src/theme/liturgical'
import { showDate } from '@/lib/dates'
import { liturgicalYear, type Moment, type Season } from '@/lib/liturgical-year'
import { useSettings } from '@/lib/settings'
import { ColorDot } from '../Rank'

const SEASON_COLORS: Record<Season, string> = {
  advent: 'PURPLE',
  christmas: 'WHITE',
  ordinary: 'GREEN',
  lent: 'PURPLE',
  triduum: 'RED',
  easter: 'WHITE',
}
const MOMENT_COLORS: Record<Moment, string> = {
  advent: 'PURPLE',
  christmas: 'WHITE',
  ash: 'PURPLE',
  easter: 'WHITE',
  pentecost: 'RED',
}
const DAY = { day: 'numeric', month: 'long' } as const

export function YearWheel({ today }: { today: string }) {
  const { t } = useTranslation()
  const language = useSettings((s) => s.language)
  const { spans, length, day, season, until } = liturgicalYear(today)
  return (
    <div className="wheel">
      <svg viewBox="0 0 400 400" aria-hidden="true">
        <circle className="rim" cx="200" cy="200" r="180" />
        {spans.map((span) => (
          <circle
            key={span.start}
            cx="200"
            cy="200"
            r="180"
            pathLength={length}
            strokeDasharray={`${span.days - 1} ${length - span.days + 1}`}
            strokeDashoffset={-span.start - 0.5}
            stroke={liturgicalColor(SEASON_COLORS[span.season])}
            transform="rotate(-90 200 200)"
          />
        ))}
        <circle className="now" cx="200" cy="20" r="17" transform={`rotate(${((day + 0.5) / length) * 360} 200 200)`} />
      </svg>
      <p>
        <span>{showDate(today, language, DAY)}</span>
        <strong>{t(`web.landing.seasons.${season}`)}</strong>
        <span>{t('web.landing.until', { date: showDate(until, language, DAY) })}</span>
      </p>
    </div>
  )
}

export function NextDates({ today }: { today: string }) {
  const { t } = useTranslation()
  const language = useSettings((s) => s.language)
  return (
    <ul>
      {liturgicalYear(today).next.map(({ moment, date }) => (
        <li key={date}>
          <ColorDot code={MOMENT_COLORS[moment]} />
          <strong>{t(`web.landing.moments.${moment}`)}</strong>
          <span>{showDate(date, language, DAY)}</span>
        </li>
      ))}
    </ul>
  )
}
