import { afterEach, beforeEach, expect, test } from 'bun:test'
import { act } from 'react'
import { GoogleButton } from '@/components/GoogleButton'
import SignIn from '@/components/SignIn'
import { useAuth } from '@/lib/auth-store'
import '@/lib/i18n'
import { useSettings } from '@/lib/settings'
import { fakeBackend, refuse, render, unmount } from './helpers'
import { routerCalls } from './setup'


const user = { id: '1', email: 'a@b.c', role: 'user' }
let choose: (response: { credential: string }) => void
let drawn: Record<string, string | number>[]

beforeEach(() => {
  process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID = 'web-client'
  useAuth.getState().clear()
  useSettings.setState(useSettings.getInitialState())
  routerCalls.length = 0
  drawn = []
  window.google = {
    accounts: {
      id: {
        initialize: ({ callback }) => (choose = callback),
        renderButton: (_, options) => drawn.push(options),
      },
    },
  }
})
afterEach(async () => {
  await unmount()
  delete process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID
  delete window.google
})

// The first test: the script is only waited for once.
test('the button speaks the language chosen while its script was loading', async () => {
  const { google } = window
  delete window.google
  await render(<GoogleButton onToken={() => {}} />)
  await act(async () => useSettings.setState({ language: 'en' }))
  window.google = google
  await act(async () => {
    document.querySelector('script[src*="accounts.google.com"]')?.dispatchEvent(new Event('load'))
  })
  expect(drawn.map((options) => options.locale)).toEqual(['en'])
})

test('whoever comes through Google for the first time is welcomed', async () => {
  const sent = fakeBackend({ 'POST /auth/google': { token: 'abc', user, first_sign_in: true } })
  await render(<SignIn />)
  await act(async () => choose({ credential: 'google-token' }))
  expect(sent[0]).toMatchObject({ url: '/auth/google', body: { id_token: 'google-token' } })
  expect(useAuth.getState().token).toBe('abc')
  expect(routerCalls).toEqual(['/bienvenida?next=%2Fhoy'])
})

test('whoever already had an account goes straight to their day', async () => {
  fakeBackend({ 'POST /auth/google': { token: 'abc', user } })
  await render(<SignIn />)
  await act(async () => choose({ credential: 'google-token' }))
  expect(routerCalls).toEqual(['/hoy'])
})

test('an address Google cannot vouch for is told to use its password', async () => {
  fakeBackend({ 'POST /auth/google': refuse(409) })
  const ui = await render(<SignIn />)
  await act(async () => choose({ credential: 'google-token' }))
  expect(ui.querySelector('[role=alert]')?.textContent).toBeTruthy()
  expect(useAuth.getState().token).toBeNull()
})

test('the button of Google follows the colours of the part of the page it is in', async () => {
  await render(
    <>
      <div data-mode="dark">
        <GoogleButton onToken={() => {}} />
      </div>
      <div data-mode="light">
        <GoogleButton onToken={() => {}} />
      </div>
    </>,
  )
  expect(drawn.map((options) => options.theme)).toEqual(['outline_dark', 'outline'])
})
