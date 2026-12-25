import { citationLabel, printedPlaces } from './citationLabel';

const tool = (output: unknown) => ({ name: 'get_verses', status: 'completed' as const, output });

it('names a citation as the edition the answer read does', () => {
  const places = printedPlaces([
    tool([
      { entity_id: 'PSA.51.3', chapter: 51, number: 1, text: '' },
      { entity_id: 'MAL.3.23', chapter: 4, number: 5, text: '' },
      { entity_id: 'PSA.51.1', chapter: 51, number: 0, text: '' },
    ]),
  ]);
  expect(citationLabel('PSA.51.3', places)).toBe('PSA 51:1');
  expect(citationLabel('MAL.3.23', places)).toBe('MAL 4:5');
  expect(citationLabel('PSA.51.1', places)).toBe('PSA 51');
});

it('reads the place in the id when the answer did not look the verse up', () => {
  const places = printedPlaces([
    tool(undefined),
    tool('x'),
    tool([null, { number: 2077, text: '' }, { entity_id: 'JHN.3.16', text: 'an old answer' }]),
  ]);
  expect(citationLabel('JHN.3.16', places)).toBe('JHN 3:16');
  expect(citationLabel('1CO.13.4', {})).toBe('1CO 13:4');
  expect(citationLabel('CCC.2077', places)).toBe('CCC 2077');
});

it('names a verse that the edition prints with a letter', () => {
  const places = printedPlaces([tool([{ entity_id: 'EST.4.112', chapter: 4, number: 17, label: '17k', text: '' }])]);
  expect(citationLabel('EST.4.112', places)).toBe('EST 4:17k');
});
