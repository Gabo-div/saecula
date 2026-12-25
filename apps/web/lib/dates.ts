import type { LanguageCode } from '@saecula/contracts'
import { formatDate } from '@saecula/shared/src/lib/dates'
import { capitalize } from '@saecula/shared/src/lib/text'
import { LOCALES } from './i18n'

export const DAY_AND_MONTH = { weekday: 'long', day: 'numeric', month: 'long' } as const
export const SHORT_DAY = { day: 'numeric', month: 'short' } as const
export const MONTH_AND_YEAR = { month: 'long', year: 'numeric' } as const

// showDate writes an ISO day ("2026-12-25"), whatever the time zone of the browser.
export function showDate(iso: string, language: LanguageCode, options: Intl.DateTimeFormatOptions): string {
  return capitalize(formatDate(new Date(`${iso}T00:00:00Z`), LOCALES[language], { ...options, timeZone: 'UTC' }))
}

// stepMonth moves a month ("2026-12") forward or back.
export function stepMonth(month: string, by: number): string {
  const date = new Date(`${month}-01T00:00:00Z`)
  date.setUTCMonth(date.getUTCMonth() + by)
  return date.toISOString().slice(0, 7)
}

// stepDay moves an ISO day forward or back.
export function stepDay(iso: string, by: number): string {
  const date = new Date(`${iso}T00:00:00Z`)
  date.setUTCDate(date.getUTCDate() + by)
  return date.toISOString().slice(0, 10)
}
