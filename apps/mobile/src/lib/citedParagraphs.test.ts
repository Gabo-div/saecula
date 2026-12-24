import { fetchCatechism, fetchRelated } from '@/api/client';
import { fetchCitedParagraphs } from '@/lib/citedParagraphs';

jest.mock('@/api/client', () => ({ fetchCatechism: jest.fn(), fetchRelated: jest.fn() }));

const paragraphs = [
  { number: 684, text: 'a' },
  { number: 685, text: 'b' },
];
const gregory = { id: 'SAINT.gregory', kind: 'Saint', label: 'San Gregorio' };

beforeEach(() => {
  jest.useFakeTimers();
  jest.mocked(fetchCatechism).mockResolvedValue({ paragraphs } as never);
});
afterEach(() => jest.useRealTimers());

test('paragraphs come with what they cite', async () => {
  jest.mocked(fetchRelated).mockResolvedValue({ 'CCC.684': [gregory] } as never);
  await expect(fetchCitedParagraphs({ from: 684, to: 685 }, 'es')).resolves.toEqual([
    { number: 684, text: 'a', citations: [gregory] },
    { number: 685, text: 'b', citations: [] },
  ]);
  expect(fetchCatechism).toHaveBeenCalledWith(684, 685, undefined, 'es');
  expect(fetchRelated).toHaveBeenCalledWith(['CCC.684', 'CCC.685'], { kinds: ['Saint', 'Work'], lang: 'es' });
});

test('the text comes without citations when they fail', async () => {
  jest.mocked(fetchRelated).mockRejectedValue(new Error('down'));
  const page = await fetchCitedParagraphs({ from: 684, to: 685 }, 'es');
  expect(page.map((p) => p.citations)).toEqual([[], []]);
});

test('the text does not wait for citations that take long', async () => {
  jest.mocked(fetchRelated).mockReturnValue(new Promise(() => {}));
  const page = fetchCitedParagraphs({ from: 684, to: 685 }, 'es');
  await jest.advanceTimersByTimeAsync(1000);
  expect((await page).map((p) => p.number)).toEqual([684, 685]);
});

test('no text is an error', async () => {
  jest.mocked(fetchCatechism).mockRejectedValue(new Error('offline'));
  jest.mocked(fetchRelated).mockResolvedValue({});
  await expect(fetchCitedParagraphs({ from: 684, to: 685 }, 'es')).rejects.toThrow('offline');
});
