'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  mdiBookmark,
  mdiBookmarkOutline,
  mdiClose,
  mdiExportVariant,
  mdiPencilOutline,
  mdiTrashCanOutline,
} from '@mdi/js'
import { todayLocalISO } from '@saecula/shared/src/lib/dates'
import { capitalize } from '@saecula/shared/src/lib/text'
import { collapseVerses } from '@saecula/shared/src/lib/verseRange'
import { Phoenix, PhoenixAvatar } from '@/components/Phoenix'
import { ShareDialog } from '@/components/ShareDialog'
import { Icon, IconButton, Spinner } from '@/components/ui'
import { useBookmarks } from '@/lib/bookmarks'
import { showDate } from '@/lib/dates'
import { useLoad } from '@/lib/hooks'
import { fetchBooks, fetchCatechism, fetchRelated } from '@/lib/library'
import { entityHref, paragraphHref } from '@/lib/paths'
import { useSettings } from '@/lib/settings'

export const COLORS = ['#F5D063', '#E88B8B', '#7BAFD4', '#8BC68B', '#B39DDB']
// A verse cited in many paragraphs shows the text of the first ones.
const EXCERPTS = 12
const MASSES = 4

export interface PickedPassage {
  id: string
  // The number as the edition prints it.
  label: string
  reference: string
  text: string
}

interface Related {
  paragraphs: { number: number; text?: string }[]
  masses: { id: string; date: string; name: string }[]
  verses: { id: string; name: string }[]
  people: { id: string; name: string }[]
}

async function loadRelated(id: string, lang: string): Promise<Related> {
  const [related, { books }] = await Promise.all([fetchRelated([id]), fetchBooks()])
  const neighbors = related[id] ?? []
  const of = (kind: string) => neighbors.filter((n) => n.kind === kind && n.relation !== 'FOLLOWS')

  const numbers = [...new Set(of('CatechismParagraph').map((n) => Number(n.id.slice(4))))].sort((a, b) => a - b)
  const texts = await Promise.all(
    numbers.slice(0, EXCERPTS).map((n) =>
      fetchCatechism({ from: n, to: n }, lang).then(
        (page) => page.paragraphs[0]?.text,
        () => undefined,
      ),
    ),
  )
  const names = new Map(books.map((b) => [b.code, b.name]))
  const today = todayLocalISO()
  const masses = new Map(of('LiturgicalDay').map((n) => [n.id, { id: n.id, date: n.id.slice(7), name: n.label }]))
  return {
    paragraphs: numbers.map((number, i) => ({ number, text: texts[i] })),
    masses: [...masses.values()]
      .filter((m) => m.date >= today)
      .sort((a, b) => a.date.localeCompare(b.date))
      .slice(0, MASSES),
    verses: of('Verse').map((n) => {
      const [book, chapter, number] = n.id.split('.')
      return { id: n.id, name: `${names.get(book) ?? book} ${chapter}:${number}` }
    }),
    people: [...of('Saint'), ...of('Work')].map((n) => ({ id: n.id, name: n.label })),
  }
}

// Gloss is the margin of the book: what is done with the passages picked, and what the
// rest of the library says about them.
export function Gloss({
  items,
  prefix,
  hint,
  onClose,
}: {
  items: PickedPassage[]
  // Goes before the numbers: "Juan 1:".
  prefix: string
  hint: string
  onClose: () => void
}) {
  if (items.length === 0) {
    return (
      <aside className="gloss idle">
        <Phoenix pose="read" size={170} />
        <p>{hint}</p>
      </aside>
    )
  }
  const label = `${prefix}${collapseVerses(items.map((i) => i.label))}`
  // A new selection starts without the note or the share card of the one before.
  return <OpenGloss key={items.map((i) => i.id).join()} items={items} label={label} onClose={onClose} />
}

