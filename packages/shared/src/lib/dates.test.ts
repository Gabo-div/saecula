import { mysterySetFor } from '../data/guided';
import { formatDate, monthGrid, todayAsUTC, todayLocalISO, weekdayInitials } from './dates';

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

describe('formatDate', () => {
  const christmasEve = new Date('2026-12-24T00:00:00Z'); // still the 23rd in Caracas
  const utc = { timeZone: 'UTC' } as const;

  it('leaves the languages the phone knows to the phone', () => {
    expect(formatDate(christmasEve, 'es-ES', { ...utc, weekday: 'long', day: 'numeric', month: 'long' })).toBe(
      'jueves, 24 de diciembre',
    );
  });

  it('writes Latin itself, with the weekdays of the liturgy', () => {
    const la = (options: Intl.DateTimeFormatOptions) => formatDate(christmasEve, 'la', { ...utc, ...options });
    expect(la({ weekday: 'long', day: 'numeric', month: 'long' })).toBe('Feria quinta, 24 Decembris');
    expect(la({ weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })).toBe(
      'Feria quinta, 24 Decembris 2026',
    );
    expect(la({ day: 'numeric', month: 'long' })).toBe('24 Decembris');
    expect(la({ day: 'numeric', month: 'short' })).toBe('24 Dec');
    expect(la({ month: 'long', year: 'numeric' })).toBe('December 2026');
    expect(la({ month: 'short' })).toBe('Dec');
    expect(la({ weekday: 'long' })).toBe('Feria quinta');
    expect(la({ weekday: 'short' })).toBe('V');
  });

  it("follows the phone's own day without a time zone", () => {
    expect(formatDate(eveningOf23rd, 'la', { day: 'numeric', month: 'long' })).toBe('23 Decembris');
  });

  it('names Sunday and Saturday', () => {
    const sunday = new Date('2026-12-27T00:00:00Z');
    const saturday = new Date('2026-12-26T00:00:00Z');
    expect(formatDate(sunday, 'la', { ...utc, weekday: 'long' })).toBe('Dominica');
    expect(formatDate(saturday, 'la', { ...utc, weekday: 'long' })).toBe('Sabbatum');
  });
});

it('numbers the weekdays in Latin', () => {
  expect(weekdayInitials('la')).toEqual(['II', 'III', 'IV', 'V', 'VI', 'S', 'D']);
});
