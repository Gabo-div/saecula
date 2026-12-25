// Some editions mark the lines of poetry with "|" inside the verse.
const LINE_MARK = /\s*\|\s*/g;

// verseLines shows poetry line by line, for the readers.
export function verseLines(text: string): string {
  return text.replace(LINE_MARK, '\n').trim();
}

// verseProse runs the lines together, for quotes in a small space.
export function verseProse(text: string): string {
  return text.replace(LINE_MARK, ' ').trim();
}
