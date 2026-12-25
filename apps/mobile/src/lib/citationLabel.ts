import type { ToolCall } from '@/api/chat';

// Where the edition an answer read prints each verse; 0 is a title without number.
type Places = Record<string, { chapter: number; number: number; label?: string }>;

export function printedPlaces(tools: ToolCall[]): Places {
  const places: Places = {};
  for (const { output } of tools) {
    if (!Array.isArray(output)) continue;
    for (const item of output) {
      if (item?.entity_id && item.chapter > 0) {
        places[item.entity_id] = { chapter: item.chapter, number: item.number, label: item.label };
      }
    }
  }
  return places;
}

// CCC.2077 reads "CCC 2077", JHN.3.16 reads "JHN 3:16".
export function citationLabel(id: string, places: Places): string {
  const place = places[id];
  if (!place) return id.replace('.', ' ').replace('.', ':');
  const verse = place.label || place.number;
  return `${id.split('.')[0]} ${place.chapter}${verse ? `:${verse}` : ''}`;
}
