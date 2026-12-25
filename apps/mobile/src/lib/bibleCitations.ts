export interface CitedVerse {
  book: string;
  chapter: number;
  number: number;
}

// The books as the Spanish, English and Latin editions of the Catechism
// abbreviate them. "1 " stands for any number before the name.
const ABBREVIATIONS: Record<string, string> = {
  GEN: 'Gn Gen',
  EXO: 'Ex',
  LEV: 'Lv Lev',
  NUM: 'Nm Num',
  DEU: 'Dt Deut Deuteronomy',
  JOS: 'Jos Josh Ios',
  JDG: 'Jc Judg Idc',
  RUT: 'Rt Ruth',
  EZR: 'Esd Ezra Esdr',
  NEH: 'Ne Neh',
  TOB: 'Tb Tob',
  JDT: 'Jdt Idt',
  EST: 'Est Esth',
  JOB: 'Jb Job Iob',
  PSA: 'Sal Ps',
  PRO: 'Pr Prov Prv',
  ECC: 'Qo Eccl Eccle',
  SNG: 'Ct Song Cant',
  WIS: 'Sb Wis Sap',
  SIR: 'Si Sir Eccli',
  ISA: 'Is Isa',
  JER: 'Jr Jer Ier',
  LAM: 'Lm Lam',
  BAR: 'Ba Bar',
  EZK: 'Ez Ezek',
  DAN: 'Dn Dan',
  HOS: 'Os Hos',
  JOL: 'Jl Joel Ioel',
  AMO: 'Am Amos',
  OBA: 'Ab Obad Abd',
  JON: 'Jon Jonah Ion',
  MIC: 'Mi Mic Mich',
  NAM: 'Na Nah',
  HAB: 'Ha Hab',
  ZEP: 'So Zeph Soph',
  HAG: 'Ag Hag Agg',
  ZEC: 'Za Zech Zach',
  MAL: 'Ml Mal',
  MAT: 'Mt Matthew',
  MRK: 'Mc Mk Mark',
  LUK: 'Lc Lk Luke',
  JHN: 'Jn Io',
  ACT: 'Hch Acts Act',
  ROM: 'Rm Rom',
  GAL: 'Ga Gal Gál',
  EPH: 'Ef Eph',
  PHP: 'Flp Phil Philippians',
  COL: 'Col',
  TIT: 'Tt Tit Titus',
  PHM: 'Flm Phlm Philm',
  HEB: 'Hb Heb Hebrews',
  JAS: 'St Jas Iac',
  JUD: 'Judas Jude Iudae',
  REV: 'Ap Rev Apc',
  '1SA': '1 S,1 Sam',
  '1KI': '1 R,1 Kings,1 Reg',
  '1CH': '1 Cro,1 Chr,1 Par',
  '1MA': '1 M,1 Macc,1 Mac',
  '1CO': '1 Co,1 Cor',
  '1TH': '1 Ts,1 Thess',
  '1TI': '1 Tm,1 Tim',
  '1PE': '1 P,1 Pt,1 Pet,1 Pe',
  '1JN': '1 Jn,1 Io',
};

const BOOKS = new Map(
  Object.entries(ABBREVIATIONS).flatMap(([code, names]) =>
    names.split(names.includes('1 ') ? ',' : ' ').map((name): [string, string] => [name, code]),
  ),
);

const ONE_CHAPTER = ['OBA', 'PHM', '2JN', '3JN', 'JUD'];

const NAMES = [...new Set([...BOOKS.keys()].map((name) => name.replace('1 ', '')))].join('|');
// Verses after the first: "6-13", "14. 16", "14, 18".
const MORE = '[a-z]?(?: ?[-–.,] ?\\d{1,3}[a-z]?(?![\\d,:]))*';
const PLACE = `(\\d{1,3})(?: ?[,:] ?(\\d{1,3})${MORE}|(?= ?[;)]))`;
const CITATION = new RegExp(`(?<![A-Za-zÀ-ɏ\\d])(?:([1-3]|I{1,3}) ?)?(${NAMES})\\.? ${PLACE}`, 'g');
const NEXT_CHAPTER = new RegExp(`(; ?)(\\d{1,3}) ?[,:] ?(\\d{1,3})${MORE}`, 'y');

// splitCitations cuts a text around the verses it cites, so that each can be a
// link.
export function splitCitations(text: string): { text: string; verse?: CitedVerse }[] {
  const parts: { text: string; verse?: CitedVerse }[] = [];
  let last = 0;
  const link = (from: number, to: number, book: string, first: string, second?: string) => {
    if (from > last) parts.push({ text: text.slice(last, from) });
    const [chapter, number] = second || !ONE_CHAPTER.includes(book) ? [first, second ?? '1'] : ['1', first];
    parts.push({ text: text.slice(from, to), verse: { book, chapter: Number(chapter), number: Number(number) } });
    last = to;
  };

  for (const m of text.matchAll(CITATION)) {
    const ordinal = m[1] && (Number(m[1]) || m[1].length);
    const code = BOOKS.get(ordinal ? `1 ${m[2]}` : m[2]);
    if (!code) continue;
    const book = ordinal ? `${ordinal}${code.slice(1)}` : code;
    let end = m.index + m[0].length;
    link(m.index, end, book, m[3], m[4]);

    for (;;) {
      NEXT_CHAPTER.lastIndex = end;
      const next = NEXT_CHAPTER.exec(text);
      if (!next) break;
      link(end + next[1].length, end + next[0].length, book, next[2], next[3]);
      end += next[0].length;
    }
  }
  if (last < text.length) parts.push({ text: text.slice(last) });
  return parts;
}
