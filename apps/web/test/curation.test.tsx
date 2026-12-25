import { afterEach, beforeEach, describe, expect, setSystemTime, test } from 'bun:test'
import type { ContentCoverage, CuratedDay, CuratedSaint, Picture } from '@saecula/contracts'
import AdminLayout from '@/app/admin/layout'
import Dashboard from '@/components/admin/Dashboard'
import DayPreview from '@/components/admin/DayPreview'
import Pictures from '@/components/admin/Pictures'
import Planner from '@/components/admin/Planner'
import SaintsEditor from '@/components/admin/SaintsEditor'
import { useAuth } from '@/lib/auth-store'
import { lookUpParagraphs, lookUpPassage, missingDays, parsePassage, runsOf } from '@/lib/curation'
import { stepDay } from '@/lib/dates'
import i18n from '@/lib/i18n'
import { byText, click, fakeBackend, refuse, render, submit, type, unmount } from './helpers'
import { location } from './setup'

const books = {
  count: 6,
  books: [
    ['ECC', 'Eclesiastés'],
    ['MAT', 'Mateo'],
    ['LUK', 'Lucas'],
    ['1CO', '1 Corintios'],
    ['2CO', 'Corintios'],
    ['REV', 'Libro del apocalipsis'],
  ].map(([code, name]) => ({ code, name })),
}

const day = (date: string, change: Partial<CuratedDay> = {}): CuratedDay => ({
  date,
  curated: true,
  verse_ids: ['MAT.13.44'],
  reference: 'Mateo 13:44',
  text: 'El reino de los cielos se parece a un tesoro.',
  paragraphs: [{ number: 546, text: 'Jesús llama a entrar en el Reino.' }],
  image_id: 'raphael-transfiguration',
  image_url: 'https://img.test/raphael-600.jpg',
  celebrations: [
    {
      id: 'feria',
      name: `Feria del ${date}`,
      rank: 'WEEKDAY',
      rank_name: 'ferial',
      colors: ['GREEN'],
      season: 'ORDINARY_TIME',
      season_name: 'Tiempo Ordinario',
      holy_day: false,
      optional: false,
      sanctoral: false,
    },
  ],
  own_celebration: null,
  ...change,
})

const monthOf = ({ from, to }: { from: string; to: string }) => {
  const days: CuratedDay[] = []
  for (let date = from; date <= to; date = stepDay(date, 1)) days.push(day(date))
  return { days }
}

const picture = (id: string, change: Partial<Picture> = {}): Picture => ({
  id,
  title: `Título de ${id}`,
  artist: 'Rafael',
  source_url: 'https://commons.test/a',
  license: 'Public Domain',
  license_url: '',
  attribution: 'Rafael (Public Domain)',
  is_background: false,
  url: `https://img.test/${id}-600.jpg`,
  days: 0,
  last_day: '',
  saint_ids: [],
  ...change,
})

const verse = (number: number, id: string, text: string) => ({ entity_id: id, number, text })
const routes = {
  'GET /api/bible/books': books,
  'GET /api/bible/LUK/1': {
    book_code: 'LUK',
    book_name: 'Lucas',
    chapter: 1,
    verses: [verse(45, 'LUK.1.45', 'Bienaventurada.'), verse(46, 'LUK.1.46', 'María dijo:'), verse(47, 'LUK.1.47', '«Proclama mi alma».')],
  },
  'GET /api/bible/search': {
    query: 'tesoro',
    results: [{ entity_id: 'MAT.6.21', reference: 'Mateo 6:21', text: 'Donde está tu tesoro.' }],
  },
  'GET /api/catechism': ({ from }: { from: number }) => ({
    paragraphs: from <= 2865 ? [{ number: from, text: `Párrafo ${from}` }] : [],
  }),
  'GET /api/catechism/search': { results: [{ number: 27, snippet: 'El deseo de Dios' }] },
  'GET /api/curation/days': monthOf,
  'GET /api/curation/pictures': {
    pictures: [picture('emaus'), picture('ascension', { title: 'La Ascensión', days: 2, last_day: '2027-05-06' })],
  },
}

const labelled = (ui: ParentNode, text: string) =>
  [...ui.querySelectorAll('label')].find((l) => l.textContent?.startsWith(text))?.querySelector('input, select, textarea') as
    | HTMLInputElement
    | HTMLSelectElement
    | null

const choose = (el: Element | null, value: string) => {
  const setter = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), 'value')!.set!
  setter.call(el, value)
  el!.dispatchEvent(new Event('change', { bubbles: true }))
}

