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

// weekdayInitials returns the seven one-letter weekday names from Monday.
export function weekdayInitials(locale: string): string[] {
  return ['L', 'M', 'X', 'J', 'V', 'S', 'D'].map((fallback, i) => {
    try {
      const monday = Date.UTC(2024, 0, 1 + i); // 1 January 2024 was a Monday
      return new Date(monday)
        .toLocaleDateString(locale, { weekday: 'narrow', timeZone: 'UTC' })
        .toUpperCase();
    } catch {
      return fallback;
    }
  });
}
