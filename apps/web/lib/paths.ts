export const chapterHref = (book: string, chapter: number) => `/biblia/${book}/${chapter}`
export const paragraphHref = (number: number) => `/catecismo/${number}`

// entityHref is the page of anything the library names by an id, or null when it
// has none. A verse goes with its id: the edition can print it in another chapter.
export function entityHref(id: string): string | null {
  const [first, second] = id.split('.')
  if (first === 'WORK') return null
  if (first === 'CCC') return paragraphHref(Number(second))
  if (first === 'SAINT') return `/santos/${id}`
  if (first === 'LITDAY') return `/calendario?d=${second}`
  return `${chapterHref(first, Number(second))}?v=${id}`
}

// The policy is a page for each language it is written in.
export const privacyHref = (language: string) => (language === 'es' ? '/privacidad' : '/privacy')
export const SUPPORT_EMAIL = 'soporte@saecula.app'
