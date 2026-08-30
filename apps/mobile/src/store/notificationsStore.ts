import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { fetchPreferences, updatePreferences } from '@/api/client';
import type { NotificationPrefs, NotificationTypePref } from '@/types/api';

export type NotificationType = 'streakReminder' | 'dailyVerse' | 'prayerPrompt';

const OFF: NotificationTypePref = { enabled: false };

interface NotificationsState extends NotificationPrefs {
  // Whether the OS has granted notification permission. Not persisted
  // server-side — it's a device fact, not a user preference.
  permissionGranted: boolean;
  setPermissionGranted: (granted: boolean) => void;
  // Optimistic local update, then a best-effort server sync (fire-and-forget,
  // same style as streakStore.checkin — errors leave local state authoritative).
  setTypePref: (type: NotificationType, patch: Partial<NotificationTypePref>) => void;
  // Pulls the server's copy on login/launch; server wins.
  hydrate: () => Promise<void>;
}

export const useNotificationsStore = create<NotificationsState>()(
  persist(
    (set, get) => ({
      streakReminder: OFF,
      dailyVerse: OFF,
      prayerPrompt: OFF,
      permissionGranted: false,

      setPermissionGranted: (granted) => set({ permissionGranted: granted }),

      setTypePref: (type, patch) => {
        const current = get();
        const updated: NotificationPrefs = {
          streakReminder: type === 'streakReminder' ? { ...current.streakReminder, ...patch } : current.streakReminder,
          dailyVerse: type === 'dailyVerse' ? { ...current.dailyVerse, ...patch } : current.dailyVerse,
          prayerPrompt: type === 'prayerPrompt' ? { ...current.prayerPrompt, ...patch } : current.prayerPrompt,
        };
        set(updated);
        updatePreferences({ notifications: updated }).catch(() => {
          // best-effort; local state stays authoritative until the next sync
        });
      },

      hydrate: async () => {
        try {
          const prefs = await fetchPreferences();
          if (prefs.notifications) set(prefs.notifications);
        } catch {
          // best-effort; keep cached values
        }
      },
    }),
    {
      name: 'saecula-notifications',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (s) => ({
        streakReminder: s.streakReminder,
        dailyVerse: s.dailyVerse,
        prayerPrompt: s.prayerPrompt,
        // permissionGranted intentionally excluded: re-check it live, don't
        // trust a stale cached "granted" if the user revoked it in OS settings.
      }),
    },
  ),
);
