'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { Celebration } from '@saecula/contracts'
import { feastsIn, saintsIn, seasonsIn, type MonthDay } from '@saecula/shared/src/lib/calendarMonth'
import { monthGrid, todayLocalISO, weekdayInitials } from '@saecula/shared/src/lib/dates'
import { capitalize } from '@saecula/shared/src/lib/text'
import { ColorDot, Rank } from '@/components/Rank'
import { Readings } from '@/components/readings'
import { Problem, Segmented, Spinner, Stepper } from '@/components/ui'
import { DAY_AND_MONTH, MONTH_AND_YEAR, SHORT_DAY, showDate, stepMonth } from '@/lib/dates'
import { useLoad } from '@/lib/hooks'
import { LOCALES } from '@/lib/i18n'
import { fetchCalendarYear, fetchReadings, fetchSaintIds } from '@/lib/library'
import { useSettings } from '@/lib/settings'
import { useStreak } from '@/lib/streak'
import { titleSize } from './Today'

export default function Calendar({ date }: { date?: string }) {
  const { t } = useTranslation()
  const language = useSettings((s) => s.language)
  const day = date ?? todayLocalISO()
  const [month, setMonth] = useState(day.slice(0, 7))
  useEffect(() => setMonth(day.slice(0, 7)), [day])
  const [list, setList] = useState<'feasts' | 'saints'>('feasts')

  const year = useLoad(() => fetchCalendarYear(Number(month.slice(0, 4))), [month.slice(0, 4), language])
  const days = year.data?.days ?? {}
  // The calendar can be turned to another year while this day stays open.
  const open = useLoad(() => fetchCalendarYear(Number(day.slice(0, 4))), [day.slice(0, 4), language])
  const saintIds = useLoad(fetchSaintIds, []).data?.romcal_ids ?? []

  const [y, m] = month.split('-').map(Number)
  const entries = list === 'feasts' ? feastsIn(days, month) : saintsIn(days, month)

  return (
    <main className="calendar">
      <section className="month">
        <Stepper
          label={showDate(`${month}-01`, language, MONTH_AND_YEAR)}
          previous={t('web.calendar.previousMonth')}
          next={t('web.calendar.nextMonth')}
          onStep={(by) => setMonth(stepMonth(month, by))}
        />
        <div className="grid">
          {weekdayInitials(LOCALES[language]).map((name, i) => (
            <span key={i}>{name}</span>
          ))}
          {monthGrid(y, m - 1).map((n, i) => {
            if (n === null) return <i key={i} />
            const iso = `${month}-${String(n).padStart(2, '0')}`
            const main = days[iso]?.[0]
            return (
              <Link
                key={i}
                href={`/calendario?d=${iso}`}
                prefetch={false}
                className={iso === todayLocalISO() ? 'today-cell' : undefined}
                aria-current={iso === day ? 'date' : undefined}
                aria-label={[showDate(iso, language, DAY_AND_MONTH), main?.name].filter(Boolean).join(', ')}
              >
                {n}
                {main && <ColorDot code={main.colors[0]} />}
              </Link>
            )
          })}
        </div>

        {year.error ? (
          <Problem text={t('calendar.calendarLoadError')} again={year.again} />
        ) : (
          <>
            <ul className="seasons">
              {seasonsIn(days, month).map((s) => (
                <li key={s.start}>
                  <ColorDot code={s.color} />
                  <strong>{s.name}</strong>
                  <span>
                    {showDate(s.start, language, SHORT_DAY)} – {showDate(s.end, language, SHORT_DAY)}
                  </span>
                </li>
              ))}
            </ul>
            <Segmented
              label={t('web.calendar.month')}
              options={[
                { value: 'feasts', label: t('calendar.solemnitiesAndFeasts') },
                { value: 'saints', label: t('calendar.saints') },
              ]}
              value={list}
              onChange={setList}
            />
            <MonthList entries={entries} empty={t(list === 'feasts' ? 'calendar.celebrationsEmpty' : 'calendar.saintsEmpty')} />
          </>
        )}
      </section>

      <section className="day">
        <DayHeading date={day} celebrations={open.data?.days[day] ?? []} saintIds={saintIds} />
        <DayReadings date={day} />
      </section>
    </main>
  )
}

function MonthList({ entries, empty }: { entries: MonthDay[]; empty: string }) {
  return (
    <ul className="month-list">
      {entries.length === 0 && <li className="quiet">{empty}</li>}
      {entries.map((d) => (
        <li key={d.iso}>
          <Link href={`/calendario?d=${d.iso}`} prefetch={false}>
            <b>{Number(d.iso.slice(8))}</b>
            <span>
              {d.celebrations.map((c) => (
                <span key={c.id}>
                  <ColorDot code={c.colors[0]} />
                  {c.name}
                </span>
              ))}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  )
}

function DayHeading({
  date,
  celebrations,
  saintIds,
}: {
  date: string
  celebrations: Celebration[]
  saintIds: string[]
}) {
  const { t } = useTranslation()
  const language = useSettings((s) => s.language)
  const [main, ...others] = celebrations
  const title = main?.name ?? t('calendar.title')
  const withPage = celebrations.filter((c) => saintIds.includes(c.id))
  return (
    <>
      <p className="date">{showDate(date, language, { ...DAY_AND_MONTH, year: 'numeric' })}</p>
      <h1 className={titleSize(title)}>{title}</h1>
      {main && <Rank celebration={main} />}
      {others.length > 0 && (
        <ul className="others">
          {others.map((c) => (
            <li key={c.id}>
              <ColorDot code={c.colors[0]} />
              {c.name}
              <span>{capitalize(c.rank_name)}</span>
            </li>
          ))}
        </ul>
      )}
      {withPage.map((c) => (
        <Link key={c.id} className="pill" href={`/santos/${c.id}`}>
          {c.name}
        </Link>
      ))}
    </>
  )
}

function DayReadings({ date }: { date: string }) {
  const { t } = useTranslation()
  const { language, translationId } = useSettings()
  const { data, error } = useLoad(() => fetchReadings(date), [date, language, translationId])
  useEffect(() => {
    if (data) void useStreak.getState().checkin('readings')
  }, [data])

  if (error) return <p className="quiet">{t('web.home.noReadings')}</p>
  if (!data) return <Spinner />
  return <Readings readings={data.readings} />
}
