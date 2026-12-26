import { afterEach, beforeEach, expect, test } from 'bun:test'
import { act } from 'react'
import BibleReader from '@/components/reader/BibleReader'
import CatechismReader from '@/components/reader/CatechismReader'
import { useBookmarks } from '@/lib/bookmarks'
import '@/lib/i18n'
import { forgetLibrary } from '@/lib/library'
import { useSettings } from '@/lib/settings'
import { byText, click, fakeBackend, refuse, render, submit, type, unmount } from './helpers'
import { routerCalls } from './setup'

const verse = (number: number, text: string, more = {}) => ({
  entity_id: `JHN.1.${number}`,
  number,
  text,
  language_code: 'es',
  translation_id: 'cee_2011',
  ...more,
})
const books = {
  count: 2,
  books: [
    { code: 'LUK', name: 'Lucas', testament: 'NT', chapters: 24 },
    { code: 'JHN', name: 'Juan', testament: 'NT', chapters: 21 },
  ],
}
const john = {
  book_code: 'JHN',
  book_name: 'Juan',
  chapter: 1,
  verses: [
    verse(1, 'En el principio existía el Verbo'),
    verse(2, 'Él estaba en el principio', { title: 'Un título' }),
    verse(3, 'Por medio de él | se hizo todo'),
  ],
}
const routes = {
  'GET /api/bible/books': books,
  'GET /api/bible/translations': { translations: [{ id: 'cee_2011', language_code: 'es', verse_count: 3 }] },
  'GET /api/bible/JHN/1': john,
  'GET /api/related': {
    'JHN.1.1': [
      { id: 'CCC.241', kind: 'CatechismParagraph', relation: 'CITES', outgoing: false, label: 'CCC 241' },
      { id: 'LITDAY.2025-12-25', kind: 'LiturgicalDay', relation: 'READS_GOSPEL', outgoing: false, label: 'Pasado' },
      { id: 'LITDAY.2999-12-25', kind: 'LiturgicalDay', relation: 'READS_GOSPEL', outgoing: false, label: 'Navidad' },
      { id: 'JHN.1.2', kind: 'Verse', relation: 'FOLLOWS', outgoing: true, label: 'JHN 1:2' },
    ],
  },
  'GET /api/catechism': { paragraphs: [{ number: 241, text: 'Por eso los apóstoles confiesan a Jesús' }] },
}

const at = (ui: HTMLElement, id: string) => ui.querySelector(`[data-entity="${id}"]`)
const picked = (ui: HTMLElement) =>
  [...ui.querySelectorAll('[data-entity][aria-pressed=true]')].map((v) => v.getAttribute('data-entity'))
const clickWith = (el: Element | null, keys: MouseEventInit) =>
  act(async () => void el!.dispatchEvent(new MouseEvent('click', { bubbles: true, ...keys })))

beforeEach(() => {
  forgetLibrary()
  routerCalls.length = 0
  useSettings.setState(useSettings.getInitialState())
  useBookmarks.setState(useBookmarks.getInitialState())
})
afterEach(unmount)

test('a chapter shows its verses, their titles and the ways out of it', async () => {
  fakeBackend(routes)
  const ui = await render(<BibleReader book="JHN" chapter={1} verse={null} />)
  expect(ui.querySelector('h1')?.textContent).toBe('Juan 1')
  expect(byText(ui, 'h3', 'Un título')).toBeDefined()
  expect(at(ui, 'JHN.1.3')?.textContent).toContain('Por medio de él\nse hizo todo')
  const links = [...ui.querySelectorAll('.turn a')].map((a) => [a.textContent, a.getAttribute('href')])
  expect(links).toEqual([
    ['Lucas 24', '/biblia/LUK/24'],
    ['Juan 2', '/biblia/JHN/2'],
  ])
  expect(useSettings.getState()).toMatchObject({ book: 'JHN', chapter: 1 })
})

test('a chapter ends with the edition it is read in and who holds its rights', async () => {
  fakeBackend(routes)
  const ui = await render(<BibleReader book="JHN" chapter={1} verse={null} />)
  const cee = ui.querySelector('.edition')!
  expect(cee.textContent).toContain('versión oficial de la Conferencia Episcopal Española')
  expect(cee.textContent).toContain('© Conferencia Episcopal Española')
  expect(cee.textContent).toContain('conferenciaepiscopal.es')
  await unmount()

  forgetLibrary()
  fakeBackend({ ...routes, 'GET /api/bible/JHN/1': { ...john, verses: [verse(1, 'In the beginning', { translation_id: 'web_ce' })] } })
  const free = (await render(<BibleReader book="JHN" chapter={1} verse={null} />)).querySelector('.edition')!
  expect(free.textContent).toContain('World English Bible, Catholic Edition')
  expect(free.textContent).toContain('Dominio público')
  expect(free.textContent).not.toContain('©')
})

