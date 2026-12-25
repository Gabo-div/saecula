'use client'

import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { mdiCheck, mdiContentCopy, mdiDownload, mdiExportVariant } from '@mdi/js'
import { todayLocalISO } from '@saecula/shared/src/lib/dates'
import { fetchBackground, fetchDailyVerse } from '@/lib/library'
import { drawCard, loadPicture } from '@/lib/share-card'
import { Dialog, Icon, Segmented } from './ui'

async function pictureOfTheDay(): Promise<HTMLImageElement | null> {
  const day = await fetchDailyVerse(todayLocalISO())
  return loadPicture(day.image_url ?? (await fetchBackground()).url)
}

export function ShareDialog({
  reference,
  text,
  onClose,
}: {
  reference: string
  text: string
  onClose: () => void
}) {
  const { t } = useTranslation()
  const canvas = useRef<HTMLCanvasElement>(null)
  const [picture, setPicture] = useState<HTMLImageElement | null>(null)
  const [background, setBackground] = useState<'picture' | 'none'>('picture')
  const [copied, setCopied] = useState(false)
  const message = `${text}\n${reference}\n\n${t('bookmarks.shareVia')}`

  useEffect(() => {
    pictureOfTheDay().then(setPicture, () => {})
  }, [])

  useEffect(() => {
    if (canvas.current) drawCard(canvas.current, { text, reference, picture: background === 'picture' ? picture : null })
  }, [text, reference, picture, background])

  const download = () =>
    canvas.current?.toBlob((blob) => {
      if (!blob) return
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = `${reference.replace(/[^\p{L}\d]+/gu, '-')}.png`
      link.click()
      URL.revokeObjectURL(url)
    })

  const copy = async () => {
    await navigator.clipboard.writeText(message)
    setCopied(true)
  }

  return (
    <Dialog title={t('bookmarks.share')} onClose={onClose}>
      <div className="share">
        <canvas ref={canvas} role="img" aria-label={t('web.share.alt', { reference })} />
        <div>
          {picture && (
            <Segmented
              label={t('bookmarks.background')}
              options={[
                { value: 'picture', label: t('bookmarks.bgImage') },
                { value: 'none', label: t('bookmarks.bgNone') },
              ]}
              value={background}
              onChange={setBackground}
            />
          )}
          <button type="button" className="pill main" onClick={download}>
            <Icon path={mdiDownload} size={20} />
            {t('web.share.download')}
          </button>
          <button type="button" className="pill raised" onClick={() => void copy()}>
            <Icon path={copied ? mdiCheck : mdiContentCopy} size={20} />
            {t(copied ? 'web.share.copied' : 'web.share.copy')}
          </button>
          {typeof navigator.share === 'function' && (
            <button
              type="button"
              className="pill raised"
              // Closing the list of apps is not an error.
              onClick={() => navigator.share({ text: message }).catch(() => {})}
            >
              <Icon path={mdiExportVariant} size={20} />
              {t('web.share.send')}
            </button>
          )}
        </div>
      </div>
    </Dialog>
  )
}
