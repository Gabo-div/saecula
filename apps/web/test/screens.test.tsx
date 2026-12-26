import { afterEach, beforeEach, expect, mock, test } from 'bun:test'
import { act } from 'react'
import Calendar from '@/components/screens/Calendar'
import Chat from '@/components/screens/Chat'
import GuidedPrayer from '@/components/screens/GuidedPrayer'
import PrayerText from '@/components/screens/PrayerText'
import Today from '@/components/screens/Today'
import { useAuth } from '@/lib/auth-store'
import '@/lib/i18n'
import { forgetLibrary } from '@/lib/library'
import { useSettings } from '@/lib/settings'
import { useStreak } from '@/lib/streak'
import { todayLocalISO } from '@saecula/shared/src/lib/dates'
import { byText, click, fakeBackend, refuse, render, submit, type, unmount } from './helpers'
import { routerCalls } from './setup'

const realFetch = globalThis.fetch

beforeEach(() => {
  forgetLibrary()
  useSettings.setState(useSettings.getInitialState())
  useStreak.setState(useStreak.getInitialState())
  useAuth.getState().setSession({ token: 'abc', email: 'a@b.c', role: 'user' })
  routerCalls.length = 0
  window.history.replaceState(null, '', '/')
})
afterEach(async () => {
  await unmount()
  globalThis.fetch = realFetch
})

const today = todayLocalISO()
const day = {
  'GET /api/bible/daily': {
    date: today,
    reference: 'Juan 1:14',
    image_url: 'http://img.test/day.jpg',
    attribution: 'Gerard van Honthorst',
    verses: [{ entity_id: 'JHN.1.14', number: 14, text: 'Y el Verbo se hizo carne' }],
    catechism_paragraphs: [{ number: 456, text: 'Con el Credo respondemos' }],
  },
  [`GET /api/calendar/${today}`]: {
    celebrations: [
      { id: 'nativity', name: 'Navidad', rank: 'SOLEMNITY', rank_name: 'solemnidad', colors: ['WHITE'], holy_day: true },
      { id: 'anastasia', name: 'Santa Anastasia', rank: 'MEMORIAL', rank_name: 'memoria', colors: ['RED'], sanctoral: true },
    ],
  },
  [`GET /api/readings/${today}`]: {
    readings: [{ type: 'gospel', reference: 'Lucas 2:1-14', verses: [] }],
  },
}

test('today brings the celebration, the verse, the Catechism, the readings and the picture', async () => {
  fakeBackend(day)
  const ui = await render(<Today />)
  expect(ui.querySelector('h1')?.textContent).toBe('Navidad')
  expect(ui.textContent).toContain('Santa Anastasia')
  expect(ui.querySelector('a[href="/biblia/JHN/1?v=JHN.1.14"]')).not.toBeNull()
  expect(ui.querySelector('a[href="/catecismo/456"]')).not.toBeNull()
  expect(ui.querySelector(`a[href="/calendario?d=${today}"]`)?.textContent).toContain('Lucas 2:1-14')
  expect(ui.querySelector('figure img')?.getAttribute('src')).toBe('http://img.test/day.jpg')
})

test('the credits of the picture come with the whole picture, once it is pressed', async () => {
  fakeBackend(day)
  const ui = await render(<Today />)
  expect(ui.textContent).not.toContain('Gerard van Honthorst')
  await click(ui.querySelector('figure button'))
  const whole = ui.querySelector('dialog')
  expect(whole?.textContent).toContain('Gerard van Honthorst')
  expect(whole?.querySelector('img')?.getAttribute('src')).toBe('http://img.test/day.jpg')
})

test('a picture without credits has nothing to open', async () => {
  fakeBackend({ ...day, 'GET /api/bible/daily': { ...day['GET /api/bible/daily'], attribution: '' } })
  const ui = await render(<Today />)
  expect(ui.querySelector('figure img')).not.toBeNull()
  expect(ui.querySelector('figure button')).toBeNull()
})

test('today works without the parts that do not load', async () => {
  fakeBackend({
    ...day,
    [`GET /api/readings/${today}`]: refuse(404),
    [`GET /api/calendar/${today}`]: refuse(500),
  })
  const ui = await render(<Today />)
  expect(ui.querySelector('h1')?.textContent).toBe('Hoy')
  expect(ui.textContent).toContain('Y el Verbo se hizo carne')
  expect(ui.querySelector('figure img')).not.toBeNull()
})

