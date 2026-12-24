import { fetchBackground, fetchCalendarDay, fetchDailyVerse } from '@/api/client';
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