test('a verse opens in the chapter where the edition prints it', async () => {
  const sent = fakeBackend({
    ...routes,
    'GET /api/bible/PSA/50': { book_code: 'PSA', book_name: 'Salmos', chapter: 51, verses: [verse(1, 'Misericordia', { entity_id: 'PSA.50.3' })] },
  })
  const ui = await render(<BibleReader book="PSA" chapter={50} verse="PSA.50.3" />)
  expect(ui.querySelector('h1')?.textContent).toBe('Salmos 51')
  expect(picked(ui)).toEqual(['PSA.50.3'])
  expect(sent.find((r) => r.url === '/api/bible/PSA/50')?.params).toMatchObject({ verse: 'PSA.50.3' })
})

test('one click picks a verse, shift goes up to it and ctrl adds it', async () => {
  fakeBackend(routes)
  const ui = await render(<BibleReader book="JHN" chapter={1} verse={null} />)
  await click(at(ui, 'JHN.1.1'))
  expect(picked(ui)).toEqual(['JHN.1.1'])
  await clickWith(at(ui, 'JHN.1.3'), { shiftKey: true })
  expect(picked(ui)).toEqual(['JHN.1.1', 'JHN.1.2', 'JHN.1.3'])
  await clickWith(at(ui, 'JHN.1.2'), { ctrlKey: true })
  expect(picked(ui)).toEqual(['JHN.1.1', 'JHN.1.3'])
  expect(ui.querySelector('.gloss h2')?.textContent).toBe('Juan 1:1, 3')
  await click(at(ui, 'JHN.1.2'))
  expect(picked(ui)).toEqual(['JHN.1.2'])
  await click(at(ui, 'JHN.1.2'))
  expect(picked(ui)).toEqual([])
})

test('beside a verse is what the Catechism says of it and when it will be read', async () => {
  fakeBackend(routes)
  const ui = await render(<BibleReader book="JHN" chapter={1} verse={null} />)
  await click(at(ui, 'JHN.1.1'))
  const gloss = ui.querySelector('.gloss')!
  const cited = gloss.querySelector('a[href="/catecismo/241"]')
  expect(cited?.textContent).toContain('Por eso los apóstoles confiesan a Jesús')
  expect(gloss.querySelector('a[href="/calendario?d=2999-12-25"]')?.textContent).toContain('Navidad')
  expect(gloss.textContent).not.toContain('Pasado')
  expect(gloss.textContent).not.toContain('JHN 1:2')
})

test('a verse is marked, and the same colour again takes the mark away', async () => {
  const saved = { id: '1', entity_id: 'JHN.1.1', group_id: null, highlight_color: '#F5D063', updated_at: '1' }
  const sent = fakeBackend({ ...routes, 'POST /api/bookmarks': saved })
  const ui = await render(<BibleReader book="JHN" chapter={1} verse={null} />)
  await click(at(ui, 'JHN.1.1'))
  await click(ui.querySelector('.swatches button'))
  expect(sent.find((r) => r.method === 'POST' && r.url === '/api/bookmarks')).toMatchObject({
    body: {
      entity_id: 'JHN.1.1',
      reference: 'Juan 1:1',
      verse_text: 'En el principio existía el Verbo',
      highlight_color: '#F5D063',
    },
  })
  expect(at(ui, 'JHN.1.1')?.classList.contains('marked')).toBe(true)

  await click(ui.querySelector('.swatches button'))
  expect(sent.at(-1)).toMatchObject({ method: 'PUT', body: { color: null } })
  expect(at(ui, 'JHN.1.1')?.classList.contains('marked')).toBe(false)
})

test('a note on several verses is kept as one', async () => {
  const sent = fakeBackend({ ...routes, 'POST /api/bookmarks/group': { verses: [] } })
  const ui = await render(<BibleReader book="JHN" chapter={1} verse={null} />)
  await click(at(ui, 'JHN.1.1'))
  await clickWith(at(ui, 'JHN.1.2'), { shiftKey: true })
  await click(byText(ui, 'button', 'Nota'))
  await type(ui.querySelector('.gloss textarea'), 'El principio')
  await submit(ui.querySelector('.gloss form'))
  const post = sent.find((r) => r.method === 'POST' && r.url === '/api/bookmarks/group')
  expect(post?.body).toMatchObject({ note: 'El principio', verses: [{ entity_id: 'JHN.1.1' }, { entity_id: 'JHN.1.2' }] })
  expect(ui.querySelector('.gloss textarea')).toBeNull()
})