test('the calendar shows the celebrations and the whole readings of a day', async () => {
  const cel = (name: string, more: object) => ({
    id: name, name, rank: 'WEEKDAY', rank_name: 'feria', colors: ['GREEN'], season: 'ORDINARY_TIME', season_name: 'Tiempo Ordinario', ...more,
  })
  fakeBackend({
    'GET /api/calendar/year/2026': {
      days: {
        '2026-08-27': [cel('Santa Mónica', { rank: 'MEMORIAL', rank_name: 'memoria', sanctoral: true })],
        '2026-08-28': [cel('San Agustín', { rank: 'MEMORIAL', rank_name: 'memoria', sanctoral: true, id: 'augustine' })],
        '2026-08-15': [cel('Asunción de María', { rank: 'SOLEMNITY', rank_name: 'solemnidad' })],
      },
    },
    'GET /api/saints/romcal-ids': { romcal_ids: ['augustine'] },
    'GET /api/readings/2026-08-28': {
      readings: [
        {
          type: 'gospel',
          reference: 'Mateo 23:8-10, 12',
          verses: [
            { entity_id: 'MAT.23.8', chapter: 23, number: 8, text: 'Uno solo es vuestro maestro' },
            { entity_id: 'MAT.23.10', chapter: 23, number: 10, text: 'El primero | servirá' },
          ],
        },
      ],
    },
  })
  const ui = await render(<Calendar date="2026-08-28" />)
  expect(ui.querySelector('h1')?.textContent).toBe('San Agustín')
  expect(ui.querySelector('a[href="/santos/augustine"]')).not.toBeNull()
  expect(ui.querySelector('[aria-current=date]')?.textContent).toContain('28')
  expect(byText(ui, 'h3', 'Mateo 23:8-10, 12')).toBeDefined()
  expect(ui.textContent).toContain('(…)')
  expect(ui.querySelector('.month-list')?.textContent).toContain('Asunción de María')

  await click(byText(ui, 'button', 'Santoral'))
  expect(ui.querySelector('.month-list')?.textContent).toContain('Santa Mónica')
  expect(ui.querySelector('.month-list')?.textContent).not.toContain('Asunción de María')
})

test('a guided prayer counts each bead and ends the day', async () => {
  const sent = fakeBackend({
    'GET /api/streak': { current: 0, best: 0, todayDone: false },
    'POST /api/streak/checkin': { current: 1, best: 1, todayDone: true },
  })
  const ui = await render(<GuidedPrayer id="divine-mercy" />)
  await click(byText(ui, 'button', 'Comenzar'))
  let presses = 0
  while (!byText(ui, 'h1', 'Oración completa')) {
    await click(ui.querySelector('button[aria-label="Paso siguiente"]'))
    if (++presses > 400) throw new Error('the prayer never ends')
  }
  expect(presses).toBeGreaterThan(50)
  expect(sent.find((r) => r.method === 'POST')?.body).toMatchObject({ activityType: 'prayer' })
})

