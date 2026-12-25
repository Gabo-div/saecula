// todayLocalISO is the phone's own calendar day as YYYY-MM-DD, so "today"
// changes at the user's midnight rather than at the one in UTC.
export function todayLocalISO(): string {
  const d = new Date();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${m}-${day}`;
}

// todayAsUTC is that same day at 00:00 UTC, for the calendar screens: they do
// all their month arithmetic in UTC to match the ISO dates of the API.
export function todayAsUTC(): Date {
  return new Date(`${todayLocalISO()}T00:00:00Z`);
}

// monthGrid lays a month (0 = January) out in weeks from Monday: 42 cells, null
// outside the month. Always six rows, so a calendar keeps its height.
export function monthGrid(year: number, month: number): (number | null)[] {
  const blanks = (new Date(Date.UTC(year, month, 1)).getUTCDay() + 6) % 7;
  const days = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  return Array.from({ length: 42 }, (_, i) => {
    const day = i - blanks + 1;
    return day >= 1 && day <= days ? day : null;
  });
}

const LATIN_MONTHS =
  'Ianuarius Februarius Martius Aprilis Maius Iunius Iulius Augustus September October November December'.split(' ');
const LATIN_MONTHS_AFTER_A_DAY =
  'Ianuarii Februarii Martii Aprilis Maii Iunii Iulii Augusti Septembris Octobris Novembris Decembris'.split(' ');
// The liturgy numbers the days between Sunday and Saturday.
const LATIN_WEEKDAYS =
  'Dominica,Feria secunda,Feria tertia,Feria quarta,Feria quinta,Feria sexta,Sabbatum'.split(',');
const LATIN_WEEKDAYS_SHORT = 'Dom II III IV V VI Sab'.split(' ');

// formatDate is toLocaleDateString plus Latin, which phones don't know: asked for
// it, they answer in their own language.
export function formatDate(date: Date, locale: string, options: Intl.DateTimeFormatOptions): string {
  if (locale !== 'la') return date.toLocaleDateString(locale, options);

  const utc = options.timeZone === 'UTC';
  const weekday = utc ? date.getUTCDay() : date.getDay();
  const month = utc ? date.getUTCMonth() : date.getMonth();
  const parts: (string | number)[] = [];
  if (options.day) parts.push(utc ? date.getUTCDate() : date.getDate());
  if (options.month === 'short') parts.push(LATIN_MONTHS[month].slice(0, 3));
  else if (options.month) parts.push((options.day ? LATIN_MONTHS_AFTER_A_DAY : LATIN_MONTHS)[month]);
  if (options.year) parts.push(utc ? date.getUTCFullYear() : date.getFullYear());

  const short = LATIN_WEEKDAYS_SHORT[weekday];
  const names = { long: LATIN_WEEKDAYS[weekday], short, narrow: short.replace(/[a-z]+/, '') };
  const name = options.weekday && names[options.weekday];
  return [name, parts.join(' ')].filter(Boolean).join(', ');
}

// weekdayInitials returns the seven narrow weekday names from Monday: one letter,
// or the number of the day in Latin.
export function weekdayInitials(locale: string): string[] {
  return ['L', 'M', 'X', 'J', 'V', 'S', 'D'].map((fallback, i) => {
    try {
      const monday = Date.UTC(2024, 0, 1 + i); // 1 January 2024 was a Monday
      return formatDate(new Date(monday), locale, { weekday: 'narrow', timeZone: 'UTC' }).toUpperCase();
    } catch {
      return fallback;
    }
  });
}
