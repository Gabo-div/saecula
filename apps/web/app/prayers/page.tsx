'use client'

import { useState } from 'react'
import { PRAYERS, type PrayerLang as Lang } from '@saecula/contracts/src/prayers'

const LANG_LABELS: Record<Lang, string> = { es: 'Español', en: 'English', la: 'Latina' }

export default function PrayersPage() {
  const [lang, setLang] = useState<Lang>('es')
  const [selectedId, setSelectedId] = useState<string | null>(null)

  const selected = PRAYERS.find((p) => p.id === selectedId)

  if (selected) {
    return (
      <div>
        <div className="reader-controls" style={{ marginBottom: 16 }}>
          <button onClick={() => setSelectedId(null)}>← Volver</button>
        </div>

        <div className="reader-lang-tabs">
          {(['es', 'en', 'la'] as Lang[]).map((l) => (
            <button
              key={l}
              className={`reader-lang-tab ${lang === l ? 'active' : ''}`}
              onClick={() => setLang(l)}
            >
              {LANG_LABELS[l]}
            </button>
          ))}
        </div>

        <h1 className="reader-page-title">{selected.title[lang]}</h1>
        <div className="reader-prayer-detail">{selected.text[lang]}</div>
      </div>
    )
  }

  return (
    <div>
      <h1 className="reader-page-title">Oraciones</h1>

      <div className="reader-lang-tabs">
        {(['es', 'en', 'la'] as Lang[]).map((l) => (
          <button
            key={l}
            className={`reader-lang-tab ${lang === l ? 'active' : ''}`}
            onClick={() => setLang(l)}
          >
            {LANG_LABELS[l]}
          </button>
        ))}
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        {PRAYERS.map((p) => (
          <div
            key={p.id}
            className="reader-prayer-card"
            onClick={() => setSelectedId(p.id)}
          >
            <h3>{p.title[lang]}</h3>
            <p>{p.text[lang].slice(0, 80)}...</p>
          </div>
        ))}
      </div>
    </div>
  )
}
