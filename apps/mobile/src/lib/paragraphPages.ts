// Which paragraphs of a section to ask for. Both ends are included.
export interface Range {
  from: number;
  to: number;
}

export const PAGE = 50;
// Enough text above the paragraph asked for to fill the screen over it.
const BEFORE = 10;

// The first page: around `number`, or from the start of the section.
export function pageAround(section: Range, number: number | null): Range {
  const from = Math.max(section.from, (number ?? section.from) - BEFORE);
  return { from, to: Math.min(section.to, from + PAGE - 1) };
}

export function pageBefore(section: Range, first: number): Range | null {
  if (first <= section.from) return null;
  return { from: Math.max(section.from, first - PAGE), to: first - 1 };
}

export function pageAfter(section: Range, last: number): Range | null {
  if (last >= section.to) return null;
  return { from: last + 1, to: Math.min(section.to, last + PAGE) };
}

// Adds a page to the side it continues. The same page can arrive twice, as the list
// asks again whenever its size changes.
export function joinPage<T extends { number: number }>(rows: T[], page: T[]): T[] {
  if (page.length === 0) return rows;
  if (page[page.length - 1].number === rows[0].number - 1) return [...page, ...rows];
  if (page[0].number === rows[rows.length - 1].number + 1) return [...rows, ...page];
  return rows;
}
