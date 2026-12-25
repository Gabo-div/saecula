'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { mdiTrashCanOutline } from '@mdi/js'
import type { SavedVerse } from '@saecula/contracts'
import { groupItems } from '@saecula/shared/src/lib/savedVerses'
import { groupLabel } from '@saecula/shared/src/lib/verseRange'
import { verseProse } from '@saecula/shared/src/lib/verseText'
import { Empty, IconButton, Problem, Segmented, Spinner } from '@/components/ui'
import { useBookmarks } from '@/lib/bookmarks'
import { entityHref } from '@/lib/paths'

type Filter = 'all' | 'highlighted' | 'notes'

export default function Saved() {
  const { t } = useTranslation()
  const { verses, loaded, load, remove } = useBookmarks()
  const [filter, setFilter] = useState<Filter>('all')
  const [failed, setFailed] = useState<string | null>(null)

  const reload = () => {
    setFailed(null)
    load().catch(() => setFailed(t('web.loadError')))
  }
  // The phone may have saved something since this page was opened.
  useEffect(reload, [])

  const shown = verses.filter((v) => filter === 'all' || (filter === 'highlighted' ? v.highlight_color : v.note))
  const items = groupItems(shown).map((item) => (item.kind === 'single' ? [item.verse] : item.rows))

  return (
    <main className="wide saved">
      <h1>{t('bookmarks.title')}</h1>
      <Segmented
        label={t('bookmarks.title')}
        options={[
          { value: 'all', label: t('bookmarks.all') },
          { value: 'highlighted', label: t('bookmarks.highlighted') },
          { value: 'notes', label: t('bookmarks.withNotes') },
        ]}
        value={filter}
        onChange={setFilter}
      />
      {failed && <Problem text={failed} again={reload} />}
      {!loaded && !failed ? (
        <Spinner />
      ) : items.length === 0 ? (
        !failed && <Empty pose="read">{t('web.saved.empty')}</Empty>
      ) : (
        <ul className="masonry">
          {items.map((rows) => (
            <Item
              key={rows[0].id}
              rows={rows}
              onDelete={() => remove(rows[0]).catch(() => setFailed(t('bookmarks.removeError')))}
            />
          ))}
        </ul>
      )}
    </main>
  )
}

function Item({ rows, onDelete }: { rows: SavedVerse[]; onDelete: () => void }) {
  const { t } = useTranslation()
  const color = rows.find((r) => r.highlight_color)?.highlight_color
  const note = rows.find((r) => r.note)?.note
  const label = rows.length > 1 ? groupLabel(rows) : rows[0].reference || rows[0].entity_id
  return (
    <li>
      <header>
        <strong>{label}</strong>
        <IconButton icon={mdiTrashCanOutline} label={`${t('common.delete')}: ${label}`} onClick={onDelete} />
      </header>
      <Link href={entityHref(rows[0].entity_id)!} prefetch={false} className="serif">
        <span className={color ? 'marked' : undefined} style={{ '--mark': color } as React.CSSProperties}>
          {verseProse(rows.map((r) => r.verse_text).join(' '))}
        </span>
      </Link>
      {note && <p>{note}</p>}
    </li>
  )
}
