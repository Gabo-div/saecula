const fold = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

// Splits a text around the words of a search, so a result can show why it
// matched. Case and accents do not count, as in the search itself.
export function splitMatches(text: string, query: string): { text: string; match: boolean }[] {
  const words = query.trim().split(/\s+/).map(fold).filter(Boolean);
  if (words.length === 0) return [{ text, match: false }];

  // Folding can change the length, so keep where each folded letter came from.
  let folded = '';
  const origin: number[] = [];
  let at = 0;
  for (const ch of text) {
    for (const f of fold(ch)) {
      folded += f;
      origin.push(at);
    }
    at += ch.length;
  }
  origin.push(text.length);

  const pattern = new RegExp(words.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|'), 'g');
  const parts: { text: string; match: boolean }[] = [];
  let last = 0;
  for (const m of folded.matchAll(pattern)) {
    const from = origin[m.index];
    const to = origin[m.index + m[0].length];
    if (from > last) parts.push({ text: text.slice(last, from), match: false });
    parts.push({ text: text.slice(from, to), match: true });
    last = to;
  }
  if (last < text.length) parts.push({ text: text.slice(last), match: false });
  return parts;
}
