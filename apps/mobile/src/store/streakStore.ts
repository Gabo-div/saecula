import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { checkinStreak, fetchStreak } from '@/api/client';
import { todayLocalISO } from '@saecula/shared/src/lib/dates';
import { syncScheduledNotifications } from '@/lib/notifications';
import { afterOpening } from '@/store/openingStore';
import type { ActivityType } from '@/types/api';

interface StreakState {
  current: number;
  best: number;
  // Only true on the day in doneOn: ask isTodayDone, or it stays true past
  // midnight for as long as the app is kept open.
  todayDone: boolean;
  doneOn: string | null;
  isTodayDone: () => boolean;
  lastActiveDay: string | null;
  // Transient (not persisted): the streak count to celebrate when a check-in
  // completes today for the first time, else null. A root overlay watches it.
  celebrate: number | null;
  // Transient guard so two near-simultaneous check-ins don't both celebrate.
  checkingIn: boolean;
  // refresh pulls the latest summary; errors are swallowed (best-effort).
  refresh: () => Promise<void>;
  // checkin credits today for the given activity. No-op when today is already
  // done. Fire-and-forget: a failure never blocks the devotional action.
  checkin: (type: ActivityType) => void;
  clearCelebrate: () => void;
  // reset forgets the signed-in user's streak.
  reset: () => void;
}

const EMPTY = { current: 0, best: 0, todayDone: false, doneOn: null, lastActiveDay: null, celebrate: null, checkingIn: false };

export const useStreakStore = create<StreakState>()(
  persist(
    (set, get) => ({
      ...EMPTY,

      isTodayDone: () => get().todayDone && get().doneOn === todayLocalISO(),

      refresh: async () => {
        try {
          const s = await fetchStreak();
          set({
            current: s.current,
            best: s.best,
            todayDone: s.todayDone,
            doneOn: todayLocalISO(),
            lastActiveDay: s.lastActiveDay,
          });
          afterOpening(() => void syncScheduledNotifications().catch(() => {}));
        } catch {
          // best-effort; keep cached values
        }
      },

      checkin: (type) => {
        if (get().isTodayDone() || get().checkingIn) return;
        set({ checkingIn: true });
        checkinStreak(type)
          .then((s) => {
            const firstToday = !get().isTodayDone() && s.todayDone;
            set({
              current: s.current,
              best: s.best,
              todayDone: s.todayDone,
              doneOn: todayLocalISO(),
              lastActiveDay: s.lastActiveDay,
              checkingIn: false,
              celebrate: firstToday ? s.current : get().celebrate,
            });
            if (firstToday) void syncScheduledNotifications().catch(() => {});
          })
          .catch(() => {
            // best-effort; the next check-in or Home refresh reconciles
            set({ checkingIn: false });
          });
      },

      clearCelebrate: () => set({ celebrate: null }),

      reset: () => set(EMPTY),
    }),
    {
      name: 'saecula-streak',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (s) => ({
        current: s.current,
        best: s.best,
        todayDone: s.todayDone,
        doneOn: s.doneOn,
        lastActiveDay: s.lastActiveDay,
      }),
    },
  ),
);
