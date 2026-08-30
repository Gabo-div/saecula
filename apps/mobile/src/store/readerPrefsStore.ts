import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { updatePreferences } from '@/api/client';
import { useReaderStore } from '@/store/readerStore';

// Reader accessibility: a font-size multiplier applied to Bible and Catechism
// body text, adjustable from each reader's settings sheet.
export const FONT_STEPS = [0.88, 1, 1.14, 1.32] as const;

interface ReaderPrefsState {
  fontScale: number;
  setFontScale: (scale: number) => void;
}

export const useReaderPrefs = create<ReaderPrefsState>()(
  persist(
    (set) => ({
      fontScale: 1,

      // The "reader" server namespace bundles this store's fontScale with
      // readerStore's translationId (one PATCH always replaces both), so
      // this reads the sibling store's current value — a cross-store
      // reference mirrored by readerStore.setTranslation below. Safe for
      // the same reason as streakStore/lib/notifications.ts's cycle: each
      // side only touches the other's exports inside a setter, never at
      // module-load time.
      setFontScale: (fontScale) => {
        set({ fontScale });
        updatePreferences({
          reader: { fontScale, translationId: useReaderStore.getState().translationId },
        }).catch(() => {});
      },
    }),
    {
      name: 'saecula-reader-prefs',
      storage: createJSONStorage(() => AsyncStorage),
    },
  ),
);
