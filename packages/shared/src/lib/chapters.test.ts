import type { Book } from '@saecula/contracts';
import { adjacentChapter } from './chapters';

const books = [
  { code: 'GEN', name: 'Génesis', chapters: 50 },
  { code: 'EXO', name: 'Éxodo', chapters: 40 },
  { code: 'REV', name: 'Apocalipsis', chapters: 22 },
] as Book[];

it('moves inside a book', () => {
  expect(adjacentChapter(books, 'GEN', 7, 1)).toEqual({ code: 'GEN', name: 'Génesis', chapter: 8 });
  expect(adjacentChapter(books, 'GEN', 7, -1)).toEqual({ code: 'GEN', name: 'Génesis', chapter: 6 });
});

it('crosses into the next and the previous book', () => {
  expect(adjacentChapter(books, 'GEN', 50, 1)).toEqual({ code: 'EXO', name: 'Éxodo', chapter: 1 });
  expect(adjacentChapter(books, 'EXO', 1, -1)).toEqual({ code: 'GEN', name: 'Génesis', chapter: 50 });
});

it('stops at both ends, and while the catalog is unknown', () => {
  expect(adjacentChapter(books, 'GEN', 1, -1)).toBeNull();
  expect(adjacentChapter(books, 'REV', 22, 1)).toBeNull();
  expect(adjacentChapter([], 'GEN', 1, 1)).toBeNull();
});