test('going back in a prayer goes back one bead', async () => {
  fakeBackend({})
  const ui = await render(<GuidedPrayer id="divine-mercy" />)
  await click(byText(ui, 'button', 'Comenzar'))
  const next = () => click(ui.querySelector('button[aria-label="Paso siguiente"]'))
  while (!ui.querySelector('.beads')) await next()
  await next()
  await next()
  const count = () => ui.querySelector('.count')?.textContent
  expect(count()).toMatch(/^3 \//)
  await click(ui.querySelector('button[aria-label="Paso anterior"]'))
  expect(count()).toMatch(/^2 \//)
})

function answerWith(...events: [string, object][]) {
  const body = events.map(([event, data]) => `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`).join('')
  const call = mock(async () => new Response(body, { headers: { 'Content-Type': 'text/event-stream' } }))
  globalThis.fetch = call as unknown as typeof fetch
  return call
}

const ask = async (ui: HTMLElement, text: string) => {
  await type(ui.querySelector('textarea'), text)
  await submit(ui.querySelector('form'))
  // The stream is read in several turns of the event loop.
  for (let i = 0; i < 5; i++) await submitTick()
}
const submitTick = async () => {
  const { act } = await import('react')
  await act(async () => void (await new Promise((done) => setTimeout(done, 2))))
}

test('an answer links the texts it comes from', async () => {
  fakeBackend({ 'GET /api/chat/conversations': { conversations: [] } })
  const call = answerWith(
    ['tool_start', { name: 'get_verses', ref: 'a', input: { book: 'JHN', chapter: 3 } }],
    ['tool_end', { name: 'get_verses', ref: 'a', output: [{ entity_id: 'JHN.3.16', chapter: 3, number: 16 }] }],
    ['token', { text: '**Dios** es amor (JHN.3.16) <b>y</b> ' }],
    ['token', { text: 'gracia (CCC.1996).' }],
    ['done', { conversation_id: 'c1', message_id: 'm1' }],
  )
  const ui = await render(<Chat id={undefined} question="" />)
  await ask(ui, '¿Qué es el amor?')
  const [, init] = call.mock.calls[0] as unknown as [string, RequestInit]
  expect(init.headers).toMatchObject({ Authorization: 'Bearer abc' })
  expect(JSON.parse(init.body as string)).toEqual({ message: '¿Qué es el amor?', lang: 'es' })

  const answer = ui.querySelector('.answer')!
  expect(answer.querySelector('strong')?.textContent).toBe('Dios')
  expect(answer.querySelector('a[href="/biblia/JHN/3?v=JHN.3.16"]')?.textContent).toBe('JHN 3:16')
  expect(answer.querySelector('a[href="/catecismo/1996"]')?.textContent).toBe('CCC 1996')
  expect(answer.querySelector('b')).toBeNull()
  expect(ui.querySelector('.question')?.textContent).toBe('¿Qué es el amor?')
})

test('a bad answer is reported with its question', async () => {
  let refused = true
  const sent = fakeBackend({
    'GET /api/chat/conversations': { conversations: [] },
    'POST /api/feedback': () => (refused ? refuse(500)() : { status: 'ok' }),
  })
  answerWith(['token', { text: 'San Pedro escribió los Salmos.' }], ['done', { conversation_id: 'c1', message_id: 'm1' }])
  const ui = await render(<Chat id={undefined} question="" />)
  await ask(ui, '¿Quién escribió los Salmos?')

  await click(ui.querySelector('.answer button[aria-label="Reportar respuesta"]'))
  await type(ui.querySelector('dialog textarea'), ' Fue David ')
  await submit(ui.querySelector('dialog form'))
  expect(ui.querySelector('dialog [role=alert]')?.textContent).toContain('No se pudo enviar')
  expect(ui.querySelector<HTMLTextAreaElement>('dialog textarea')?.value).toBe(' Fue David ')

  refused = false
  await submit(ui.querySelector('dialog form'))
  expect(sent.findLast((r) => r.url === '/api/feedback')?.body).toEqual({
    message: 'Fue David',
    question: '¿Quién escribió los Salmos?',
    answer: 'San Pedro escribió los Salmos.',
    platform: 'web',
    app_version: '',
  })
  expect(ui.querySelector('dialog')?.textContent).toContain('Revisaremos esta respuesta')
  expect(ui.querySelector('dialog textarea')).toBeNull()
})

test('the questions of the day run out, and the chat says so', async () => {
  fakeBackend({ 'GET /api/chat/conversations': { conversations: [] } })
  globalThis.fetch = (async () => Response.json({ daily_limit: 20 }, { status: 429 })) as unknown as typeof fetch
  const ui = await render(<Chat id={undefined} question="" />)
  await ask(ui, 'Una más')
  expect(ui.textContent).toContain('Ya hiciste las 20 preguntas de hoy')
})

test('a question that failed can be asked again', async () => {
  fakeBackend({ 'GET /api/chat/conversations': { conversations: [] } })
  globalThis.fetch = (async () => new Response('', { status: 500 })) as unknown as typeof fetch
  const ui = await render(<Chat id={undefined} question="" />)
  await ask(ui, '¿Quién es Dios?')
  answerWith(['token', { text: 'Es amor.' }], ['done', { conversation_id: 'c1', message_id: 'm1' }])
  await click(byText(ui, 'button', 'Reintentar'))
  for (let i = 0; i < 5; i++) await submitTick()
  expect(ui.querySelector('.answer')?.textContent).toContain('Es amor.')
  expect(ui.querySelectorAll('.question')).toHaveLength(1)
})

test('a prayer follows the language of the account when it arrives', async () => {
  fakeBackend({})
  useSettings.setState({ language: 'en' })
  let ui = await render(<PrayerText id="our-father" />)
  expect(ui.querySelector('h1')?.textContent).toBe('Our Father')
  await act(async () => useSettings.setState({ language: 'es' }))
  expect(ui.querySelector('h1')?.textContent).toBe('Padre Nuestro')

  useSettings.setState({ language: 'en' })
  ui = await render(<GuidedPrayer id="rosary" />)
  await act(async () => useSettings.setState({ language: 'es' }))
  expect(ui.querySelector('h1')?.textContent).toBe('El Santo Rosario')
})

test('an answer names the books instead of their codes', async () => {
  fakeBackend({
    'GET /api/chat/conversations': { conversations: [] },
    'GET /api/bible/books': { count: 1, books: [{ code: 'JHN', name: 'Juan', testament: 'NT', chapters: 21 }] },
  })
  answerWith(
    ['tool_start', { name: 'get_verses', ref: 'a', input: { book: 'JHN', chapter: 3, verse_from: 16 } }],
    ['tool_end', { name: 'get_verses', ref: 'a', output: [] }],
    ['token', { text: 'Tanto amó Dios al mundo (JHN.3.16, CCC.219).' }],
    ['done', { conversation_id: 'c1', message_id: 'm1' }],
  )
  const ui = await render(<Chat id={undefined} question="" />)
  await ask(ui, '¿Qué es el amor?')
  const answer = ui.querySelector('.answer')!
  expect([...answer.querySelectorAll('a')].map((a) => a.textContent)).toEqual(['Juan 3:16', 'CCC 219'])
  expect(answer.querySelector('.speaker')?.textContent).toContain('Juan 3:16')
})
