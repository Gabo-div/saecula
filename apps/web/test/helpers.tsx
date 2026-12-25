import { act, type ReactNode } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import type { InternalAxiosRequestConfig } from 'axios'
import { api } from '@/lib/api'

let root: Root | null = null

export async function render(ui: ReactNode): Promise<HTMLElement> {
  await unmount()
  const container = document.createElement('div')
  document.body.appendChild(container)
  root = createRoot(container)
  await act(async () => root!.render(ui))
  return container
}

export async function unmount() {
  if (root) await act(async () => root!.unmount())
  root = null
  document.body.innerHTML = ''
}

export async function click(el: Element | null | undefined) {
  if (!el) throw new Error('nothing to click')
  await act(async () => {
    el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }))
  })
}

export async function type(el: Element | null | undefined, value: string) {
  if (!el) throw new Error('nothing to type into')
  // React tracks the value property, so it only notices the native setter.
  const setter = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), 'value')!.set!
  await act(async () => {
    setter.call(el, value)
    el.dispatchEvent(new Event('input', { bubbles: true }))
  })
}

export async function submit(form: Element | null) {
  if (!form) throw new Error('no form')
  await act(async () => {
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
  })
}

export function byText(container: ParentNode, selector: string, text: string): Element | undefined {
  return [...container.querySelectorAll(selector)].find((el) => el.textContent?.trim() === text)
}

export interface SentRequest {
  method: string
  url: string
  body: unknown
  headers: Record<string, unknown>
  params: unknown
}

// Answers the axios client from a "METHOD /path" table and records what it sent.
// A function answer is called with the query parameters and may be async.
export function fakeBackend(routes: Record<string, unknown>): SentRequest[] {
  const sent: SentRequest[] = []
  api.defaults.adapter = async (config: InternalAxiosRequestConfig) => {
    const method = (config.method ?? 'get').toUpperCase()
    const url = config.url ?? ''
    sent.push({
      method,
      url,
      body: typeof config.data === 'string' ? JSON.parse(config.data) : config.data,
      headers: { ...config.headers },
      params: config.params,
    })
    const route = routes[`${method} ${url}`]
    const answer = typeof route === 'function' ? await route(config.params) : route
    return { data: answer ?? {}, status: 200, statusText: 'OK', headers: {}, config }
  }
  return sent
}

// refuse is an answer with an error status.
export function refuse(status: number, data: unknown = {}) {
  return () => {
    throw Object.assign(new Error(`status ${status}`), { isAxiosError: true, response: { status, data } })
  }
}

// deferred is a response the test releases when it wants to.
export function deferred() {
  let resolve!: (data: unknown) => void
  const promise = new Promise<unknown>((r) => (resolve = r))
  return { promise, release: (data: unknown) => act(async () => resolve(data)) }
}
