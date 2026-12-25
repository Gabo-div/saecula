'use client'

import { useState } from 'react'
import type { Picture } from '@saecula/contracts'
import { SearchBox } from '@/components/ui'
import { showDate } from '@/lib/dates'

const fold = (text: string) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()

function useOf(p: Picture): string {
  if (p.days > 0) {
    const last = showDate(p.last_day, 'es', { day: 'numeric', month: 'short', year: 'numeric' })
    return p.days === 1 ? `El ${last}` : `${p.days} días, el último el ${last}`
  }
  if (p.saint_ids.length > 0) return 'Retrato de un santo'
  return p.is_background ? 'De fondo' : 'Sin usar'
}

interface PictureGridProps {
  pictures: Picture[]
  selected?: string
  onPick: (picture: Picture) => void
}

export default function PictureGrid({ pictures, selected, onPick }: PictureGridProps) {
  const [q, setQ] = useState('')
  const [unused, setUnused] = useState(false)
  const shown = pictures.filter(
    (p) =>
      fold(`${p.title} ${p.artist} ${p.id}`).includes(fold(q.trim())) &&
      (!unused || (p.days === 0 && p.saint_ids.length === 0)),
  )
  return (
    <div className="picture-grid">
      <div className="toolbar">
        <SearchBox value={q} onChange={setQ} label="Título, autor o santo" />
        <label className="check">
          <input type="checkbox" checked={unused} onChange={(e) => setUnused(e.target.checked)} />
          Sin usar en ningún día ni santo
        </label>
      </div>
      {shown.length === 0 && <p className="status-line">Ninguna imagen coincide.</p>}
      <div className="pictures">
        {shown.map((p) => (
          <button key={p.id} type="button" className="picture" aria-pressed={p.id === selected} onClick={() => onPick(p)}>
            <img src={p.url} alt="" loading="lazy" />
            <strong>{p.title}</strong>
            <span>{useOf(p)}</span>
          </button>
        ))}
      </div>
    </div>
  )
}
