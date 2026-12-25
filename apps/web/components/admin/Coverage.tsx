import Link from 'next/link'
import type { ContentCoverage } from '@saecula/contracts'
import { missingDays, runsOf } from '@/lib/curation'
import { showDate, stepMonth } from '@/lib/dates'

const DAY = { day: 'numeric', month: 'short', year: 'numeric' } as const
const written = (date: string) => showDate(date, 'es', DAY)
const dayNumber = (date: string) => Date.parse(date) / 86_400_000

interface Kind {
  name: string
  dates: string[]
  none: string
  // Whether a hole can be filled here.
  editable: boolean
}

export default function Coverage({ data }: { data: ContentCoverage }) {
  const { from, to } = data
  const length = dayNumber(to) - dayNumber(from) + 1
  const place = (date: string) => ((dayNumber(date) - dayNumber(from)) / length) * 100
  const months = Array.from({ length: 12 }, (_, i) => `${stepMonth(from.slice(0, 7), i + 1)}-01`)
  const kinds: Kind[] = [
    { name: 'Versículo y párrafo', dates: data.curated, none: 'Sin días preparados', editable: true },
    { name: 'Imagen', dates: data.pictures, none: 'Sin imágenes', editable: true },
    { name: 'Lecturas de la misa', dates: data.readings, none: 'Sin lecturas', editable: false },
  ]
  const calendarEnd = data.calendar_until < to ? data.calendar_until : to

  return (
    <div className="coverage">
      <div className="months" aria-hidden="true">
        {months.map((month) => (
          <span key={month} style={{ left: `${place(month)}%` }}>
            {showDate(month, 'es', { month: 'short' })}
          </span>
        ))}
      </div>
      <ul>
        {kinds.map(({ name, dates, none, editable }) => {
          const missing = missingDays(dates, from)
          const last = dates.at(-1)
          return (
            <li key={name}>
              <strong>{name}</strong>
              <div className="track" aria-hidden="true">
                {runsOf(dates).map((run) => (
                  <i
                    key={run.from}
                    title={`${written(run.from)} a ${written(run.to)}, ${run.days} días`}
                    style={{ left: `${place(run.from)}%`, width: `${(run.days / length) * 100}%` }}
                  />
                ))}
              </div>
              <p>
                {last ? `Hasta el ${written(last)}` : none}
                {missing.length > 0 && (
                  <>
                    {'. '}
                    {editable ? (
                      <Link href={`/admin/diario?dia=${missing[0]}`}>
                        {missing.length === 1 ? 'Falta 1 día' : `Faltan ${missing.length} días`}
                      </Link>
                    ) : missing.length === 1 ? (
                      'Falta 1 día'
                    ) : (
                      `Faltan ${missing.length} días`
                    )}
                  </>
                )}
              </p>
            </li>
          )
        })}
        <li>
          <strong>Celebraciones</strong>
          <div className="track" aria-hidden="true">
            {calendarEnd >= from && <i style={{ left: 0, width: `${((dayNumber(calendarEnd) - dayNumber(from) + 1) / length) * 100}%` }} />}
          </div>
          <p>Hasta el {written(data.calendar_until)}</p>
        </li>
      </ul>
    </div>
  )
}
