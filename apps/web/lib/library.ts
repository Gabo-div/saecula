import type {
  BackgroundResponse,
  BibleSearchResponse,
  BooksResponse,
  CalendarDayResponse,
  CalendarYearResponse,
  CatechismListResponse,
  CatechismParagraph,
  CatechismSearchResponse,
  ChapterResponse,
  DailyReadingsResponse,
  DailyVerseResponse,
  RelatedNeighbor,
  RelatedResponse,
  SaintDetail,
  SaintRomcalIdsResponse,
  SaintsListParams,
  SaintsListResponse,
  TranslationsResponse,
} from '@saecula/contracts'
import type { Range } from '@saecula/shared/src/lib/paragraphPages'
import { api } from './api'
import { useSettings } from './settings'

type Params = Record<string, string | number | undefined>

// The texts and the calendar do not change while the page is open, so each request
// is made once.
const kept = new Map<string, Promise<unknown>>()

function get<T>(url: string, params: Params = {}): Promise<T> {
  const key = `${url} ${JSON.stringify(params)}`
  let request = kept.get(key) as Promise<T> | undefined
  if (!request) {
    request = api.get<T>(url, { params }).then((res) => res.data)
    kept.set(key, request)
    request.catch(() => kept.delete(key))
  }
  return request
}

export const forgetLibrary = () => kept.clear()

function edition(): Params {
  const { language, translationId } = useSettings.getState()
  return { lang: language, ...(translationId && { translation: translationId }) }
}

const inLanguage = (): Params => ({ lang: useSettings.getState().language })

export const fetchTranslations = () => get<TranslationsResponse>('/api/bible/translations')
export const fetchBooks = () => get<BooksResponse>('/api/bible/books', edition())

export const fetchChapter = (book: string, chapter: number) =>
  get<ChapterResponse>(`/api/bible/${encodeURIComponent(book)}/${chapter}`, edition())

// fetchVerseChapter loads the chapter where the open edition prints a verse, which
// can be another than the one in its id.
export function fetchVerseChapter(id: string): Promise<ChapterResponse> {
  const [book, chapter] = id.split('.')
  return get(`/api/bible/${encodeURIComponent(book)}/${chapter}`, { ...edition(), verse: id })
}

export const searchBible = (q: string) => get<BibleSearchResponse>('/api/bible/search', { q, ...edition() })
export const fetchDailyVerse = (date: string) => get<DailyVerseResponse>('/api/bible/daily', { ...edition(), date })
export const fetchBackground = () => get<BackgroundResponse>('/api/images/background')
export const fetchReadings = (date: string) => get<DailyReadingsResponse>(`/api/readings/${date}`, edition())
export const fetchCalendarDay = (date: string) => get<CalendarDayResponse>(`/api/calendar/${date}`, inLanguage())
export const fetchCalendarYear = (year: number) =>
  get<CalendarYearResponse>(`/api/calendar/year/${year}`, inLanguage())

export const fetchSaints = (params: SaintsListParams) =>
  get<SaintsListResponse>('/api/saints', { ...inLanguage(), ...params })
export const fetchSaint = (key: string) =>
  get<SaintDetail>(`/api/saints/${encodeURIComponent(key)}`, inLanguage())
// The celebrations of the calendar whose saint has a page.
export const fetchSaintIds = () => get<SaintRomcalIdsResponse>('/api/saints/romcal-ids')

export const fetchRelated = (ids: string[], kinds?: string[]) =>
  get<RelatedResponse>('/api/related', { ...inLanguage(), ids: ids.join(','), kinds: kinds?.join(',') })

export const searchCatechism = (q: string, lang: string) =>
  get<CatechismSearchResponse>('/api/catechism/search', { q, lang })
export const fetchCatechism = ({ from, to }: Range, lang: string) =>
  get<CatechismListResponse>('/api/catechism', { from, to, limit: 50, lang })

export interface CitedParagraph extends CatechismParagraph {
  citations: RelatedNeighbor[]
}

// How long the text waits for its citations once it is here.
const GRACE_MS = 500

// A page of paragraphs with the saints and works they cite. They come together because
// citations make a paragraph taller: added later, they would push the text being read.
export async function fetchCitedParagraphs(range: Range, lang: string): Promise<CitedParagraph[]> {
  const ids = Array.from({ length: range.to - range.from + 1 }, (_, i) => `CCC.${range.from + i}`)
  const cited = fetchRelated(ids, ['Saint', 'Work']).catch((): RelatedResponse => ({}))
  const { paragraphs } = await fetchCatechism(range, lang)
  const byId = await Promise.race([
    cited,
    new Promise<RelatedResponse>((resolve) => setTimeout(() => resolve({}), GRACE_MS)),
  ])
  return paragraphs.map((p) => ({ ...p, citations: byId[`CCC.${p.number}`] ?? [] }))
}
