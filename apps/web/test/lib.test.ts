import { beforeEach, expect, test } from 'bun:test'
import { useAuth } from '@/lib/auth-store'
import { useBookmarks } from '@/lib/bookmarks'
import { fetchChapter, fetchVerseChapter, forgetLibrary } from '@/lib/library'
import { entityHref } from '@/lib/paths'
import { loadPreferences, useSettings } from '@/lib/settings'
import { useStreak } from '@/lib/streak'
import { fakeBackend, refuse } from './helpers'

beforeEach(() => {
  forgetLibrary()
  useSettings.setState(useSettings.getInitialState())
  useStreak.setState(useStreak.getInitialState())
  useAuth.getState().clear()
})

test('every reference has its own address', () => {
  expect(entityHref('JHN.3.16')).toBe('/biblia/JHN/3?v=JHN.3.16')
  expect(entityHref('CCC.2077')).toBe('/catecismo/2077')
  expect(entityHref('SAINT.AUGUSTINE')).toBe('/santos/SAINT.AUGUSTINE')
  expect(entityHref('LITDAY.2027-01-03')).toBe('/calendario?d=2027-01-03')
  expect(entityHref('WORK.AUGUSTINE.CONFESSIONES')).toBeNull()
})

test('a chapter is asked for once in each edition', async () => {
  const sent = fakeBackend({ 'GET /api/bible/JHN/3': { chapter: 3, verses: [] } })
  await Promise.all([fetchChapter('JHN', 3), fetchChapter('JHN', 3)])
  expect(sent).toHaveLength(1)

  useSettings.setState({ translationId: 'nova_vulgata' })
  await fetchChapter('JHN', 3)
  expect(sent).toHaveLength(2)
  expect(sent[1].params).toEqual({ lang: 'es', translation: 'nova_vulgata' })
})

test('a failed chapter can be asked for again', async () => {
  fakeBackend({ 'GET /api/bible/JHN/3': refuse(500) })
  await expect(fetchChapter('JHN', 3)).rejects.toThrow()
  fakeBackend({ 'GET /api/bible/JHN/3': { chapter: 3, verses: [] } })
  expect((await fetchChapter('JHN', 3)).chapter).toBe(3)
})

test('a verse opens the chapter where the edition prints it', async () => {
  const sent = fakeBackend({ 'GET /api/bible/PSA/50': { book_code: 'PSA', chapter: 51, verses: [] } })
  expect((await fetchVerseChapter('PSA.50.3')).chapter).toBe(51)
  expect(sent[0].params).toMatchObject({ verse: 'PSA.50.3' })
})

test('the choices of the account win over the ones of this browser, and are not sent back', async () => {
  const sent = fakeBackend({
    'GET /api/preferences': {
      theme: { mode: 'light', accent: 'marian' },
      language: { code: 'la' },
      reader: { fontScale: 1.14, translationId: 'nova_vulgata' },
    },
  })
  await loadPreferences()
  expect(useSettings.getState()).toMatchObject({
    mode: 'light',
    accent: 'marian',
    language: 'la',
    fontScale: 1.14,
    translationId: 'nova_vulgata',
  })
  expect(sent.map((r) => r.method)).toEqual(['GET'])
})

test('a change is saved with the rest of its group, and only when signed in', async () => {
  const sent = fakeBackend({})
  useSettings.getState().change({ accent: 'olive' })
  expect(sent).toEqual([])

  useAuth.getState().setSession({ token: 'abc', email: 'a@b.c', role: 'user' })
  useSettings.getState().change({ fontScale: 1.32 })
  useSettings.getState().change({ mode: 'light' })
  await new Promise((done) => setTimeout(done))
  expect(sent.map((r) => r.body)).toEqual([
    { reader: { fontScale: 1.32, translationId: '' } },
    { theme: { mode: 'light', accent: 'olive' } },
  ])
})

const checkins = (sent: { method: string }[]) => sent.filter((r) => r.method === 'POST')

test('a day already done on the phone is not celebrated again here', async () => {
  const sent = fakeBackend({ 'GET /api/streak': { current: 4, best: 9, lastActiveDay: null, todayDone: true } })
  await useStreak.getState().checkin('bible')
  expect(checkins(sent)).toEqual([])
  expect(useStreak.getState()).toMatchObject({ current: 4, celebrate: null })
})

test('the first activity of the day is celebrated, the next ones are not sent', async () => {
  const sent = fakeBackend({
    'GET /api/streak': { current: 3, best: 9, lastActiveDay: null, todayDone: false },
    'POST /api/streak/checkin': { current: 4, best: 9, lastActiveDay: null, todayDone: true },
  })
  await useStreak.getState().checkin('bible')
  expect(useStreak.getState()).toMatchObject({ current: 4, best: 9, celebrate: 4 })
  useStreak.setState({ celebrate: null })
  await useStreak.getState().checkin('prayer')
  expect(checkins(sent)).toHaveLength(1)
  expect(useStreak.getState().celebrate).toBeNull()
})

test('a check-in that fails can be tried again', async () => {
  fakeBackend({ 'POST /api/streak/checkin': refuse(500) })
  await useStreak.getState().checkin('bible')
  const sent = fakeBackend({
    'POST /api/streak/checkin': { current: 1, best: 1, lastActiveDay: null, todayDone: true },
  })
  await useStreak.getState().checkin('bible')
  expect(checkins(sent)).toHaveLength(1)
})

test('a note and a colour on the same verses are kept together', async () => {
  const passages = ['JHN.1.1', 'JHN.1.2'].map((entity_id) => ({ entity_id, reference: entity_id, verse_text: '' }))
  const rows = (group_id: string, more: object) =>
    passages.map((p, i) => ({ ...p, id: `${group_id}${i}`, group_id, highlight_color: null, note: null, updated_at: group_id, ...more }))
  useBookmarks.setState({ ...useBookmarks.getInitialState(), verses: rows('a', { highlight_color: '#F5D063' }) as never })

  const sent = fakeBackend({
    'POST /api/bookmarks/group': { verses: rows('b', { highlight_color: '#F5D063', note: 'El principio' }) },
  })
  await useBookmarks.getState().save(passages, { note: 'El principio' })
  expect(sent.map((r) => [r.method, r.url])).toEqual([
    ['POST', '/api/bookmarks/group'],
    ['DELETE', '/api/bookmarks/group/a'],
  ])
  expect(sent[0].body).toMatchObject({ highlight_color: '#F5D063', note: 'El principio' })
  expect(useBookmarks.getState().verses.map((v) => v.group_id)).toEqual(['b', 'b'])

  // Other verses are another group.
  sent.length = 0
  await useBookmarks.getState().save([...passages, { entity_id: 'JHN.1.3', reference: '', verse_text: '' }], { note: 'Otra' })
  expect(sent.map((r) => r.method)).toEqual(['POST'])
})
