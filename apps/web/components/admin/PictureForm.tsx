'use client'

import { useEffect, useState } from 'react'
import type { Picture, PictureEdit } from '@saecula/contracts'
import { curationApi, curationError } from '@/lib/curation'

const EMPTY: PictureEdit = {
  title: '',
  artist: '',
  source_url: '',
  license: 'Public Domain',
  license_url: '',
  attribution: '',
  is_background: false,
}

interface PictureFormProps {
  // The one to edit; without it, a new one is uploaded.
  picture?: Picture
  onDone: (id: string | null) => void
}

export default function PictureForm({ picture, onDone }: PictureFormProps) {
  const [fields, setFields] = useState<PictureEdit>(() => {
    if (!picture) return EMPTY
    const { title, artist, source_url, license, license_url, attribution, is_background } = picture
    return { title, artist, source_url, license, license_url, attribution, is_background }
  })
  const [file, setFile] = useState<File | null>(null)
  const [preview, setPreview] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [status, setStatus] = useState('')
  const change = (part: Partial<PictureEdit>) => {
    setFields((now) => ({ ...now, ...part }))
    setStatus('')
  }

  useEffect(() => {
    if (!file) return
    const url = URL.createObjectURL(file)
    setPreview(url)
    return () => URL.revokeObjectURL(url)
  }, [file])

  const credit = `${fields.artist.trim() || fields.title.trim() || 'Autor'} (${fields.license.trim()})`

  async function run(work: () => Promise<string | null>) {
    setBusy(true)
    setError('')
    try {
      onDone(await work())
      setStatus('Guardado.')
    } catch (err) {
      setError(curationError(err))
    } finally {
      setBusy(false)
    }
  }

  function submit(e: React.FormEvent) {
    e.preventDefault()
    const complete = { ...fields, attribution: fields.attribution.trim() || credit }
    void run(async () => {
      if (picture) {
        await curationApi.updatePicture(picture.id, complete)
        return picture.id
      }
      if (!file) throw new Error('Elige el archivo de la imagen.')
      return (await curationApi.addPicture(file, complete)).id
    })
  }

  function remove() {
    if (!picture || !window.confirm(`“${picture.title}” se borra del catálogo y del almacenamiento.`)) return
    void run(async () => {
      await curationApi.removePicture(picture.id)
      return null
    })
  }

  const inUse = picture && (picture.days > 0 || picture.saint_ids.length > 0)
  const text = (label: string, name: 'title' | 'artist' | 'license' | 'attribution', extra = {}) => (
    <label>
      {label}
      <input type="text" maxLength={300} value={fields[name]} onChange={(e) => change({ [name]: e.target.value })} {...extra} />
    </label>
  )

  return (
    <form className="card form-grid" onSubmit={submit}>
      <h2>{picture ? 'Datos de la imagen' : 'Subir imagen'}</h2>
      {(picture?.url || preview) && <img className="whole" src={picture?.url ?? preview} alt="" />}
      {!picture && (
        <label>
          Archivo
          <input type="file" accept="image/jpeg,image/png,image/webp,image/tiff" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
          <small>Al menos 600 píxeles de ancho, 1200 para usarla de fondo. Hasta 20 MB.</small>
        </label>
      )}
      {text('Título', 'title', { required: true })}
      {text('Autor', 'artist')}
      {text('Licencia', 'license', { required: true })}
      {text('Crédito que se muestra', 'attribution', { placeholder: credit })}
      <label>
        Página de origen
        <input type="url" value={fields.source_url} onChange={(e) => change({ source_url: e.target.value })} />
      </label>
      <label>
        Página de la licencia
        <input type="url" value={fields.license_url} onChange={(e) => change({ license_url: e.target.value })} />
      </label>
      <label className="check">
        <input type="checkbox" checked={fields.is_background} onChange={(e) => change({ is_background: e.target.checked })} />
        Mostrarla también los días sin imagen propia
      </label>
      {inUse ? (
        <p className="status-line">
          {picture.days > 0 && `La usan ${picture.days === 1 ? '1 día' : `${picture.days} días`}. `}
          {picture.saint_ids.length > 0 && `Es el retrato de ${picture.saint_ids.join(', ')}. `}
          Mientras se use no se puede eliminar.
        </p>
      ) : null}
      {error && <p className="error">{error}</p>}
      <p className="status-line" role="status">
        {status}
      </p>
      <div className="btn-row">
        <button className="btn btn-primary" disabled={busy}>
          {picture ? 'Guardar' : busy ? 'Subiendo…' : 'Subir'}
        </button>
        {picture && !inUse && (
          <button type="button" className="btn btn-danger" disabled={busy} onClick={remove}>
            Eliminar
          </button>
        )}
      </div>
    </form>
  )
}
