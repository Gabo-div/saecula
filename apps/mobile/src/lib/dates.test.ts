import { mysterySetFor } from '@/data/guided';
import { monthGrid, todayAsUTC, todayLocalISO, weekdayInitials } from './dates';

// 21:00 on Wednesday 23 December in Caracas is already Thursday in UTC.
const eveningOf23rd = new Date(2026, 11, 23, 21, 0);

beforeEach(() => jest.useFakeTimers().setSystemTime(eveningOf23rd));
afterEach(() => jest.useRealTimers());

it('runs in a time zone behind UTC', () => {
  expect(eveningOf23rd.getUTCDate()).toBe(24);
});

it("today is the phone's own day until its midnight", () => {
  expect(todayLocalISO()).toBe('2026-12-23');
  expect(todayAsUTC().toISOString()).toBe('2026-12-23T00:00:00.000Z');
});

it('a month still shows on its last evening', () => {
  jest.setSystemTime(new Date(2026, 11, 31, 21, 0));
  expect(todayAsUTC().getUTCMonth()).toBe(11);
});

it("the Rosary follows the evening's own weekday", () => {
  expect(mysterySetFor(eveningOf23rd).id).toBe('glorious'); // Wednesday
  expect(mysterySetFor(new Date(2026, 11, 24, 21, 0)).id).toBe('luminous'); // Thursday
});

it('lays a month out in weeks that start on Monday', () => {
  const december = monthGrid(2026, 11); // 1 December 2026 is a Tuesday
  expect(december.slice(0, 7)).toEqual([null, 1, 2, 3, 4, 5, 6]);
  expect(december.slice(28, 35)).toEqual([28, 29, 30, 31, null, null, null]);
  // 1 March 2026 is a Sunday, the last column.
  expect(monthGrid(2026, 2).slice(0, 8)).toEqual([null, null, null, null, null, null, 1, 2]);
});

it('gives every month the same six rows', () => {
  for (let month = 0; month < 12; month++) expect(monthGrid(2026, month)).toHaveLength(42);
});

it('names the weekdays from Monday in the language asked for', () => {
  expect(weekdayInitials('es-ES')).toEqual(['L', 'M', 'X', 'J', 'V', 'S', 'D']);
  expect(weekdayInitials('en-US')).toEqual(['M', 'T', 'W', 'T', 'F', 'S', 'S']);
});
