import { fetchCatechism, fetchRelated } from '@/api/client';
import type { Range } from '@saecula/shared/src/lib/paragraphPages';
import type { CatechismParagraph, RelatedNeighbor, RelatedResponse } from '@/types/api';

export interface CitedParagraph extends CatechismParagraph {
  citations: RelatedNeighbor[];
}

// How long the text waits for its citations once it is here.
const GRACE_MS = 500;

// A page of paragraphs with the saints and works they cite. They come together because
// citations make a paragraph taller: added later, they would push the text being read.
export async function fetchCitedParagraphs({ from, to }: Range, lang: string): Promise<CitedParagraph[]> {
  const ids = Array.from({ length: to - from + 1 }, (_, i) => `CCC.${from + i}`);
  const cited = fetchRelated(ids, { kinds: ['Saint', 'Work'], lang }).catch((): RelatedResponse => ({}));
  const { paragraphs } = await fetchCatechism(from, to, undefined, lang);
  const byId = await Promise.race([
    cited,
    new Promise<RelatedResponse>((resolve) => setTimeout(() => resolve({}), GRACE_MS)),
  ]);
  return paragraphs.map((p) => ({ ...p, citations: byId[`CCC.${p.number}`] ?? [] }));
}
