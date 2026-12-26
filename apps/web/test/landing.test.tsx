import { afterEach, beforeEach, expect, test } from 'bun:test'
import { existsSync } from 'node:fs'
import { PRAYERS } from '@saecula/contracts/src/prayers'
import Download from '@/components/Download'
import Landing from '@/components/Landing'
import { useAuth } from '@/lib/auth-store'
import i18n from '@/lib/i18n'
import { liturgicalYear } from '@/lib/liturgical-year'
import { PARAGRAPHS, prayerLines, SUMMARIES } from '@/lib/our-father'
import { useSettings } from '@/lib/settings'
import { byText, click, render, unmount } from './helpers'
import { routerCalls } from './setup'

beforeEach(() => {
  useSettings.setState(useSettings.getInitialState())
  useSettings.getState().change({ language: 'es' })
  useAuth.getState().clear()
  routerCalls.length = 0
})
afterEach(unmount)

const LANGUAGES = ['es', 'en', 'la'] as const

test('the liturgical year goes from Advent to Advent without gaps', () => {
  for (const today of ['2024-12-01', '2026-12-25', '2027-06-15', '2038-04-25']) {
    const { spans, length } = liturgicalYear(today)
    expect(spans.map((s) => s.season)).toEqual(['advent', 'christmas', 'ordinary', 'lent', 'triduum', 'easter', 'ordinary'])
    for (const [i, span] of spans.slice(1).entries()) expect(span.start).toBe(spans[i].start + spans[i].days)
    expect(spans[0].start).toBe(0)
    expect(spans.reduce((sum, s) => sum + s.days, 0)).toBe(length)
  }
})

test('it knows the season of a day and when it ends', () => {
  const on = (today: string) => {
    const { season, until } = liturgicalYear(today)
    return [season, until]
  }
  expect(on('2026-11-28')).toEqual(['ordinary', '2026-11-28'])
  expect(on('2026-11-29')).toEqual(['advent', '2026-12-24'])
  expect(on('2026-12-25')).toEqual(['christmas', '2027-01-10'])
  expect(on('2027-01-11')).toEqual(['ordinary', '2027-02-09'])
  expect(on('2027-02-10')).toEqual(['lent', '2027-03-24'])
  expect(on('2027-03-26')).toEqual(['triduum', '2027-03-27'])
  expect(on('2027-03-28')).toEqual(['easter', '2027-05-16'])
  expect(on('2027-05-17')).toEqual(['ordinary', '2027-11-27'])
})

test('Easter falls where the Church says', () => {
  const easter = (today: string) => liturgicalYear(today).next.find((n) => n.moment === 'easter')?.date
  expect(easter('2024-01-15')).toBe('2024-03-31')
  expect(easter('2025-01-15')).toBe('2025-04-20')
  expect(easter('2026-01-15')).toBe('2026-04-05')
  expect(easter('2038-01-15')).toBe('2038-04-25')
})

test('the dates that come next cross into the new year', () => {
  expect(liturgicalYear('2026-12-25').next).toEqual([
    { moment: 'ash', date: '2027-02-10' },
    { moment: 'easter', date: '2027-03-28' },
    { moment: 'pentecost', date: '2027-05-16' },
  ])
  expect(liturgicalYear('2027-06-15').next).toEqual([
    { moment: 'advent', date: '2027-11-28' },
    { moment: 'christmas', date: '2027-12-25' },
    { moment: 'ash', date: '2028-03-01' },
  ])
})

test('the lines of the Our Father are the whole prayer, each with its paragraph', () => {
  const prayer = PRAYERS.find((p) => p.id === 'our-father')!
  for (const language of LANGUAGES) {
    const { lines, amen } = prayerLines(language)
    expect([...lines, amen].join('\n')).toBe(prayer.text[language])
    expect(lines).toHaveLength(PARAGRAPHS.length)
    expect(SUMMARIES[language]).toHaveLength(PARAGRAPHS.length)
  }
})

