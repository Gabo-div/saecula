'use client'

import Link from 'next/link'
import { useTranslation } from 'react-i18next'
import { splitMatches } from '@saecula/shared/src/lib/matches'
import { Problem, Spinner } from '@/components/ui'
import { useDebounced, useLoad } from '@/lib/hooks'

export interface Found {
  href: string
  title: string
  text: string
}

export function SearchResults({
  query,
  search,
  edition,
}: {
  query: string
  search: (q: string) => Promise<Found[]>
  // What the search looks in: it runs again when it changes.
  edition: string
}) {
  const { t } = useTranslation()
  const settled = useDebounced(query)
  const { data, error, again } = useLoad(() => search(settled), [settled, edition])
  if (error) return <Problem again={again} />
  if (!data) return <Spinner />
  if (data.length === 0) return <p className="quiet">{t('reader.noResults')}</p>
  return (
    <ul className="results" aria-label={t('web.reader.results')}>
      {data.map((r) => (
        <li key={r.href}>
          <Link href={r.href} prefetch={false}>
            <strong>{r.title}</strong>
            <span className="serif">
              {splitMatches(r.text, settled).map((part, i) => (part.match ? <mark key={i}>{part.text}</mark> : part.text))}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  )
}