beforeEach(() => {
  setSystemTime(new Date('2026-12-25T12:00:00'))
  window.confirm = () => true
})
afterEach(async () => {
  setSystemTime()
  await unmount()
})

describe('a passage as the admin writes it', () => {
  test('is read in the ways a person cites the Bible', () => {
    const at = (text: string) => {
      const p = parsePassage(text, books.books as never)
      return p && [p.book, p.chapter, p.first, p.last]
    }
    expect(at('Lucas 1, 46-49')).toEqual(['LUK', 1, 46, 49])
    expect(at('lucas 1:46')).toEqual(['LUK', 1, 46, 46])
    expect(at('Lc 1,46–49')).toEqual(['LUK', 1, 46, 49])
    expect(at('LUK.1.46-49')).toEqual(['LUK', 1, 46, 49])
    expect(at('1 Co 13, 4')).toEqual(['1CO', 13, 4, 4])
    expect(at('2 Corintios 5, 17')).toEqual(['2CO', 5, 17, 17])
    expect(at('1CO.13.4')).toEqual(['1CO', 13, 4, 4])
    expect(at('Apocalipsis 21, 4')).toEqual(['REV', 21, 4, 4])
    expect(at('Eclesiastes 3, 1')).toEqual(['ECC', 3, 1, 1])
  })
  test('is not read where there is none', () => {
    for (const text of ['', 'tesoro escondido', 'Lucas 1', 'Lucas 1, 49-46', 'Nadie 3, 16']) {
      expect(parsePassage(text, books.books as never)).toBeNull()
    }
  })
  test('is stored with the ids of the verses that the edition prints there', async () => {
    fakeBackend(routes)
    expect(await lookUpPassage('Lucas 1, 46-47')).toEqual({
      found: { ids: ['LUK.1.46', 'LUK.1.47'], reference: 'Lucas 1:46-47', text: 'María dijo: «Proclama mi alma».' },
    })
    await expect(lookUpPassage('Lucas 1, 46-99')).rejects.toThrow('Lucas 1')
  })
  test('is searched by its words otherwise', async () => {
    fakeBackend(routes)
    const answer = await lookUpPassage('tesoro')
    expect(answer).toEqual({
      options: [
        {
          key: 'MAT.6.21',
          title: 'Mateo 6:21',
          text: 'Donde está tu tesoro.',
          value: { ids: ['MAT.6.21'], reference: 'Mateo 6:21', text: 'Donde está tu tesoro.' },
        },
      ],
    })
  })
})

test('paragraphs are asked for by number, or by their words', async () => {
  fakeBackend(routes)
  expect(await lookUpParagraphs('546, 27')).toEqual({
    found: [{ number: 546, text: 'Párrafo 546' }, { number: 27, text: 'Párrafo 27' }],
  })
  await expect(lookUpParagraphs('2866')).rejects.toThrow('2866')
  expect(await lookUpParagraphs('deseo')).toMatchObject({ options: [{ title: 'CCC 27', value: [{ number: 27 }] }] })
})

test('the days with content are told in stretches', () => {
  expect(runsOf(['2026-12-30', '2026-12-31', '2027-01-01', '2027-01-04'])).toEqual([
    { from: '2026-12-30', to: '2027-01-01', days: 3 },
    { from: '2027-01-04', to: '2027-01-04', days: 1 },
  ])
  expect(runsOf([])).toEqual([])
  expect(missingDays(['2026-12-30', '2027-01-02'], '2026-12-29')).toEqual(['2026-12-29', '2026-12-31', '2027-01-01'])
  expect(missingDays([], '2026-12-29')).toEqual([])
})

