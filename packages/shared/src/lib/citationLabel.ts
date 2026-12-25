// Where the edition an answer read prints each verse; 0 is a title without number.
type Places = Record<string, { chapter: number; number: number; label?: string }>;

export function printedPlaces(tools: { output?: any }[]): Places {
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

// Matches a Catechism (CCC.2077) or Scripture (JHN.3.16, 1CO.13.4) citation.
const CITE = /\b(?:CCC\.\d{1,4}|[1-3]?[A-Z]{2,4}\.\d{1,3}\.\d{1,3})\b/g;

export function citationParts(text: string): Array<{ text: string; cite: boolean }> {
  const parts: Array<{ text: string; cite: boolean }> = [];
  let last = 0;
  for (const m of text.matchAll(CITE)) {
    const start = m.index ?? 0;
    if (start > last) parts.push({ text: text.slice(last, start), cite: false });
    parts.push({ text: m[0], cite: true });
    last = start + m[0].length;
  }
  if (last < text.length) parts.push({ text: text.slice(last), cite: false });
  return parts;
}
