import { create } from 'zustand';

import { fetchBackground, fetchCalendarDay, fetchDailyVerse } from '@/api/client';
import type { BackgroundResponse, CalendarDayResponse, DailyVerseResponse } from '@/types/api';

// What today brings: verse, celebrations and picture. Home loads it; the
// Calendar and Explore tabs show the same picture.
interface DayState {
  verse: DailyVerseResponse | null;
  calendar: CalendarDayResponse | null;
  background: BackgroundResponse | null;
  loading: boolean;
  load: () => Promise<void>;
}

const orNull = <T>(r: PromiseSettledResult<T>): T | null => (r.status === 'fulfilled' ? r.value : null);

let lastLoad = 0;

export const useDayStore = create<DayState>((set) => ({
  verse: null,
  calendar: null,
  background: null,
  loading: false,

  load: async () => {
    const id = ++lastLoad;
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
    });
  },
}));

// The day's curated art wins; otherwise the fetched background. With neither,
// the screens show the bundled picture.
export function dayImage(s: Pick<DayState, 'verse' | 'background'>): {
  url: string | undefined;
  attribution: string | undefined;
} {
  if (s.verse?.image_url) return { url: s.verse.image_url, attribution: s.verse.attribution };
  return { url: s.background?.url, attribution: s.background?.attribution };
}
