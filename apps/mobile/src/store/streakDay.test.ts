import { checkinStreak } from '@/api/client';
import { useStreakStore } from './streakStore';

jest.mock('@/api/client', () => ({ checkinStreak: jest.fn(), fetchStreak: jest.fn() }));
jest.mock('@/lib/notifications', () => ({ syncScheduledNotifications: jest.fn().mockResolvedValue(undefined) }));

const checkin = checkinStreak as jest.Mock;
const flush = async () => {
  for (let i = 0; i < 5; i++) await Promise.resolve();
};

afterEach(() => jest.useRealTimers());

it('an app left open overnight still credits the new day, once', async () => {
  jest.useFakeTimers().setSystemTime(new Date(2026, 11, 22, 21, 0));
  checkin.mockResolvedValue({ current: 4, best: 9, todayDone: true, lastActiveDay: '2026-12-22' });
  useStreakStore.getState().checkin('bible');
  await flush();
  useStreakStore.getState().clearCelebrate();

  jest.setSystemTime(new Date(2026, 11, 23, 8, 0));
  checkin.mockResolvedValue({ current: 5, best: 9, todayDone: true, lastActiveDay: '2026-12-23' });
  useStreakStore.getState().checkin('bible');
  await flush();
  useStreakStore.getState().checkin('prayer');
  await flush();

  expect(checkin).toHaveBeenCalledTimes(2);
  expect(useStreakStore.getState()).toMatchObject({ current: 5, celebrate: 5 });
});
