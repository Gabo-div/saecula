import { create } from 'zustand';

import {
  fetchSavedVerses,
  saveVerse,
  setHighlight,
  deleteSavedVerse,
  createBookmarkGroup,
  deleteBookmarkGroup,
} from '@/api/client';
import { useAuthStore } from '@/store/authStore';
import type { SavedVerse } from '@/types/api';
import { derive, upsertSingle } from '@saecula/shared/src/lib/savedVerses';

interface BookmarksState {
  verses: SavedVerse[];
  singleByEntity: Record<string, SavedVerse>;
  highlightByEntity: Record<string, string>;
  loading: boolean;

  // Loads every saved verse. Both readers take their highlights from here, so
  // it runs when the session starts and never holds a filtered list.
  load: () => Promise<void>;
  clear: () => void;
  toggleHighlight: (entityId: string, reference: string, verseText: string, color: string) => Promise<void>;
  updateNote: (entityId: string, reference: string, verseText: string, note: string) => Promise<void>;
  remove: (entityId: string) => Promise<void>;
  createGroup: (
    verses: { entity_id: string; reference: string; verse_text: string }[],
    opts: { highlight_color?: string | null; note?: string | null },
  ) => Promise<void>;
  deleteGroup: (groupId: string) => Promise<void>;
}

function setVerses(verses: SavedVerse[]) {
  return { verses, ...derive(verses) };
}

export const useBookmarksStore = create<BookmarksState>()((set, get) => ({
  verses: [],
  singleByEntity: {},
  highlightByEntity: {},
  loading: false,

  load: async () => {
    const { token } = useAuthStore.getState();
    set({ loading: true });
    try {
      const res = await fetchSavedVerses();
      // Signed out (or in as someone else) while this was on its way.
      if (useAuthStore.getState().token === token) set(setVerses(res.verses));
    } catch {
      // keep what is there; Saved Verses can be pulled to refresh
    } finally {
      set({ loading: false });
    }
  },

  clear: () => set(setVerses([])),

  // Saving sends the whole verse, never just the color or the note: the server
  // stores what it is given, and the list shows the reference and the text.
  toggleHighlight: async (entityId, reference, verseText, color) => {
    const existing = get().singleByEntity[entityId];
    if (existing?.highlight_color === color) {
      await setHighlight(entityId, null);
      set((s) => setVerses(upsertSingle(s.verses, { ...existing, highlight_color: null, updated_at: new Date().toISOString() })));
      return;
    }
    const row = await saveVerse({ entity_id: entityId, reference, verse_text: verseText, highlight_color: color });
    set((s) => setVerses(upsertSingle(s.verses, row)));
  },

  updateNote: async (entityId, reference, verseText, note) => {
    const row = await saveVerse({ entity_id: entityId, reference, verse_text: verseText, note });
    set((s) => setVerses(upsertSingle(s.verses, row)));
  },

  remove: async (entityId) => {
    await deleteSavedVerse(entityId);
    set((s) => setVerses(s.verses.filter((v) => !(v.entity_id === entityId && v.group_id == null))));
  },

  createGroup: async (verses, opts) => {
    const rows = await createBookmarkGroup({
      verses,
      highlight_color: opts.highlight_color ?? null,
      note: opts.note ?? null,
    });
    set((s) => setVerses([...rows, ...s.verses]));
  },

  deleteGroup: async (groupId) => {
    await deleteBookmarkGroup(groupId);
    set((s) => setVerses(s.verses.filter((v) => v.group_id !== groupId)));
  },
}));
