import type { SavedVerse } from '@saecula/contracts';

// A verse can now hold several bookmark rows: at most one standalone
// (group_id null) plus any number of group rows. The reader only needs one
// colour per verse, so we derive:
//   - singleByEntity: the standalone row (for the single-verse context menu)
//   - highlightByEntity: the most-recently-updated highlight for that verse
//     (standalone or group), which is what the reader tints — "most recent wins".
export function derive(verses: SavedVerse[]) {
  const singleByEntity: Record<string, SavedVerse> = {};
  const latest: Record<string, { color: string; at: string }> = {};
  for (const v of verses) {
    if (v.group_id == null) singleByEntity[v.entity_id] = v;
    if (v.highlight_color) {
      const cur = latest[v.entity_id];
      if (!cur || v.updated_at > cur.at) {
        latest[v.entity_id] = { color: v.highlight_color, at: v.updated_at };
      }
    }
  }
  const highlightByEntity: Record<string, string> = {};
  for (const k of Object.keys(latest)) highlightByEntity[k] = latest[k].color;
  return { singleByEntity, highlightByEntity };
}

// upsertSingle replaces (or adds) the standalone row for an entity, leaving any
// group rows for that entity untouched.
export function upsertSingle(verses: SavedVerse[], row: SavedVerse): SavedVerse[] {
  const i = verses.findIndex((v) => v.entity_id === row.entity_id && v.group_id == null);
  if (i === -1) return [row, ...verses];
  const next = verses.slice();
  next[i] = row;
  return next;
}

export type SavedItem =
  | { kind: 'single'; verse: SavedVerse }
  | { kind: 'group'; groupId: string; rows: SavedVerse[] };

// groupItems collapses rows sharing a group_id into one entry, preserving the
// server's created_at DESC order (first time a group_id appears fixes its slot).
export function groupItems(verses: SavedVerse[]): SavedItem[] {
  const items: SavedItem[] = [];
  const at: Record<string, number> = {};
  for (const v of verses) {
    if (v.group_id == null) {
      items.push({ kind: 'single', verse: v });
      continue;
    }
    const i = at[v.group_id];
    if (i === undefined) {
      at[v.group_id] = items.length;
      items.push({ kind: 'group', groupId: v.group_id, rows: [v] });
    } else {
      (items[i] as { rows: SavedVerse[] }).rows.push(v);
    }
  }
  return items;
}