test('touching a line of the Our Father shows what the Catechism says of it', async () => {
  const ui = await render(<Landing />)
  const line = (start: string) => [...ui.querySelectorAll('.prayer button')].find((b) => b.textContent!.startsWith(start))
  expect(line('Danos hoy')?.getAttribute('aria-expanded')).toBe('true')
  expect(ui.querySelector('.said')?.textContent).toContain('Pan de Vida')

  await click(line('perdona'))
  expect(line('Danos hoy')?.getAttribute('aria-expanded')).toBe('false')
  expect(line('perdona')?.getAttribute('aria-expanded')).toBe('true')
  expect(ui.querySelectorAll('.said')).toHaveLength(1)
  expect(ui.querySelector('.said')?.textContent).toContain('2862')
  expect(ui.querySelector('.said')?.textContent).toContain('Mateo 6:12')
})

test('a decade goes bead by bead, ends in the Glory Be and can start again', async () => {
  const ui = await render(<Landing />)
  const lit = () => ui.querySelectorAll('.beads .on').length
  const next = () => click(ui.querySelector('.decade button'))
  expect(lit()).toBe(1)
  for (let i = 0; i < 9; i++) await next()
  expect(lit()).toBe(10)
  expect(ui.querySelector('.decade')?.textContent).toContain('Dios te salve')
  await next()
  expect(ui.querySelector('.decade')?.textContent).toContain('Gloria al Padre')
  await next()
  expect(lit()).toBe(1)
})

test('it says the season we are in and offers an account', async () => {
  const ui = await render(<Landing />)
  expect(ui.querySelector('.wheel strong')?.textContent).toBeTruthy()
  expect(ui.querySelectorAll('.year li')).toHaveLength(3)
  const accounts = [...ui.querySelectorAll('a')].filter((a) => a.getAttribute('href') === '/login?mode=register')
  expect(accounts).toHaveLength(2)
  expect(byText(ui, 'a', 'Ya tengo cuenta')?.getAttribute('href')).toBe('/login')
})

test('whoever is signed in goes to their day', async () => {
  useAuth.getState().setSession({ token: 'abc', email: 'a@b.c', role: 'user' })
  await render(<Landing />)
  expect(routerCalls).toEqual(['/hoy'])
})

test('it says that it is free, at both ends and in the questions', async () => {
  const ui = await render(<Landing />)
  const accounts = [...ui.querySelectorAll('a[href="/login?mode=register"]')].map((a) => a.textContent)
  expect(accounts).toEqual(['Crear cuenta gratis', 'Crear cuenta gratis'])
  expect(ui.querySelector('.faq details')?.textContent).toContain('es gratis')
})

test('the menu goes to parts of the page that exist', async () => {
  const ui = await render(<Landing />)
  const links = [...ui.querySelectorAll('header nav a')].map((a) => a.getAttribute('href')!)
  expect(links).toEqual(['#dentro', '#pinturas', '#fenix', '#preguntas'])
  for (const link of links) expect(ui.querySelector(link)).not.toBeNull()
})

test('the paintings start at Christmas and open one at a time', async () => {
  const ui = await render(<Landing />)
  const paintings = [...ui.querySelectorAll('.paintings button')]
  const open = () => paintings.filter((b) => b.getAttribute('aria-expanded') === 'true').map((b) => b.textContent)
  expect(paintings).toHaveLength(8)
  expect(open()).toEqual(['NavidadGerard van Honthorst'])
  await click(paintings.find((b) => b.textContent!.startsWith('Viernes Santo')))
  expect(open()).toEqual(['Viernes SantoDiego Velázquez'])
})