describe('the month', () => {
  const cell = (ui: ParentNode, date: string) => ui.querySelector(`[data-day="${date}"]`)

  test('a new verse is saved with the rest of the day', async () => {
    const sent = fakeBackend(routes)
    const ui = await render(<Planner day="2027-07-16" />)
    expect(ui.querySelectorAll('[data-day]')).toHaveLength(31)

    await type(labelled(ui, 'Versículo'), 'Lucas 1, 46-47')
    await submit(labelled(ui, 'Versículo')!.closest('form'))
    expect(ui.textContent).toContain('«Proclama mi alma».')
    await click(byText(ui, 'button', 'Guardar'))

    expect(sent.find((r) => r.method === 'PUT')).toMatchObject({
      url: '/api/curation/days/2027-07-16',
      body: {
        verse_ids: ['LUK.1.46', 'LUK.1.47'],
        catechism_numbers: [546],
        image_id: 'raphael-transfiguration',
        own_celebration: null,
      },
    })
    expect(ui.querySelector('[role=status]')?.textContent).toContain('Guardado')
  })

  test('saving and going on opens the next day, in the next month too', async () => {
    const sent = fakeBackend(routes)
    const ui = await render(<Planner day="2027-07-31" />)
    await click(byText(ui, 'button', 'Guardar y seguir'))
    expect(sent.find((r) => r.method === 'PUT')?.url).toBe('/api/curation/days/2027-07-31')
    expect(cell(ui, '2027-08-01')?.getAttribute('aria-pressed')).toBe('true')
  })

  test('a refused day says why in Spanish and keeps what was written', async () => {
    fakeBackend({ ...routes, 'PUT /api/curation/days/2027-07-16': refuse(422, { error: 'not in every language: LUK.1.46' }) })
    const ui = await render(<Planner day="2027-07-16" />)
    await type(labelled(ui, 'Versículo'), 'Lucas 1, 46')
    await submit(labelled(ui, 'Versículo')!.closest('form'))
    await click(byText(ui, 'button', 'Guardar'))
    expect(ui.querySelector('.error')?.textContent).toContain('tres idiomas')
    expect(ui.textContent).toContain('María dijo:')
  })

  test('an unsaved day is not left without asking', async () => {
    fakeBackend(routes)
    const ui = await render(<Planner day="2027-07-16" />)
    let asked = 0
    window.confirm = () => {
      asked++
      return false
    }
    await click(cell(ui, '2027-07-17'))
    expect(cell(ui, '2027-07-17')?.getAttribute('aria-pressed')).toBe('true')
    expect(asked).toBe(0)

    await type(labelled(ui, 'Párrafos'), '27')
    await submit(labelled(ui, 'Párrafos')!.closest('form'))
    await click(cell(ui, '2027-07-18'))
    expect(asked).toBe(1)
    expect(cell(ui, '2027-07-17')?.getAttribute('aria-pressed')).toBe('true')
  })

  test('the picture is chosen from the catalogue', async () => {
    const sent = fakeBackend(routes)
    const ui = await render(<Planner day="2027-07-16" />)
    await click(byText(ui, 'button', 'Cambiar imagen'))
    await type(document.querySelector('dialog input[type=search]'), 'ascension')
    expect(document.querySelectorAll('dialog .picture')).toHaveLength(1)
    await click(document.querySelector('dialog .picture'))
    await click(byText(ui, 'button', 'Guardar'))
    expect(sent.find((r) => r.method === 'PUT')?.body).toMatchObject({ image_id: 'ascension' })
  })

  test('a celebration of our own needs its three names', async () => {
    const sent = fakeBackend(routes)
    const ui = await render(<Planner day="2027-07-16" />)
    await click(byText(ui, 'button', 'Poner una celebración propia'))
    const save = () => byText(ui, 'button', 'Guardar') as HTMLButtonElement
    await type(labelled(ui, 'En español'), 'Virgen del Carmen')
    expect(save().disabled).toBe(true)
    await type(labelled(ui, 'En inglés'), 'Our Lady of Mount Carmel')
    await type(labelled(ui, 'En latín'), 'Beata Maria Virgo de Monte Carmelo')
    await click(save())
    expect(sent.find((r) => r.method === 'PUT')?.body).toMatchObject({
      own_celebration: {
        names: { es: 'Virgen del Carmen', en: 'Our Lady of Mount Carmel', la: 'Beata Maria Virgo de Monte Carmelo' },
        rank: 'SOLEMNITY',
        color: 'WHITE',
      },
    })
  })

  test('a day can go back to the rotation without losing its celebration', async () => {
    const own = { names: { es: 'a', en: 'b', la: 'c' }, rank: 'FEAST', color: 'RED' }
    const sent = fakeBackend({
      ...routes,
      'GET /api/curation/days': { days: [day('2027-07-16', { own_celebration: own }), day('2027-07-17', { curated: false, image_id: '', image_url: '' })] },
    })
    const ui = await render(<Planner day="2027-07-16" />)
    await click(byText(ui, 'button', 'Volver a la rotación'))
    expect(sent.find((r) => r.method === 'PUT')?.body).toEqual({
      verse_ids: [],
      catechism_numbers: [],
      image_id: '',
      own_celebration: own,
    })
    await click(cell(ui, '2027-07-17'))
    expect(byText(ui, 'button', 'Volver a la rotación')).toBeUndefined()
  })
})

