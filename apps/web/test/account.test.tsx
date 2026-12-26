import { afterEach, beforeEach, expect, test } from 'bun:test'
import FeedbackPage from '@/app/admin/comentarios/page'
import DeleteAccount from '@/components/DeleteAccount'
import SignIn from '@/components/SignIn'
import Profile from '@/components/screens/Profile'
import { useAuth } from '@/lib/auth-store'
import '@/lib/i18n'
import { forgetLibrary } from '@/lib/library'
import { byText, click, fakeBackend, refuse, render, submit, type, unmount } from './helpers'
import { routerCalls } from './setup'

const session = { token: 'abc', user: { id: '1', email: 'a@b.c', role: 'user' } }
const field = (ui: HTMLElement, name: string) => ui.querySelector(`input[name=${name}]`)

beforeEach(() => {
  forgetLibrary()
  useAuth.getState().clear()
  routerCalls.length = 0
  window.history.replaceState(null, '', '/login')
})
afterEach(async () => {
  await unmount()
  window.history.replaceState(null, '', '/')
})

async function fill(ui: HTMLElement, values: Record<string, string>) {
  for (const [name, value] of Object.entries(values)) await type(field(ui, name), value)
  await submit(ui.querySelector('form'))
}

test('a new account is confirmed with the code of the email', async () => {
  const sent = fakeBackend({ 'POST /auth/verify/confirm': session })
  const ui = await render(<SignIn />)
  await click(byText(ui, 'button', '¿No tienes cuenta? Regístrate'))
  await fill(ui, { email: 'a@b.c', password: 'saecula123' })
  expect(sent[0]).toMatchObject({ url: '/auth/register', body: { email: 'a@b.c', password: 'saecula123' } })
  expect(ui.querySelector('h1')?.textContent).toBe('Verifica tu email')

  await fill(ui, { code: '123456' })
  expect(sent[1]).toMatchObject({ url: '/auth/verify/confirm', body: { email: 'a@b.c', code: '123456' } })
  expect(useAuth.getState().token).toBe('abc')
  expect(routerCalls).toEqual(['/hoy'])
})

test('a new account is welcomed before going where it was heading', async () => {
  window.history.replaceState(null, '', '/login?next=%2Fbiblia&mode=register')
  fakeBackend({ 'POST /auth/verify/confirm': { ...session, first_sign_in: true } })
  const ui = await render(<SignIn />)
  await fill(ui, { email: 'a@b.c', password: 'saecula123' })
  await fill(ui, { code: '123456' })
  expect(routerCalls).toEqual(['/bienvenida?next=%2Fbiblia'])
})

test('Google has its place before it can be used', async () => {
  const ui = await render(<SignIn />)
  const google = byText(ui, 'button', 'Continuar con Google')
  expect(google?.hasAttribute('disabled')).toBe(true)
  await click(byText(ui, 'button', '¿Olvidaste tu contraseña?'))
  expect(byText(ui, 'button', 'Continuar con Google')).toBeUndefined()
})

test('every field shows what goes in it', async () => {
  fakeBackend({})
  const ui = await render(<SignIn />)
  const examples = () => [...ui.querySelectorAll('input')].map((i) => i.getAttribute('placeholder'))
  expect(examples()).toEqual(['nombre@ejemplo.com', 'Tu contraseña'])
  await click(byText(ui, 'button', '¿No tienes cuenta? Regístrate'))
  expect(examples()).toEqual(['nombre@ejemplo.com', 'Crea una contraseña'])
  await fill(ui, { email: 'a@b.c', password: 'saecula123' })
  expect(examples()).toEqual(['000000'])
})

test('Ignis changes with every step', async () => {
  fakeBackend({})
  const ui = await render(<SignIn />)
  const bird = () => ui.querySelector('main img')?.getAttribute('src')
  const seen = [bird()]
  await click(byText(ui, 'button', '¿No tienes cuenta? Regístrate'))
  seen.push(bird())
  await fill(ui, { email: 'a@b.c', password: 'saecula123' })
  seen.push(bird())
  expect(seen.every(Boolean)).toBe(true)
  expect(new Set(seen).size).toBe(3)
})

test('an account that was never confirmed is asked for its code', async () => {
  fakeBackend({ 'POST /auth/login': refuse(403) })
  const ui = await render(<SignIn />)
  await fill(ui, { email: 'a@b.c', password: 'saecula123' })
  expect(ui.querySelector('h1')?.textContent).toBe('Verifica tu email')
  expect(ui.querySelector('[role=alert]')?.textContent).toBe('Verifica tu email para continuar')
})

