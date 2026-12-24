import { splitMatches } from './matches';

const hits = (text: string, query: string) =>
  splitMatches(text, query)
    .filter((p) => p.match)
    .map((p) => p.text);

describe('splitMatches', () => {
  it('marks every appearance and keeps the whole text', () => {
    const parts = splitMatches('Y tú, Belén de Judá, Belén', 'Belén');
    expect(parts.map((p) => p.text).join('')).toBe('Y tú, Belén de Judá, Belén');
    expect(parts.filter((p) => p.match)).toHaveLength(2);
  });

  it('ignores case and accents, in the query and in the text', () => {
    expect(hits('Nacido en Belén', 'belen')).toEqual(['Belén']);
    expect(hits('Nacido en Belen', 'BELÉN')).toEqual(['Belen']);
  });

  it('marks each word of the query', () => {
    expect(hits('In the beginning was the Word', 'beginning word')).toEqual(['beginning', 'Word']);
  });

  it('reads the query as plain text', () => {
    expect(hits('¿Qué? (nada)', '(nada)')).toEqual(['(nada)']);
    expect(hits('abc', '.')).toEqual([]);
  });

  it('marks nothing for an empty query', () => {
    expect(splitMatches('abc', '  ')).toEqual([{ text: 'abc', match: false }]);
  });
});
