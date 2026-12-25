'use client'

import Link from 'next/link'
import { todayLocalISO } from '@saecula/shared/src/lib/dates'
import { ColorDot } from '@/components/Rank'
import { Problem, Spinner } from '@/components/ui'
import { adminApi } from '@/lib/api'
import { curationApi } from '@/lib/curation'
import { DAY_AND_MONTH, showDate, stepDay } from '@/lib/dates'
import { useLoad } from '@/lib/hooks'
import Coverage from './Coverage'
import DayPreview from './DayPreview'

const NEXT = { weekday: 'short', day: 'numeric' } as const

export default function Dashboard() {
  const today = todayLocalISO()
  const days = useLoad(() => curationApi.days(today, stepDay(today, 6)), [today])
  const coverage = useLoad(() => curationApi.coverage(today), [today])
  const feedback = useLoad(adminApi.feedback, [])
  const [now, ...next] = days.data ?? []

  return (
    <div className="page-stack dashboard">
      <div className="page-head">
        <h1>{showDate(today, 'es', DAY_AND_MONTH)}</h1>
        <Link className="btn btn-small" href={`/admin/diario?dia=${today}`}>
          Editar el día de hoy
        </Link>
      </div>

      {days.error ? <Problem again={days.again} /> : null}
      {days.loading && !now && <Spinner />}
      {now && (
        <div className="today-and-next">
          <DayPreview
            celebration={now.celebrations[0]}
            picture={now.image_url}
            passage={now}
            paragraphs={now.paragraphs}
          />
          <ol className="next-days" aria-label="Los próximos días">
            {next.map((day) => (
              <li key={day.date}>
                <Link href={`/admin/diario?dia=${day.date}`}>
                  <span className="when">{showDate(day.date, 'es', NEXT)}</span>
                  <span className="what">
                    <strong>
                      <ColorDot code={day.celebrations[0]?.colors[0]} />
                      {day.celebrations[0]?.name}
                    </strong>
                    {day.curated ? day.reference : 'Sin preparar'}
                  </span>
                  {day.image_url ? <img src={day.image_url} alt="" /> : <span className="no-picture">Sin imagen</span>}
                </Link>
              </li>
            ))}
          </ol>
        </div>
      )}

      <section>
        <h2>Contenido de los próximos doce meses</h2>
        {coverage.error ? <Problem again={coverage.again} /> : null}
        {coverage.data && <Coverage data={coverage.data} />}
      </section>

      <section>
        <div className="page-head">
          <h2>Últimos comentarios</h2>
          <Link href="/admin/comentarios">Ver todos</Link>
        </div>
        {feedback.error ? <Problem again={feedback.again} /> : null}
        {feedback.data?.length === 0 && <p className="status-line">Aún no hay comentarios.</p>}
        <ul className="last-comments">
          {feedback.data?.slice(0, 3).map((f) => (
            <li key={f.id}>
              <p>{f.message}</p>
              <span className="status-line">
                {f.email}, {showDate(f.created_at.slice(0, 10), 'es', { day: 'numeric', month: 'short' })}
              </span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  )
}
