import { afterEach, beforeEach, describe, expect, test } from 'bun:test'
import AdminLayout from '@/app/admin/layout'
import AdminLoginPage from '@/app/admin/login/page'
import LoginPage from '@/app/login/page'
import { authHeader } from '@/lib/api'
import { useAuth } from '@/lib/auth-store'
import { loginPathFor, safeNext } from '@/lib/login'
import { fakeBackend, render, submit, type, unmount } from './helpers'
import { location, routerCalls } from './setup'

beforeEach(() => {
  useAuth.getState().clear()
  routerCalls.length = 0
  location.pathname = '/'
})
afterEach(unmount)

describe('where a visitor without a session is sent', () => {
  test('readers get the reader login and come back to their page', () => {
    expect(loginPathFor('/biblia')).toBe('/login?next=%2Fbiblia')
  })
  test('the admin panel keeps its own login', () => {
    expect(loginPathFor('/admin/grafo')).toBe('/admin/login')
  })
  test('login pages do not redirect to themselves', () => {
    expect(loginPathFor('/login')).toBeNull()
    expect(loginPathFor('/admin/login')).toBeNull()
  })
})

test('the return path can only point inside the site', () => {
  expect(safeNext('/lecturas', '/biblia')).toBe('/lecturas')
  for (const hostile of [null, '', 'https://evil.test', '//evil.test', '/\\evil.test', '/\t/evil.test', 'javascript:alert(1)']) {
    expect(safeNext(hostile, '/biblia')).toBe('/biblia')
  }
})

test('requests carry the session token only when there is one', () => {
  expect(authHeader()).toEqual({})
  useAuth.getState().setSession({ token: 'abc', email: 'a@b.c', role: 'user' })
  expect(authHeader()).toEqual({ Authorization: 'Bearer abc' })
})

async function logIn(page: React.ReactNode, role: string) {
  fakeBackend({ 'POST /auth/login': { token: 'abc', user: { id: '1', email: 'a@b.c', role } } })
  const ui = await render(page)
  await type(ui.querySelector('input[type=email]'), 'a@b.c')
  await type(ui.querySelector('input[type=password]'), 'saecula123')
  await submit(ui.querySelector('form'))
  return ui
}

test('a reader logs in and lands on the reader', async () => {
  await logIn(<LoginPage />, 'user')
  expect(useAuth.getState().token).toBe('abc')
  expect(routerCalls).toEqual(['/biblia'])
})

test('an admin logs in and lands on the panel', async () => {
  await logIn(<AdminLoginPage />, 'admin')
  expect(routerCalls).toEqual(['/admin/grafo'])
})

test('a reader is told the panel is not for them', async () => {
  const ui = await logIn(<AdminLoginPage />, 'user')
  expect(routerCalls).toEqual([])
  expect(useAuth.getState().token).toBeNull()
  expect(ui.querySelector('.error')?.textContent).toContain('administrador')
})

test('the panel stays closed to a session without the admin role', async () => {
  location.pathname = '/admin/grafo'
  useAuth.getState().setSession({ token: 'abc', email: 'a@b.c', role: 'user' })
  const ui = await render(<AdminLayout><p>secreto</p></AdminLayout>)
  expect(ui.textContent).not.toContain('secreto')
  expect(routerCalls).toEqual(['/admin/login'])
})

test('the panel opens for an admin', async () => {
  location.pathname = '/admin/grafo'
  useAuth.getState().setSession({ token: 'abc', email: 'a@b.c', role: 'admin' })
  const ui = await render(<AdminLayout><p>secreto</p></AdminLayout>)
  expect(ui.textContent).toContain('secreto')
})