test('the screens of the app are described in the language of the page', async () => {
  const described = async () => {
    const ui = await render(<Landing />)
    const screens = [...ui.querySelectorAll('img[src^="/screens/"]')]
    return screens.filter((img) => !img.closest('.hero')).map((img) => img.getAttribute('alt'))
  }
  const spanish = await described()
  expect(spanish).toHaveLength(6)
  expect(spanish.every(Boolean)).toBe(true)
  await i18n.changeLanguage('en')
  try {
    const english = await described()
    for (const [i, text] of english.entries()) expect(text).not.toBe(spanish[i])
  } finally {
    await i18n.changeLanguage('es')
  }
})

test('the page opens with the home of the app on a phone, and nothing else', async () => {
  const ui = await render(<Landing />)
  const pictures = [...ui.querySelectorAll('.hero img')]
  expect(pictures.map((img) => img.getAttribute('src'))).toEqual(['/screens/es/home.webp'])
  expect(pictures[0].getAttribute('alt')).toBeTruthy()
})

test('Ignis is beside the name at the top, and the link is still called Saecula', async () => {
  const ui = await render(<Landing />)
  const name = ui.querySelector('header a[href="/"]')
  expect(name?.textContent).toBe('Saecula')
  expect(name?.querySelector('.avatar img')?.getAttribute('alt')).toBe('')
})

test('every screen on the page exists in the three languages', async () => {
  const ui = await render(<Landing />)
  const files = [...ui.querySelectorAll('img')].map((img) => img.getAttribute('src') ?? '')
  const screens = [...new Set(files.filter((src) => src.startsWith('/screens/es/')))]
  expect(screens).toHaveLength(7)
  for (const src of screens)
    for (const language of LANGUAGES)
      expect(existsSync(`${import.meta.dir}/../public${src.replace('/es/', `/${language}/`)}`)).toBe(true)
})

test('the app can be asked for at the top, beside the phones and at the end', async () => {
  const ui = await render(<Landing />)
  const buttons = [...ui.querySelectorAll('a[href="/descargar"]')]
  expect(buttons.map((a) => a.textContent)).toEqual(['Descargar la app', 'Descargar la app', 'Descargar la app'])
  expect(buttons[0].closest('.hero')).not.toBeNull()
  expect(buttons[2].closest('.begin')).not.toBeNull()
})

test('the download page says that there is no app yet and offers the browser', async () => {
  const says = { es: 'todavía no está disponible', en: 'not available yet', la: 'nondum' }
  try {
    for (const language of LANGUAGES) {
      await i18n.changeLanguage(language)
      const ui = await render(<Download />)
      expect(ui.querySelector('h1')?.textContent).toContain(says[language])
      expect(ui.querySelector('a.main')?.getAttribute('href')).toBe('/hoy')
      expect(ui.querySelector('a[href*="play.google"]')).toBeNull()
    }
  } finally {
    await i18n.changeLanguage('es')
  }
})

test('the bar at the top always has the way in', async () => {
  const ui = await render(<Landing />)
  expect(byText(ui, 'header a', 'Entrar')?.getAttribute('href')).toBe('/login')
})

test('what the app does is told in five cards, in every language', async () => {
  const told = async () => {
    const ui = await render(<Landing />)
    return [...ui.querySelectorAll('.cards li')].map((li) => li.textContent)
  }
  const spanish = await told()
  expect(spanish).toHaveLength(5)
  try {
    for (const language of ['en', 'la']) {
      await i18n.changeLanguage(language)
      for (const [i, text] of (await told()).entries()) {
        expect(text).toBeTruthy()
        expect(text).not.toBe(spanish[i])
      }
    }
  } finally {
    await i18n.changeLanguage('es')
  }
})

test('each screen of the phone has its word and its line', async () => {
  const ui = await render(<Landing />)
  const words = [...ui.querySelectorAll('.reel li strong')].map((el) => el.textContent)
  expect(words).toEqual(['Biblia', 'Oración', 'Santos', 'Calendario'])
  expect(ui.querySelectorAll('.reel li p')).toHaveLength(4)
  expect(ui.querySelectorAll('.reel .phone img')).toHaveLength(4)
})
