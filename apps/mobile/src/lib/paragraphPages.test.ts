import { joinPage, pageAfter, pageAround, pageBefore } from '@/lib/paragraphPages';

const section = { from: 1691, to: 2557 };

test('a section opens at its first page', () => {
  expect(pageAround(section, null)).toEqual({ from: 1691, to: 1740 });
});

test('a paragraph opens with a few before it, however deep it is', () => {
  expect(pageAround(section, 2196)).toEqual({ from: 2186, to: 2235 });
});

test('the page around a paragraph stays inside its section', () => {
  expect(pageAround(section, 1693)).toEqual({ from: 1691, to: 1740 });
  expect(pageAround(section, 2557)).toEqual({ from: 2547, to: 2557 });
});

test('reading up asks for the paragraphs right before the first', () => {
  expect(pageBefore(section, 2186)).toEqual({ from: 2136, to: 2185 });
  expect(pageBefore(section, 1700)).toEqual({ from: 1691, to: 1699 });
  expect(pageBefore(section, 1691)).toBeNull();
});

test('reading down asks for the paragraphs right after the last', () => {
  expect(pageAfter(section, 2235)).toEqual({ from: 2236, to: 2285 });
  expect(pageAfter(section, 2550)).toEqual({ from: 2551, to: 2557 });
  expect(pageAfter(section, 2557)).toBeNull();
});

test('a page joins the side it continues, and only once', () => {
  const rows = (...numbers: number[]) => numbers.map((number) => ({ number }));
  const text = rows(10, 11);
  expect(joinPage(text, rows(8, 9))).toEqual(rows(8, 9, 10, 11));
  expect(joinPage(text, rows(12, 13))).toEqual(rows(10, 11, 12, 13));
  expect(joinPage(rows(8, 9, 10, 11), rows(8, 9))).toEqual(rows(8, 9, 10, 11));
  expect(joinPage(text, [])).toBe(text);
});
