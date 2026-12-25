import type { Translations } from '../i18n/en';
import type { ToolCall } from './chatStream';

type ChatKey = keyof Translations['chat'];

// TOOL_KEYS maps a backend tool name to its (typed) i18n key so the UI never
// shows raw tool names or JSON to the user.
export const TOOL_KEYS: Record<string, ChatKey> = {
  search_scripture: 'toolSearchScripture',
  get_verses: 'toolGetVerses',
  search_catechism: 'toolSearchCatechism',
  get_catechism: 'toolGetCatechism',
  graph_related: 'toolGraphRelated',
};

// Past-tense variants, used in the details panel (the action already happened).
export const TOOL_KEYS_PAST: Record<string, ChatKey> = {
  search_scripture: 'toolSearchScripturePast',
  get_verses: 'toolGetVersesPast',
  search_catechism: 'toolSearchCatechismPast',
  get_catechism: 'toolGetCatechismPast',
  graph_related: 'toolGraphRelatedPast',
};

// SUGGESTION_KEYS are the chat-block i18n keys shown on a fresh conversation.
export const SUGGESTION_KEYS: ChatKey[] = [
  'suggestWhatDoesChurchTeach',
  'suggestCatechismOnFaith',
  'suggestDailyGospel',
  'suggestExplainBaptism',
];

// toolInputLabel renders a tool call's parameters as a short, user-readable
// string (e.g. the search query or the passage/paragraph range), or null when
// the call carried no usable input.
export function toolInputLabel(tool: ToolCall): string | null {
  const input = tool.input && typeof tool.input === 'object' ? (tool.input as any) : null;
  if (!input) return null;
  switch (tool.name) {
    case 'search_scripture':
    case 'search_catechism': {
      const q = typeof input.query === 'string' ? input.query.trim() : '';
      return q ? `“${q}”` : null;
    }
    case 'get_verses': {
      const book = typeof input.book === 'string' ? input.book.trim().toUpperCase() : '';
      const ch = typeof input.chapter === 'number' ? input.chapter : 0;
      if (!book || ch < 1) return null;
      let s = `${book} ${ch}`;
      const from = typeof input.verse_from === 'number' ? input.verse_from : 0;
      const to = typeof input.verse_to === 'number' ? input.verse_to : 0;
      if (from > 0) s += `:${from}`;
      if (to > 0 && to !== from) s += `–${to}`;
      return s;
    }
    case 'get_catechism': {
      const from = typeof input.from === 'number' ? input.from : 0;
      if (from < 1) return null;
      const to = typeof input.to === 'number' ? input.to : 0;
      return to > 0 && to !== from ? `CCC ${from}–${to}` : `CCC ${from}`;
    }
    case 'graph_related': {
      const id = typeof input.entity_id === 'string' ? input.entity_id.trim() : '';
      return id || null;
    }
    default:
      return null;
  }
}

// extractRefs pulls the entity ids/paragraph numbers a tool returned so the
// details panel can show readable references (JHN.3.16, CCC.2077, ...).
export function extractRefs(output: any): string[] {
  if (!output) return [];
  const refs: string[] = [];
  const arr = Array.isArray(output) ? output : [output];
  for (const item of arr) {
    if (!item || typeof item !== 'object') continue;
    const id = item.entity_id;
    if (typeof id === 'string' && id && !refs.includes(id)) refs.push(id);
    else if (typeof item.number === 'number' && item.number > 0) {
      const ccc = `CCC.${item.number}`;
      if (!refs.includes(ccc)) refs.push(ccc);
    }
  }
  return refs.slice(0, 6);
}
