'use client'

import { Fragment, useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useTranslation } from 'react-i18next'
import { mdiChevronLeft, mdiChevronRight } from '@mdi/js'
import type { Book, Verse } from '@saecula/contracts'
import { EDITIONS } from '@saecula/shared/src/data/editions'
import { adjacentChapter } from '@saecula/shared/src/lib/chapters'
import { verseLines, verseProse } from '@saecula/shared/src/lib/verseText'
import { Icon, Problem, SearchBox, Spinner } from '@/components/ui'
import { useBookmarks } from '@/lib/bookmarks'
import { useLoad } from '@/lib/hooks'
import { fetchBooks, fetchChapter, fetchTranslations, fetchVerseChapter, searchBible } from '@/lib/library'
import { chapterHref, entityHref } from '@/lib/paths'
import { useSettings } from '@/lib/settings'
import { useStreak } from '@/lib/streak'
import { Gloss } from './Gloss'
import { ReaderFrame } from './ReaderFrame'
import { SearchResults } from './SearchResults'
import { useSelection } from './useSelection'

export default function BibleReader({
  book,
  chapter,
  verse,
}: {
  book: string
  chapter: number
  verse: string | null
}) {
  const { t } = useTranslation()
  const router = useRouter()
  const { language, translationId, change } = useSettings()
  const edition = `${language}.${translationId}`
  const highlights = useBookmarks((s) => s.highlightByEntity)
  const { picked, pick, set: setPicked } = useSelection()
  const article = useRef<HTMLElement>(null)

  const books = useLoad(fetchBooks, [edition]).data?.books ?? []
  const translations = useLoad(fetchTranslations, []).data?.translations ?? []
  const { data: content, error, again } = useLoad(
    () => (verse ? fetchVerseChapter(verse) : fetchChapter(book, chapter)),
    [book, chapter, verse, edition],
  )

  // Joel has four chapters in some editions and three in others.
  const last = books.find((b) => b.code === book)?.chapters
  useEffect(() => {
    if (last && chapter > last && !verse) router.replace(chapterHref(book, last))
  }, [last, book, chapter, verse, router])

  useEffect(() => {
    if (!content) return
    useSettings.setState({ book: content.book_code, chapter: content.chapter })
    void useStreak.getState().checkin('bible')
    setPicked(verse ? [verse] : [])
    const target = verse && article.current?.querySelector(`[data-entity="${CSS.escape(verse)}"]`)
    if (target) target.scrollIntoView({ block: 'center' })
    else article.current?.scrollIntoView({ block: 'start' })
  }, [content])

  const before = content && adjacentChapter(books, content.book_code, content.chapter, -1)
  const after = content && adjacentChapter(books, content.book_code, content.chapter, 1)
  // Have the next chapter ready, so turning the page does not wait for it.
  useEffect(() => {
    if (after) fetchChapter(after.code, after.chapter).catch(() => {})
  }, [after?.code, after?.chapter])

  const blocks = useMemo(() => underTitles(content?.verses ?? []), [content])
  const order = useMemo(() => (content?.verses ?? []).map((v) => v.entity_id), [content])
  const prefix = content ? `${content.book_name} ${content.chapter}:` : ''
  const items = (content?.verses ?? [])
    .filter((v) => picked.includes(v.entity_id))
    .map((v) => ({
      id: v.entity_id,
      label: v.label ?? String(v.number),
      reference: `${prefix}${v.label ?? v.number}`,
      text: verseProse(v.text),
    }))

  const chosen = translationId || translations.find((tr) => tr.language_code === language)?.id

  const source = EDITIONS[content?.verses[0]?.translation_id ?? '']

  return (
    <ReaderFrame
      place={`${book}.${chapter}.${verse}`}
      index={<Index books={books} book={content?.book_code ?? book} chapter={content?.chapter ?? chapter} edition={edition} />}
      tools={
        <select
          className="pill"
          aria-label={t('bible.version')}
          value={chosen ?? ''}
          onChange={(e) => change({ translationId: e.target.value })}
        >
          {translations.map((tr) => (
            <option key={tr.id} value={tr.id}>
              {EDITIONS[tr.id]?.name ?? tr.id}
            </option>
          ))}
        </select>
      }
      gloss={<Gloss items={items} prefix={prefix} hint={t('web.reader.pickVerse')} onClose={() => setPicked([])} />}
    >
      {error ? (
        <Problem text={t('bible.loadError')} again={again} />
      ) : !content ? (
        <Spinner />
      ) : (
        <article className="text" ref={article} lang={content.verses[0]?.language_code}>
          <h1>
            <span>{content.book_name}</span> {content.chapter}
          </h1>
          {blocks.map((block) => (
            <Fragment key={block.verses[0].entity_id}>
              {block.title && <h3>{block.title}</h3>}
              <p className="verses">
                {block.verses.map((v) => (
                  <Fragment key={v.entity_id}>
                    <span
                      role="button"
                      tabIndex={0}
                      data-entity={v.entity_id}
                      className={highlights[v.entity_id] ? 'verse marked' : 'verse'}
                      style={{ '--mark': highlights[v.entity_id] } as React.CSSProperties}
                      aria-pressed={picked.includes(v.entity_id)}
                      onClick={(e) => pick(v.entity_id, order, e)}
                      onKeyDown={(e) => {
                        if (e.key !== 'Enter' && e.key !== ' ') return
                        e.preventDefault()
                        pick(v.entity_id, order, e)
                      }}
                    >
                      {v.number > 0 && <sup>{v.label ?? v.number}</sup>}
                      {verseLines(v.text)}
                    </span>{' '}
                  </Fragment>
                ))}
              </p>
            </Fragment>
          ))}
          {source && (
            <footer className="edition" lang={language}>
              <strong>{source.title}</strong>
              <span>{source.rights ? `© ${source.rights}` : t('bible.publicDomain')}</span>
              <span>{t('bible.textFrom', { site: source.site })}</span>
            </footer>
          )}
          <nav className="turn">
            {before && (
              <Link className="pill" href={chapterHref(before.code, before.chapter)}>
                <Icon path={mdiChevronLeft} />
                {before.name} {before.chapter}
              </Link>
            )}
            {after && (
              <Link className="pill" href={chapterHref(after.code, after.chapter)}>
                {after.name} {after.chapter}
                <Icon path={mdiChevronRight} />
              </Link>
            )}
          </nav>
        </article>
      )}
    </ReaderFrame>
  )
}

