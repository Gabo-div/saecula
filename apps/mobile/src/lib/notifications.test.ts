import * as Notifications from 'expo-notifications';

import { computeDesired, reconcileScheduledNotifications } from './notifications';
import type { NotificationPrefs } from '@/types/api';

// The jest-expo preset doesn't auto-mock expo-notifications with
// controllable return values (the real JS module loads, which only warns
// about Expo Go push support unless a function that touches native code is
// actually called) — so reconcile's own scheduling calls need an explicit
// mock here.
jest.mock('expo-notifications', () => ({
  SchedulableTriggerInputTypes: { DATE: 'date', DAILY: 'daily' },
  getAllScheduledNotificationsAsync: jest.fn(),
  cancelScheduledNotificationAsync: jest.fn(),
  scheduleNotificationAsync: jest.fn(),
}));

const OFF = { enabled: false };

function prefs(overrides: Partial<NotificationPrefs>): NotificationPrefs {
  return { streakReminder: OFF, dailyVerse: OFF, prayerPrompt: OFF, ...overrides };
}

describe('computeDesired', () => {
  it('schedules the streak reminder only when enabled, timed, and today is not done', () => {
    const p = prefs({ streakReminder: { enabled: true, time: '20:00' } });
    expect(computeDesired(p, false, null).map((d) => d.key)).toEqual(['streakReminder']);
    expect(computeDesired(p, true, null)).toEqual([]);
  });

  it('skips the streak reminder when no time is set', () => {
    const p = prefs({ streakReminder: { enabled: true } });
    expect(computeDesired(p, false, null)).toEqual([]);
  });

  it('schedules the daily verse with the fetched body when enabled and timed', () => {
    const p = prefs({ dailyVerse: { enabled: true, time: '08:00' } });
    const desired = computeDesired(p, false, 'In the beginning... — Gen 1:1');
    expect(desired).toEqual([
      { key: 'dailyVerse', title: expect.any(String), body: 'In the beginning... — Gen 1:1', hour: 8, minute: 0 },
    ]);
  });

  it('schedules multiple enabled types together', () => {
    const p = prefs({
      streakReminder: { enabled: true, time: '20:00' },
      prayerPrompt: { enabled: true, time: '07:30' },
    });
    const keys = computeDesired(p, false, null).map((d) => d.key);
    expect(keys).toEqual(['streakReminder', 'prayerPrompt']);
  });
});

describe('reconcileScheduledNotifications', () => {
  const getAllScheduled = Notifications.getAllScheduledNotificationsAsync as jest.Mock;
  const cancel = Notifications.cancelScheduledNotificationAsync as jest.Mock;
  const schedule = Notifications.scheduleNotificationAsync as jest.Mock;

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('cancels every stale scheduled notification sharing a key, not just the last one', async () => {
    getAllScheduled.mockResolvedValue([
      { identifier: 'a', content: { data: { key: 'streakReminder' } } },
      { identifier: 'b', content: { data: { key: 'streakReminder' } } },
    ]);

    await reconcileScheduledNotifications([]);

    expect(cancel).toHaveBeenCalledTimes(2);
    expect(cancel).toHaveBeenCalledWith('a');
    expect(cancel).toHaveBeenCalledWith('b');
    expect(schedule).not.toHaveBeenCalled();
  });

  it('keeps a still-desired key but cancels every existing duplicate before rescheduling', async () => {
    getAllScheduled.mockResolvedValue([
      { identifier: 'a', content: { data: { key: 'prayerPrompt' } } },
      { identifier: 'b', content: { data: { key: 'prayerPrompt' } } },
    ]);

    await reconcileScheduledNotifications([
      { key: 'prayerPrompt', title: 'Time to pray', body: 'Take a moment for prayer.', hour: 7, minute: 30 },
    ]);

    expect(cancel).toHaveBeenCalledTimes(2);
    expect(cancel).toHaveBeenCalledWith('a');
    expect(cancel).toHaveBeenCalledWith('b');
    expect(schedule).toHaveBeenCalledTimes(1);
  });
});
