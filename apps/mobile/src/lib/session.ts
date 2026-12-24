import { registerForPushNotifications, syncScheduledNotifications } from '@/lib/notifications';
import { hydrateAllPreferences } from '@/lib/preferences';
import { useBookmarksStore } from '@/store/bookmarksStore';
import { useOnboardingStore } from '@/store/onboardingStore';
import { useStreakStore } from '@/store/streakStore';

// startUserSession loads what belongs to the signed-in user: the synced
// preferences, then the notification schedule that depends on them, and the
// saved verses the readers need to paint highlights. Whoever has an account
// knows the app: signing out must not bring the onboarding.
export async function startUserSession(): Promise<void> {
  useOnboardingStore.getState().finish();
  void registerForPushNotifications();
  await Promise.all([
    hydrateAllPreferences().then(() => syncScheduledNotifications().catch(() => {})),
    useBookmarksStore.getState().load(),
  ]);
}

// endUserSession forgets it all, so the next person to sign in on this phone
// does not see it.
export function endUserSession(): void {
  useBookmarksStore.getState().clear();
  useStreakStore.getState().reset();
}
