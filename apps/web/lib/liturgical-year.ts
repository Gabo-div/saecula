export type Season = 'advent' | 'christmas' | 'ordinary' | 'lent' | 'triduum' | 'easter'
export type Moment = 'advent' | 'christmas' | 'ash' | 'easter' | 'pentecost'

export interface LiturgicalYear {
  // From the first Sunday of Advent; start counts days from it.
  spans: { season: Season; start: number; days: number }[]
  length: number
  day: number
  season: Season
  until: string
  next: { moment: Moment; date: string }[]
}

// Days are counted from 1970-01-01, a Thursday.
const DAY = 86_400_000
const dayOf = (year: number, month: number, day: number) => Date.UTC(year, month - 1, day) / DAY
const isoOf = (day: number) => new Date(day * DAY).toISOString().slice(0, 10)
const sundayFrom = (day: number) => day + ((3 - (day % 7) + 7) % 7)

// The Gregorian computus, in its anonymous form.
function easterOf(year: number): number {
  const a = year % 19
  const b = Math.floor(year / 100)
  const c = year % 100
  const d = (19 * a + b - Math.floor(b / 4) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30
  const e = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - d - (c % 4)) % 7
  const f = d + e - 7 * Math.floor((a + 11 * d + 22 * e) / 451) + 114
  return dayOf(year, Math.floor(f / 31), (f % 31) + 1)
}

const adventOf = (year: number) => sundayFrom(dayOf(year, 11, 27))

// liturgicalYear is the year of the General Roman Calendar a day falls in.
export function liturgicalYear(today: string): LiturgicalYear {
  const [y, m, d] = today.split('-').map(Number)
  const now = dayOf(y, m, d)
  // The civil year in which most of it falls.
  const year = now >= adventOf(y) ? y + 1 : y
  const easter = easterOf(year)
  const first = adventOf(year - 1)
  const end = adventOf(year)
  const starts: [Season, number][] = [
    ['advent', first],
    ['christmas', dayOf(year - 1, 12, 25)],
    // It ends with the Baptism of the Lord, the Sunday after Epiphany.
    ['ordinary', sundayFrom(dayOf(year, 1, 7)) + 1],
    ['lent', easter - 46],
    ['triduum', easter - 3],
    ['easter', easter],
    ['ordinary', easter + 50],
  ]
  const spans = starts.map(([season, start], i) => ({
    season,
    start: start - first,
    days: (starts[i + 1]?.[1] ?? end) - start,
  }))
  const day = now - first
  const current = spans.findLast((s) => s.start <= day)!

  const nextEaster = easterOf(year + 1)
  const moments: [Moment, number][] = [
    ['christmas', dayOf(year - 1, 12, 25)],
    ['ash', easter - 46],
    ['easter', easter],
    ['pentecost', easter + 49],
    ['advent', end],
    ['christmas', dayOf(year, 12, 25)],
    ['ash', nextEaster - 46],
    ['easter', nextEaster],
  ]
  return {
    spans,
    length: end - first,
    day,
    season: current.season,
    until: isoOf(first + current.start + current.days - 1),
    next: moments
      .filter(([, date]) => date > now)
      .slice(0, 3)
      .map(([moment, date]) => ({ moment, date: isoOf(date) })),
  }
}
