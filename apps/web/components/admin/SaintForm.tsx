'use client'

import { useState } from 'react'
import type { CuratedSaint, CuratedSaintEdit, LanguageCode } from '@saecula/contracts'
import { curationApi, curationError, saintIdFor } from '@/lib/curation'
import { SHORT_DAY, showDate } from '@/lib/dates'
import PicturePicker, { type ChosenPicture } from './PicturePicker'

const NAMES: Record<LanguageCode, string> = { es: 'Nombre en español', en: 'Nombre en inglés', la: 'Nombre en latín' }

export interface Feast {
  id: string
  date: string
  name: string
}

interface SaintFormProps {
  saint?: CuratedSaint
  feasts: Feast[]
  onDone: (id: string) => void
}

const year = (text: string) => (text.trim() === '' ? null : Number(text))

export default function SaintForm({ saint, feasts, onDone }: SaintFormProps) {
  const [romcalId, setRomcalId] = useState(saint?.romcal_id ?? '')
  const [role, setRole] = useState(saint?.role ?? 'saint')
  const [born, setBorn] = useState(String(saint?.born ?? ''))
  const [died, setDied] = useState(String(saint?.died ?? ''))
  const [names, setNames] = useState<CuratedSaintEdit['names']>(saint?.names ?? {})
  const [picture, setPicture] = useState<ChosenPicture | null>(
    saint?.image_id ? { id: saint.image_id, url: saint.image_url } : null,
  )
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [status, setStatus] = useState('')

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError('')
    setStatus('')
    const edit: CuratedSaintEdit = { romcal_id: romcalId, role, born: year(born), died: year(died), image_id: picture?.id ?? '', names }
    try {
      const id = saint?.id ?? saintIdFor(romcalId || names.es || '')
      await (saint ? curationApi.updateSaint(id, edit) : curationApi.addSaint(id, edit))
      setStatus('Guardado.')
      onDone(id)
    } catch (err) {
      setError(curationError(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <form className="card form-grid" onSubmit={submit}>
      <h2>{saint ? saint.name.split(', ')[0] : 'Añadir santo'}</h2>
      <PicturePicker value={picture} onChange={setPicture} />
      <label>
        Fiesta en el calendario
        <select value={romcalId} onChange={(e) => setRomcalId(e.target.value)}>
          <option value="">No está en el calendario</option>
          {/* A feast can fall on a Sunday this year, and then the calendar leaves it out. */}
          {romcalId && !feasts.some((f) => f.id === romcalId) && <option value={romcalId}>{saint?.name ?? romcalId}</option>}
          {feasts.map((f) => (
            <option key={f.id} value={f.id}>
              {showDate(f.date, 'es', SHORT_DAY)}: {f.name}
            </option>
          ))}
        </select>
      </label>
      {(Object.keys(NAMES) as LanguageCode[]).map((code) => (
        <label key={code}>
          {NAMES[code]}
          <input
            type="text"
            maxLength={300}
            required={!romcalId}
            value={names[code] ?? ''}
            onChange={(e) => setNames({ ...names, [code]: e.target.value })}
          />
        </label>
      ))}
      <small className="status-line">
        {romcalId ? 'Sin nombre propio se usa el del calendario. ' : ''}
        Lo que va después de la primera coma se muestra como título: “San Basilio Magno, obispo y doctor de la Iglesia”.
      </small>
      <div className="field-row">
        <label>
          Nació
          <input type="number" min={-3000} max={2100} value={born} onChange={(e) => setBorn(e.target.value)} />
        </label>
        <label>
          Murió
          <input type="number" min={-3000} max={2100} value={died} onChange={(e) => setDied(e.target.value)} />
        </label>
      </div>
      <label>
        Se presenta como
        <select value={role} onChange={(e) => setRole(e.target.value)}>
          <option value="saint">Santo</option>
          <option value="father">Padre o escritor de la Iglesia, no canonizado</option>
        </select>
      </label>
      {error && <p className="error">{error}</p>}
      <p className="status-line" role="status">
        {status}
      </p>
      <div className="btn-row">
        <button className="btn btn-primary" disabled={busy}>
          Guardar
        </button>
      </div>
    </form>
  )
}