test('a wrong password is told to whoever wrote it', async () => {
  fakeBackend({ 'POST /auth/login': refuse(401, { error: 'invalid credentials' }) })
  const ui = await render(<SignIn />)
  await fill(ui, { email: 'a@b.c', password: 'otra' })
  expect(ui.querySelector('[role=alert]')).not.toBeNull()
  expect(useAuth.getState().token).toBeNull()
})

test('a forgotten password is changed with the code of the email', async () => {
  const sent = fakeBackend({})
  const ui = await render(<SignIn />)
  await click(byText(ui, 'button', '¿Olvidaste tu contraseña?'))
  await fill(ui, { email: 'a@b.c' })
  await fill(ui, { code: '123456', newPassword: 'saecula456' })
  expect(sent.map((r) => [r.url, r.body])).toEqual([
    ['/auth/password/forgot', { email: 'a@b.c' }],
    ['/auth/password/reset', { email: 'a@b.c', code: '123456', new_password: 'saecula456' }],
  ])
  expect(field(ui, 'password')).not.toBeNull()
})

test('an account is deleted with its password', async () => {
  useAuth.getState().setSession({ token: 'abc', email: 'a@b.c', role: 'user' })
  const sent = fakeBackend({ 'GET /api/account': { email: 'a@b.c', has_password: true, has_google: false } })
  const ui = await render(<DeleteAccount />)
  await fill(ui, { password: 'saecula123' })
  expect(sent.find((r) => r.method === 'DELETE')).toMatchObject({ url: '/api/account', body: { password: 'saecula123' } })
  expect(useAuth.getState().token).toBeNull()
  expect(ui.textContent).toContain('Tu cuenta ya no existe')
})

test('an account is not deleted with another password', async () => {
  useAuth.getState().setSession({ token: 'abc', email: 'a@b.c', role: 'user' })
  fakeBackend({
    'GET /api/account': { email: 'a@b.c', has_password: true, has_google: false },
    'DELETE /api/account': refuse(403),
  })
  const ui = await render(<DeleteAccount />)
  await fill(ui, { password: 'otra' })
  expect(ui.querySelector('[role=alert]')?.textContent).toBe('Esa no es la contraseña de esta cuenta.')
  expect(useAuth.getState().token).toBe('abc')
})

test('whoever is not signed in is told how to delete the account', async () => {
  const ui = await render(<DeleteAccount />)
  expect(ui.querySelector('a[href="/login?next=%2Feliminar-cuenta"]')).not.toBeNull()
  expect(ui.querySelector('a[href^="mailto:soporte@saecula.app"]')).not.toBeNull()
})

test('a comment is sent from the profile', async () => {
  const sent = fakeBackend({
    'GET /api/keys': { keys: [] },
    'GET /api/bible/translations': { translations: [] },
  })
  const ui = await render(<Profile />)
  await type(ui.querySelector('textarea[name=message]'), '  Me falta una oración ')
  await submit(ui.querySelector('form.feedback'))
  expect(sent.find((r) => r.url === '/api/feedback')?.body).toMatchObject({
    message: 'Me falta una oración',
    platform: 'web',
  })
  expect(ui.textContent).toContain('Hemos recibido tu mensaje')
})

test('the admins read the comments', async () => {
  fakeBackend({
    'GET /api/feedback': {
      feedback: [
        { id: '1', email: 'a@b.c', message: 'Me falta una oración', platform: 'android', app_version: '1.0.0', created_at: '2026-12-25T10:00:00Z' },
      ],
    },
  })
  const ui = await render(<FeedbackPage />)
  expect(ui.textContent).toContain('Me falta una oración')
  expect(ui.textContent).toContain('a@b.c')
  expect(ui.textContent).toContain('android 1.0.0')
  expect(ui.textContent).not.toContain('Respuesta reportada')
})

test('the admins see the answer that was reported and what was asked', async () => {
  const report = { question: '¿Quién escribió los Salmos?', answer: 'San Pedro.', message: '' }
  fakeBackend({
    'GET /api/feedback': {
      feedback: [{ id: '1', email: 'a@b.c', ...report, platform: 'web', app_version: '', created_at: '2026-12-25T10:00:00Z' }],
    },
  })
  const ui = await render(<FeedbackPage />)
  expect(ui.textContent).toContain('Respuesta reportada')
  expect(ui.textContent).toContain('¿Quién escribió los Salmos?')
  expect(ui.textContent).toContain('San Pedro.')
})
