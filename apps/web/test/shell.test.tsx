import { afterEach, beforeEach, expect, test } from 'bun:test'
import { act } from 'react'
import Saint from '@/components/screens/Saint'
import Saints from '@/components/screens/Saints'
import Saved from '@/components/screens/Saved'
import Streak from '@/components/screens/Streak'
import { Shell } from '@/components/Shell'
import { useAuth } from '@/lib/auth-store'
import { useBookmarks } from '@/lib/bookmarks'
import '@/lib/i18n'
import { forgetLibrary } from '@/lib/library'
import { useSettings } from '@/lib/settings'
import { useStreak } from '@/lib/streak'
import { todayLocalISO } from '@saecula/shared/src/lib/dates'
import { byText, click, fakeBackend, refuse, render, type, unmount } from './helpers'
import { location, routerCalls } from './setup'

const today = todayLocalISO()
const session = { token: 'abc', email: 'a@b.c', role: 'user' } as const

beforeEach(() => {
  forgetLibrary()
  useSettings.setState(useSettings.getInitialState())
  useStreak.setState(useStreak.getInitialState())
  useBookmarks.setState(useBookmarks.getInitialState())
  useAuth.getState().setSession(session)
  routerCalls.length = 0
  window.history.replaceState(null, '', '/')
})
afterEach(async () => {
  await unmount()
  location.pathname = '/'
  window.history.replaceState(null, '', '/')
})

const pause = (ms: number) => act(() => new Promise<void>((r) => setTimeout(r, ms)))

test('whoever is not signed in goes to the login, and comes back to the same place', async () => {
  fakeBackend({})
  useAuth.getState().clear()
  window.history.replaceState(null, '', '/biblia/JHN/1?v=JHN.1.14')
  const ui = await render(<Shell>the page</Shell>)
  expect(ui.textContent).not.toContain('the page')
  expect(routerCalls).toEqual([`/login?next=${encodeURIComponent('/biblia/JHN/1?v=JHN.1.14')}`])
})

test('the menu marks where one is and shows the streak', async () => {
  fakeBackend({ 'GET /api/streak': { current: 3, best: 5, todayDone: false } })
  location.pathname = '/catecismo/456'
  const ui = await render(<Shell>the page</Shell>)
  expect(ui.textContent).toContain('the page')
  expect([...ui.querySelectorAll('nav [aria-current]')].map((a) => a.getAttribute('href'))).toEqual(['/catecismo'])
  expect(ui.querySelector('a[href="/racha"]')?.textContent).toBe('3')
})

test('only an admin has the panel in the menu', async () => {
  fakeBackend({})
  let ui = await render(<Shell>the page</Shell>)
  expect(ui.querySelector('nav a[href="/admin"]')).toBeNull()
  useAuth.getState().setSession({ ...session, role: 'admin' })
  ui = await render(<Shell>the page</Shell>)
  expect(ui.querySelector('nav a[href="/admin"]')?.textContent).toBe('Admin')
})

test('a role that changed since the login counts at once', async () => {
  const account = { email: 'a@b.c', has_password: true, has_google: false }
  fakeBackend({ 'GET /api/account': { ...account, role: 'admin' } })
  let ui = await render(<Shell>the page</Shell>)
  expect(ui.querySelector('nav a[href="/admin"]')).not.toBeNull()
  fakeBackend({ 'GET /api/account': { ...account, role: 'user' } })
  ui = await render(<Shell>the page</Shell>)
  expect(ui.querySelector('nav a[href="/admin"]')).toBeNull()
  expect(useAuth.getState().token).toBe('abc')
})

test('the day that gets done is celebrated, and only then', async () => {
  fakeBackend({
    'GET /api/streak': { current: 3, best: 5, todayDone: false },
    'POST /api/streak/checkin': { current: 4, best: 5, todayDone: true },
  })
  const ui = await render(<Shell>the page</Shell>)
  const toast = ui.querySelector('.day-done')!
  expect(toast.textContent).toBe('')
  await act(() => useStreak.getState().checkin('bible'))
  expect(toast.textContent).toContain('4')
  await click(toast.querySelector('button'))
  expect(toast.textContent).toBe('')
})

