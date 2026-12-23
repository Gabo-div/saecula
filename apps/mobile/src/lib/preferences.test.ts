import { fetchPreferences, updatePreferences } from '@/api/client';
import { useLanguageStore } from '@/store/languageStore';
import { useReaderPrefs } from '@/store/readerPrefsStore';
import { useThemeStore } from '@/store/themeStore';
import { hydrateAllPreferences } from './preferences';

jest.mock('@/api/client', () => ({ fetchPreferences: jest.fn(), updatePreferences: jest.fn() }));

const fetchPrefs = fetchPreferences as jest.Mock;

beforeEach(() => {
  jest.clearAllMocks();
  useThemeStore.setState({ mode: 'light', accent: 'gold' });
  useLanguageStore.setState({ language: 'en' });
  useReaderPrefs.setState({ fontScale: 1 });
});

it('applies the server copy without echoing it back', async () => {
  fetchPrefs.mockResolvedValue({
    theme: { mode: 'amoled', accent: 'marian' },
    language: { code: 'es' },
    reader: { fontScale: 1.14, translationId: 'cee_2011' },
  });
  await hydrateAllPreferences();
  expect(useThemeStore.getState()).toMatchObject({ mode: 'amoled', accent: 'marian' });
  expect(useLanguageStore.getState().language).toBe('es');
  expect(useReaderPrefs.getState().fontScale).toBe(1.14);
  expect(updatePreferences).not.toHaveBeenCalled();
});

it('keeps local values for namespaces the server has never stored', async () => {
  fetchPrefs.mockResolvedValue({ language: { code: 'la' } });
  await hydrateAllPreferences();
  expect(useLanguageStore.getState().language).toBe('la');
  expect(useThemeStore.getState().mode).toBe('light');
});

it('keeps local values when offline', async () => {
  fetchPrefs.mockRejectedValue(new Error('offline'));
  await expect(hydrateAllPreferences()).resolves.toBeUndefined();
  expect(useLanguageStore.getState().language).toBe('en');
});
