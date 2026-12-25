'use client'

import { useState } from 'react'
import { curationError, type Answer, type Option } from '@/lib/curation'

interface LookupProps<T> {
  label: string
  hint: string
  initial: string
  look: (text: string) => Promise<Answer<T>>
  onPick: (value: T) => void
}

// Lookup is a field that finds what is written in it, or offers what is like it.
export default function Lookup<T>({ label, hint, initial, look, onPick }: LookupProps<T>) {
  const [text, setText] = useState(initial)
  const [options, setOptions] = useState<Option<T>[] | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function find(e: React.FormEvent) {
    e.preventDefault()
    if (!text.trim()) return
    setBusy(true)
    setError('')
    setOptions(null)
    try {
      const answer = await look(text)
      if ('found' in answer) onPick(answer.found)
      else setOptions(answer.options)
    } catch (err) {
      setError(curationError(err))
    } finally {
      setBusy(false)
    }
  }

  function pick(option: Option<T>) {
    setText(option.title.replace(/^CCC /, ''))
    setOptions(null)
    onPick(option.value)
  }

  return (
    <form className="lookup" onSubmit={find}>
      <label>
        {label}
        <input type="text" value={text} onChange={(e) => setText(e.target.value)} />
        <small>{hint}</small>
      </label>
      <button className="btn btn-small" disabled={busy}>
        {busy ? 'Buscando…' : 'Buscar'}
      </button>
      {error && <p className="error">{error}</p>}
      {options?.length === 0 && <p className="status-line">Nada con “{text}”.</p>}
      {options && options.length > 0 && (
        <ul>
          {options.map((o) => (
            <li key={o.key}>
              <button type="button" onClick={() => pick(o)}>
                <strong>{o.title}</strong> {o.text}
              </button>
            </li>
          ))}
        </ul>
      )}
    </form>
  )
}
