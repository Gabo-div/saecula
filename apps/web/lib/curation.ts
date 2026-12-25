import type {
  BibleSearchResponse,
  Book,
  BooksResponse,
  CalendarYearResponse,
  CatechismListResponse,
  CatechismParagraph,
  CatechismSearchResponse,
  ChapterResponse,
  ContentCoverage,
  CuratedDay,
  CuratedDayEdit,
  CuratedSaint,
  CuratedSaintEdit,
  Picture,
  PictureEdit,
} from '@saecula/contracts'
import { splitCitations } from '@saecula/shared/src/lib/bibleCitations'
import { capitalize } from '@saecula/shared/src/lib/text'
import { verseProse } from '@saecula/shared/src/lib/verseText'
import { api, apiErrorMessage, errorStatus } from './api'
import { stepDay } from './dates'
import { forgetLibrary } from './library'

const get = async <T>(url: string, params?: object) => (await api.get<T>(url, { params })).data

// The panel is in Spanish, whatever language its admin reads the app in.
const lang = 'es'

export const curationApi = {
  coverage: (from: string) => get<ContentCoverage>('/api/curation/coverage', { from }),
  days: async (from: string, to: string) =>
    (await get<{ days: CuratedDay[] }>('/api/curation/days', { from, to })).days,
  async saveDay(date: string, edit: CuratedDayEdit) {
    await api.put(`/api/curation/days/${date}`, edit)
    // The rest of the site keeps the day and the calendar it already asked for.
    forgetLibrary()
  },

  pictures: async () => (await get<{ pictures: Picture[] }>('/api/curation/pictures')).pictures,
  async addPicture(file: File, fields: PictureEdit): Promise<Picture> {
    const form = new FormData()
    for (const [name, value] of Object.entries(fields)) form.append(name, String(value))
    form.append('file', file)
    return (await api.post<Picture>('/api/curation/pictures', form)).data
  },
  updatePicture: (id: string, fields: PictureEdit) => api.put(`/api/curation/pictures/${encodeURIComponent(id)}`, fields),
  removePicture: (id: string) => api.delete(`/api/curation/pictures/${encodeURIComponent(id)}`),

  saints: async () => (await get<{ saints: CuratedSaint[] }>('/api/curation/saints')).saints,
  async addSaint(id: string, saint: CuratedSaintEdit) {
    await api.post('/api/curation/saints', { id, ...saint })
    forgetLibrary()
  },
  async updateSaint(id: string, saint: CuratedSaintEdit) {
    await api.put(`/api/curation/saints/${encodeURIComponent(id)}`, saint)
    forgetLibrary()
  },
  // The celebrations of a year that honour a saint, by date.
  async feasts(year: number): Promise<{ id: string; date: string; name: string }[]> {
    const { days } = await get<CalendarYearResponse>(`/api/calendar/year/${year}`, { lang })
    return Object.keys(days)
      .sort()
      .flatMap((date) => days[date].filter((c) => c.sanctoral).map(({ id, name }) => ({ id, date, name })))
  },
}

const REFUSED: Record<number, string> = {
  409: 'Ya existe, o todavía se está usando.',
  413: 'El archivo pesa más de 20 MB.',
  422: 'Ese texto no está en los tres idiomas: algunos lectores verían la tarjeta vacía. Elige otro.',
  503: 'El servidor no tiene los datos de R2, así que no puede guardar imágenes.',
}

export function curationError(error: unknown): string {
  return REFUSED[errorStatus(error) ?? 0] ?? apiErrorMessage(error)
}

// --- Texts as the admin writes them --------------------------------------------

export interface Passage {
  ids: string[]
  reference: string
  text: string
}

export interface Option<T> {
  key: string
  title: string
  text: string
  value: T
}

// What a field finds: the thing itself, or a list to choose from.
export type Answer<T> = { found: T } | { options: Option<T>[] }

const fold = (text: string) =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()

// bookCode finds a book by its code, its abbreviation or its name. The Spanish edition
// names some of them without their number, so the number is read apart.
function bookCode(written: string, books: Book[]): string | undefined {
  const code = written.toUpperCase().replace(/ /g, '')
  if (books.some((b) => b.code === code)) return code

  const [, number = '', name] = written.match(/^([1-3])?[\s.]*(.*)$/)!
  const cited = splitCitations(`${number} ${capitalize(name.toLowerCase())} 1, 1`).find((part) => part.verse)?.verse
  if (cited) return cited.book

  const wanted = fold(name)
  if (wanted.length < 3) return undefined
  const sameKind = books.filter((b) => /^\d/.test(b.code) === Boolean(number))
  const plain = (b: Book) => fold(b.name.replace(/^\d[\s.]*/, ''))
  const book =
    sameKind.find((b) => plain(b) === wanted) ??
    sameKind.find((b) => plain(b).split(' ').some((word) => word.startsWith(wanted)))
  return book && number + book.code.slice(number.length)
}

