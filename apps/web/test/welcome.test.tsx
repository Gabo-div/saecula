import { afterEach, beforeEach, expect, test } from 'bun:test'
import Welcome from '@/components/Welcome'
import i18n from '@/lib/i18n'
import { useSettings } from '@/lib/settings'
import { byText, click, render, unmount } from './helpers'
import { routerCalls } from './setup'

beforeEach(async () => {
  useSettings.setState(useSettings.getInitialState())
  await i18n.changeLanguage('es')
  routerCalls.length = 0
  window.history.replaceState(null, '', '/bienvenida?next=%2Fbiblia')
})
afterEach(async () => {
  await unmount()
  window.history.replaceState(null, '', '/')
})

const title = (ui: HTMLElement) => ui.querySelector('h1')?.textContent
const next = (ui: HTMLElement) => click(byText(ui, 'button', 'Siguiente'))

test('Ignis tells his story in five steps and leaves you where you were going', async () => {
  const ui = await render(<Welcome />)
  const titles = [title(ui)]
  for (let i = 0; i < 4; i++) {
    await next(ui)
    titles.push(title(ui))
  }
  expect(titles).toEqual([
    'Hola, soy Ignis',
    'Lee, reza y pregunta',
    '¿Por qué un fénix?',
    'Morir y renacer con Cristo',
    'Tu racha es ese fuego',
  ])
  expect(byText(ui, 'button', 'Siguiente')).toBeUndefined()
  await click(byText(ui, 'button', 'Empezar'))
  expect(routerCalls).toEqual(['/biblia'])
})

test('it can be skipped from the start', async () => {
  const ui = await render(<Welcome />)
  await click(byText(ui, 'button', 'Saltar'))
  expect(routerCalls).toEqual(['/biblia'])
})

test('it never leads out of the site', async () => {
  window.history.replaceState(null, '', '/bienvenida?next=%2F%2Fevil.test')
  const ui = await render(<Welcome />)
  await click(byText(ui, 'button', 'Saltar'))
  expect(routerCalls).toEqual(['/hoy'])
})

test('the flames show the step and lead back to the ones before', async () => {
  const ui = await render(<Welcome />)
  const flames = () => [...ui.querySelectorAll('.steps button')]
  const current = () => flames().findIndex((b) => b.getAttribute('aria-current') === 'step')
  await next(ui)
  await next(ui)
  expect(flames()).toHaveLength(5)
  expect(current()).toBe(2)
  await click(flames()[0])
  expect(current()).toBe(0)
  expect(title(ui)).toBe('Hola, soy Ignis')
})
