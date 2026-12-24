import { fetchSavedVerses } from '@/api/client';
import { useBookmarksStore } from '@/store/bookmarksStore';
import { useOnboardingStore } from '@/store/onboardingStore';
import { useStreakStore } from '@/store/streakStore';
import { endUserSession, startUserSession } from './session';

jest.mock('@/api/client', () => ({
  fetchSavedVerses: jest.fn(),
  fetchPreferences: jest.fn().mockResolvedValue({}),
}));
jest.mock('@/lib/notifications', () => ({
  syncScheduledNotifications: jest.fn().mockResolvedValue(undefined),
  registerForPushNotifications: jest.fn().mockResolvedValue(undefined),
}));

const verse = {
  id: '1', entity_id: 'JHN.3.16', reference: 'Juan 3:16', verse_text: 'x',
  highlight_color: '#F5D063', created_at: '1', updated_at: '1',
};

it('highlights are in the reader from the start of the session', async () => {
  (fetchSavedVerses as jest.Mock).mockResolvedValue({ verses: [verse] });
  await startUserSession();
  expect(useBookmarksStore.getState().highlightByEntity).toEqual({ 'JHN.3.16': '#F5D063' });
});

it('nothing of one user is left for the next one', () => {
  useBookmarksStore.setState({ verses: [verse], highlightByEntity: { 'JHN.3.16': '#F5D063' } });
  useStreakStore.setState({ current: 12, best: 30, todayDone: true, lastActiveDay: '2026-12-23' });
  endUserSession();
  expect(useBookmarksStore.getState()).toMatchObject({ verses: [], singleByEntity: {}, highlightByEntity: {} });
  expect(useStreakStore.getState()).toMatchObject({ current: 0, best: 0, todayDone: false, lastActiveDay: null });
});

it('someone who signed in does not get the onboarding when they sign out', async () => {
  useOnboardingStore.setState({ seen: false });
  (fetchSavedVerses as jest.Mock).mockResolvedValue({ verses: [] });
  await startUserSession();
  endUserSession();
  expect(useOnboardingStore.getState().seen).toBe(true);
});
