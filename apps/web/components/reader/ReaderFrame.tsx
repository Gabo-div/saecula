'use client'

import { useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { mdiFormatFontSizeDecrease, mdiFormatFontSizeIncrease, mdiFormatListBulleted } from '@mdi/js'
import { Dialog, Icon, IconButton } from '@/components/ui'
import { useMedia } from '@/lib/hooks'
import { FONT_STEPS, useSettings } from '@/lib/settings'

// ReaderFrame is an open book: the index on the left, the text, and what is said about
// it on the right. On a narrow screen the index opens over the text.
export function ReaderFrame({
  index,
  place,
  tools,
  gloss,
  children,
}: {
  index: ReactNode
  // What is open. The index closes over the text when it changes.
  place: string
  tools: ReactNode
  gloss: ReactNode
  children: ReactNode
}) {
  const { t } = useTranslation()
  const wide = useMedia('(min-width: 1180px)')
  const [openAt, setOpenAt] = useState<string | null>(null)
  const { fontScale, change } = useSettings()
  const step = FONT_STEPS.findIndex((s) => s >= fontScale)
  const resize = (by: 1 | -1) => change({ fontScale: FONT_STEPS[step + by] })

  return (
    <div className="reader" style={{ '--scale': fontScale } as React.CSSProperties}>
      {wide && <aside className="index">{index}</aside>}
      {!wide && openAt === place && (
        <Dialog title={t('web.reader.index')} onClose={() => setOpenAt(null)}>
          <div className="index">{index}</div>
        </Dialog>
      )}
      <div className="page">
        <div className="tools">
          {!wide && (
            <button type="button" className="pill" onClick={() => setOpenAt(place)}>
              <Icon path={mdiFormatListBulleted} size={20} />
              {t('web.reader.index')}
            </button>
          )}
          {tools}
          <span className="spring" />
          <IconButton
            icon={mdiFormatFontSizeDecrease}
            label={t('web.reader.smaller')}
            disabled={step === 0}
            onClick={() => resize(-1)}
          />
          <IconButton
            icon={mdiFormatFontSizeIncrease}
            label={t('web.reader.bigger')}
            disabled={step === FONT_STEPS.length - 1}
            onClick={() => resize(1)}
          />
        </div>
        {children}
      </div>
      {gloss}
    </div>
  )
}
