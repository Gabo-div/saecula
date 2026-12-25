// The editions of Esther use neither j nor w, and go on with aa after z.
const LETTERS = 'abcdefghiklmnopqrstuvxyz';

// Where a printed verse starts and ends: "17a" is 17.01, "30-31" goes from 30 to 31.
function span(label: string): { start: number; end: number } {
  const place = (s: string) => {
    const letters = s.replace(/\d/g, '');
    const letter = letters ? (letters.length - 1) * LETTERS.length + LETTERS.indexOf(letters[0]) + 1 : 0;
    return parseInt(s, 10) * 100 + letter;
  };
  const [first, last = first] = label.split('-');
  return { start: place(first), end: place(last) };
}

// Whether nothing is printed between two verses.
export function follows(label: string, next: string): boolean {
  const { end } = span(label);
  const { start } = span(next);
  return start === end + 1 || (end % 100 === 0 && start === end + 100);
}

// Collapse verses as printed into a compact range string: 3, 4, 5, 7 -> "3–5, 7".
export function collapseVerses(labels: string[]): string {
  const sorted = [...labels].sort((a, b) => span(a).start - span(b).start);
  const runs: string[][] = [];
  for (const label of sorted) {
    const run = runs[runs.length - 1];
    if (run && follows(run[run.length - 1], label)) run.push(label);
    else runs.push([label]);
  }
  return runs
    .map((run) => {
      const first = run[0].split('-')[0];
      const last = run[run.length - 1].split('-').pop();
      return first === last ? first : `${first}–${last}`;
    })
    .join(', ');
}

// Collapse a set of numbers into a compact range string: [3,4,5,7] -> "3–5, 7".
export function collapseNumbers(nums: number[]): string {
  return collapseVerses(nums.map(String));
}

export type ParsedEntity =
  | { kind: 'catechism'; number: number }
  | { kind: 'bible'; book: string; chapter: number; number: number };

// Bookmark entity ids are "CCC.<n>" (Catechism) or "BOOK.CH.VERSE" (Bible).
export function parseEntity(entityId: string): ParsedEntity {
  const parts = entityId.split('.');
  if (parts[0] === 'CCC') {
    return { kind: 'catechism', number: parseInt(parts[1] ?? '0', 10) || 0 };
  }
  return {
    kind: 'bible',
    book: parts[0] ?? '',
    chapter: parseInt(parts[1] ?? '0', 10) || 0,
    number: parseInt(parts[2] ?? '0', 10) || 0,
  };
}

// A nice label for a set of saved rows: the shared prefix of the first row's
// reference ("John 3:", "Catecismo ") + the collapsed number range.
export function groupLabel(rows: { entity_id: string; reference: string }[]): string {
  if (rows.length === 0) return '';
  const first = rows[0].reference || rows[0].entity_id;
  const printed = /\d+[a-z]*(-\d+)?\s*$/;
  const prefix = first.replace(printed, '');
  // The number in the id can be another than the one the edition prints.
  const labels = rows.map((r) => (r.reference || r.entity_id).match(printed)?.[0].trim() ?? '0');
  return `${prefix}${collapseVerses(labels)}`;
}
