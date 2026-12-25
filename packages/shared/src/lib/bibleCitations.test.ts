import { splitCitations } from './bibleCitations';

// What is linked, as "text → where it leads".
const links = (text: string) =>
  splitCitations(text).flatMap((p) => (p.verse ? [`${p.text} → ${p.verse.book} ${p.verse.chapter}:${p.verse.number}`] : []));

it('keeps the whole text, in order', () => {
  const text = 'partícipes de la naturaleza divina ( 2 P 1, 4): "Porque tal es la razón" (cf. Jn 3, 18; Hch 2, 21).';
  expect(splitCitations(text).map((p) => p.text).join('')).toBe(text);
  expect(links(text)).toEqual(['2 P 1, 4 → 2PE 1:4', 'Jn 3, 18 → JHN 3:18', 'Hch 2, 21 → ACT 2:21']);
});

it('leaves a text without citations in one piece', () => {
  const text = 'La caridad es la virtud teologal por la cual amamos a Dios.';
  expect(splitCitations(text)).toEqual([{ text }]);
});

it('reads the citations of the Spanish edition', () => {
  expect(links('(cf. Rm 10, 6-13; Sal 105,3; 1 Co 7,31; Jn 1, 14. 16)')).toEqual([
    'Rm 10, 6-13 → ROM 10:6',
    'Sal 105,3 → PSA 105:3',
    '1 Co 7,31 → 1CO 7:31',
    'Jn 1, 14. 16 → JHN 1:14',
  ]);
});

it('reads the citations of the English edition', () => {
  expect(links('(cf Jn 1:14, 18; I Pt 5:7; Deut 5:16; Acts 8:37)')).toEqual([
    'Jn 1:14, 18 → JHN 1:14',
    'I Pt 5:7 → 1PE 5:7',
    'Deut 5:16 → DEU 5:16',
    'Acts 8:37 → ACT 8:37',
  ]);
});

it('reads the citations of the Latin edition', () => {
  expect(links('« Verbum caro factum est »: Io 1,14 (1 Io 4,8.16; Apc 12,11; Eccli 3,2; Mt 23,37b)')).toEqual([
    'Io 1,14 → JHN 1:14',
    '1 Io 4,8.16 → 1JN 4:8',
    'Apc 12,11 → REV 12:11',
    'Eccli 3,2 → SIR 3:2',
    'Mt 23,37b → MAT 23:37',
  ]);
});

it('carries the book on to the next chapter cited', () => {
  expect(links('(cf. Lc 1, 43; 2, 11)')).toEqual(['Lc 1, 43 → LUK 1:43', '2, 11 → LUK 2:11']);
});

it('opens a chapter cited whole at its first verse', () => {
  expect(links('(cf. Jn 17) y (Gn 3; Rm 5, 12)')).toEqual(['Jn 17 → JHN 17:1', 'Gn 3 → GEN 3:1', 'Rm 5, 12 → ROM 5:12']);
});

it('reads the number after a book of one chapter as the verse', () => {
  expect(links('(Flm 16; cf. 2 Jn 7; Judas 3)')).toEqual(['Flm 16 → PHM 1:16', '2 Jn 7 → 2JN 1:7', 'Judas 3 → JUD 1:3']);
});

it('does not take other sources for Scripture', () => {
  expect(links('(GS 19,1; DS 1680; PL 35, 1491; San Agustín, Sermo 3, 4; CIC can. 983, § 1)')).toEqual([]);
  expect(links('En 1992 y en Is hay 3 partes; Amor 3, 4')).toEqual([]);
});

it('leads a misprinted citation to the verse meant, and prints it as it is', () => {
  const text = 'la fuerza de los hombres ( 1 Co 2, 24-25). El Testimonio ( Ex 25, 169, pues contienen) (cf. Mt 2,25-27; Jn 7, 22)';
  expect(links(text)).toEqual([
    '1 Co 2, 24-25 → 1CO 1:24',
    'Ex 25, 169 → EXO 25:16',
    'Mt 2,25-27 → MRK 2:25',
    'Jn 7, 22 → JHN 7:22',
  ]);
  expect(links('según su voluntad (cf. Est 4,17c; Pr 21,1)')).toEqual(['Est 4,17c → EST 4:102', 'Pr 21,1 → PRO 21:1']);
});

it('does not link a passage only the old Vulgate has, nor the number of a homily', () => {
  expect(links('( Gn 45, 8;50, 20; cf Tb 2, 12-18 vulg.)')).toEqual(['Gn 45, 8 → GEN 45:8', '50, 20 → GEN 50:20']);
  expect(links('(S. Juan Crisóstomo, hom. in 1 Co 27,4)')).toEqual([]);
  expect(links('(cf. Origen, Hom. in Ex. 4, 5: PG 12, 320)')).toEqual([]);
});
