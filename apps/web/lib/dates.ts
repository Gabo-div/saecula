// localISODate formats a Date's local calendar day as YYYY-MM-DD.
export function localISODate(d: Date): string {
  const month = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${d.getFullYear()}-${month}-${day}`
}

export function shiftISODate(iso: string, days: number): string {
  const [year, month, day] = iso.split('-').map(Number)
  return localISODate(new Date(year, month - 1, day + days))
}