test('the first page shows today and the first day without content', async () => {
  const coverage: ContentCoverage = {
    from: '2026-12-25',
    to: '2027-12-24',
    curated: ['2026-12-25', '2026-12-26', '2026-12-28'],
    pictures: ['2026-12-25'],
    readings: [],
    calendar_until: '2030-12-31',
  }
  fakeBackend({
    ...routes,
    'GET /api/curation/coverage': coverage,
    'GET /api/feedback': {
      feedback: [{ id: '1', email: 'ana@example.com', message: 'Me encanta', platform: 'android', app_version: '1.0', created_at: '2026-12-24T10:00:00Z' }],
    },
  })
  const ui = await render(<Dashboard />)
  expect(ui.textContent).toContain('Feria del 2026-12-25')
  expect(ui.querySelectorAll('.next-days li')).toHaveLength(6)
  expect(ui.textContent).toContain('Me encanta')

  const row = (name: string) => [...ui.querySelectorAll('.coverage li')].find((li) => li.textContent?.includes(name))
  expect(row('Versículo')?.textContent).toContain('28 dic 2026')
  expect(row('Versículo')?.querySelector('a')?.getAttribute('href')).toBe('/admin/diario?dia=2026-12-27')
  expect(row('Lecturas')?.textContent).toContain('Sin lecturas')
  expect(row('Celebraciones')?.textContent).toContain('2030')
})

describe('the pictures', () => {
  test('the credits are edited, and a picture in use cannot be deleted', async () => {
    const sent = fakeBackend(routes)
    const ui = await render(<Pictures />)
    await click(byText(ui, '.picture strong', 'La Ascensión')?.closest('button'))
    expect(byText(ui, 'button', 'Eliminar')).toBeUndefined()
    await type(labelled(ui, 'Título'), 'La Ascensión del Señor')
    await submit(ui.querySelector('.detail-col form'))
    expect(sent.find((r) => r.method === 'PUT')).toMatchObject({
      url: '/api/curation/pictures/ascension',
      body: {
        title: 'La Ascensión del Señor',
        artist: 'Rafael',
        source_url: 'https://commons.test/a',
        license: 'Public Domain',
        license_url: '',
        attribution: 'Rafael (Public Domain)',
        is_background: false,
      },
    })

    await click(byText(ui, '.picture strong', 'Título de emaus')?.closest('button'))
    await click(byText(ui, 'button', 'Eliminar'))
    expect(sent.find((r) => r.method === 'DELETE')?.url).toBe('/api/curation/pictures/emaus')
  })

  test('a new one is sent with its file, and the credit is written for the admin', async () => {
    const sent = fakeBackend({ ...routes, 'POST /api/curation/pictures': picture('nueva') })
    const ui = await render(<Pictures />)
    await click(byText(ui, 'button', 'Subir imagen'))
    const input = ui.querySelector('input[type=file]') as HTMLInputElement
    const file = new File(['x'], 'a.jpg', { type: 'image/jpeg' })
    Object.defineProperty(input, 'files', { value: [file] })
    input.dispatchEvent(new Event('change', { bubbles: true }))
    await type(labelled(ui, 'Título'), 'La Resurrección')
    await type(labelled(ui, 'Autor'), 'Piero della Francesca')
    await submit(ui.querySelector('.detail-col form'))

    const form = sent.find((r) => r.method === 'POST')?.body as FormData
    expect(form.get('title')).toBe('La Resurrección')
    expect(form.get('license')).toBe('Public Domain')
    expect(form.get('attribution')).toBe('Piero della Francesca (Public Domain)')
    expect((form.get('file') as File).name).toBe('a.jpg')
  })
})

