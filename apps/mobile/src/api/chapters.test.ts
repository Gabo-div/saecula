import { AxiosError } from 'axios';

import { useLanguageStore } from '@/store/languageStore';
import { useReaderStore } from '@/store/readerStore';
import { api, fetchChapter } from './client';

let asked: string[];
let status: number;

beforeEach(() => {
  jest.spyOn(console, 'log').mockImplementation(() => {});
  asked = [];
  status = 200;
  api.defaults.adapter = async (config) => {
    asked.push(`${config.url} ${config.params.lang} ${config.params.translation ?? ''}`.trim());
    const response = { data: { chapter: asked.length }, status, statusText: '', headers: {}, config };
    if (status >= 400) throw new AxiosError('failed', undefined, config, null, response);
    return response;
  };
  useLanguageStore.setState({ language: 'es' });
  useReaderStore.setState({ translationId: '' });
});
afterEach(() => jest.restoreAllMocks());

it('asks for a chapter once', async () => {
  const first = await fetchChapter('JHN', 3);
  expect(await fetchChapter('JHN', 3)).toBe(first);
  await fetchChapter('JHN', 4);
  expect(asked).toEqual(['/api/bible/JHN/3 es', '/api/bible/JHN/4 es']);
});

it('shares a request that is still on its way', async () => {
  await Promise.all([fetchChapter('MRK', 1), fetchChapter('MRK', 1)]);
  expect(asked).toHaveLength(1);
});

it('keeps languages and editions apart', async () => {
  await fetchChapter('LUK', 1);
  useLanguageStore.setState({ language: 'la' });
  await fetchChapter('LUK', 1);
  useReaderStore.setState({ translationId: 'web_ce' });
  await fetchChapter('LUK', 1);
  expect(asked).toEqual(['/api/bible/LUK/1 es', '/api/bible/LUK/1 la', '/api/bible/LUK/1 la web_ce']);
});

it('tries again after a failure', async () => {
  status = 500;
  await expect(fetchChapter('MAT', 1)).rejects.toThrow();
  status = 200;
  await expect(fetchChapter('MAT', 1)).resolves.toBeDefined();
});
