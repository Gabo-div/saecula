import * as Notifications from 'expo-notifications';

import { unregisterDeviceToken } from '@/api/client';
import { getExpoPushToken, registerForPushNotifications, syncScheduledNotifications } from '@/lib/notifications';
import { hydrateAllPreferences } from '@/lib/preferences';
import { useAuthStore } from '@/store/authStore';
import { useBookmarksStore } from '@/store/bookmarksStore';
import { useOnboardingStore } from '@/store/onboardingStore';
import { afterOpening } from '@/store/openingStore';
import { useStreakStore } from '@/store/streakStore';

// startUserSession loads what belongs to the signed-in user: the synced
// preferences, then the notification schedule that depends on them, and the
// saved verses the readers need to paint highlights. Whoever has an account
// knows the app: signing out must not bring the onboarding.
export async function startUserSession(): Promise<void> {
  useOnboardingStore.getState().finish();
  afterOpening(() => void registerForPushNotifications());
  await Promise.all([
    hydrateAllPreferences().then(() => afterOpening(() => void syncScheduledNotifications().catch(() => {}))),
    useBookmarksStore.getState().load(),
  ]);
}

// endUserSession forgets it all, so the next person to sign in on this phone
// does not see it.
export function endUserSession(): void {
  useBookmarksStore.getState().clear();
  useStreakStore.getState().reset();
}

// signOut closes the session and silences this phone for that user.
export async function signOut(): Promise<void> {
  const token = await getExpoPushToken();
  if (token) {
    try {
      await unregisterDeviceToken(token);
    } catch {
      // best-effort; a stale token just stops being useful, not harmful
    }
  }
  try {
    await Notifications.cancelAllScheduledNotificationsAsync();
  } catch {
    // best-effort; a shared device's next user would otherwise inherit
    // the previous user's scheduled reminders
  }
  useAuthStore.getState().logout();
}
