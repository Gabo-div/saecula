import { afterEach, expect, test } from 'bun:test'
import { PRAYERS } from '@saecula/contracts/src/prayers'
import BiblePage from '@/app/biblia/page'
import CatechismPage from '@/app/catecismo/page'
import ChatPage from '@/app/chat/page'
import LecturasPage from '@/app/lecturas/page'
import PrayersPage from '@/app/prayers/page'
import { localISODate, shiftISODate } from '@/lib/dates'
import { byText, click, deferred, fakeBackend, render, type, unmount } from './helpers'

afterEach(unmount)

// Shaped like the backend's real answers, not like the page expects them.
test('readings show what each one is, where it is from, and its options', async () => {
  const verse = (entity_id: string, text: string) => ({ entity_id, book_code: 'JHN', chapter: 20, number: 1, text })
  const sent = fakeBackend({
    [`GET /api/readings/${localISODate(new Date())}`]: {
      date: '2026-04-05', lang: 'es', title: 'Domingo de Pascua',
      readings: [
        { type: 'reading_1', reference: 'Hechos 10:34', verses: [verse('ACT.10.34', 'Pedro tomó la palabra')] },
        { type: 'gospel', reference: 'Juan 20:1-9', verses: [verse('JHN.20.1', 'El primer día')] },
        { type: 'gospel', reference: 'Mateo 28:1-10', alternative: true, verses: [verse('MAT.28.1', 'Pasado el sábado')] },
      ],
    },
  })
  const ui = await render(<LecturasPage />)
  for (const text of ['Domingo de Pascua', 'Primera lectura', 'Hechos 10:34', 'Juan 20:1-9', 'O bien: Evangelio', 'Mateo 28:1-10', 'El primer día']) {
    expect(ui.textContent).toContain(text)
  }
  expect(sent[0].params).toEqual({ lang: 'es' })
})

test('editions are listed by name, and the reader opens in Spanish', async () => {
  const sent = fakeBackend({
    'GET /api/bible/translations': {
      translations: [
        { id: 'web_ce', language_code: 'en', verse_count: 1 },
        { id: 'cee_2011', language_code: 'es', verse_count: 1 },
      ],
    },
    'GET /api/bible/books': { count: 1, books: [{ code: 'GEN', name: 'Génesis', chapters: 50 }] },
    'GET /api/bible/GEN/1': { book_code: 'GEN', book_name: 'Génesis', chapter: 1, lang: 'es', verses: [] },
  })
  const ui = await render(<BiblePage />)
  expect([...ui.querySelectorAll('option')].map((o) => o.textContent)).toContain('CEE 2011 · ES')
  const last = sent.filter((r) => r.url === '/api/bible/GEN/1').at(-1)
  expect(last?.params).toMatchObject({ translation: 'cee_2011' })
})

test('search results show their text as text', async () => {
  fakeBackend({
    'GET /api/catechism': { lang: 'es', from: 1, has_more: false, paragraphs: [] },
    'GET /api/catechism/search': { query: 'gracia', lang: 'es', results: [{ number: 1996, snippet: 'la «gracia» <img src=x onerror=alert(1)>' }] },
  })
  const ui = await render(<CatechismPage />)
  await type(ui.querySelector('input'), 'gracia')
  await click(byText(ui, 'button', 'Buscar'))
  const hit = ui.querySelector('.reader-search-text')
  expect(hit?.textContent).toBe('la «gracia» <img src=x onerror=alert(1)>')
  expect(hit?.querySelector('img')).toBeNull()
})

test('prayers are the shared ones', async () => {
  const ui = await render(<PrayersPage />)
  await click(byText(ui, 'button', 'Latina'))
  await click(byText(ui, 'h3', 'Angele Dei')?.parentElement)
  expect(ui.querySelector('.reader-prayer-detail')?.textContent).toBe(PRAYERS.find((p) => p.id === 'guardian-angel')!.text.la)
  expect(ui.textContent).toContain('illumina')
})

test('retry asks the same question again', async () => {
  const bodies: string[] = []
  globalThis.fetch = (async (_url: string, init: RequestInit) => {
    bodies.push(JSON.parse(String(init.body)).message)
    return new Response('{}', { status: 500 })
  }) as unknown as typeof fetch
  const ui = await render(<ChatPage />)
  await type(ui.querySelector('input'), '¿Qué es la gracia?')
  await click(byText(ui, 'button', 'Enviar'))
  await click(byText(ui, 'span', 'Reintentar'))
  expect(bodies).toEqual(['¿Qué es la gracia?', '¿Qué es la gracia?'])
  expect(ui.querySelectorAll('.reader-chat-msg.user')).toHaveLength(1)
})

test('a long Catechism section can be read to the end', async () => {
  const page = ({ from }: { from: number }) => ({
    lang: 'es', from, has_more: from < 81,
    paragraphs: Array.from({ length: 80 }, (_, i) => ({ number: from + i, text: `texto ${from + i}` })),
  })
  fakeBackend({ 'GET /api/catechism': page })
  const ui = await render(<CatechismPage />)
  expect(ui.textContent).toContain('texto 80')
  await click(byText(ui, 'button', 'Siguiente →'))
  expect(ui.textContent).toContain('texto 160')
  expect(ui.textContent).not.toContain('texto 80 ')
  expect((byText(ui, 'button', 'Siguiente →') as HTMLButtonElement).disabled).toBe(true)
  await click(byText(ui, 'button', '← Anterior'))
  expect(ui.textContent).toContain('texto 1')
  expect((byText(ui, 'button', '← Anterior') as HTMLButtonElement).disabled).toBe(true)
})

test('stepping quickly never shows the readings of another day', async () => {
  const slow = deferred()
  const today = localISODate(new Date())
  const day = (reference: string) => ({ date: '', lang: 'es', readings: [{ type: 'gospel', reference, verses: [] }] })
  fakeBackend({
    [`GET /api/readings/${today}`]: () => slow.promise,
    [`GET /api/readings/${shiftISODate(today, 1)}`]: day('Lucas 2:1-14'),
  })
  const ui = await render(<LecturasPage />)
  await click(byText(ui, 'button', 'Siguiente →'))
  await slow.release(day('Marcos 1:1'))
  expect(ui.textContent).toContain('Lucas 2:1-14')
  expect(ui.textContent).not.toContain('Marcos 1:1')
})

test('turning pages quickly never shows another chapter', async () => {
  const slow = deferred()
  const chapter = (n: number) => ({ book_code: 'GEN', book_name: 'Génesis', chapter: n, lang: 'es', verses: [{ number: 1, text: `capítulo ${n}` }] })
  fakeBackend({
    'GET /api/bible/translations': { translations: [] },
    'GET /api/bible/books': { count: 1, books: [{ code: 'GEN', name: 'Génesis', chapters: 50 }] },
    'GET /api/bible/GEN/1': () => slow.promise,
    'GET /api/bible/GEN/2': chapter(2),
  })
  const ui = await render(<BiblePage />)
  await click(byText(ui, 'button', 'Siguiente →'))
  await slow.release(chapter(1))
  expect(ui.querySelector('.reader-chapter')?.textContent).toContain('capítulo 2')
})
