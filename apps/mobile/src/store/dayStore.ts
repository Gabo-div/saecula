import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { fetchBackground, fetchCalendarDay, fetchDailyVerse } from '@/api/client';
import { todayLocalISO } from '@saecula/shared/src/lib/dates';
import { useLanguageStore } from '@/store/languageStore';
import { useReaderStore } from '@/store/readerStore';
import type { BackgroundResponse, CalendarDayResponse, DailyVerseResponse } from '@/types/api';

// What today brings: verse, celebrations and picture. Home loads it; the
// Calendar and Explore tabs show the same picture. The phone keeps it, so for the
// rest of the day the app opens with it instead of waiting for the network.
interface DayState {
  verse: DailyVerseResponse | null;
  calendar: CalendarDayResponse | null;
  background: BackgroundResponse | null;
  loading: boolean;
  // The day and the edition it was asked for.
  day: string | null;
  edition: string | null;
  load: () => Promise<void>;
  // load, unless today is already here.
  loadOnce: () => Promise<void>;
}

const editionNow = () => `${useLanguageStore.getState().language}.${useReaderStore.getState().translationId}`;

const orNull = <T>(r: PromiseSettledResult<T>): T | null => (r.status === 'fulfilled' ? r.value : null);

let lastLoad = 0;

export const useDayStore = create<DayState>()(
  persist(
    (set, get) => ({
      verse: null,
      calendar: null,
      background: null,
      loading: false,
      day: null,
      edition: null,

      load: async () => {
        const id = ++lastLoad;
        const day = todayLocalISO();
        const edition = editionNow();
        set({ loading: true });
        const [verse, calendar, background] = await Promise.allSettled([
          fetchDailyVerse(),
          fetchCalendarDay(),
          fetchBackground(),
        ]);
        if (id !== lastLoad) return;
        set({
          verse: orNull(verse),
          calendar: orNull(calendar),
          background: orNull(background),
          loading: false,
          day,
          edition,
        });
      },

      loadOnce: async () => {
        const { verse, calendar, background, day, edition, load } = get();
        const complete = verse && calendar && background;
        if (!complete || day !== todayLocalISO() || edition !== editionNow()) await load();
      },
    }),
    {
      name: 'saecula-day',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: ({ verse, calendar, background, day, edition }) => ({ verse, calendar, background, day, edition }),
      merge: (saved, current) => {
        const kept = saved as Partial<DayState> | undefined;
        return kept?.day === todayLocalISO() ? { ...current, ...kept } : current;
      },
    },
  ),
);

// The day's curated art wins; otherwise the fetched background. With neither,
// the screens show the bundled picture.
export function dayImage(s: Pick<DayState, 'verse' | 'background'>): {
  url: string | undefined;
  attribution: string | undefined;
} {
  if (s.verse?.image_url) return { url: s.verse.image_url, attribution: s.verse.attribution };
  return { url: s.background?.url, attribution: s.background?.attribution };
}
