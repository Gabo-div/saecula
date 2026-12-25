import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { updatePreferences } from '@/api/client';
import { useReaderPrefs } from '@/store/readerPrefsStore';

interface ReaderState {
  // Where the Bible reader is currently open, persisted across launches.
  bookCode: string;
  chapter: number;
  // Pinned edition; empty lets the backend pick a default for the language.
  translationId: string;
  // Transient: the id of a verse the reader should find, scroll to and briefly
  // highlight. Not persisted — cleared once handled.
  targetVerse: string | null;
  // The chapter is the one the edition prints.
  setLocation: (bookCode: string, chapter: number) => void;
  openVerse: (entityId: string) => void;
  setTranslation: (translationId: string) => void;
}

export const useReaderStore = create<ReaderState>()(
  persist(
    (set) => ({
      bookCode: 'GEN',
      chapter: 1,
      translationId: '',
      targetVerse: null,

      setLocation: (bookCode, chapter) => set({ bookCode, chapter, targetVerse: null }),
      openVerse: (entityId) => {
        const [bookCode, chapter] = entityId.split('.');
        set({ bookCode, chapter: Number(chapter), targetVerse: entityId });
      },
      // See readerPrefsStore.setFontScale for why this reads the sibling
      // store — the "reader" server namespace bundles both fields.
      setTranslation: (translationId) => {
        set({ translationId });
        updatePreferences({
          reader: { fontScale: useReaderPrefs.getState().fontScale, translationId },
        }).catch(() => {});
      },
    }),
    {
      name: 'saecula-reader',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (s) => ({
        bookCode: s.bookCode,
        chapter: s.chapter,
        translationId: s.translationId,
      }),
    },
  ),
);
