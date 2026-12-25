'use client'

import { create } from 'zustand'
import type { SavedVerse, SavedVersesResponse } from '@saecula/contracts'
import { derive, upsertSingle } from '@saecula/shared/src/lib/savedVerses'
import { api } from './api'

// Something that can be saved: a verse or a paragraph of the Catechism.
export interface Passage {
  entity_id: string
  reference: string
  verse_text: string
}

interface Marks {
  highlight_color?: string | null
  note?: string | null
}

interface BookmarksState {
  verses: SavedVerse[]
  singleByEntity: Record<string, SavedVerse>
  highlightByEntity: Record<string, string>
  loaded: boolean
  load: () => Promise<void>
  // save keeps one passage by itself, or several as a group. The marks they already had
  // together stay.
  save: (passages: Passage[], marks: Marks) => Promise<void>
  removeColor: (entityId: string) => Promise<void>
  remove: (row: SavedVerse) => Promise<void>
}

const holding = (verses: SavedVerse[]) => ({ verses, ...derive(verses) })

// groupOf finds the group that holds these passages and no more.
function groupOf(verses: SavedVerse[], passages: Passage[]): SavedVerse | undefined {
  const ids = passages.map((p) => p.entity_id).sort().join()
  return verses.find(
    (v) =>
      v.group_id &&
      ids === verses.filter((w) => w.group_id === v.group_id).map((w) => w.entity_id).sort().join(),
  )
}

export const useBookmarks = create<BookmarksState>((set, get) => ({
  ...holding([]),
  loaded: false,

  load: async () => {
    const { data } = await api.get<SavedVersesResponse>('/api/bookmarks')
    set({ ...holding(data.verses), loaded: true })
  },

  save: async (passages, marks) => {
    if (passages.length === 1) {
      const { data } = await api.post<SavedVerse>('/api/bookmarks', { ...passages[0], ...marks })
      set(holding(upsertSingle(get().verses, data)))
      return
    }
    const before = groupOf(get().verses, passages)
    const { data } = await api.post<SavedVersesResponse>('/api/bookmarks/group', {
      verses: passages,
      highlight_color: before?.highlight_color,
      note: before?.note,
      ...marks,
    })
    set(holding([...data.verses, ...get().verses]))
    // A group cannot be changed, so the new one takes the place of the old. If that
    // fails nothing is lost: both show among what is saved.
    if (before) await get().remove(before).catch(() => {})
  },

  removeColor: async (entityId) => {
    await api.put(`/api/bookmarks/${encodeURIComponent(entityId)}/highlight`, { color: null })
    const row = get().singleByEntity[entityId]
    set(holding(upsertSingle(get().verses, { ...row, highlight_color: null })))
  },

  remove: async (row) => {
    const group = row.group_id
    await api.delete(`/api/bookmarks/${group ? `group/${group}` : encodeURIComponent(row.entity_id)}`)
    set(holding(get().verses.filter((v) => (group ? v.group_id !== group : v.id !== row.id))))
  },
}))