// parsePassage reads "Lucas 1, 46-49", "Lc 1,46-49" or "LUK.1.46-49".
export function parsePassage(text: string, books: Book[]) {
  const parts = text.trim().match(/^(.+?)[\s.]*(\d{1,3})\s*[.,:]\s*(\d{1,3})(?:\s*[-–—]\s*(\d{1,3}))?$/)
  if (!parts) return null
  const book = bookCode(parts[1], books)
  const [chapter, first] = [Number(parts[2]), Number(parts[3])]
  const last = Number(parts[4] ?? first)
  return book && last >= first ? { book, chapter, first, last } : null
}

// lookUpPassage finds the verses the Spanish edition prints at a place, or the ones
// that have some words. Their ids can have another chapter or number.
export async function lookUpPassage(text: string): Promise<Answer<Passage>> {
  const { books } = await get<BooksResponse>('/api/bible/books', { lang })
  const place = parsePassage(text, books)
  if (!place) {
    const { results } = await get<BibleSearchResponse>('/api/bible/search', { q: text.trim(), lang })
    return {
      options: results.map((r) => ({
        key: r.entity_id,
        title: r.reference,
        text: verseProse(r.text),
        value: { ids: [r.entity_id], reference: r.reference, text: r.text },
      })),
    }
  }

  const { book, chapter, first, last } = place
  const none = new Error(`La Biblia de la CEE no tiene entero ese pasaje de ${books.find((b) => b.code === book)?.name} ${chapter}.`)
  const page = await get<ChapterResponse>(`/api/bible/${book}/${chapter}`, { lang }).catch((error: unknown) => {
    throw errorStatus(error) === 404 ? none : error
  })
  const verses = page.verses.filter((v) => v.number >= first && v.number <= last)
  if (![first, last].every((n) => verses.some((v) => v.number === n))) throw none
  return {
    found: {
      ids: verses.map((v) => v.entity_id),
      reference: `${page.book_name} ${chapter}:${first === last ? first : `${first}-${last}`}`,
      text: verses.map((v) => v.text).join(' '),
    },
  }
}

// lookUpParagraphs finds Catechism paragraphs by number ("293, 294") or by words.
export async function lookUpParagraphs(text: string): Promise<Answer<CatechismParagraph[]>> {
  if (/[^\d\s,;.]/.test(text)) {
    const { results } = await get<CatechismSearchResponse>('/api/catechism/search', { q: text.trim(), lang })
    return {
      options: results.map(({ number, snippet }) => ({
        key: String(number),
        title: `CCC ${number}`,
        text: snippet,
        value: [{ number, text: snippet }],
      })),
    }
  }
  const numbers = [...new Set(text.match(/\d+/g)?.map(Number))]
  const found = await Promise.all(
    numbers.map(async (from) => {
      const { paragraphs } = await get<CatechismListResponse>('/api/catechism', { from, to: from, lang })
      const paragraph = paragraphs.find((p) => p.number === from)
      if (!paragraph) throw new Error(`El Catecismo no tiene el párrafo ${from}.`)
      return paragraph
    }),
  )
  return { found }
}

// --- How far the content reaches -------------------------------------------------

export interface Run {
  from: string
  to: string
  days: number
}

// runsOf joins sorted dates into stretches without a gap.
export function runsOf(dates: string[]): Run[] {
  const runs: Run[] = []
  for (const date of dates) {
    const last = runs.at(-1)
    if (last && stepDay(last.to, 1) === date) {
      last.to = date
      last.days++
    } else runs.push({ from: date, to: date, days: 1 })
  }
  return runs
}

// missingDays gives the holes between a day and the last date there is.
export function missingDays(dates: string[], from: string): string[] {
  const have = new Set(dates)
  const missing: string[] = []
  for (let day = from; day < (dates.at(-1) ?? ''); day = stepDay(day, 1)) if (!have.has(day)) missing.push(day)
  return missing
}

// saintIdFor makes the id of a saint from a feast or a name: "SAINT.FAUSTINA_KOWALSKA".
export const saintIdFor = (name: string) =>
  `SAINT.${fold(name)
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 80)
    .toUpperCase()}`
