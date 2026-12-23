import { checkinStreak } from '@/api/client';
import { syncScheduledNotifications } from '@/lib/notifications';
import { useStreakStore } from './streakStore';

jest.mock('@/api/client', () => ({ checkinStreak: jest.fn(), fetchStreak: jest.fn() }));
jest.mock('@/lib/notifications', () => ({ syncScheduledNotifications: jest.fn().mockResolvedValue(undefined) }));

const checkin = checkinStreak as jest.Mock;
const done = { current: 4, best: 9, todayDone: true, lastActiveDay: '2026-08-15' };
const settle = () => new Promise<void>((resolve) => setImmediate(() => resolve()));

beforeEach(() => {
  jest.clearAllMocks();
  useStreakStore.setState({ current: 3, best: 9, todayDone: false, celebrate: null, checkingIn: false });
});

it('celebrates the first check-in of the day and refreshes the reminder', async () => {
  checkin.mockResolvedValue(done);
  useStreakStore.getState().checkin('bible');
  await settle();
  expect(useStreakStore.getState()).toMatchObject({ current: 4, todayDone: true, celebrate: 4, checkingIn: false });
  expect(syncScheduledNotifications).toHaveBeenCalledTimes(1);
});

it('sends one request for simultaneous check-ins and none once today is done', async () => {
  checkin.mockResolvedValue(done);
  useStreakStore.getState().checkin('bible');
  useStreakStore.getState().checkin('prayer');
  await settle();
  useStreakStore.getState().checkin('readings');
  expect(checkin).toHaveBeenCalledTimes(1);
});

it('allows another try after a failure', async () => {
  checkin.mockRejectedValueOnce(new Error('offline')).mockResolvedValue(done);
  useStreakStore.getState().checkin('bible');
  await settle();
  expect(useStreakStore.getState()).toMatchObject({ todayDone: false, checkingIn: false, celebrate: null });
  useStreakStore.getState().checkin('bible');
  await settle();
  expect(useStreakStore.getState().todayDone).toBe(true);
});
