'use client'

import { useEffect, useState } from 'react'
import { publicApi, apiErrorMessage } from '@/lib/api'
import type { DailyReadingsResponse, Reading } from '@saecula/contracts'
import { localISODate, shiftISODate } from '@/lib/dates'

function formatDisplayDate(d: Date): string {
  return d.toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
}

function capitalize(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1)
}

const READING_LABELS: Record<string, string> = {
  reading_1: 'Primera lectura',
  reading_i: 'Primera lectura',
  reading_2: 'Segunda lectura',
  reading_ii: 'Segunda lectura',
  reading_iii: 'Tercera lectura',
  reading_iv: 'Cuarta lectura',
  reading_v: 'Quinta lectura',
  reading_vi: 'Sexta lectura',
  reading_vii: 'Séptima lectura',
  responsorial_psalm: 'Salmo responsorial',
  sequence: 'Secuencia',
  epistle: 'Epístola',
  gospel: 'Evangelio',
}

function readingLabel(r: Reading): string {
  const label = READING_LABELS[r.type] ?? capitalize(r.type.replace(/_/g, ' '))
  return r.alternative ? `O bien: ${label}` : label
}

export default function LecturasPage() {
  const [date, setDate] = useState(() => localISODate(new Date()))
  const [readings, setReadings] = useState<DailyReadingsResponse | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    // Only the answer for the date on screen counts, however late it arrives.
    let current = true
    setLoading(true)
    setError(null)
    setReadings(null)
    publicApi
      .fetchDailyReadings(date)
      .then((data) => current && setReadings(data))
      .catch((err) => current && setError(apiErrorMessage(err)))
      .finally(() => current && setLoading(false))
    return () => {
      current = false
    }
  }, [date])

  const shiftDate = (delta: number) => setDate(shiftISODate(date, delta))

  const displayDate = capitalize(formatDisplayDate(new Date(date + 'T00:00:00')))

  return (
    <div>
      <h1 className="reader-page-title">Lecturas del día</h1>

      <div className="reader-date-nav">
        <button onClick={() => shiftDate(-1)}>← Anterior</button>
        <span>{displayDate}</span>
        <button onClick={() => shiftDate(1)}>Siguiente →</button>
      </div>

      {error && <div className="error">{error}</div>}

      {loading ? (
        <div className="reader-loading">Cargando lecturas...</div>
      ) : readings ? (
        <div>
          {readings.title && <p className="status-line">{readings.title}</p>}
          {readings.readings.map((r, ri) => (
            <div key={ri}>
              <div className="reader-reading-label">{readingLabel(r)}</div>
              <div className="reader-reading-ref">{r.reference}</div>
              {r.verses.map((v) => (
                <div key={v.entity_id} className="reader-reading-text">
                  {v.text}
                </div>
              ))}
            </div>
          ))}
        </div>
      ) : (
        <div className="reader-empty">No hay lecturas para esta fecha.</div>
      )}
    </div>
  )
}
