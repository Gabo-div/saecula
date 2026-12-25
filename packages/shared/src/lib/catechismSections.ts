import { CATECHISM_PARTS, CATECHISM_PROLOGUE, type CatechismEntry, type CatechismLang } from '../data/catechism';
import type { Range } from './paragraphPages';

export interface Section extends Range {
  label: Record<CatechismLang, string>;
}

// A chapter/section group: a header followed by its articles (or a headerless
// run of articles before the first header). Range spans its articles.
export interface Group {
  header: CatechismEntry | null;
  from: number;
  to: number;
  articles: CatechismEntry[];
}

export function groupEntries(entries: CatechismEntry[]): Group[] {
  const groups: Group[] = [];
  let cur: Group | null = null;
  for (const e of entries) {
    if (e.header) {
      cur = { header: e, from: Infinity, to: 0, articles: [] };
      groups.push(cur);
    } else if (e.from != null && e.to != null) {
      if (!cur) {
        cur = { header: null, from: Infinity, to: 0, articles: [] };
        groups.push(cur);
      }
      cur.articles.push(e);
      cur.from = Math.min(cur.from, e.from);
      cur.to = Math.max(cur.to, e.to);
    }
  }
  return groups;
}

// The article/section that contains a paragraph number — so a search result
// opens its proper section (with focus on the paragraph) instead of an
// open-ended range from that number.
export function sectionForParagraph(n: number): Section {
  if (n >= CATECHISM_PROLOGUE.from && n <= CATECHISM_PROLOGUE.to) {
    return CATECHISM_PROLOGUE;
  }
  for (const part of CATECHISM_PARTS) {
    for (const e of part.entries) {
      if (e.from != null && e.to != null && n >= e.from && n <= e.to) {
        return { from: e.from, to: e.to, label: e.label };
      }
    }
    // A paragraph in a gap between articles (e.g. a chapter intro) falls back
    // to the whole part so the reader still lands in the right pillar.
    if (n >= part.from && n <= part.to) {
      return { from: part.from, to: part.to, label: part.name };
    }
  }
  return { from: n, to: 2865, label: { en: String(n), es: String(n), la: String(n) } };
}
