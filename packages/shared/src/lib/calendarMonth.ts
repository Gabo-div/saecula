import type { Celebration } from '@saecula/contracts';

import { rankOrder } from '../theme/liturgical';

// The celebrations of a year by ISO date, the main one of each day first.
type Days = Record<string, Celebration[]>;

export interface SeasonRun {
  season: string;
  name: string;
  color: string; // the liturgical colour of its first day
  start: string;
  end: string;
}

// seasonsIn gives the seasons that touch a month ("2026-12"), each with its true
// start and end inside the year.
export function seasonsIn(days: Days, month: string): SeasonRun[] {
  const runs: SeasonRun[] = [];
  for (const iso of Object.keys(days).sort()) {
    const main = days[iso][0];
    if (!main?.season) continue;
    const last = runs[runs.length - 1];
    if (last?.season === main.season) last.end = iso;
    else runs.push({ season: main.season, name: main.season_name, color: main.colors[0], start: iso, end: iso });
  }
  return runs.filter((r) => r.start.slice(0, 7) <= month && r.end.slice(0, 7) >= month);
}

export interface MonthDay {
  iso: string;
  celebrations: Celebration[];
}

function daysWith(days: Days, month: string, wanted: (c: Celebration) => boolean): MonthDay[] {
  return Object.keys(days)
    .filter((iso) => iso.startsWith(month))
    .sort()
    .map((iso) => ({
      iso,
      celebrations: days[iso].filter(wanted).sort((a, b) => rankOrder(a.rank) - rankOrder(b.rank)),
    }))
    .filter((d) => d.celebrations.length > 0);
}

// feastsIn gives the solemnities and feasts of a month, one for each day.
export function feastsIn(days: Days, month: string): MonthDay[] {
  return daysWith(days, month, (c) => c.rank === 'SOLEMNITY' || c.rank === 'FEAST').map((d) => ({
    ...d,
    celebrations: d.celebrations.slice(0, 1),
  }));
}

// saintsIn gives the days of a month that honour a saint.
export function saintsIn(days: Days, month: string): MonthDay[] {
  return daysWith(days, month, (c) => c.sanctoral);
}