test('a note that could not be saved stays written', async () => {
  fakeBackend({ ...routes, 'POST /api/bookmarks': refuse(500) })
  const ui = await render(<BibleReader book="JHN" chapter={1} verse={null} />)
  await click(at(ui, 'JHN.1.1'))
  await click(byText(ui, 'button', 'Nota'))
  await type(ui.querySelector('.gloss textarea'), 'El principio')
  await submit(ui.querySelector('.gloss form'))
  expect(ui.querySelector<HTMLTextAreaElement>('.gloss textarea')?.value).toBe('El principio')
  expect(ui.querySelector('.gloss [role=alert]')?.textContent).toContain('No se pudo guardar la nota')
})

test('a chapter that does not load says so and can be asked for again', async () => {
  fakeBackend({ ...routes, 'GET /api/bible/JHN/1': refuse(500) })
  const ui = await render(<BibleReader book="JHN" chapter={1} verse={null} />)
  expect(ui.querySelector('[role=alert]')).not.toBeNull()
  fakeBackend(routes)
  await click(byText(ui, 'button', 'Reintentar'))
  expect(ui.querySelector('h1')?.textContent).toBe('Juan 1')
})

const paragraphs = {
  ...routes,
  'GET /api/catechism': ({ from, to }: { from: number; to: number }) => ({
    paragraphs: Array.from({ length: to - from + 1 }, (_, i) => ({
      number: from + i,
      text: from + i === 460 ? 'El Verbo se encarnó (2 P 1, 4) para hacernos partícipes' : `Texto ${from + i}`,
    })),
  }),
  'GET /api/related': {
    'CCC.460': [
      { id: 'SAINT.IRENAEUS', kind: 'Saint', relation: 'CITES', outgoing: true, label: 'San Ireneo' },
      { id: 'WORK.X', kind: 'Work', relation: 'CITES', outgoing: true, label: 'Contra las herejías' },
    ],
  },
}

test('the Catechism opens at a paragraph, with its citations as links', async () => {
  fakeBackend(paragraphs)
  const ui = await render(<CatechismReader number={460} />)
  const p = at(ui, 'CCC.460')!
  expect(picked(ui)).toEqual(['CCC.460'])
  expect(p.closest('.paragraph')?.querySelector('a[href="/biblia/2PE/1?v=2PE.1.4"]')?.textContent).toContain('2 P 1, 4')
  expect(p.closest('.paragraph')?.querySelector('a[href="/santos/SAINT.IRENAEUS"]')?.textContent).toContain('San Ireneo')
  expect(p.closest('.paragraph')?.textContent).toContain('Contra las herejías')
})

test('the paragraphs before the one asked for are a click away', async () => {
  fakeBackend(paragraphs)
  const ui = await render(<CatechismReader number={470} />)
  const first = () => ui.querySelector('.paragraph [data-entity]')?.getAttribute('data-entity')
  expect(first()).toBe('CCC.460')
  await click(byText(ui, 'button', 'Ver los párrafos anteriores'))
  expect(first()).toBe('CCC.456')
})

test('shift picks up to a verse although the browser takes it as selecting text', async () => {
  fakeBackend(routes)
  const ui = await render(<BibleReader book="JHN" chapter={1} verse={null} />)
  await click(at(ui, 'JHN.1.1'))
  const range = document.createRange()
  range.setStart(at(ui, 'JHN.1.1')!, 0)
  range.setEnd(at(ui, 'JHN.1.3')!, 1)
  window.getSelection()!.addRange(range)
  expect(window.getSelection()!.toString()).not.toBe('')

  await click(at(ui, 'JHN.1.2'))
  expect(picked(ui)).toEqual(['JHN.1.1'])
  await clickWith(at(ui, 'JHN.1.3'), { shiftKey: true })
  expect(picked(ui)).toEqual(['JHN.1.1', 'JHN.1.2', 'JHN.1.3'])
  expect(window.getSelection()!.toString()).toBe('')
})

test('escape closes the dialog that is open and leaves the gloss', async () => {
  fakeBackend(routes)
  const ui = await render(<BibleReader book="JHN" chapter={1} verse={null} />)
  await click(at(ui, 'JHN.1.1'))
  const dialog = document.body.appendChild(document.createElement('dialog'))
  const escape = () =>
    act(async () => void window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })))
  await escape()
  expect(picked(ui)).toEqual(['JHN.1.1'])
  dialog.remove()
  await escape()
  expect(picked(ui)).toEqual([])
})
