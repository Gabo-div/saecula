import { afterEach, beforeEach, describe, expect, test } from 'bun:test'
import ChatPage from '@/app/chat/page'
import { useAuth } from '@/lib/auth-store'
import { localISODate, shiftISODate } from '@/lib/dates'
import { byText, click, render, type, unmount } from './helpers'

beforeEach(() => useAuth.getState().setSession({ token: 'abc', email: 'a@b.c', role: 'user' }))
afterEach(unmount)

async function ask(response: Response) {
  const calls: RequestInit[] = []
  globalThis.fetch = (async (_url: string, init: RequestInit) => {
    calls.push(init)
    return response
  }) as unknown as typeof fetch
  const ui = await render(<ChatPage />)
  await type(ui.querySelector('input'), '¿Qué es la gracia?')
  await click(byText(ui, 'button', 'Enviar'))
  return { ui, headers: new Headers(calls[0].headers) }
}

const sse = (body: string) => new Response(body, { headers: { 'Content-Type': 'text/event-stream' } })

describe('chat', () => {
  test('asks as the signed-in user and shows the answer', async () => {
    const { ui, headers } = await ask(sse('event: token\ndata: {"text":"Un don"}\n\nevent: done\ndata: {"conversation_id":"c1"}\n\n'))
    expect(headers.get('Authorization')).toBe('Bearer abc')
    expect(ui.querySelector('.reader-chat-msg.assistant')?.textContent).toBe('Un don')
  })

  test('reports a failure that arrives inside the stream', async () => {
    const { ui } = await ask(sse('event: error\ndata: {"message":"busy"}\n\n'))
    expect(ui.textContent).toContain('Error al enviar')
  })
})

describe('reading dates', () => {
  test('steps one calendar day, whatever the time zone', () => {
    expect(shiftISODate('2026-08-15', 1)).toBe('2026-08-16')
    expect(shiftISODate('2026-08-15', -1)).toBe('2026-08-14')
    expect(shiftISODate('2026-12-31', 1)).toBe('2027-01-01')
    expect(shiftISODate('2026-03-01', -1)).toBe('2026-02-28')
  })
  test("today is the reader's local day", () => {
    expect(localISODate(new Date(2026, 7, 5, 23, 59))).toBe('2026-08-05')
    expect(localISODate(new Date(2026, 7, 5, 0, 1))).toBe('2026-08-05')
  })
})