// underTitles cuts a chapter where the edition prints a title.
function underTitles(verses: Verse[]): { title?: string; verses: Verse[] }[] {
  const blocks: { title?: string; verses: Verse[] }[] = []
  for (const v of verses) {
    if (v.title || blocks.length === 0) blocks.push({ title: v.title, verses: [v] })
    else blocks[blocks.length - 1].verses.push(v)
  }
  return blocks
}

const findVerses = async (q: string) =>
  (await searchBible(q)).results.map((r) => ({
    href: entityHref(r.entity_id)!,
    title: r.reference,
    text: verseProse(r.text),
  }))

function Index({ books, book, chapter, edition }: { books: Book[]; book: string; chapter: number; edition: string }) {
  const { t } = useTranslation()
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(book)
  const current = useRef<HTMLButtonElement>(null)

  useEffect(() => setOpen(book), [book])
  useEffect(() => {
    // Not returned: some browsers answer with a promise, which is no cleanup.
    current.current?.scrollIntoView({ block: 'center' })
  }, [books.length, book])

  return (
    <>
      <SearchBox value={query} onChange={setQuery} label={t('reader.search')} />
      {query.trim().length >= 2 ? (
        <SearchResults query={query.trim()} search={findVerses} edition={edition} />
      ) : (
        (['OT', 'NT'] as const).map((testament) => (
          <section key={testament}>
            <h2>{t(testament === 'OT' ? 'bible.oldTestament' : 'bible.newTestament')}</h2>
            {books
              .filter((b) => b.testament === testament)
              .map((b) => (
                <Fragment key={b.code}>
                  <button
                    type="button"
                    ref={b.code === book ? current : undefined}
                    className={b.code === book ? 'on' : undefined}
                    aria-expanded={open === b.code}
                    onClick={() => setOpen(open === b.code ? '' : b.code)}
                  >
                    {b.name}
                  </button>
                  {open === b.code && (
                    <div className="chapters">
                      {Array.from({ length: b.chapters }, (_, i) => i + 1).map((n) => (
                        <Link
                          key={n}
                          href={chapterHref(b.code, n)}
                          prefetch={false}
                          aria-current={b.code === book && n === chapter ? 'page' : undefined}
                        >
                          {n}
                        </Link>
                      ))}
                    </div>
                  )}
                </Fragment>
              ))}
          </section>
        ))
      )}
    </>
  )
}
