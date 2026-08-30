import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import Constants from 'expo-constants';

import { fetchDailyVerse, registerDeviceToken } from '@/api/client';
import { useNotificationsStore } from '@/store/notificationsStore';
import { useStreakStore } from '@/store/streakStore';
import type { NotificationPrefs } from '@/types/api';

export interface DesiredNotification {
  key: 'streakReminder' | 'dailyVerse' | 'prayerPrompt';
  title: string;
  body: string;
  hour: number;
  minute: number;
}

function parseTime(t: string): [number, number] {
  const [h, m] = t.split(':').map(Number);
  return [h, m];
}

// Pure: given current prefs + today's streak state + the daily verse's
// already-fetched body, compute what SHOULD be scheduled. No expo-notifications
// calls here, so this is unit-testable without the native module.
export function computeDesired(
  prefs: NotificationPrefs,
  todayDone: boolean,
  dailyVerseBody: string | null,
): DesiredNotification[] {
  const out: DesiredNotification[] = [];

  if (prefs.streakReminder.enabled && prefs.streakReminder.time && !todayDone) {
    const [hour, minute] = parseTime(prefs.streakReminder.time);
    out.push({ key: 'streakReminder', title: "Don't break your streak!", body: 'You have not checked in today yet.', hour, minute });
  }
  if (prefs.dailyVerse.enabled && prefs.dailyVerse.time) {
    const [hour, minute] = parseTime(prefs.dailyVerse.time);
    out.push({ key: 'dailyVerse', title: "Today's verse", body: dailyVerseBody ?? 'Open the app to read today\'s verse.', hour, minute });
  }
  if (prefs.prayerPrompt.enabled && prefs.prayerPrompt.time) {
    const [hour, minute] = parseTime(prefs.prayerPrompt.time);
    out.push({ key: 'prayerPrompt', title: 'Time to pray', body: 'Take a moment for prayer.', hour, minute });
  }
  return out;
}

function nextOccurrence(hour: number, minute: number): Date {
  const now = new Date();
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate(), hour, minute, 0, 0);
  if (d.getTime() <= now.getTime()) d.setDate(d.getDate() + 1);
  return d;
}

// Diffs desired notifications against what's already scheduled (matched by
// `content.data.key`), cancels stale ones, (re)schedules the rest. Always
// cancels-then-reschedules a kept key rather than diffing its content too —
// three fixed notification types don't need finer-grained change detection.
async function reconcileScheduledNotifications(desired: DesiredNotification[]): Promise<void> {
  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  const scheduledByKey = new Map(scheduled.map((n) => [n.content.data?.key as string | undefined, n]));

  for (const [key, n] of scheduledByKey) {
    if (!key || !desired.find((d) => d.key === key)) {
      await Notifications.cancelScheduledNotificationAsync(n.identifier);
    }
  }
  for (const d of desired) {
    const existing = scheduledByKey.get(d.key);
    if (existing) {
      await Notifications.cancelScheduledNotificationAsync(existing.identifier);
    }
    await Notifications.scheduleNotificationAsync({
      content: { title: d.title, body: d.body, data: { key: d.key } },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: nextOccurrence(d.hour, d.minute) },
    });
  }
}

// Recomputes and reconciles the full desired set from live state. Call this
// on app foreground, on auth, and right after a streak check-in succeeds.
export async function syncScheduledNotifications(): Promise<void> {
  const { streakReminder, dailyVerse, prayerPrompt } = useNotificationsStore.getState();
  const todayDone = useStreakStore.getState().todayDone;

  let dailyVerseBody: string | null = null;
  if (dailyVerse.enabled) {
    try {
      const daily = await fetchDailyVerse();
      dailyVerseBody = `${daily.verses.map((v) => v.text).join(' ')} — ${daily.reference}`;
    } catch {
      dailyVerseBody = null;
    }
  }

  const desired = computeDesired({ streakReminder, dailyVerse, prayerPrompt }, todayDone, dailyVerseBody);
  await reconcileScheduledNotifications(desired);
}

// Checks current permission; if not yet decided, prompts. Returns whether
// the app is allowed to notify. Call this lazily (the first toggle-on in
// Settings), never on cold launch.
export async function ensureNotificationPermission(): Promise<boolean> {
  const settings = await Notifications.getPermissionsAsync();
  if (settings.granted) return true;
  if (!settings.canAskAgain) return false;
  const req = await Notifications.requestPermissionsAsync({ ios: { allowAlert: true, allowBadge: true, allowSound: true } });
  return req.granted;
}

// Resolves this device's Expo push token, or null when unavailable (no
// projectId configured, or the native call fails — e.g. a simulator).
// Shared by registerForPushNotifications and ProfileScreen's sign-out, so
// both agree on how the token is fetched.
export async function getExpoPushToken(): Promise<string | null> {
  const projectId = Constants.expoConfig?.extra?.eas?.projectId;
  if (!projectId) return null;
  try {
    const { data: token } = await Notifications.getExpoPushTokenAsync({ projectId });
    return token;
  } catch {
    return null;
  }
}

// Registers this device's push token server-side. Call once permission is
// confirmed granted. Best-effort: a failure degrades to "no remote
// notification for this device," not a broken app.
export async function registerForPushNotifications(): Promise<void> {
  const token = await getExpoPushToken();
  if (!token) return;
  try {
    await registerDeviceToken(token, Platform.OS === 'ios' ? 'ios' : 'android');
  } catch {
    // best-effort; local notifications still work without a push token
  }
}
