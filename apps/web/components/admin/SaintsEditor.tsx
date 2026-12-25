'use client'

import { useState } from 'react'
import type { CuratedSaint } from '@saecula/contracts'
import { todayLocalISO } from '@saecula/shared/src/lib/dates'
import { Problem, SearchBox, Spinner } from '@/components/ui'
import { curationApi } from '@/lib/curation'
import { SHORT_DAY, showDate } from '@/lib/dates'
import { useIntoView, useLoad } from '@/lib/hooks'
import SaintForm from './SaintForm'

const fold = (text: string) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
const life = ({ born, died }: CuratedSaint) => [born ?? '?', died ?? '?'].join('–')

export default function SaintsEditor() {
  const { data, error, again } = useLoad(async () => {
    const [saints, feasts] = await Promise.all([
      curationApi.saints(),
      curationApi.feasts(Number(todayLocalISO().slice(0, 4))),
    ])
    return { saints, feasts }
  }, [])
  const [q, setQ] = useState('')
  // An id, or 'new' for the form that adds one.
  const [open, setOpen] = useState<string | null>(null)
  const detail = useIntoView(open)

  const feastOf = new Map(data?.feasts.map((f) => [f.id, f.date]))
  const shown = data?.saints
    .filter((s) => fold(`${s.name} ${s.id}`).includes(fold(q.trim())))
    .sort((a, b) => (feastOf.get(a.romcal_id) ?? 'z').localeCompare(feastOf.get(b.romcal_id) ?? 'z'))
  const saint = data?.saints.find((s) => s.id === open)

  return (
    <div className="page-stack">
      <div className="page-head">
        <h1>Santos</h1>
        <div className="toolbar">
          <SearchBox value={q} onChange={setQ} label="Buscar un santo" />
          <button className="btn btn-primary btn-small" onClick={() => setOpen('new')}>
            Añadir santo
          </button>
        </div>
      </div>
      {error ? <Problem again={again} /> : null}
      {!data && !error && <Spinner />}
      {data && (
        <div className={`texts-layout${open ? '' : ' alone'}`}>
          <div className="card table-card saints">
            <table>
              <thead>
                <tr>
                  <th>Santo</th>
                  <th>Fiesta</th>
                  <th>Vida</th>
                </tr>
              </thead>
              <tbody>
                {shown?.map((s) => {
                  const feast = feastOf.get(s.romcal_id)
                  return (
                    <tr key={s.id} className={s.id === open ? 'row-selected' : ''} onClick={() => setOpen(s.id)}>
                      <td>
                        <button type="button" className="who" aria-pressed={s.id === open}>
                          {s.image_url ? <img src={s.image_url} alt="" loading="lazy" /> : <span className="no-picture" />}
                          <span>
                            <strong>{s.name.split(', ')[0]}</strong>
                            {s.image_url ? '' : 'Sin retrato'}
                          </span>
                        </button>
                      </td>
                      <td>{feast ? showDate(feast, 'es', SHORT_DAY) : s.romcal_id ? 'Este año no se celebra' : 'No tiene'}</td>
                      <td>{life(s)}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
          <div className="detail-col" ref={detail}>
            {open === 'new' && (
              <SaintForm
                feasts={data.feasts}
                onDone={(id) => {
                  setOpen(id)
                  again()
                }}
              />
            )}
            {saint && <SaintForm key={saint.id} saint={saint} feasts={data.feasts} onDone={again} />}
          </div>
        </div>
      )}
    </div>
  )
}
