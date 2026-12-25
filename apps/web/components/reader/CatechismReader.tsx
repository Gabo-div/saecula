'use client'

import { Fragment, useCallback, useEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import Link from 'next/link'
import { useTranslation } from 'react-i18next'
import { mdiChevronRight } from '@mdi/js'
import { CATECHISM_PARTS, CATECHISM_PROLOGUE, type CatechismEntry, type CatechismLang } from '@saecula/shared/src/data/catechism'
import { splitCitations } from '@saecula/shared/src/lib/bibleCitations'
import { groupEntries, sectionForParagraph, type Section } from '@saecula/shared/src/lib/catechismSections'
import { joinPage, pageAfter, pageAround, pageBefore, type Range } from '@saecula/shared/src/lib/paragraphPages'
import { Icon, Problem, SearchBox, Spinner } from '@/components/ui'
import { useBookmarks } from '@/lib/bookmarks'
import { useLoad } from '@/lib/hooks'
import { LANGUAGES } from '@/lib/i18n'
import { fetchCitedParagraphs, searchCatechism, type CitedParagraph } from '@/lib/library'
import { entityHref, paragraphHref } from '@/lib/paths'
import { useSettings } from '@/lib/settings'
import { useStreak } from '@/lib/streak'
import { Gloss } from './Gloss'
import { ReaderFrame } from './ReaderFrame'
import { SearchResults } from './SearchResults'
import { useSelection } from './useSelection'

const LAST = 2865
const NONE: CitedParagraph[] = []
const idOf = (number: number) => `CCC.${number}`

export default function CatechismReader({ number }: { number: number }) {
  const { t } = useTranslation()
  const appLanguage = useSettings((s) => s.language)
  const [lang, setLang] = useState<CatechismLang>(appLanguage)
  useEffect(() => setLang(appLanguage), [appLanguage])
  const highlights = useBookmarks((s) => s.highlightByEntity)
  const { picked, pick, set: setPicked } = useSelection()
  const article = useRef<HTMLElement>(null)
  const section = sectionForParagraph(number)

  const { data: first, loading, error, again } = useLoad(
    () => fetchCitedParagraphs(pageAround(section, number), lang),
    [number, lang],
  )
  // The pages added around the first one, which is replaced when the place changes.
  const [added, setAdded] = useState<{ to: CitedParagraph[]; items: CitedParagraph[] } | null>(null)
  const items = first ? (added?.to === first ? added.items : first) : NONE
  const order = items.map((p) => idOf(p.number))
  const before = first && !loading ? pageBefore(section, items[0].number) : null
  const after = first && !loading ? pageAfter(section, items[items.length - 1].number) : null

  const find = (id: string) => article.current?.querySelector(`[data-entity="${id}"]`)

  useEffect(() => {
    if (!first) return
    void useStreak.getState().checkin('catechism')
    // The start of a section is opened to read it, any other paragraph to see it.
    const start = number === section.from
    setPicked(start ? [] : [idOf(number)])
    if (start) article.current?.scrollIntoView({ block: 'start' })
    else find(idOf(number))?.scrollIntoView({ block: 'center' })
    // With the text of the new place, not before it arrives.
  }, [first])

  const extend = async (range: Range) => {
    if (!first) return
    // What is loaded stays when a page fails; coming back to that end asks again.
    const page = await fetchCitedParagraphs(range, lang).catch(() => [])
    const top = items[0].number
    flushSync(() =>
      setAdded((now) => ({ to: first, items: joinPage(now?.to === first ? now.items : first, page) })),
    )
    // The text that was being read must not move when more comes over it.
    if (range.to < top) find(idOf(top))?.scrollIntoView({ block: 'start' })
  }

  const end = useRef<HTMLDivElement>(null)
  const extendDown = useRef(() => {})
  extendDown.current = () => after && void extend(after)
  useEffect(() => {
    if (!end.current) return
    const seen = new IntersectionObserver(([entry]) => entry.isIntersecting && extendDown.current(), {
      rootMargin: '900px',
    })
    seen.observe(end.current)
    return () => seen.disconnect()
  }, [items.length])

  const chosen = items
    .filter((p) => picked.includes(idOf(p.number)))
    .map((p) => ({
      id: idOf(p.number),
      label: String(p.number),
      reference: `${t('catechism.title')} ${p.number}`,
      text: p.text,
    }))

  return (
    <ReaderFrame
      place={`${number}`}
      index={<Index section={section} lang={lang} />}
      tools={
        <select
          className="pill"
          aria-label={t('catechism.translation')}
          value={lang}
          onChange={(e) => setLang(e.target.value as CatechismLang)}
        >
          {LANGUAGES.map((l) => (
            <option key={l.code} value={l.code}>
              {l.name}
            </option>
          ))}
        </select>
      }
      gloss={
        <Gloss
          items={chosen}
          prefix={`${t('catechism.title')} `}
          hint={t('web.reader.pickParagraph')}
          onClose={() => setPicked([])}
        />
      }
    >
      {error ? (
        <Problem text={t('catechism.loadError')} again={again} />
      ) : items.length === 0 ? (
        <Spinner />
      ) : (
        <article className="text catechism" ref={article} lang={lang}>
          <h1>{section.label[lang]}</h1>
          {before && (
            <button type="button" className="pill" onClick={() => void extend(before)}>
              {t('web.reader.earlier')}
            </button>
          )}
          {items.map((p) => (
            <Paragraph
              key={p.number}
              item={p}
              mark={highlights[idOf(p.number)]}
              picked={picked.includes(idOf(p.number))}
              onPick={(e) => pick(idOf(p.number), order, e)}
            />
          ))}
          <div ref={end} />
          {!after && section.to < LAST && (
            <nav className="turn">
              <Link className="pill" href={paragraphHref(section.to + 1)}>
                {t('web.reader.continueAt', { number: section.to + 1 })}
                <Icon path={mdiChevronRight} />
              </Link>
            </nav>
          )}
        </article>
      )}
    </ReaderFrame>
  )
}

function Paragraph({
  item,
  mark,
  picked,
  onPick,
}: {
  item: CitedParagraph
  mark?: string
  picked: boolean
  onPick: (e: React.MouseEvent) => void
}) {
  return (
    <div className="paragraph">
      <button type="button" data-entity={idOf(item.number)} aria-pressed={picked} onClick={onPick}>
        {item.number}
      </button>
      {/* The number is the button; the text is only a larger place to click. */}
      <p
        className={mark ? 'marked' : undefined}
        style={{ '--mark': mark } as React.CSSProperties}
        onClick={(e) => !(e.target as Element).closest('a') && onPick(e)}
      >
        {splitCitations(item.text).map((part, i) =>
          part.verse ? (
            <Link
              key={i}
              href={entityHref(`${part.verse.book}.${part.verse.chapter}.${part.verse.number}`)!}
              prefetch={false}
            >
              {part.text}
            </Link>
          ) : (
            <Fragment key={i}>{part.text}</Fragment>
          ),
        )}
      </p>
      {item.citations.length > 0 && (
        <p className="sources">
          {item.citations.map((n) => {
            const href = entityHref(n.id)
            return href ? (
              <Link key={n.id} href={href} prefetch={false}>
                {n.image_url && <img src={n.image_url} alt="" loading="lazy" />}
                {n.label}
              </Link>
            ) : (
              <i key={n.id}>{n.label}</i>
            )
          })}
        </p>
      )}
    </div>
  )
}

function Index({ section, lang }: { section: Section; lang: CatechismLang }) {
  const { t } = useTranslation()
  const [query, setQuery] = useState('')
  const search = useCallback(
    async (q: string) =>
      (await searchCatechism(q, lang)).results.map((r) => ({
        href: paragraphHref(r.number),
        title: `${t('catechism.title')} ${r.number}`,
        text: r.snippet,
      })),
    [lang, t],
  )

  const article = (e: Pick<CatechismEntry, 'from' | 'to' | 'label'>) => (
    <Link
      key={e.from}
      href={paragraphHref(e.from!)}
      prefetch={false}
      aria-current={e.from === section.from && e.to === section.to ? 'page' : undefined}
    >
      {e.label[lang]}
      <small>
        {e.from}–{e.to}
      </small>
    </Link>
  )
  const holds = (r: { from: number; to: number }) => section.from >= r.from && section.to <= r.to

  return (
    <>
      <SearchBox value={query} onChange={setQuery} label={t('reader.search')} />
      {query.trim().length >= 2 ? (
        <SearchResults query={query.trim()} search={search} edition={lang} />
      ) : (
        <>
          {article(CATECHISM_PROLOGUE)}
          {CATECHISM_PARTS.map((part) => (
            // The first part counts from 1, where the prologue is.
            <details key={part.key} open={section.from > CATECHISM_PROLOGUE.to && holds(part)}>
              <summary>
                <b>{part.roman}</b>
                {part.name[lang]}
              </summary>
              {groupEntries(part.entries).map((g) =>
                g.header ? (
                  <details key={g.from} open={holds(g)}>
                    <summary>{g.header.label[lang]}</summary>
                    {g.articles.map(article)}
                  </details>
                ) : (
                  g.articles.map(article)
                ),
              )}
            </details>
          ))}
        </>
      )}
    </>
  )
}
