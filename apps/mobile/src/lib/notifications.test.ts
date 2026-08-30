import { computeDesired } from './notifications';
import type { NotificationPrefs } from '@/types/api';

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
