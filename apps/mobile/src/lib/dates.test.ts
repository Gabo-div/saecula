import { mysterySetFor } from '@/data/guided';
import { todayAsUTC, todayLocalISO } from './dates';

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