function OpenGloss({ items, label, onClose }: { items: PickedPassage[]; label: string; onClose: () => void }) {
  const { t } = useTranslation()
  const language = useSettings((s) => s.language)
  const { verses, singleByEntity, save, remove, removeColor } = useBookmarks()
  const [writing, setWriting] = useState(false)
  const [note, setNote] = useState('')
  const [sharing, setSharing] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const single = items.length === 1 ? singleByEntity[items[0].id] : undefined
  const passages = items.map((i) => ({ entity_id: i.id, reference: i.reference, verse_text: i.text }))
  const { data: related } = useLoad(() => loadRelated(items[0].id, language), [items[0].id, language])

  const attempt = async (action: () => Promise<void>, failed: string) => {
    setError(null)
    try {
      await action()
      return true
    } catch {
      setError(failed)
      return false
    }
  }

  const paint = (color: string) =>
    attempt(
      () => (single?.highlight_color === color ? removeColor(items[0].id) : save(passages, { highlight_color: color })),
      t('bookmarks.highlightError'),
    )

  const keepNote = async (e: React.FormEvent) => {
    e.preventDefault()
    if (await attempt(() => save(passages, { note: note.trim() }), t('bookmarks.noteError'))) setWriting(false)
  }

  const ids = new Set(items.map((i) => i.id))
  const notes = verses.filter(
    (v, i) =>
      v.note && ids.has(v.entity_id) && (!v.group_id || verses.findIndex((w) => w.group_id === v.group_id) === i),
  )

  useEffect(() => {
    const closeOnEscape = (e: KeyboardEvent) => {
      // The key closes only what is on top.
      if (e.key === 'Escape' && !document.querySelector('dialog')) onClose()
    }
    window.addEventListener('keydown', closeOnEscape)
    return () => window.removeEventListener('keydown', closeOnEscape)
  }, [onClose])

  return (
    <aside className="gloss">
      <header>
        <h2>{label}</h2>
        <IconButton icon={mdiClose} label={t('web.close')} onClick={onClose} />
      </header>

      <div className="scroll">
        <div className="swatches">
          {COLORS.map((color, i) => (
            <button
              key={color}
              type="button"
              style={{ background: color }}
              aria-label={t('web.reader.highlight', { number: i + 1 })}
              aria-pressed={single?.highlight_color === color}
              onClick={() => void paint(color)}
            />
          ))}
        </div>
        <div className="acts">
          <button
            type="button"
            className="pill raised"
            aria-pressed={!!single}
            onClick={() =>
              void attempt(
                () => (single ? remove(single) : save(passages, {})),
                t(single ? 'bookmarks.removeError' : 'bookmarks.saveError'),
              )
            }
          >
            <Icon path={single ? mdiBookmark : mdiBookmarkOutline} size={19} />
            {t(single ? 'bookmarks.saved' : 'web.reader.save')}
          </button>
          <button
            type="button"
            className="pill raised"
            onClick={() => {
              setNote(single?.note ?? '')
              setWriting(true)
            }}
          >
            <Icon path={mdiPencilOutline} size={19} />
            {t('bookmarks.note')}
          </button>
          <button type="button" className="pill raised" onClick={() => setSharing(true)}>
            <Icon path={mdiExportVariant} size={19} />
            {t('bookmarks.share')}
          </button>
        </div>
        {error && (
          <p className="wrong" role="alert">
            {error}
          </p>
        )}

        {writing && (
          <form className="write" onSubmit={(e) => void keepNote(e)}>
            <textarea
              autoFocus
              rows={4}
              value={note}
              aria-label={t('bookmarks.note')}
              placeholder={t(items.length > 1 ? 'bookmarks.noteForSelectedPlaceholder' : 'bookmarks.notePlaceholder')}
              onChange={(e) => setNote(e.target.value)}
            />
            <button className="pill main">{t('bookmarks.saveNote')}</button>
            <button type="button" className="pill raised" onClick={() => setWriting(false)}>
              {t('common.cancel')}
            </button>
          </form>
        )}
        {!writing &&
          notes.map((row) => (
            <div className="note" key={row.id}>
              <p>{row.note}</p>
              <IconButton
                icon={mdiTrashCanOutline}
                label={t('common.delete')}
                onClick={() => void attempt(() => remove(row), t('bookmarks.removeError'))}
              />
            </div>
          ))}

        {related ? <RelatedTexts related={related} /> : <Spinner />}
      </div>

      <Link className="ask" href={`/preguntar?q=${encodeURIComponent(t('web.reader.question', { reference: label }))}`}>
        <PhoenixAvatar size={44} />
        {t('web.reader.askAbout')}
      </Link>
      {sharing && (
        <ShareDialog reference={label} text={items.map((i) => i.text).join(' ')} onClose={() => setSharing(false)} />
      )}
    </aside>
  )
}

function RelatedTexts({ related }: { related: Related }) {
  const { t } = useTranslation()
  const language = useSettings((s) => s.language)
  const { paragraphs, masses, verses, people } = related
  if (paragraphs.length + masses.length + verses.length + people.length === 0) {
    return <p className="quiet">{t('bookmarks.relatedEmpty')}</p>
  }
  return (
    <>
      {paragraphs.length > 0 && (
        <section>
          <h3>{t('web.reader.citedIn')}</h3>
          {paragraphs.map((p) => (
            <Link key={p.number} className="cited" href={paragraphHref(p.number)} prefetch={false}>
              <strong>CCC {p.number}</strong>
              {p.text && <span className="serif">{p.text}</span>}
            </Link>
          ))}
        </section>
      )}
      {verses.length > 0 && (
        <section>
          <h3>{t('web.reader.cites')}</h3>
          <p className="links">
            {verses.map((v) => (
              <Link key={v.id} href={entityHref(v.id)!} prefetch={false}>
                {v.name}
              </Link>
            ))}
          </p>
        </section>
      )}
      {people.length > 0 && (
        <section>
          <h3>{t('web.reader.saints')}</h3>
          <p className="links">
            {people.map((n) => {
              const href = entityHref(n.id)
              return href ? (
                <Link key={n.id} href={href} prefetch={false}>
                  {n.name}
                </Link>
              ) : (
                <i key={n.id}>{n.name}</i>
              )
            })}
          </p>
        </section>
      )}
      {masses.length > 0 && (
        <section>
          <h3>{t('web.reader.readAtMass')}</h3>
          {masses.map((m) => (
            <Link key={m.id} className="mass" href={entityHref(m.id)!} prefetch={false}>
              {capitalize(m.name)}
              <span>
                {showDate(m.date, language, { day: 'numeric', month: 'long', year: 'numeric' })}
              </span>
            </Link>
          ))}
        </section>
      )}
    </>
  )
}
