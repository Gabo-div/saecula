import type { Celebration } from '@saecula/contracts';

import { feastsIn, saintsIn, seasonsIn } from './calendarMonth';

const day = (season: string, rank = 'WEEKDAY', more: Partial<Celebration> = {}) =>
  ({ id: rank, name: rank, rank, season, season_name: season.toLowerCase(), colors: ['GREEN'], sanctoral: false, ...more }) as Celebration;

const days = {
  '2026-11-28': [day('ORDINARY_TIME')],
  '2026-12-24': [day('ADVENT')],
  '2026-11-29': [day('ADVENT')],
  '2026-12-25': [day('CHRISTMAS_TIME', 'SOLEMNITY')],
  '2026-12-26': [day('CHRISTMAS_TIME'), day('CHRISTMAS_TIME', 'FEAST', { sanctoral: true })],
  '2026-12-29': [
    day('CHRISTMAS_TIME'),
    day('CHRISTMAS_TIME', 'OPTIONAL_MEMORIAL', { sanctoral: true }),
    day('CHRISTMAS_TIME', 'MEMORIAL', { sanctoral: true }),
  ],
};

it('shows the whole of each season that touches the month', () => {
  expect(seasonsIn(days, '2026-12')).toEqual([
    { season: 'ADVENT', name: 'advent', color: 'GREEN', start: '2026-11-29', end: '2026-12-24' },
    { season: 'CHRISTMAS_TIME', name: 'christmas_time', color: 'GREEN', start: '2026-12-25', end: '2026-12-29' },
  ]);
});

it('keeps the highest celebration of each solemnity or feast', () => {
  expect(feastsIn(days, '2026-12').map((f) => [f.iso, f.celebrations.map((c) => c.rank)])).toEqual([
    ['2026-12-25', ['SOLEMNITY']],
    ['2026-12-26', ['FEAST']],
  ]);
});

it('lists the saints of each day, the most important first', () => {
  expect(saintsIn(days, '2026-12').map((f) => [f.iso, f.celebrations.map((c) => c.rank)])).toEqual([
    ['2026-12-26', ['FEAST']],
    ['2026-12-29', ['MEMORIAL', 'OPTIONAL_MEMORIAL']],
  ]);
});