const row = (id: string, more: object) => ({
  id,
  entity_id: 'JHN.1.1',
  reference: 'Juan 1:1',
  verse_text: 'En el principio',
  created_at: '2026-12-24T00:00:00Z',
  updated_at: '2026-12-24T00:00:00Z',
  ...more,
})

test('what is saved shows once per selection, and can be filtered and deleted', async () => {
  const sent = fakeBackend({
    'GET /api/bookmarks': {
      verses: [
        row('1', { group_id: 'g', highlight_color: '#F5D063' }),
        row('2', { group_id: 'g', highlight_color: '#F5D063', entity_id: 'JHN.1.2', reference: 'Juan 1:2', verse_text: 'Él estaba' }),
        row('3', { entity_id: 'CCC.456', reference: 'Catecismo 456', verse_text: 'Con el Credo', note: 'Para meditar' }),
      ],
    },
  })
  const ui = await render(<Saved />)
  expect([...ui.querySelectorAll('li strong')].map((s) => s.textContent)).toEqual(['Juan 1:1–2', 'Catecismo 456'])
  expect(ui.querySelector('a[href="/catecismo/456"]')).not.toBeNull()

  await click(byText(ui, 'button', 'Con notas'))
  expect(ui.querySelectorAll('li strong')).toHaveLength(1)
  expect(ui.textContent).toContain('Para meditar')

  await click(ui.querySelector('button[aria-label^="Eliminar: Catecismo"]'))
  expect(sent.filter((r) => r.method === 'DELETE')).toHaveLength(1)
})

test('saved says so when there is nothing, but not when it could not load', async () => {
  fakeBackend({ 'GET /api/bookmarks': { verses: [] } })
  let ui = await render(<Saved />)
  expect(ui.querySelector('.nothing')).not.toBeNull()

  useBookmarks.setState(useBookmarks.getInitialState())
  fakeBackend({ 'GET /api/bookmarks': refuse(500) })
  ui = await render(<Saved />)
  expect(ui.querySelector('.nothing')).toBeNull()
  expect(ui.querySelector('[role=alert]')).not.toBeNull()
})

test('the search of saints waits for the writer and ignores the month', async () => {
  const saint = { id: 'augustine', name: 'San Agustín', role: 'doctor', title: 'obispo de Hipona' }
  const sent = fakeBackend({ 'GET /api/saints': { saints: [saint], total: 1 } })
  const ui = await render(<Saints />)
  expect(ui.querySelector('a[href="/santos/augustine"]')?.textContent).toContain('Obispo de Hipona')

  sent.length = 0
  await type(ui.querySelector('input[type=search]'), 'agus')
  expect(sent).toHaveLength(0)
  await pause(350)
  expect(sent.map((r) => (r.params as { q: string }).q)).toEqual(['agus'])
  expect(ui.querySelector('select')?.disabled).toBe(true)
})

test('a saint shows the life with the years before Christ', async () => {
  fakeBackend({
    'GET /api/saints/abc': { id: 'abc', name: 'Santa Ana', role: 'saint', title: '', born: -50, died: 12, works: [] },
  })
  const ui = await render(<Saint id="abc" />)
  expect(ui.querySelector('.life')?.textContent).toBe('50 a. C. – 12')
})

test('a saint without a page says so instead of offering to try again', async () => {
  fakeBackend({ 'GET /api/saints/abc': refuse(404) })
  const ui = await render(<Saint id="abc" />)
  expect(ui.querySelector('[role=alert]')).toBeNull()
  expect(ui.querySelector('.quiet')?.textContent).not.toBe('')
})

test('the streak marks the days that are done', async () => {
  const sent = fakeBackend({ 'GET /api/streak/history': { entries: [{ day: today, activities: ['bible'] }] } })
  useStreak.setState({ current: 4, best: 9, doneOn: today })
  const ui = await render(<Streak />)
  expect(ui.querySelector('.flame')?.textContent).toBe('4')
  expect([...ui.querySelectorAll('.done')].map((d) => d.textContent)).toEqual([String(Number(today.slice(8)))])
  expect((sent[0].params as { from: string }).from).toBe(`${today.slice(0, 7)}-01`)
})
