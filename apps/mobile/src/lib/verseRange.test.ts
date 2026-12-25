import { collapseNumbers, groupLabel, parseEntity } from './verseRange';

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
