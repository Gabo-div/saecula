import { afterEach, beforeEach, expect, mock, test } from 'bun:test'
import { useState } from 'react'
import PropsEditor from '@/components/admin/PropsEditor'
import type { GraphData } from '@/lib/types'
import { byText, click, deferred, fakeBackend, render, submit, type, unmount } from './helpers'

// The real canvas needs a 2D context; the page only cares about node clicks.
mock.module('next/dynamic', () => ({
  default: () =>
    function Canvas({ graph, onNodeClick }: { graph: GraphData; onNodeClick: (id: string) => void }) {
      return graph.nodes.map((n) => (
        <button key={n.id} data-node={n.id} onClick={() => onNodeClick(n.id)} />
      ))
    },
}))
const { default: GraphPage } = await import('@/app/admin/grafo/page')
const { default: NodesPage } = await import('@/app/admin/nodos/page')
const { default: TextsPage } = await import('@/app/admin/textos/page')

const a = { id: 'A', labels: ['Council'], props: { id: 'A', name: 'Nicea' } }
const b = { id: 'B', labels: ['Dogma'], props: { id: 'B', name: 'Trinidad' } }
const graphRoutes = {
  'GET /api/admin/graph/meta': { labels: ['Council', 'Dogma'], rel_types: ['DEFINES'] },
  'GET /api/admin/graph': { label: '', limit: 400, count: 2, nodes: [a, b], links: [] },
  'GET /api/admin/nodes': { label: '', q: '', count: 2, nodes: [a, b] },
  'GET /api/admin/nodes/A': { ...a, neighbors: [] },
  'GET /api/admin/nodes/B': { ...b, neighbors: [] },
}

beforeEach(() => fakeBackend({}))
afterEach(unmount)

test('JSON can be typed through its invalid intermediate states', async () => {
  let last: unknown
  function Host() {
    const [value, setValue] = useState<Record<string, unknown>>({ a: 1 })
    return (
      <PropsEditor
        value={value}
        onChange={(props, valid) => {
          setValue(props)
          last = valid ? props : 'invalid'
        }}
      />
    )
  }
  const ui = await render(<Host />)
  const box = ui.querySelector('textarea')!

  await type(box, '{"a": 1, "b"')
  expect(box.value).toBe('{"a": 1, "b"')
  expect(last).toBe('invalid')

  await type(box, '{"a": 1, "b": 2}')
  expect(box.value).toBe('{"a": 1, "b": 2}')
  expect(last).toEqual({ a: 1, b: 2 })
})

test('saving a node sends its own props, not those of the one viewed before', async () => {
  const sent = fakeBackend(graphRoutes)
  const ui = await render(<NodesPage />)
  await click(byText(ui, 'td', 'A'))
  await click(byText(ui, 'td', 'B'))
  await click(byText(ui, 'button', 'Guardar props'))

  const patch = sent.find((r) => r.method === 'PATCH')
  expect(patch).toMatchObject({ url: '/api/admin/nodes/B', body: { props: b.props } })
})

test('two nodes are linked from the graph', async () => {
  const sent = fakeBackend(graphRoutes)
  const ui = await render(<GraphPage />)
  const button = () => byText(ui, 'button', 'Enlazar nodos') as HTMLButtonElement
  expect(button().disabled).toBe(true)

  await click(ui.querySelector('[data-node=A]'))
  await click(button())
  await click(ui.querySelector('[data-node=B]'))

  const post = sent.find((r) => r.method === 'POST')
  expect(post).toMatchObject({
    url: '/api/admin/relationships',
    body: { source: 'A', target: 'B', type: 'DEFINES' },
  })
})

test('an unsaved draft does not follow the editor to another entity', async () => {
  const text = (raw_content: string) => ({ language_code: 'es', translation_id: 'cee', raw_content, metadata: {} })
  const sent = fakeBackend({
    'GET /api/admin/texts': { query: 'x', count: 2, entities: ['A', 'B'] },
    'GET /api/admin/texts/A': { entity_id: 'A', texts: [text('texto A')] },
    'GET /api/admin/texts/B': { entity_id: 'B', texts: [text('texto B')] },
  })
  const ui = await render(<TextsPage />)
  await type(ui.querySelector('input'), 'x')
  await submit(ui.querySelector('form'))

  await click(byText(ui, 'li', 'A'))
  await type(ui.querySelector('.text-editor textarea'), 'borrador de A')
  await click(byText(ui, 'li', 'B'))
  await click(byText(ui, 'button', 'Guardar'))

  const put = sent.find((r) => r.method === 'PUT')
  expect(put).toMatchObject({ url: '/api/admin/texts/B', body: { raw_content: 'texto B' } })
})

test('a slow earlier search does not replace the results of the latest one', async () => {
  const slow = deferred()
  fakeBackend({
    ...graphRoutes,
    'GET /api/admin/nodes': ({ q }: { q: string }) =>
      q === 'A' ? slow.promise : { label: '', q, count: 1, nodes: q === 'AB' ? [b] : [] },
  })
  const ui = await render(<NodesPage />)
  const box = ui.querySelector('input[placeholder="Buscar por ID o props"]')
  await type(box, 'A')
  await type(box, 'AB')
  await slow.release({ label: '', q: 'A', count: 1, nodes: [a] })

  expect(byText(ui, 'td', 'B')).toBeDefined()
  expect(byText(ui, 'td', 'A')).toBeUndefined()
})

test('texts that arrive late never show under another entity', async () => {
  const slow = deferred()
  const text = (raw_content: string) => ({ language_code: 'es', translation_id: 'cee', raw_content, metadata: {} })
  fakeBackend({
    'GET /api/admin/texts': { query: 'x', count: 2, entities: ['A', 'B'] },
    'GET /api/admin/texts/A': () => slow.promise,
    'GET /api/admin/texts/B': { entity_id: 'B', texts: [text('texto B')] },
  })
  const ui = await render(<TextsPage />)
  await type(ui.querySelector('input'), 'x')
  await submit(ui.querySelector('form'))
  await click(byText(ui, 'li', 'A'))
  await click(byText(ui, 'li', 'B'))
  await slow.release({ entity_id: 'A', texts: [text('texto A')] })

  expect(ui.querySelector<HTMLTextAreaElement>('.text-editor textarea')?.value).toBe('texto B')
})
