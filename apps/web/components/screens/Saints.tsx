'use client'

import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { mdiAccount } from '@mdi/js'
import type { SaintListItem, SaintSort } from '@saecula/contracts'
import { capitalize } from '@saecula/shared/src/lib/text'
import { Icon, Problem, SearchBox, Spinner } from '@/components/ui'
import { showDate } from '@/lib/dates'
import { useDebounced, useLoad } from '@/lib/hooks'
import { fetchSaints } from '@/lib/library'
import { useSettings } from '@/lib/settings'

const PAGE = 48

export default function Saints() {
  const { t } = useTranslation()
  const language = useSettings((s) => s.language)
  const [query, setQuery] = useState('')
  const q = useDebounced(query.trim())
  const [month, setMonth] = useState(0)
  const [sort, setSort] = useState<SaintSort>('name')
  const [more, setMore] = useState<{ to: unknown; saints: SaintListItem[] } | null>(null)

  const first = useLoad(() => fetchSaints({ q, month, sort, limit: PAGE, offset: 0 }), [q, month, sort, language])
  const saints = [...(first.data?.saints ?? []), ...(more?.to === first.data ? (more?.saints ?? []) : [])]
  const total = first.data?.total ?? 0

  const end = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!end.current || saints.length >= total) return
    const seen = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return
      seen.disconnect()
      // The list keeps what it has when a page fails.
      fetchSaints({ q, month, sort, limit: PAGE, offset: saints.length }).then(
        (page) =>
          setMore((now) => ({
            to: first.data,
            saints: [...(now?.to === first.data ? now!.saints : []), ...page.saints],
          })),
        () => {},
      )
    })
    seen.observe(end.current)
    return () => seen.disconnect()
  }, [saints.length, total, first.data])

  return (
    <main className="wide saints">
      <h1>{t('saints.title')}</h1>
      <div className="filters">
        <SearchBox value={query} onChange={setQuery} label={t('saints.searchPlaceholder')} />
        <select
          className="pill"
          aria-label={t('web.calendar.month')}
          value={month}
          // The search looks in the whole year.
          disabled={q !== ''}
          onChange={(e) => setMonth(Number(e.target.value))}
        >
          <option value={0}>{t('saints.monthAll')}</option>
          {Array.from({ length: 12 }, (_, m) => (
            <option key={m} value={m + 1}>
              {showDate(`2026-${String(m + 1).padStart(2, '0')}-01`, language, { month: 'long' })}
            </option>
          ))}
        </select>
        <select className="pill" aria-label={t('web.saints.sort')} value={sort} onChange={(e) => setSort(e.target.value as SaintSort)}>
          <option value="name">{t('web.saints.byName')}</option>
          <option value="feast">{t('web.saints.byFeast')}</option>
        </select>
      </div>

      {first.error ? (
        <Problem text={t('saints.loadError')} again={first.again} />
      ) : !first.data ? (
        <Spinner />
      ) : saints.length === 0 ? (
        <p className="quiet">{t('saints.noResults')}</p>
      ) : (
        <ul className="portraits">
          {saints.map((s) => (
            <li key={s.id}>
              <Link href={`/santos/${s.id}`} prefetch={false}>
                <span className="portrait">
                  <Icon path={mdiAccount} size={64} />
                  {s.image_url && <img src={s.image_url} alt="" loading="lazy" />}
                </span>
                <strong>{s.name}</strong>
                <small>{capitalize(s.role === 'father' ? t('saints.roleFather') : s.title || t('saints.roleSaint'))}</small>
              </Link>
            </li>
          ))}
        </ul>
      )}
      <div ref={end} />
    </main>
  )
}
