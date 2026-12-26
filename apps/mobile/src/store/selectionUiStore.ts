import { create } from 'zustand';

import { collapseVerses } from '@saecula/shared/src/lib/verseRange';

// The closed sheet, which floats a little off the edges over the end of a text; open,
// it reaches them.
export const MINI_HEIGHT = 258;
export const MINI_MARGIN = 8;

// A selectable item (a Bible verse or a Catechism paragraph). It carries
// everything the sheet needs so the sheet stays content-agnostic.
export interface SelectionItem {
  entityId: string; // bookmark key: "JHN.3.16", "CCC.123"
  reference: string; // per-item label: "John 3:16", "CCC 123"
  text: string;
  number: number; // builds the collapsed header range (3–5, 7)
  label?: string; // in its place, when the edition prints more than the number: "17a"
}

export interface SelectionContext {
  // Prepended to the collapsed number range in the header, e.g. "John 3:" / "CCC ".
  headerPrefix: string;
  // Bible-only context for the (verse-image) share card; null hides Share.
  share: { bookName: string; chapter: number } | null;
}

// Selection lives here (not in a screen) so the sheet can be mounted above the
// tab navigator and render over the bottom tab bar.
interface SelectionState extends SelectionContext {
  items: SelectionItem[];
  // True while the full-screen Share page is focused, so the global sheet hides
  // (it renders above the navigator and would otherwise cover the page).
  sharing: boolean;
  toggle: (item: SelectionItem, ctx: SelectionContext) => void;
  clear: () => void;
  setSharing: (sharing: boolean) => void;
}

export const useSelectionStore = create<SelectionState>((set) => ({
  items: [],
  headerPrefix: '',
  share: null,
  sharing: false,
  toggle: (item, ctx) =>
    set((s) => {
      const exists = s.items.some((i) => i.entityId === item.entityId);
      return {
        items: exists
          ? s.items.filter((i) => i.entityId !== item.entityId)
          : [...s.items, item],
        headerPrefix: ctx.headerPrefix,
        share: ctx.share,
      };
    }),
  // Both readers clear it when they lose focus: with nothing selected, a new empty
  // list would only make them render again.
  clear: () => set((s) => (s.items.length > 0 ? { items: [] } : s)),
  setSharing: (sharing) => set({ sharing }),
}));

// Compact header/reference label: "3–5, 7" collapsed and prefixed, e.g.
// "John 3:3–5, 7" or "Catecismo 123, 125".
export function selectionRangeLabel(items: SelectionItem[], headerPrefix: string): string {
  if (items.length === 0) return '';
  return `${headerPrefix}${collapseVerses(items.map((i) => i.label ?? String(i.number)))}`;
}
