import { collapseNumbers, collapseVerses, follows, groupLabel, parseEntity } from './verseRange';

describe('collapseNumbers', () => {
  it('joins consecutive runs and keeps gaps apart, in any input order', () => {
    expect(collapseNumbers([7, 4, 3, 5])).toBe('3–5, 7');
    expect(collapseNumbers([9, 10])).toBe('9–10');
    expect(collapseNumbers([16])).toBe('16');
    expect(collapseNumbers([])).toBe('');
  });
});

describe('parseEntity', () => {
  it('tells verses from catechism paragraphs', () => {
    expect(parseEntity('1CO.13.4')).toEqual({ kind: 'bible', book: '1CO', chapter: 13, number: 4 });
    expect(parseEntity('CCC.1422')).toEqual({ kind: 'catechism', number: 1422 });
  });

  it('never yields NaN for a malformed id', () => {
    expect(parseEntity('JHN')).toEqual({ kind: 'bible', book: 'JHN', chapter: 0, number: 0 });
    expect(parseEntity('CCC.x')).toEqual({ kind: 'catechism', number: 0 });
  });
});

it('labels a group with the shared prefix, without eating the chapter', () => {
  expect(
    groupLabel([
      { entity_id: 'JHN.3.16', reference: 'John 3:16' },
      { entity_id: 'JHN.3.17', reference: 'John 3:17' },
    ]),
  ).toBe('John 3:16–17');
});

it('labels a group with the numbers its edition prints', () => {
  expect(
    groupLabel([
      { entity_id: 'PSA.51.3', reference: 'Psalms 51:1' },
      { entity_id: 'PSA.51.4', reference: 'Psalms 51:2' },
    ]),
  ).toBe('Psalms 51:1–2');
  expect(
    groupLabel([
      { entity_id: 'JHN.3.16', reference: '' },
      { entity_id: 'JHN.3.17', reference: '' },
    ]),
  ).toBe('JHN.3.16–17');
});

describe('verses printed with letters', () => {
  it('joins consecutive letters and keeps gaps apart', () => {
    expect(collapseVerses(['17l', '17k', '17m', '17s'])).toBe('17k–17m, 17s');
    expect(collapseVerses(['17', '17a', '18'])).toBe('17–17a, 18');
    // The editions of Esther use neither j nor w, and go on with aa.
    expect(collapseVerses(['17i', '17k'])).toBe('17i–17k');
    expect(collapseVerses(['17z', '17aa'])).toBe('17z–17aa');
    expect(collapseVerses(['30-31', '32'])).toBe('30–32');
    expect(collapseVerses(['30-31'])).toBe('30–31');
  });

  it('labels a group with them', () => {
    expect(
      groupLabel([
        { entity_id: 'EST.4.112', reference: 'Ester 4:17k' },
        { entity_id: 'EST.4.114', reference: 'Ester 4:17l' },
      ]),
    ).toBe('Ester 4:17k–17l');
  });

  it('tells the verses that a reading skips', () => {
    expect(follows('16', '17')).toBe(true);
    expect(follows('17k', '17l')).toBe(true);
    expect(follows('17m', '17s')).toBe(false);
    expect(follows('16', '18')).toBe(false);
  });
});
