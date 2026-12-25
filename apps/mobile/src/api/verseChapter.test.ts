import { useLanguageStore } from '@/store/languageStore';
import { useReaderStore } from '@/store/readerStore';
import { api, fetchChapter, fetchVerseChapter } from './client';

// The English edition prints Joel 3:1 in chapter 2.
let asked: string[];

beforeEach(() => {
  jest.spyOn(console, 'log').mockImplementation(() => {});
  asked = [];
  api.defaults.adapter = async (config) => {
    asked.push([config.url, config.params.verse].filter(Boolean).join(' '));
    const chapter = config.params.verse ? 2 : Number(config.url?.split('/').pop());
    return { data: { chapter }, status: 200, statusText: '', headers: {}, config };
  };
  useLanguageStore.setState({ language: 'en' });
  useReaderStore.setState({ translationId: '' });
});
afterEach(() => jest.restoreAllMocks());

it('finds the chapter that has a verse, and keeps it as any other', async () => {
  const found = await fetchVerseChapter('JOL.3.1');
  expect(found.chapter).toBe(2);
  expect(asked).toEqual(['/api/bible/JOL/3 JOL.3.1']);

  expect(await fetchChapter('JOL', 2)).toBe(found);
  expect(await fetchVerseChapter('JOL.3.1')).toBe(found);
  expect(asked).toHaveLength(1);

  expect((await fetchChapter('JOL', 3)).chapter).toBe(3);
});

it('keeps one copy of a chapter', async () => {
  const read = await fetchChapter('MAL', 2);
  expect(await fetchVerseChapter('MAL.3.1')).toBe(read);
});