describe('the saints', () => {
  const augustine: CuratedSaint = {
    id: 'SAINT.AUGUSTINE',
    romcal_id: 'augustine_of_hippo_bishop',
    role: 'saint',
    born: 354,
    died: 430,
    image_id: 'augustine-of-hippo',
    image_url: 'https://img.test/augustine-600.jpg',
    name: 'San Agustín de Hipona, obispo y doctor de la Iglesia',
    names: {},
  }
  const saintRoutes = {
    ...routes,
    'GET /api/curation/saints': { saints: [augustine] },
    'GET /api/calendar/year/2026': {
      days: {
        '2026-08-28': [{ id: 'augustine_of_hippo_bishop', name: 'San Agustín de Hipona, obispo y doctor de la Iglesia', sanctoral: true }],
        '2026-10-05': [
          { id: 'feria', name: 'Lunes', sanctoral: false },
          { id: 'faustina_kowalska_virgin', name: 'Santa Faustina Kowalska, virgen', sanctoral: true },
        ],
      },
    },
  }

  test('a saint is edited whole', async () => {
    const sent = fakeBackend(saintRoutes)
    const ui = await render(<SaintsEditor />)
    expect(ui.textContent).toContain('28 ago')
    await click(ui.querySelector('tbody button'))
    await type(labelled(ui, 'Nació'), '')
    await submit(ui.querySelector('.detail-col form'))
    expect(sent.find((r) => r.method === 'PUT')).toMatchObject({
      url: '/api/curation/saints/SAINT.AUGUSTINE',
      body: { romcal_id: 'augustine_of_hippo_bishop', role: 'saint', born: null, died: 430, image_id: 'augustine-of-hippo', names: {} },
    })
  })

  test('a new one takes its id from its feast', async () => {
    const sent = fakeBackend(saintRoutes)
    const ui = await render(<SaintsEditor />)
    await click(byText(ui, 'button', 'Añadir santo'))
    const { act } = await import('react')
    await act(async () => choose(labelled(ui, 'Fiesta'), 'faustina_kowalska_virgin'))
    await submit(ui.querySelector('.detail-col form'))
    expect(sent.find((r) => r.method === 'POST')).toMatchObject({
      url: '/api/curation/saints',
      body: { id: 'SAINT.FAUSTINA_KOWALSKA_VIRGIN', romcal_id: 'faustina_kowalska_virgin', role: 'saint' },
    })
  })
})

test('the menu marks only the page that is open', async () => {
  useAuth.getState().setSession({ token: 'abc', email: 'a@b.c', role: 'admin' })
  location.pathname = '/admin/diario'
  const ui = await render(<AdminLayout><p /></AdminLayout>)
  expect([...ui.querySelectorAll('nav [aria-current=page]')].map((a) => a.textContent)).toEqual(['Diario'])
  await unmount()
  location.pathname = '/admin'
  const home = await render(<AdminLayout><p /></AdminLayout>)
  expect([...home.querySelectorAll('nav [aria-current=page]')].map((a) => a.textContent)).toEqual(['Inicio'])
  useAuth.getState().clear()
  location.pathname = '/'
})

test('the panel stays in Spanish when the site is in English', async () => {
  useAuth.setState({ token: 't', email: 'admin@example.com', role: 'admin' })
  location.pathname = '/admin'
  await i18n.changeLanguage('en')
  try {
    const [celebration] = day('2026-12-25').celebrations
    const ui = await render(
      <AdminLayout>
        <DayPreview celebration={{ ...celebration, rank_name: 'solemnidad', holy_day: true }} picture="" passage={null} paragraphs={[]} />
      </AdminLayout>,
    )
    expect(ui.querySelector('.rank')?.textContent).toBe('Solemnidad, fiesta de precepto')
  } finally {
    await i18n.changeLanguage('es')
    useAuth.getState().clear()
    location.pathname = '/'
  }
})

test('what is opened is brought into view, also where it is below the list', async () => {
  fakeBackend(routes)
  const shown: string[] = []
  const original = Element.prototype.scrollIntoView
  Element.prototype.scrollIntoView = function () {
    shown.push(this.textContent ?? '')
  }
  try {
    const ui = await render(<Pictures />)
    expect(shown).toEqual([])
    await click(byText(ui, '.picture strong', 'La Ascensión')?.closest('button'))
    expect(shown.at(-1)).toContain('Datos de la imagen')
    await unmount()

    shown.length = 0
    await render(<Planner day="2027-07-11" />)
    expect(shown.at(-1)).toContain('Domingo, 11 de julio')
    await unmount()

    shown.length = 0
    await render(<Planner />)
    expect(shown).toEqual([])
  } finally {
    Element.prototype.scrollIntoView = original
  }
})

test('choosing the open day again does not forget its unsaved changes', async () => {
  fakeBackend(routes)
  const asked: string[] = []
  const original = window.confirm
  window.confirm = (question = '') => {
    asked.push(question)
    return false
  }
  try {
    const ui = await render(<Planner day="2027-07-11" />)
    await click(byText(ui, 'button', 'Poner una celebración propia'))
    await click(ui.querySelector('[data-day="2027-07-11"]'))
    expect(asked).toEqual([])
    await click(ui.querySelector('[data-day="2027-07-12"]'))
    expect(asked).toHaveLength(1)
  } finally {
    window.confirm = original
  }
})
