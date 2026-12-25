import { verseLines, verseProse } from './verseText';

const PSALM = 'El Señor haga fecundo a Jafet, | y more en las tiendas de Sem | y sea Canaán su siervo». |';

it('breaks poetry where the edition marks its lines', () => {
  expect(verseLines(PSALM)).toBe(
    'El Señor haga fecundo a Jafet,\ny more en las tiendas de Sem\ny sea Canaán su siervo».',
  );
});

it('runs the same lines together where there is no room for them', () => {
  expect(verseProse(PSALM)).toBe(
    'El Señor haga fecundo a Jafet, y more en las tiendas de Sem y sea Canaán su siervo».',
  );
});

it('leaves prose alone', () => {
  expect(verseLines('Al principio creó Dios')).toBe('Al principio creó Dios');
});
