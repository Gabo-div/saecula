import { afterEach, beforeEach, describe, expect, test } from 'bun:test'
import AdminLayout from '@/app/admin/layout'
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
  test('the admin panel uses the same login', () => {
    expect(loginPathFor('/admin/grafo')).toBe('/login?next=%2Fadmin%2Fgrafo')
  })
  test('the login page does not redirect to itself', () => {
    expect(loginPathFor('/login')).toBeNull()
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

test('a reader logs in and lands on today', async () => {
  await logIn(<LoginPage />, 'user')
  expect(useAuth.getState().token).toBe('abc')
  expect(routerCalls).toEqual(['/hoy'])
})

test('an admin logs in like everyone else, and comes back to the panel when they came from it', async () => {
  await logIn(<LoginPage />, 'admin')
  expect(routerCalls).toEqual(['/hoy'])
  await unmount()

  useAuth.getState().clear()
  routerCalls.length = 0
  window.history.replaceState(null, '', '/login?next=%2Fadmin%2Fdiario')
  await logIn(<LoginPage />, 'admin')
  window.history.replaceState(null, '', '/')
  expect(routerCalls).toEqual(['/admin/diario'])
})

test('the panel sends whoever is not signed in to the login', async () => {
  location.pathname = '/admin/diario'
  window.history.replaceState(null, '', '/admin/diario?dia=2026-12-29')
  const ui = await render(<AdminLayout><p>secreto</p></AdminLayout>)
  window.history.replaceState(null, '', '/')
  expect(ui.textContent).not.toContain('secreto')
  expect(routerCalls).toEqual([`/login?next=${encodeURIComponent('/admin/diario?dia=2026-12-29')}`])
})

test('the panel stays closed to a session without the admin role', async () => {
  location.pathname = '/admin/grafo'
  useAuth.getState().setSession({ token: 'abc', email: 'a@b.c', role: 'user' })
  const ui = await render(<AdminLayout><p>secreto</p></AdminLayout>)
  expect(ui.textContent).not.toContain('secreto')
  expect(routerCalls).toEqual(['/hoy'])
})

test('the panel opens for an admin', async () => {
  location.pathname = '/admin/grafo'
  useAuth.getState().setSession({ token: 'abc', email: 'a@b.c', role: 'admin' })
  const ui = await render(<AdminLayout><p>secreto</p></AdminLayout>)
  expect(ui.textContent).toContain('secreto')
  expect(ui.querySelector('aside a[href="/hoy"]')?.textContent).toContain('Volver a la app')
})
