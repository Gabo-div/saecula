import { GUIDED, MYSTERY_SETS } from '../data/guided';
import { guidedSteps } from './guidedSteps';

it('prays the five mysteries of the Rosary, each with its ten Hail Marys', () => {
  const rosary = GUIDED.find((g) => g.rosary)!;
  const steps = guidedSteps(rosary, MYSTERY_SETS[0], 'es', 'Orden');
  expect(steps.filter((s) => s.beads === 10)).toHaveLength(5);
  expect(steps.filter((s) => /^[1-5]\. /.test(s.label)).map((s) => s.label)).toEqual(
    MYSTERY_SETS[0].mysteries.map((m, i) => `${i + 1}. ${m.title.es}`),
  );
  expect(steps[0].section).toBe('Orden');
});

it('announces each section of the other prayers', () => {
  for (const prayer of GUIDED.filter((g) => g.sections)) {
    const steps = guidedSteps(prayer, MYSTERY_SETS[0], 'en', 'Order');
    const announced = steps.filter((s) => s.text === '' && s.label === s.section);
    expect(announced.map((s) => s.label)).toEqual(prayer.sections!.map((s) => s.title.en));
  }
});
