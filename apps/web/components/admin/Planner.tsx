'use client'

import { useRef, useState } from 'react'
import type { CuratedDay } from '@saecula/contracts'
import { monthGrid, todayLocalISO, weekdayInitials } from '@saecula/shared/src/lib/dates'
import { ColorDot } from '@/components/Rank'
import { Problem, Stepper } from '@/components/ui'
import { curationApi } from '@/lib/curation'
import { DAY_AND_MONTH, MONTH_AND_YEAR, showDate, stepDay, stepMonth } from '@/lib/dates'
import { useIntoView, useLoad } from '@/lib/hooks'
import DayEditor from './DayEditor'

function DayCell({ day, today, open, onOpen }: { day: CuratedDay; today: boolean; open: boolean; onOpen: () => void }) {
  const celebration = day.celebrations[0]
  return (
    <button
      type="button"
      className={`day-cell${day.curated ? '' : ' untouched'}`}
      aria-current={today ? 'date' : undefined}
      data-day={day.date}
      aria-pressed={open}
      aria-label={`${showDate(day.date, 'es', DAY_AND_MONTH)}: ${celebration?.name ?? ''}, ${day.reference}`}
      onClick={onOpen}
    >
      <span className="number">
        {Number(day.date.slice(8))}
        <ColorDot code={celebration?.colors[0]} />
      </span>
      {day.image_url ? <img src={day.image_url} alt="" loading="lazy" /> : <span className="no-picture">Sin imagen</span>}
      <strong>{celebration?.name}</strong>
      <span className="verse">{day.curated ? day.reference : 'De la rotación'}</span>
    </button>
  )
}

const formatDay = (date: string) => showDate(date, 'es', { day: 'numeric', month: 'long' })

function howMany(days: CuratedDay[]): string {
  const untouched = days.filter((d) => !d.curated).length
  const bare = days.filter((d) => d.curated && !d.image_id).length
  const parts = [
    untouched > 0 && (untouched === 1 ? '1 día sin preparar' : `${untouched} días sin preparar`),
    bare > 0 && (bare === 1 ? '1 sin imagen' : `${bare} sin imagen`),
  ].filter(Boolean)
  return parts.length > 0 ? parts.join(' y ') : 'Mes completo'
}

export default function Planner({ day }: { day?: string }) {
  const today = todayLocalISO()
  // The day somebody asked for; without one, the first of the month or today.
  const [asked, setAsked] = useState<string | null>(day ?? null)
  const [month, setMonth] = useState((day ?? today).slice(0, 7))
  const [status, setStatus] = useState('')
  const unsaved = useRef(false)
  const { data, error, again } = useLoad(
    () => curationApi.days(`${month}-01`, stepDay(`${stepMonth(month, 1)}-01`, -1)),
    [month],
  )
  const open = asked ?? (today.startsWith(month) ? today : `${month}-01`)
  const byDate = new Map(data?.map((d) => [d.date, d]))
  const current = byDate.get(open)
  const detail = useIntoView(current ? asked : null)

  const leave = () => !unsaved.current || window.confirm('Los cambios de este día no están guardados. ¿Descartarlos?')

  function show(date: string | null, inMonth: string) {
    unsaved.current = false
    setStatus('')
    setAsked(date)
    setMonth(inMonth)
  }

  function saved(goOn: boolean) {
    const next = stepDay(open, 1)
    if (goOn) show(next, next.slice(0, 7))
    setStatus(`Guardado el ${formatDay(open)}.`)
    again()
  }

  const [year, number] = month.split('-').map(Number)

  return (
    <div className="page-stack">
      <div className="page-head">
        <h1>Contenido diario</h1>
        <div className="toolbar">
          <span className="status-line">{data && howMany(data)}</span>
          <button
            className="btn btn-small"
            disabled={open === today}
            onClick={() => leave() && show(null, today.slice(0, 7))}
          >
            Ir a hoy
          </button>
          <Stepper
            label={showDate(`${month}-01`, 'es', MONTH_AND_YEAR)}
            previous="Mes anterior"
            next="Mes siguiente"
            onStep={(by) => leave() && show(null, stepMonth(month, by))}
          />
        </div>
      </div>
      {error ? <Problem again={again} /> : null}
      <div className="planner">
        <div className="month">
          {weekdayInitials('es-ES').map((initial, i) => (
            <span className="weekday" key={i} aria-hidden="true">
              {initial}
            </span>
          ))}
          {monthGrid(year, number - 1).map((n, i) => {
            const one = n && byDate.get(`${month}-${String(n).padStart(2, '0')}`)
            if (!one) return <span key={i} className="blank" />
            return (
              <DayCell
                key={i}
                day={one}
                today={one.date === today}
                open={one.date === open}
                onOpen={() => {
                  if (one.date === open) detail.current?.scrollIntoView({ block: 'nearest' })
                  else if (leave()) show(one.date, month)
                }}
              />
            )
          })}
        </div>
        <div className="detail-col" ref={detail}>
          {current && <DayEditor key={`${open}${current.curated}`} day={current} unsaved={unsaved} status={status} onSaved={saved} />}
        </div>
      </div>
    </div>
  )
}
