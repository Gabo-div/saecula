import type { Book } from '@saecula/contracts';

export interface ChapterRef {
  code: string;
  name: string;
  chapter: number;
}

// adjacentChapter is the chapter before (-1) or after (1) the given one,
// crossing into the neighboring book. Null at either end of the Bible.
export function adjacentChapter(books: Book[], code: string, chapter: number, step: 1 | -1): ChapterRef | null {
  const i = books.findIndex((b) => b.code === code);
  if (i < 0) return null;
  const next = chapter + step;
  if (next >= 1 && next <= books[i].chapters) return { code, name: books[i].name, chapter: next };
  const book = books[i + step];
  return book ? { code: book.code, name: book.name, chapter: step === 1 ? 1 : book.chapters } : null;
}
