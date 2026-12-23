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
