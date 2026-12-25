'use client'

import { useState } from 'react'
import { Dialog, Spinner } from '@/components/ui'
import { curationApi, curationError } from '@/lib/curation'
import { useLoad } from '@/lib/hooks'
import PictureGrid from './PictureGrid'

export interface ChosenPicture {
  id: string
  url: string
}

interface PicturePickerProps {
  value: ChosenPicture | null
  onChange: (value: ChosenPicture | null) => void
}

function Catalogue({ value, onPick }: { value: ChosenPicture | null; onPick: (value: ChosenPicture) => void }) {
  const { data, error } = useLoad(curationApi.pictures, [])
  if (error) return <p className="error">{curationError(error)}</p>
  if (!data) return <Spinner />
  return <PictureGrid pictures={data} selected={value?.id} onPick={({ id, url }) => onPick({ id, url })} />
}

export default function PicturePicker({ value, onChange }: PicturePickerProps) {
  const [open, setOpen] = useState(false)
  return (
    <div className="picture-picker">
      {value ? <img src={value.url} alt="" /> : <span className="status-line">Sin imagen</span>}
      <div className="btn-row">
        <button type="button" className="btn btn-small" onClick={() => setOpen(true)}>
          {value ? 'Cambiar imagen' : 'Elegir imagen'}
        </button>
        {value && (
          <button type="button" className="btn btn-small btn-ghost" onClick={() => onChange(null)}>
            Quitar imagen
          </button>
        )}
      </div>
      {open && (
        <Dialog title="Elegir imagen" onClose={() => setOpen(false)}>
          <Catalogue
            value={value}
            onPick={(picture) => {
              onChange(picture)
              setOpen(false)
            }}
          />
        </Dialog>
      )}
    </div>
  )
}
