import AsyncStorage from '@react-native-async-storage/async-storage';

import { fetchBackground, fetchCalendarDay, fetchDailyVerse } from '@/api/client';
import { useLanguageStore } from '@/store/languageStore';
import { useReaderStore } from '@/store/readerStore';
import { dayImage, useDayStore } from './dayStore';

jest.mock('@/api/client', () => ({
  fetchDailyVerse: jest.fn(),
  fetchCalendarDay: jest.fn(),
  fetchBackground: jest.fn(),
}));

const verse = { reference: 'Lucas 2, 11', image_url: 'https://art/shepherds.jpg', attribution: 'Honthorst' };
const calendar = { date: '2026-12-24', lang: 'es', celebrations: [] };
const background = { url: 'https://art/other.jpg', attribution: 'Other' };

beforeEach(() => {
  jest.clearAllMocks();
  useDayStore.setState({ verse: null, calendar: null, background: null, loading: false });
  (fetchDailyVerse as jest.Mock).mockResolvedValue(verse);
  (fetchCalendarDay as jest.Mock).mockResolvedValue(calendar);
  (fetchBackground as jest.Mock).mockResolvedValue(background);
});

it('one failing source does not blank the others', async () => {
  (fetchDailyVerse as jest.Mock).mockRejectedValue(new Error('offline'));
  await useDayStore.getState().load();
  expect(useDayStore.getState()).toMatchObject({ verse: null, calendar, background, loading: false });
});

it("shows the day's own art, then the fetched background, then nothing", async () => {
  await useDayStore.getState().load();
  expect(dayImage(useDayStore.getState())).toEqual({ url: verse.image_url, attribution: 'Honthorst' });

  (fetchDailyVerse as jest.Mock).mockResolvedValue({ ...verse, image_url: undefined, attribution: undefined });
  await useDayStore.getState().load();
  expect(dayImage(useDayStore.getState())).toEqual({ url: background.url, attribution: 'Other' });

  (fetchBackground as jest.Mock).mockRejectedValue(new Error('offline'));
  await useDayStore.getState().load();
  expect(dayImage(useDayStore.getState())).toEqual({ url: undefined, attribution: undefined });
});

it('ignores a slow answer that a newer load has replaced', async () => {
  let answerFirst: (v: unknown) => void = () => {};
  (fetchDailyVerse as jest.Mock).mockReturnValueOnce(new Promise((resolve) => (answerFirst = resolve)));
  const first = useDayStore.getState().load();
  await useDayStore.getState().load();
  answerFirst({ ...verse, reference: 'yesterday' });
  await first;
  expect(useDayStore.getState().verse?.reference).toBe('Lucas 2, 11');
});

describe('what the phone keeps', () => {
  const asked = () => (fetchDailyVerse as jest.Mock).mock.calls.length;

  beforeEach(() => {
    jest.useFakeTimers({ now: new Date(2026, 11, 24, 8), doNotFake: ['nextTick', 'setImmediate'] });
    useLanguageStore.setState({ language: 'es' });
    useReaderStore.setState({ translationId: '' });
  });
  afterEach(() => jest.useRealTimers());

  it('asks once for a day that is complete', async () => {
    await useDayStore.getState().loadOnce();
    await useDayStore.getState().loadOnce();
    expect(asked()).toBe(1);
  });

  it('asks again for another day, language or translation', async () => {
    await useDayStore.getState().loadOnce();
    jest.setSystemTime(new Date(2026, 11, 25, 8));
    await useDayStore.getState().loadOnce();
    expect(asked()).toBe(2);
    useLanguageStore.setState({ language: 'la' });
    await useDayStore.getState().loadOnce();
    expect(asked()).toBe(3);
    useReaderStore.setState({ translationId: 'vulgate' });
    await useDayStore.getState().loadOnce();
    expect(asked()).toBe(4);
  });

  it('asks again when something was missing', async () => {
    (fetchBackground as jest.Mock).mockRejectedValueOnce(new Error('offline'));
    await useDayStore.getState().loadOnce();
    await useDayStore.getState().loadOnce();
    expect(asked()).toBe(2);
  });

  it('opens with the day it had', async () => {
    await useDayStore.getState().load();
    const saved = await AsyncStorage.getItem('saecula-day');
    useDayStore.setState({ verse: null, calendar: null, background: null });
    await AsyncStorage.setItem('saecula-day', saved!);
    await useDayStore.persist.rehydrate();
    expect(useDayStore.getState()).toMatchObject({ verse, calendar, background, loading: false });
  });

  it('forgets yesterday', async () => {
    await useDayStore.getState().load();
    const saved = await AsyncStorage.getItem('saecula-day');
    useDayStore.setState({ verse: null, calendar: null, background: null });
    await AsyncStorage.setItem('saecula-day', saved!);
    jest.setSystemTime(new Date(2026, 11, 25, 8));
    await useDayStore.persist.rehydrate();
    expect(useDayStore.getState()).toMatchObject({ verse: null, calendar: null, background: null });
  });
});
