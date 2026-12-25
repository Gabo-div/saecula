'use client'

import { useState } from 'react'
import { Problem, Spinner } from '@/components/ui'
import { curationApi } from '@/lib/curation'
import { useIntoView, useLoad } from '@/lib/hooks'
import PictureForm from './PictureForm'
import PictureGrid from './PictureGrid'

export default function Pictures() {
  const { data, error, again } = useLoad(curationApi.pictures, [])
  // An id, or 'new' for the form that uploads one.
  const [open, setOpen] = useState<string | null>(null)
  const detail = useIntoView(open)
  const picture = data?.find((p) => p.id === open)

  function done(id: string | null) {
    setOpen(id)
    again()
  }

  return (
    <div className="page-stack">
      <div className="page-head">
        <h1>Imágenes</h1>
        <button className="btn btn-primary btn-small" onClick={() => setOpen('new')}>
          Subir imagen
        </button>
      </div>
      {error ? <Problem again={again} /> : null}
      <div className={`texts-layout${open ? '' : ' alone'}`}>
        {data ? <PictureGrid pictures={data} selected={open ?? undefined} onPick={(p) => setOpen(p.id)} /> : !error && <Spinner />}
        <div className="detail-col" ref={detail}>
          {open === 'new' && <PictureForm onDone={done} />}
          {picture && <PictureForm key={picture.id} picture={picture} onDone={done} />}
        </div>
      </div>
    </div>
  )
}
