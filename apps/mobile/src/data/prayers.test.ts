import { PRAYERS } from '@saecula/contracts/src/prayers';

import { GUIDED, type GuidedStep } from './guided';

const steps = (g: (typeof GUIDED)[number]): GuidedStep[] => [
  ...(g.rosary ? [...g.rosary.opening, ...g.rosary.decade, ...g.rosary.closing] : []),
  ...(g.sections ?? []).flatMap((s) => s.steps),
];

it('has the prayers people look for', () => {
  expect(PRAYERS.map((p) => p.id)).toEqual(
    expect.arrayContaining([
      'our-father',
      'nicene-creed',
      'confiteor',
      'grace-before-meals',
      'saint-michael',
      'memorare',
      'regina-caeli',
      'magnificat',
      'come-holy-spirit',
      'anima-christi',
      'spiritual-communion',
      'eternal-rest',
    ]),
  );
  expect(GUIDED.map((g) => g.id)).toEqual(expect.arrayContaining(['confession', 'communion']));
});

it('gives every prayer once, whole, in the three languages', () => {
  const ids = PRAYERS.map((p) => p.id);
  expect(new Set(ids).size).toBe(ids.length);
  for (const { id, title, text } of PRAYERS) {
    for (const lang of ['en', 'es', 'la'] as const) {
      expect([id, lang, title[lang].trim().length > 0]).toEqual([id, lang, true]);
      expect([id, lang, text[lang]]).toEqual([id, lang, expect.stringMatching(/\n(Amen|Amén)\.$/)]);
      expect([id, lang, text[lang]]).toEqual([id, lang, expect.not.stringMatching(/ {2}|\s\n|\n\s/)]);
    }
    // The Latin is written without accents or ligatures.
    expect([id, text.la]).toEqual([id, expect.not.stringMatching(/[áéíóúýæœǽ]/i)]);
  }
});

it('has a text for every step of the guided prayers', () => {
  const ids = PRAYERS.map((p) => p.id);
  for (const g of GUIDED) {
    for (const step of steps(g)) {
      if (step.prayerId) expect(ids).toContain(step.prayerId);
      else for (const lang of ['en', 'es', 'la'] as const) expect(step.body?.[lang]).toBeTruthy();
    }
  }
});
