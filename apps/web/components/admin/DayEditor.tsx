'use client'

import { useEffect, useState, type RefObject } from 'react'
import type { CatechismParagraph, Celebration, CuratedDay, LanguageCode, OwnCelebration } from '@saecula/contracts'
import { curationApi, curationError, lookUpParagraphs, lookUpPassage, type Passage } from '@/lib/curation'
import { DAY_AND_MONTH, showDate } from '@/lib/dates'
import DayPreview from './DayPreview'
import Lookup from './Lookup'
import PicturePicker, { type ChosenPicture } from './PicturePicker'

const RANKS = { SOLEMNITY: 'Solemnidad', FEAST: 'Fiesta', MEMORIAL: 'Memoria' }
const COLORS = { WHITE: 'Blanco', RED: 'Rojo', GREEN: 'Verde', PURPLE: 'Morado', ROSE: 'Rosa', BLACK: 'Negro' }
const NAMES: Record<LanguageCode, string> = { es: 'En español', en: 'En inglés', la: 'En latín' }
const EMPTY: OwnCelebration = { names: { es: '', en: '', la: '' }, rank: 'SOLEMNITY', color: 'WHITE' }

interface Draft {
  passage: Passage
  paragraphs: CatechismParagraph[]
  picture: ChosenPicture | null
  own: OwnCelebration | null
}

const draftOf = (day: CuratedDay): Draft => ({
  passage: { ids: day.verse_ids, reference: day.reference, text: day.text },
  paragraphs: day.paragraphs,
  picture: day.image_id ? { id: day.image_id, url: day.image_url } : null,
  own: day.own_celebration,
})

interface DayEditorProps {
  day: CuratedDay
  // Whether something here would be lost by opening another day.
  unsaved: RefObject<boolean>
  // What the last save did, until something changes.
  status: string
  onSaved: (goOn: boolean) => void
}

export default function DayEditor({ day, unsaved, status, onSaved }: DayEditorProps) {
  const [saved, setSaved] = useState(() => draftOf(day))
  const [draft, setDraft] = useState(saved)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const { passage, paragraphs, picture, own } = draft

  useEffect(() => {
    unsaved.current = draft !== saved
  }, [unsaved, draft, saved])

  const change = (part: Partial<Draft>) => setDraft((now) => ({ ...now, ...part }))
  const changeOwn = (part: Partial<OwnCelebration>) => own && change({ own: { ...own, ...part } })

  async function save(edit: { reset?: boolean; goOn?: boolean } = {}) {
    setBusy(true)
    setError('')
    try {
      await curationApi.saveDay(
        day.date,
        edit.reset
          ? { verse_ids: [], catechism_numbers: [], image_id: '', own_celebration: saved.own }
          : {
              verse_ids: passage.ids,
              catechism_numbers: paragraphs.map((p) => p.number),
              image_id: picture?.id ?? '',
              own_celebration: own,
            },
      )
      setSaved(draft)
      unsaved.current = false
      onSaved(edit.goOn ?? false)
    } catch (err) {
      setError(curationError(err))
    } finally {
      setBusy(false)
    }
  }

  function reset() {
    if (window.confirm('El versículo, los párrafos y la imagen de este día se borran, y la app vuelve a elegirlos por su cuenta.'))
      void save({ reset: true })
  }

  const nameless = own !== null && Object.values(own.names).some((name) => !name.trim())
  // Without ours, the one of the calendar is only known after saving.
  const main: Celebration | undefined = own
    ? {
        ...(day.celebrations[0] ?? { season: '', season_name: '' }),
        id: 'own',
        name: own.names.es || 'Celebración propia',
        rank: own.rank,
        rank_name: RANKS[own.rank as keyof typeof RANKS],
        colors: [own.color],
        optional: false,
        holy_day: false,
        sanctoral: true,
      }
    : day.own_celebration
      ? undefined
      : day.celebrations[0]

  return (
    <section className="card day-editor" aria-label="Editar el día">
      <h2>{showDate(day.date, 'es', DAY_AND_MONTH)}</h2>
      {!day.curated && (
        <p className="status-line">Nadie ha preparado este día. Esto es lo que la app muestra por su cuenta.</p>
      )}
      <DayPreview celebration={main} picture={picture?.url ?? ''} passage={passage} paragraphs={paragraphs} />

      <Lookup
        label="Versículo"
        hint="Lucas 1, 46-49, o palabras que recuerdes"
        initial={passage.reference}
        look={lookUpPassage}
        onPick={(found) => change({ passage: found })}
      />
      <Lookup
        label="Párrafos del Catecismo"
        hint="293, 294, o palabras que recuerdes"
        initial={paragraphs.map((p) => p.number).join(', ')}
        look={lookUpParagraphs}
        onPick={(found) => change({ paragraphs: found })}
      />
      <PicturePicker value={picture} onChange={(chosen) => change({ picture: chosen })} />

      {own ? (
        <fieldset className="form-grid own">
          <legend>Celebración propia</legend>
          {(Object.keys(NAMES) as LanguageCode[]).map((code) => (
            <label key={code}>
              {NAMES[code]}
              <input
                type="text"
                maxLength={300}
                value={own.names[code]}
                onChange={(e) => changeOwn({ names: { ...own.names, [code]: e.target.value } })}
              />
            </label>
          ))}
          <div className="field-row">
            <label>
              Rango
              <select value={own.rank} onChange={(e) => changeOwn({ rank: e.target.value })}>
                {Object.entries(RANKS).map(([code, name]) => (
                  <option key={code} value={code}>
                    {name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Color
              <select value={own.color} onChange={(e) => changeOwn({ color: e.target.value })}>
                {Object.entries(COLORS).map(([code, name]) => (
                  <option key={code} value={code}>
                    {name}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <div className="btn-row">
            <button type="button" className="btn btn-small btn-ghost" onClick={() => change({ own: null })}>
              Quitar la celebración propia
            </button>
          </div>
        </fieldset>
      ) : (
        <div className="btn-row">
          <button type="button" className="btn btn-small" onClick={() => change({ own: EMPTY })}>
            Poner una celebración propia
          </button>
        </div>
      )}

      <div className="save-bar">
        {error && <p className="error">{error}</p>}
        <p className="status-line" role="status">
          {nameless ? 'La celebración necesita su nombre en los tres idiomas.' : draft === saved && status}
        </p>
        <div className="btn-row">
          <button type="button" className="btn btn-primary" disabled={busy || nameless} onClick={() => save()}>
            Guardar
          </button>
          <button type="button" className="btn" disabled={busy || nameless} onClick={() => save({ goOn: true })}>
            Guardar y seguir
          </button>
          {day.curated && (
            <button type="button" className="btn btn-ghost" disabled={busy} onClick={reset}>
              Volver a la rotación
            </button>
          )}
        </div>
      </div>
    </section>
  )
}
